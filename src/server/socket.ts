import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { chatSessions, guests, messages } from '../db/schema.ts';
import { findGuestByRawToken, GUEST_COOKIE_NAME } from './guestSession.ts';
import {
  activeSessions,
  enqueueGuest,
  guestToSession,
  guestToSocket,
  removeGuestFromAllQueues,
  socketToGuest,
  startMatchmakerWorker,
  type Gender,
} from './matchmaker.ts';
import {
  checkMessageContent,
  checkMessageRateLimit,
  checkQueueJoinRateLimit,
  muteGuestTemporarily,
} from './moderation.ts';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export async function terminateSession(
  io: SocketIOServer,
  sessionId: number,
  reason: 'ended' | 'disconnected' | 'blocked' | 'admin_terminated',
  initiatorGuestId?: number
): Promise<void> {
  const active = activeSessions.get(sessionId);
  if (!active) return;

  activeSessions.delete(sessionId);
  guestToSession.delete(active.guest1Id);
  guestToSession.delete(active.guest2Id);

  const dbStatus = reason === 'disconnected' ? 'disconnected' : reason === 'ended' ? 'ended' : 'terminated';
  await db
    .update(chatSessions)
    .set({
      status: dbStatus,
      endedAt: new Date(),
    })
    .where(eq(chatSessions.id, sessionId));

  const roomName = `chat:${sessionId}`;
  const s1 = io.sockets.sockets.get(active.socket1Id);
  const s2 = io.sockets.sockets.get(active.socket2Id);

  if (s1) {
    s1.leave(roomName);
    s1.emit('chat:ended', {
      sessionId,
      reason:
        initiatorGuestId && active.guest1Id === initiatorGuestId
          ? 'self_ended'
          : reason === 'disconnected'
          ? 'partner_disconnected'
          : reason === 'blocked'
          ? 'partner_left'
          : reason === 'admin_terminated'
          ? 'admin_terminated'
          : 'partner_left',
    });
  }

  if (s2) {
    s2.leave(roomName);
    s2.emit('chat:ended', {
      sessionId,
      reason:
        initiatorGuestId && active.guest2Id === initiatorGuestId
          ? 'self_ended'
          : reason === 'disconnected'
          ? 'partner_disconnected'
          : reason === 'blocked'
          ? 'partner_left'
          : reason === 'admin_terminated'
          ? 'admin_terminated'
          : 'partner_left',
    });
  }
}

export function disconnectAndBanGuest(io: SocketIOServer, guestId: number, reason: string): void {
  removeGuestFromAllQueues(guestId);
  const activeSessionId = guestToSession.get(guestId);
  if (activeSessionId !== undefined) {
    void terminateSession(io, activeSessionId, 'admin_terminated');
  }
  const socketId = guestToSocket.get(guestId);
  if (socketId) {
    const sock = io.sockets.sockets.get(socketId);
    if (sock) {
      sock.emit('account:banned', { reason });
      sock.disconnect(true);
    }
  }
}

