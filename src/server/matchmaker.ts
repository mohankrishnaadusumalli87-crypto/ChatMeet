import type { Server as SocketIOServer } from 'socket.io';
import { and, eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { blocks, chatSessions, guests } from '../db/schema.ts';

export type Gender = 'male' | 'female' | 'other';

export interface QueuedGuest {
  guestId: number;
  socketId: string;
  gender: Gender;
  nickname: string;
  interests: string;
  joinedAt: number;
}

export interface ActiveSessionMemory {
  sessionId: number;
  guest1Id: number;
  guest2Id: number;
  socket1Id: string;
  socket2Id: string;
  startedAt: number;
}

// Separate FIFO waiting queues strictly by gender
export const maleQueue: QueuedGuest[] = [];
export const femaleQueue: QueuedGuest[] = [];
export const otherQueue: QueuedGuest[] = [];

// Active session lookup tables
export const activeSessions = new Map<number, ActiveSessionMemory>();
export const guestToSession = new Map<number, number>();
export const socketToGuest = new Map<string, number>();
export const guestToSocket = new Map<number, string>();

// Prevent immediate re-matching between the same two users
const recentPartnerMap = new Map<number, { partnerId: number; endedAt: number }>();
const REMATCH_COOLDOWN_MS = 45_000;

export function recordRecentPartner(guestId: number, partnerId: number): void {
  recentPartnerMap.set(guestId, { partnerId, endedAt: Date.now() });
}

function isRecentPartner(guestA: number, guestB: number): boolean {
  const now = Date.now();
  const recA = recentPartnerMap.get(guestA);
  if (recA && recA.partnerId === guestB && now - recA.endedAt < REMATCH_COOLDOWN_MS) {
    return true;
  }
  const recB = recentPartnerMap.get(guestB);
  if (recB && recB.partnerId === guestA && now - recB.endedAt < REMATCH_COOLDOWN_MS) {
    return true;
  }
  return false;
}

export function getQueueForGender(gender: Gender): QueuedGuest[] {
  if (gender === 'male') return maleQueue;
  if (gender === 'female') return femaleQueue;
  return otherQueue;
}

export function getQueueCounts() {
  return {
    maleQueue: maleQueue.length,
    femaleQueue: femaleQueue.length,
    otherQueue: otherQueue.length,
  };
}

export function removeGuestFromAllQueues(guestId: number): void {
  for (const queue of [maleQueue, femaleQueue, otherQueue]) {
    const idx = queue.findIndex((item) => item.guestId === guestId);
    if (idx !== -1) {
      queue.splice(idx, 1);
    }
  }
}

export function enqueueGuest(entry: QueuedGuest): { position: number; queueLength: number } {
  removeGuestFromAllQueues(entry.guestId);
  const queue = getQueueForGender(entry.gender);
  queue.push(entry);
  return {
    position: queue.length,
    queueLength: queue.length,
  };
}

async function hasBlockBetween(guestA: number, guestB: number): Promise<boolean> {
  const found = await db
    .select({ id: blocks.id })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerGuestId, guestA), eq(blocks.blockedGuestId, guestB)),
        and(eq(blocks.blockerGuestId, guestB), eq(blocks.blockedGuestId, guestA))
      )
    )
    .limit(1);
  return found.length > 0;
}

async function canPairGuests(a: QueuedGuest, b: QueuedGuest, io: SocketIOServer): Promise<boolean> {
  if (a.guestId === b.guestId) return false;

  // Strict gender verification double-check
  const isStrictCompatible =
    (a.gender === 'male' && b.gender === 'female') ||
    (a.gender === 'female' && b.gender === 'male') ||
    (a.gender === 'other' && b.gender === 'other');

  if (!isStrictCompatible) return false;

  // Ensure both sockets are actively connected and not already in a chat
  if (!io.sockets.sockets.has(a.socketId) || !io.sockets.sockets.has(b.socketId)) {
    return false;
  }
  if (guestToSession.has(a.guestId) || guestToSession.has(b.guestId)) {
    return false;
  }

  // Prevent immediate rematch
  if (isRecentPartner(a.guestId, b.guestId)) {
    return false;
  }

  // Enforce blocks in PostgreSQL
  if (await hasBlockBetween(a.guestId, b.guestId)) {
    return false;
  }

  // Verify neither guest is currently banned
  const [guestARow] = await db
    .select({ isBanned: guests.isBanned, banExpiresAt: guests.banExpiresAt })
    .from(guests)
    .where(eq(guests.id, a.guestId))
    .limit(1);
  const [guestBRow] = await db
    .select({ isBanned: guests.isBanned, banExpiresAt: guests.banExpiresAt })
    .from(guests)
    .where(eq(guests.id, b.guestId))
    .limit(1);

  const now = new Date();
  if (
    !guestARow ||
    !guestBRow ||
    (guestARow.isBanned && (!guestARow.banExpiresAt || guestARow.banExpiresAt > now)) ||
    (guestBRow.isBanned && (!guestBRow.banExpiresAt || guestBRow.banExpiresAt > now))
  ) {
    return false;
  }

  return true;
}

