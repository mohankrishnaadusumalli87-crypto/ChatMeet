import type { Express, Request, Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  admins,
  bans,
  blocks,
  chatSessions,
  guests,
  messages,
  reports,
  users,
} from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  hashPassword,
  requireAdmin,
  signAdminToken,
  syncEnvAdminIfConfigured,
  verifyPassword,
  type AdminRequest,
} from './adminAuth.ts';
import {
  clearGuestCookie,
  findGuestByRawToken,
  generateAnonymousNickname,
  getOrCreateGuest,
  sanitizeGuestForSelf,
} from './guestSession.ts';
import {
  activeSessions,
  getQueueCounts,
  guestToSession,
  guestToSocket,
  removeGuestFromAllQueues,
} from './matchmaker.ts';
import {
  evaluateReportEscalation,
  incrementGuestReportCount,
  sanitizeInterests,
  sanitizeNickname,
} from './moderation.ts';
import { disconnectAndBanGuest, terminateSession } from './socket.ts';

const VALID_REPORT_REASONS = [
  'harassment',
  'nudity_sexual',
  'scam_fraud',
  'impersonation',
  'threats',
  'minor',
  'spam',
  'other',
] as const;

const profileUpdateSchema = z.object({
  gender: z.enum(['male', 'female', 'other']),
  ageConfirmed: z.literal(true, {
    message: 'You must confirm you are 18 years or older.',
  }),
  nickname: z.string().max(30).optional(),
  interests: z.string().max(150).optional(),
});

const reportSchema = z.object({
  sessionId: z.number().int().positive(),
  reason: z.enum(VALID_REPORT_REASONS),
  details: z.string().max(500).optional(),
  alsoBlock: z.boolean().optional(),
});

const blockSchema = z.object({
  sessionId: z.number().int().positive(),
});

const adminCredentialsSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
});

const banSchema = z.object({
  reason: z.string().min(3).max(300),
  durationHours: z.number().int().positive().nullable().optional(),
});

const reportStatusSchema = z.object({
  status: z.enum(['pending', 'reviewed', 'actioned', 'dismissed']),
});

// Origin/header guard for cookie-authenticated mutating routes
function verifySameOriginOrHeader(req: Request, res: Response): boolean {
  if (req.headers['x-requested-with'] === 'ChatMatch') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Forbidden: Cross-site request blocked' });
  return false;
}