export function attachSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io/',
    cors: {
      origin: true,
      credentials: true,
    },
  });

  // Authenticate every socket via anonymous guest cookie or handshake auth token
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const authToken =
        typeof socket.handshake.auth?.guestToken === 'string'
          ? socket.handshake.auth.guestToken
          : cookies[GUEST_COOKIE_NAME];

      if (!authToken) {
        return next(new Error('Missing guest session'));
      }

      const guest = await findGuestByRawToken(authToken);
      if (!guest) {
        return next(new Error('Invalid guest session'));
      }

      if (guest.isBanned && (!guest.banExpiresAt || guest.banExpiresAt > new Date())) {
        return next(new Error('Your session has been suspended due to safety policy violations.'));
      }

      socket.data.guestId = guest.id;
      next();
    } catch (err) {
      console.error('Socket auth error:', err);
      next(new Error('Authentication error'));
    }
  });

  startMatchmakerWorker(io);

  io.on('connection', (socket: Socket) => {
    const guestId = socket.data.guestId as number;

    // Close any stale socket for the same guest
    const previousSocketId = guestToSocket.get(guestId);
    if (previousSocketId && previousSocketId !== socket.id) {
      const oldSock = io.sockets.sockets.get(previousSocketId);
      oldSock?.disconnect(true);
    }

    socketToGuest.set(socket.id, guestId);
    guestToSocket.set(guestId, socket.id);

    socket.on('queue:join', async () => {
      try {
        const [guest] = await db
          .select()
          .from(guests)
          .where(eq(guests.id, guestId))
          .limit(1);

        if (!guest) {
          socket.emit('queue:error', { message: 'Guest profile not found.' });
          return;
        }
        if (guest.isBanned && (!guest.banExpiresAt || guest.banExpiresAt > new Date())) {
          socket.emit('account:banned', {
            reason: 'Your session is suspended due to safety violations.',
          });
          return;
        }
        if (!guest.ageConfirmed) {
          socket.emit('queue:error', {
            message: 'You must confirm you are 18 years or older before chatting.',
          });
          return;
        }
        if (!['male', 'female', 'other'].includes(guest.gender)) {
          socket.emit('queue:error', { message: 'Please select a valid gender option.' });
          return;
        }
        if (!checkQueueJoinRateLimit(guestId)) {
          socket.emit('queue:error', {
            message: 'Too many queue requests. Please wait a moment and try again.',
          });
          return;
        }

        // End any lingering active session if user re-queued
        const existingSessionId = guestToSession.get(guestId);
        if (existingSessionId !== undefined) {
          await terminateSession(io, existingSessionId, 'ended', guestId);
        }

        const { position, queueLength } = enqueueGuest({
          guestId: guest.id,
          socketId: socket.id,
          gender: guest.gender as Gender,
          nickname: guest.nickname,
          interests: guest.interests,
          joinedAt: Date.now(),
        });

        socket.emit('queue:joined', {
          position,
          queueLength,
          waitingSeconds: 0,
        });
      } catch (err) {
        console.error('queue:join error:', err);
        socket.emit('queue:error', { message: 'Unable to enter matching queue right now.' });
      }
    });

    socket.on('queue:leave', () => {
      removeGuestFromAllQueues(guestId);
      socket.emit('queue:left');
    });

    socket.on('queue:retry', () => {
      socket.emit('queue:retry_ack');
    });

    const emitPartnerTyping = (isTyping: boolean) => {
      const sessionId = guestToSession.get(guestId);
      if (!sessionId) return;
      const active = activeSessions.get(sessionId);
      if (!active) return;

      const partnerSocketId =
        active.guest1Id === guestId ? active.socket2Id : active.socket1Id;
      io.to(partnerSocketId).emit('chat:partner_typing', {
        sessionId,
        isTyping,
      });
    };

    socket.on('chat:typing', (payload: { isTyping?: boolean }) => {
      emitPartnerTyping(Boolean(payload?.isTyping));
    });

    socket.on('typing', () => {
      emitPartnerTyping(true);
    });

    socket.on('stop_typing', () => {
      emitPartnerTyping(false);
    });

    socket.on('chat:message', async (payload: { text?: string; clientMsgId?: string }) => {
      try {
        const sessionId = guestToSession.get(guestId);
        if (!sessionId) {
          socket.emit('chat:warning', { message: 'No active chat session.' });
          return;
        }

        const active = activeSessions.get(sessionId);
        if (!active) {
          socket.emit('chat:warning', { message: 'Chat session has ended.' });
          return;
        }

        const [guest] = await db
          .select()
          .from(guests)
          .where(eq(guests.id, guestId))
          .limit(1);

        if (!guest) return;

        if (guest.isBanned && (!guest.banExpiresAt || guest.banExpiresAt > new Date())) {
          await terminateSession(io, sessionId, 'admin_terminated');
          socket.emit('account:banned', { reason: 'Your session is suspended.' });
          return;
        }

        if (guest.mutedUntil && guest.mutedUntil > new Date()) {
          const remainingMin = Math.ceil((guest.mutedUntil.getTime() - Date.now()) / 60000);
          socket.emit('chat:warning', {
            message: `You are temporarily muted for ${remainingMin} minute(s) due to rate limit or safety violations.`,
          });
          return;
        }

        const rate = checkMessageRateLimit(guestId);
        if (!rate.allowed) {
          if (rate.shouldAutoMute) {
            await muteGuestTemporarily(guestId, 5);
            socket.emit('chat:warning', {
              message: 'Sending messages too rapidly. You have been muted for 5 minutes.',
            });
          } else {
            socket.emit('chat:warning', {
              message: 'You are sending messages too fast. Please slow down.',
            });
          }
          return;
        }

        const rawText = typeof payload?.text === 'string' ? payload.text : '';
        const modCheck = checkMessageContent(rawText);
        if (!modCheck.allowed) {
          socket.emit('chat:warning', {
            message: modCheck.message || 'Message blocked by safety filter.',
          });
          return;
        }

        const cleanText = rawText.trim();
        const [saved] = await db
          .insert(messages)
          .values({
            chatSessionId: sessionId,
            senderGuestId: guestId,
            message: cleanText,
          })
          .returning();

        const partnerSocketId =
          active.guest1Id === guestId ? active.socket2Id : active.socket1Id;

        // Clear typing indicator when message arrives
        io.to(partnerSocketId).emit('chat:partner_typing', { isTyping: false });

        // Send personalized sender flag so guest IDs are never exposed
        socket.emit('chat:message', {
          id: saved.id,
          clientMsgId: payload?.clientMsgId,
          sessionId,
          fromSelf: true,
          nickname: guest.nickname,
          text: saved.message,
          createdAt: saved.createdAt.toISOString(),
        });

        io.to(partnerSocketId).emit('chat:message', {
          id: saved.id,
          sessionId,
          fromSelf: false,
          nickname: guest.nickname,
          text: saved.message,
          createdAt: saved.createdAt.toISOString(),
        });
      } catch (err) {
        console.error('chat:message error:', err);
        socket.emit('chat:warning', { message: 'Failed to deliver message.' });
      }
    });

    socket.on('chat:end', async () => {
      const sessionId = guestToSession.get(guestId);
      if (sessionId !== undefined) {
        await terminateSession(io, sessionId, 'ended', guestId);
      }
    });

    socket.on('disconnect', async () => {
      socketToGuest.delete(socket.id);
      if (guestToSocket.get(guestId) === socket.id) {
        guestToSocket.delete(guestId);
      }
      removeGuestFromAllQueues(guestId);

      const sessionId = guestToSession.get(guestId);
      if (sessionId !== undefined) {
        await terminateSession(io, sessionId, 'disconnected', guestId);
      }
    });
  });

  return io;
}