async function createAndNotifyMatch(
  a: QueuedGuest,
  b: QueuedGuest,
  io: SocketIOServer
): Promise<void> {
  const [session] = await db
    .insert(chatSessions)
    .values({
      guest1Id: a.guestId,
      guest2Id: b.guestId,
      status: 'active',
    })
    .returning();

  const startedAt = session.startedAt.getTime();
  activeSessions.set(session.id, {
    sessionId: session.id,
    guest1Id: a.guestId,
    guest2Id: b.guestId,
    socket1Id: a.socketId,
    socket2Id: b.socketId,
    startedAt,
  });

  guestToSession.set(a.guestId, session.id);
  guestToSession.set(b.guestId, session.id);

  recordRecentPartner(a.guestId, b.guestId);
  recordRecentPartner(b.guestId, a.guestId);

  const roomName = `chat:${session.id}`;
  const socketA = io.sockets.sockets.get(a.socketId);
  const socketB = io.sockets.sockets.get(b.socketId);

  socketA?.join(roomName);
  socketB?.join(roomName);

  // Never expose partner's internal guestId, email, or personal info
  socketA?.emit('match:found', {
    sessionId: session.id,
    partnerNickname: b.nickname,
    partnerInterests: b.interests,
    startedAt: session.startedAt.toISOString(),
  });

  socketB?.emit('match:found', {
    sessionId: session.id,
    partnerNickname: a.nickname,
    partnerInterests: a.interests,
    startedAt: session.startedAt.toISOString(),
  });
}

function pruneDisconnectedFromQueue(queue: QueuedGuest[], io: SocketIOServer): void {
  for (let i = queue.length - 1; i >= 0; i--) {
    const entry = queue[i];
    if (!io.sockets.sockets.has(entry.socketId) || guestToSession.has(entry.guestId)) {
      queue.splice(i, 1);
    }
  }
}

let isTickRunning = false;

export function startMatchmakerWorker(io: SocketIOServer): NodeJS.Timeout {
  return setInterval(async () => {
    if (isTickRunning) return;
    isTickRunning = true;

    try {
      pruneDisconnectedFromQueue(maleQueue, io);
      pruneDisconnectedFromQueue(femaleQueue, io);
      pruneDisconnectedFromQueue(otherQueue, io);

      // 1. Pair Male <-> Female strictly in FIFO order
      let maleIdx = 0;
      while (maleIdx < maleQueue.length && femaleQueue.length > 0) {
        const maleCandidate = maleQueue[maleIdx];
        let matchedFemaleIdx = -1;

        for (let fIdx = 0; fIdx < femaleQueue.length; fIdx++) {
          const femaleCandidate = femaleQueue[fIdx];
          if (await canPairGuests(maleCandidate, femaleCandidate, io)) {
            matchedFemaleIdx = fIdx;
            break;
          }
        }

        if (matchedFemaleIdx !== -1) {
          const [maleUser] = maleQueue.splice(maleIdx, 1);
          const [femaleUser] = femaleQueue.splice(matchedFemaleIdx, 1);
          await createAndNotifyMatch(maleUser, femaleUser, io);
        } else {
          maleIdx += 1;
        }
      }

      // 2. Pair Other <-> Other strictly in FIFO order
      let otherIdx = 0;
      while (otherIdx < otherQueue.length - 1) {
        const first = otherQueue[otherIdx];
        let matchedPartnerIdx = -1;

        for (let j = otherIdx + 1; j < otherQueue.length; j++) {
          const second = otherQueue[j];
          if (await canPairGuests(first, second, io)) {
            matchedPartnerIdx = j;
            break;
          }
        }

        if (matchedPartnerIdx !== -1) {
          const [partnerB] = otherQueue.splice(matchedPartnerIdx, 1);
          const [partnerA] = otherQueue.splice(otherIdx, 1);
          await createAndNotifyMatch(partnerA, partnerB, io);
        } else {
          otherIdx += 1;
        }
      }

      // 3. Emit FIFO queue position updates to remaining waiting guests
      const now = Date.now();
      for (const queue of [maleQueue, femaleQueue, otherQueue]) {
        queue.forEach((entry, index) => {
          const sock = io.sockets.sockets.get(entry.socketId);
          sock?.emit('queue:status', {
            position: index + 1,
            queueLength: queue.length,
            waitingSeconds: Math.floor((now - entry.joinedAt) / 1000),
          });
        });
      }
    } catch (err) {
      console.error('Matchmaker worker error:', err);
    } finally {
      isTickRunning = false;
    }
  }, 1500);
}