export function registerRoutes(app: Express, io: SocketIOServer): void {
  // ---------------- GUEST SESSION & PROFILE ----------------

  app.get('/api/guest/me', async (req: Request, res: Response) => {
    try {
      const { guest, rawToken } = await getOrCreateGuest(req, res);
      res.json(sanitizeGuestForSelf(guest, rawToken));
    } catch (err) {
      console.error('GET /api/guest/me failed:', err);
      res.status(500).json({ error: 'Unable to initialize anonymous guest session' });
    }
  });

  app.post('/api/guest/profile', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req, res)) return;

    try {
      const parsed = profileUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid profile input',
        });
        return;
      }

      const { guest, rawToken } = await getOrCreateGuest(req, res);
      if (guest.isBanned && (!guest.banExpiresAt || guest.banExpiresAt > new Date())) {
        res.status(403).json({ error: 'Your session is currently suspended.' });
        return;
      }

      const cleanNick = sanitizeNickname(parsed.data.nickname) || generateAnonymousNickname();
      const cleanInterests = sanitizeInterests(parsed.data.interests);

      const [updated] = await db
        .update(guests)
        .set({
          gender: parsed.data.gender,
          ageConfirmed: true,
          nickname: cleanNick,
          interests: cleanInterests,
          lastActiveAt: new Date(),
        })
        .where(eq(guests.id, guest.id))
        .returning();

      res.json(sanitizeGuestForSelf(updated, rawToken));
    } catch (err) {
      console.error('POST /api/guest/profile failed:', err);
      res.status(500).json({ error: 'Failed to save guest preferences' });
    }
  });

  app.delete('/api/guest/me', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req, res)) return;

    try {
      const cookieToken = req.cookies?.cm_guest;
      const headerToken = req.headers['x-guest-token'];
      const rawToken =
        typeof cookieToken === 'string'
          ? cookieToken
          : typeof headerToken === 'string'
          ? headerToken
          : null;

      if (rawToken) {
        const guest = await findGuestByRawToken(rawToken);
        if (guest) {
          removeGuestFromAllQueues(guest.id);
          const sessionId = guestToSession.get(guest.id);
          if (sessionId !== undefined) {
            await terminateSession(io, sessionId, 'ended', guest.id);
          }
          const sockId = guestToSocket.get(guest.id);
          if (sockId) {
            io.sockets.sockets.get(sockId)?.disconnect(true);
          }
          // Preserve bans/reports if guest was banned for safety compliance; otherwise delete record
          if (guest.isBanned) {
            await db
              .update(guests)
              .set({
                nickname: 'DeletedGuest',
                interests: '',
                deviceSignalHash: null,
              })
              .where(eq(guests.id, guest.id));
          } else {
            await db.delete(guests).where(eq(guests.id, guest.id));
          }
        }
      }

      clearGuestCookie(res);
      res.json({ deleted: true });
    } catch (err) {
      console.error('DELETE /api/guest/me failed:', err);
      res.status(500).json({ error: 'Failed to delete guest data' });
    }
  });

  // ---------------- REPORT & BLOCK ----------------

  app.post('/api/chat/report', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req, res)) return;

    try {
      const parsed = reportSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid report payload' });
        return;
      }

      const { guest } = await getOrCreateGuest(req, res);
      const { sessionId, reason, details, alsoBlock } = parsed.data;

      // Verify reporter actually participated in this chat session
      const [session] = await db
        .select()
        .from(chatSessions)
        .where(eq(chatSessions.id, sessionId))
        .limit(1);

      if (!session || (session.guest1Id !== guest.id && session.guest2Id !== guest.id)) {
        res.status(403).json({ error: 'Not authorized to report this chat session' });
        return;
      }

      const reportedGuestId =
        session.guest1Id === guest.id ? session.guest2Id : session.guest1Id;

      await db.insert(reports).values({
        reporterGuestId: guest.id,
        reportedGuestId,
        chatSessionId: sessionId,
        reason,
        details: (details || '').trim().slice(0, 500),
        status: 'pending',
      });

      await incrementGuestReportCount(reportedGuestId);
      const escalation = await evaluateReportEscalation(reportedGuestId);

      if (escalation.autoBanned) {
        disconnectAndBanGuest(
          io,
          reportedGuestId,
          'Automated suspension due to multiple safety reports.'
        );
      }

      if (alsoBlock) {
        await db
          .insert(blocks)
          .values({
            blockerGuestId: guest.id,
            blockedGuestId: reportedGuestId,
          })
          .onConflictDoNothing();

        if (guestToSession.get(guest.id) === sessionId) {
          await terminateSession(io, sessionId, 'blocked', guest.id);
        }
      }

      res.json({ ok: true, escalation });
    } catch (err) {
      console.error('POST /api/chat/report failed:', err);
      res.status(500).json({ error: 'Unable to submit report right now' });
    }
  });

  app.post('/api/chat/block', async (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req, res)) return;

    try {
      const parsed = blockSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid block request' });
        return;
      }

      const { guest } = await getOrCreateGuest(req, res);
      const { sessionId } = parsed.data;

      const [session] = await db
        .select()
        .from(chatSessions)
        .where(eq(chatSessions.id, sessionId))
        .limit(1);

      if (!session || (session.guest1Id !== guest.id && session.guest2Id !== guest.id)) {
        res.status(403).json({ error: 'Not authorized to block from this session' });
        return;
      }

      const blockedGuestId =
        session.guest1Id === guest.id ? session.guest2Id : session.guest1Id;

      await db
        .insert(blocks)
        .values({
          blockerGuestId: guest.id,
          blockedGuestId,
        })
        .onConflictDoNothing();

      if (guestToSession.get(guest.id) === sessionId) {
        await terminateSession(io, sessionId, 'blocked', guest.id);
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('POST /api/chat/block failed:', err);
      res.status(500).json({ error: 'Unable to block user right now' });
    }
  });

  // ---------------- ADMIN AUTHENTICATION ----------------

  app.get('/api/admin/bootstrap-status', async (_req: Request, res: Response) => {
    try {
      await syncEnvAdminIfConfigured();
      const existingAdmins = await db.select({ id: admins.id }).from(admins).limit(1);
      res.json({ needsSetup: existingAdmins.length === 0 });
    } catch (err) {
      console.error('GET /api/admin/bootstrap-status failed:', err);
      res.status(500).json({ error: 'Failed to check admin setup status' });
    }
  });

  app.post('/api/admin/bootstrap', async (req: Request, res: Response) => {
    try {
      await syncEnvAdminIfConfigured();
      const existingAdmins = await db.select({ id: admins.id }).from(admins).limit(1);
      if (existingAdmins.length > 0) {
        res.status(409).json({ error: 'Admin account is already configured. Please sign in.' });
        return;
      }

      const parsed = adminCredentialsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Valid email and password (8+ chars) required',
        });
        return;
      }

      const email = parsed.data.email.trim().toLowerCase();
      const passwordHash = hashPassword(parsed.data.password);

      const [created] = await db
        .insert(admins)
        .values({
          email,
          passwordHash,
          role: 'super_admin',
        })
        .returning();

      const token = signAdminToken({
        adminId: created.id,
        email: created.email,
        role: created.role,
      });

      res.json({
        token,
        admin: { id: created.id, email: created.email, role: created.role },
      });
    } catch (err) {
      console.error('POST /api/admin/bootstrap failed:', err);
      res.status(500).json({ error: 'Failed to initialize admin account' });
    }
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    try {
      await syncEnvAdminIfConfigured();

      const parsed = adminCredentialsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid email and password are required' });
        return;
      }

      const email = parsed.data.email.trim().toLowerCase();
      const found = await db
        .select()
        .from(admins)
        .where(eq(admins.email, email))
        .limit(1);

      if (found.length === 0 || !verifyPassword(parsed.data.password, found[0].passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const admin = found[0];
      const token = signAdminToken({
        adminId: admin.id,
        email: admin.email,
        role: admin.role,
      });

      res.json({
        token,
        admin: { id: admin.id, email: admin.email, role: admin.role },
      });
    } catch (err) {
      console.error('POST /api/admin/login failed:', err);
      res.status(500).json({ error: 'Admin login failed' });
    }
  });

  app.post('/api/admin/firebase-login', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Firebase ID token' });
        return;
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      const decoded = await adminAuth.verifyIdToken(idToken);
      if (!decoded.email) {
        res.status(400).json({ error: 'Google account has no verified email' });
        return;
      }

      const email = decoded.email.toLowerCase();

      // Upsert Firebase user into Cloud SQL users table
      await db
        .insert(users)
        .values({ uid: decoded.uid, email })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email },
        });

      const existingAdmins = await db.select().from(admins).limit(1);
      let adminRecord;

      if (existingAdmins.length === 0) {
        // First Firebase admin claim when no admin exists yet
        const [created] = await db
          .insert(admins)
          .values({
            email,
            passwordHash: hashPassword(decoded.uid + ':' + Date.now()),
            role: 'super_admin',
          })
          .returning();
        adminRecord = created;
      } else {
        const matched = await db
          .select()
          .from(admins)
          .where(eq(admins.email, email))
          .limit(1);
        if (matched.length === 0) {
          res.status(403).json({
            error: 'This Google account is not authorized as a ChatMatch administrator.',
          });
          return;
        }
        adminRecord = matched[0];
      }

      const token = signAdminToken({
        adminId: adminRecord.id,
        email: adminRecord.email,
        role: adminRecord.role,
      });

      res.json({
        token,
        admin: {
          id: adminRecord.id,
          email: adminRecord.email,
          role: adminRecord.role,
        },
      });
    } catch (err) {
      console.error('POST /api/admin/firebase-login failed:', err);
      res.status(401).json({ error: 'Firebase authentication failed' });
    }
  });

  // ---------------- PROTECTED ADMIN DASHBOARD API ----------------

  app.get('/api/admin/stats', requireAdmin, async (_req: AdminRequest, res: Response) => {
    try {
      const queueCounts = getQueueCounts();
      const activeSocketsCount = io.sockets.sockets.size;
      const activeChatsCount = activeSessions.size;

      const [{ count: totalGuestsCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(guests);

      const [{ count: pendingReportsCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(reports)
        .where(eq(reports.status, 'pending'));

      const [{ count: bannedGuestsCount }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(guests)
        .where(eq(guests.isBanned, true));

      const [avgDurationRow] = await db
        .select({
          avgSeconds: sql<number>`coalesce(round(avg(extract(epoch from (ended_at - started_at))))::int, 0)`,
        })
        .from(chatSessions)
        .where(sql`ended_at is not null`);

      const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

      const chatsPerDay = await db
        .select({
          day: sql<string>`to_char(date_trunc('day', started_at), 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(chatSessions)
        .where(gte(chatSessions.startedAt, fourteenDaysAgo))
        .groupBy(sql`date_trunc('day', started_at)`)
        .orderBy(sql`date_trunc('day', started_at) asc`);

      const reportsPerDay = await db
        .select({
          day: sql<string>`to_char(date_trunc('day', created_at), 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(reports)
        .where(gte(reports.createdAt, fourteenDaysAgo))
        .groupBy(sql`date_trunc('day', created_at)`)
        .orderBy(sql`date_trunc('day', created_at) asc`);

      res.json({
        live: {
          activeUsers: activeSocketsCount,
          activeChats: activeChatsCount,
          maleQueue: queueCounts.maleQueue,
          femaleQueue: queueCounts.femaleQueue,
          otherQueue: queueCounts.otherQueue,
        },
        totals: {
          totalGuests: totalGuestsCount,
          pendingReports: pendingReportsCount,
          bannedGuests: bannedGuestsCount,
          avgChatDurationSeconds: avgDurationRow?.avgSeconds ?? 0,
        },
        analytics: {
          chatsPerDay,
          reportsPerDay,
        },
      });
    } catch (err) {
      console.error('GET /api/admin/stats failed:', err);
      res.status(500).json({ error: 'Failed to fetch admin statistics' });
    }
  });

  app.get('/api/admin/reports', requireAdmin, async (req: AdminRequest, res: Response) => {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';

      const rows = await db
        .select({
          id: reports.id,
          chatSessionId: reports.chatSessionId,
          reporterGuestId: reports.reporterGuestId,
          reportedGuestId: reports.reportedGuestId,
          reason: reports.reason,
          details: reports.details,
          status: reports.status,
          createdAt: reports.createdAt,
        })
        .from(reports)
        .where(statusFilter !== 'all' ? eq(reports.status, statusFilter) : undefined)
        .orderBy(desc(reports.createdAt))
        .limit(100);

      // Attach reported guest status summary
      const enriched = await Promise.all(
        rows.map(async (r) => {
          const [reportedGuest] = await db
            .select({
              id: guests.id,
              nickname: guests.nickname,
              gender: guests.gender,
              isBanned: guests.isBanned,
              banExpiresAt: guests.banExpiresAt,
              reportCount: guests.reportCount,
            })
            .from(guests)
            .where(eq(guests.id, r.reportedGuestId))
            .limit(1);

          return {
            ...r,
            reportedGuest: reportedGuest ?? null,
          };
        })
      );

      res.json({ reports: enriched });
    } catch (err) {
      console.error('GET /api/admin/reports failed:', err);
      res.status(500).json({ error: 'Failed to load reports' });
    }
  });

  app.patch('/api/admin/reports/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
    try {
      const reportId = Number(req.params.id);
      if (!Number.isInteger(reportId) || reportId <= 0) {
        res.status(400).json({ error: 'Invalid report ID' });
        return;
      }

      const parsed = reportStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid status' });
        return;
      }

      const [updated] = await db
        .update(reports)
        .set({ status: parsed.data.status })
        .where(eq(reports.id, reportId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Report not found' });
        return;
      }

      res.json({ report: updated });
    } catch (err) {
      console.error('PATCH /api/admin/reports/:id failed:', err);
      res.status(500).json({ error: 'Failed to update report status' });
    }
  });

  app.get(
    '/api/admin/sessions/:id/messages',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const sessionId = Number(req.params.id);
        if (!Number.isInteger(sessionId) || sessionId <= 0) {
          res.status(400).json({ error: 'Invalid session ID' });
          return;
        }

        const rows = await db
          .select({
            id: messages.id,
            senderGuestId: messages.senderGuestId,
            message: messages.message,
            isRemoved: messages.isRemoved,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .where(eq(messages.chatSessionId, sessionId))
          .orderBy(messages.createdAt);

        res.json({ messages: rows });
      } catch (err) {
        console.error('GET /api/admin/sessions/:id/messages failed:', err);
        res.status(500).json({ error: 'Failed to fetch chat transcript' });
      }
    }
  );

  app.patch(
    '/api/admin/messages/:id/remove',
    requireAdmin,
    async (req: AdminRequest, res: Response) => {
      try {
        const messageId = Number(req.params.id);
        if (!Number.isInteger(messageId) || messageId <= 0) {
          res.status(400).json({ error: 'Invalid message ID' });
          return;
        }

        const [updated] = await db
          .update(messages)
          .set({
            isRemoved: true,
            message: '[Removed by moderator]',
          })
          .where(eq(messages.id, messageId))
          .returning();

        if (!updated) {
          res.status(404).json({ error: 'Message not found' });
          return;
        }

        res.json({ message: updated });
      } catch (err) {
        console.error('PATCH /api/admin/messages/:id/remove failed:', err);
        res.status(500).json({ error: 'Failed to remove message' });
      }
    }
  );

  app.get('/api/admin/guests', requireAdmin, async (_req: AdminRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: guests.id,
          nickname: guests.nickname,
          gender: guests.gender,
          ageConfirmed: guests.ageConfirmed,
          isBanned: guests.isBanned,
          banExpiresAt: guests.banExpiresAt,
          mutedUntil: guests.mutedUntil,
          reportCount: guests.reportCount,
          createdAt: guests.createdAt,
          lastActiveAt: guests.lastActiveAt,
        })
        .from(guests)
        .orderBy(desc(guests.reportCount), desc(guests.lastActiveAt))
        .limit(100);

      res.json({ guests: rows });
    } catch (err) {
      console.error('GET /api/admin/guests failed:', err);
      res.status(500).json({ error: 'Failed to load guest moderation list' });
    }
  });

  app.post('/api/admin/guests/:id/ban', requireAdmin, async (req: AdminRequest, res: Response) => {
    try {
      const guestId = Number(req.params.id);
      if (!Number.isInteger(guestId) || guestId <= 0) {
        res.status(400).json({ error: 'Invalid guest ID' });
        return;
      }

      const parsed = banSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Ban reason (3+ chars) is required' });
        return;
      }

      const expiresAt =
        parsed.data.durationHours && parsed.data.durationHours > 0
          ? new Date(Date.now() + parsed.data.durationHours * 60 * 60 * 1000)
          : null;

      const [updated] = await db
        .update(guests)
        .set({
          isBanned: true,
          banExpiresAt: expiresAt,
        })
        .where(eq(guests.id, guestId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Guest not found' });
        return;
      }

      await db.insert(bans).values({
        guestId,
        reason: parsed.data.reason,
        expiresAt,
        createdByAdminId: req.admin?.id ?? null,
      });

      // Mark pending reports against this guest as actioned
      await db
        .update(reports)
        .set({ status: 'actioned' })
        .where(and(eq(reports.reportedGuestId, guestId), eq(reports.status, 'pending')));

      disconnectAndBanGuest(io, guestId, parsed.data.reason);

      res.json({ ok: true, guestId, expiresAt });
    } catch (err) {
      console.error('POST /api/admin/guests/:id/ban failed:', err);
      res.status(500).json({ error: 'Failed to ban guest' });
    }
  });

  app.post('/api/admin/guests/:id/unban', requireAdmin, async (req: AdminRequest, res: Response) => {
    try {
      const guestId = Number(req.params.id);
      if (!Number.isInteger(guestId) || guestId <= 0) {
        res.status(400).json({ error: 'Invalid guest ID' });
        return;
      }

      const [updated] = await db
        .update(guests)
        .set({
          isBanned: false,
          banExpiresAt: null,
          mutedUntil: null,
        })
        .where(eq(guests.id, guestId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Guest not found' });
        return;
      }

      res.json({ ok: true, guestId });
    } catch (err) {
      console.error('POST /api/admin/guests/:id/unban failed:', err);
      res.status(500).json({ error: 'Failed to unban guest' });
    }
  });
}
