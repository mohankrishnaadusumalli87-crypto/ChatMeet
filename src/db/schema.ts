import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Linked Firebase Auth user records (used by Cloud SQL + Firebase Auth admin verification)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Admin accounts (supports both email/password scrypt login and Firebase Auth admin email mapping)
export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull().default('admin'), // 'super_admin' | 'admin' | 'moderator'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Anonymous guest sessions (no email, phone, or personal identity stored)
export const guests = pgTable(
  'guests',
  {
    id: serial('id').primaryKey(),
    guestTokenHash: text('guest_token_hash').notNull().unique(),
    deviceSignalHash: text('device_signal_hash'), // Privacy-preserving hash for anti-abuse only
    gender: text('gender').notNull().default('other'), // 'male' | 'female' | 'other'
    ageConfirmed: boolean('age_confirmed').notNull().default(false),
    nickname: text('nickname').notNull(),
    interests: text('interests').notNull().default(''),
    isBanned: boolean('is_banned').notNull().default(false),
    banExpiresAt: timestamp('ban_expires_at'),
    mutedUntil: timestamp('muted_until'),
    reportCount: integer('report_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  },
  (table) => ({
    tokenIdx: index('guests_token_hash_idx').on(table.guestTokenHash),
    bannedIdx: index('guests_is_banned_idx').on(table.isBanned),
  })
);

// 1-to-1 chat sessions paired by the strict gender matchmaking engine
export const chatSessions = pgTable(
  'chat_sessions',
  {
    id: serial('id').primaryKey(),
    guest1Id: integer('guest1_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    guest2Id: integer('guest2_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    endedAt: timestamp('ended_at'),
    status: text('status').notNull().default('active'), // 'active' | 'ended' | 'disconnected' | 'terminated'
  },
  (table) => ({
    statusIdx: index('chat_sessions_status_idx').on(table.status),
    startedAtIdx: index('chat_sessions_started_at_idx').on(table.startedAt),
  })
);

// Real-time messages persisted for moderation review when reported
export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    chatSessionId: integer('chat_session_id')
      .references(() => chatSessions.id, { onDelete: 'cascade' })
      .notNull(),
    senderGuestId: integer('sender_guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    isRemoved: boolean('is_removed').notNull().default(false),
  },
  (table) => ({
    sessionIdx: index('messages_session_id_idx').on(table.chatSessionId),
  })
);

// User safety reports
export const reports = pgTable(
  'reports',
  {
    id: serial('id').primaryKey(),
    reporterGuestId: integer('reporter_guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    reportedGuestId: integer('reported_guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    chatSessionId: integer('chat_session_id')
      .references(() => chatSessions.id, { onDelete: 'cascade' })
      .notNull(),
    reason: text('reason').notNull(), // harassment | nudity_sexual | scam_fraud | impersonation | threats | minor | spam | other
    details: text('details').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'reviewed' | 'actioned' | 'dismissed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index('reports_status_idx').on(table.status),
    reportedIdx: index('reports_reported_guest_idx').on(table.reportedGuestId),
  })
);

// Mutual / directional guest blocks (blocked users are never matched again)
export const blocks = pgTable(
  'blocks',
  {
    id: serial('id').primaryKey(),
    blockerGuestId: integer('blocker_guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    blockedGuestId: integer('blocked_guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    uniqueBlockIdx: uniqueIndex('blocks_pair_unique_idx').on(
      table.blockerGuestId,
      table.blockedGuestId
    ),
  })
);

// Admin ban & suspension log
export const bans = pgTable(
  'bans',
  {
    id: serial('id').primaryKey(),
    guestId: integer('guest_id')
      .references(() => guests.id, { onDelete: 'cascade' })
      .notNull(),
    reason: text('reason').notNull(),
    expiresAt: timestamp('expires_at'), // null = permanent ban
    createdByAdminId: integer('created_by_admin_id').references(() => admins.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    guestIdx: index('bans_guest_id_idx').on(table.guestId),
  })
);

// Drizzle relations
export const guestsRelations = relations(guests, ({ many }) => ({
  sentMessages: many(messages),
  bans: many(bans),
}));

export const chatSessionsRelations = relations(chatSessions, ({ one, many }) => ({
  guest1: one(guests, {
    fields: [chatSessions.guest1Id],
    references: [guests.id],
  }),
  guest2: one(guests, {
    fields: [chatSessions.guest2Id],
    references: [guests.id],
  }),
  messages: many(messages),
  reports: many(reports),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  session: one(chatSessions, {
    fields: [messages.chatSessionId],
    references: [chatSessions.id],
  }),
  sender: one(guests, {
    fields: [messages.senderGuestId],
    references: [guests.id],
  }),
}));

export const reportsRelations = relations(reports, ({ one }) => ({
  reporter: one(guests, {
    fields: [reports.reporterGuestId],
    references: [guests.id],
  }),
  reported: one(guests, {
    fields: [reports.reportedGuestId],
    references: [guests.id],
  }),
  session: one(chatSessions, {
    fields: [reports.chatSessionId],
    references: [chatSessions.id],
  }),
}));

export const bansRelations = relations(bans, ({ one }) => ({
  guest: one(guests, {
    fields: [bans.guestId],
    references: [guests.id],
  }),
  admin: one(admins, {
    fields: [bans.createdByAdminId],
    references: [admins.id],
  }),
}));
