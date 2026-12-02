import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bans, guests, reports } from '../db/schema.ts';

// Curated profanity, slurs, harassment, and scam keywords
const BLOCKED_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'whore',
  'slut',
  'cunt',
  'dick',
  'pussy',
  'cock',
  'nigger',
  'faggot',
  'retard',
  'rape',
  'kill yourself',
  'kys',
  'nude',
  'nudes',
  'send pics',
  'sexting',
  'horny',
  'cam2cam',
  'onlyfans',
];

const URL_REGEX =
  /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|in|io|xyz|me|co|ly|link|live|club|top|info|tk|gg)\b)/i;

const TELEGRAM_WHATSAPP_SOLICITATION_REGEX =
  /(@[a-z0-9_]{4,}|t\.me\/|wa\.me\/|whatsapp|telegram|snapchat|insta\b|instagram|upi\b|paytm|phonepe|gpay|otp\b)/i;

const PHONE_NUMBER_REGEX = /(?:\+?\d[\d\s-]{8,}\d)/;

export interface ModerationCheckResult {
  allowed: boolean;
  reason?: 'profanity' | 'spam_link' | 'solicitation' | 'empty' | 'too_long';
  message?: string;
}

export function checkMessageContent(rawText: string): ModerationCheckResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { allowed: false, reason: 'empty', message: 'Message cannot be empty.' };
  }
  if (trimmed.length > 1000) {
    return {
      allowed: false,
      reason: 'too_long',
      message: 'Message exceeds the 1000-character limit.',
    };
  }

  const lower = trimmed.toLowerCase();

  // Block external URLs / phishing links
  if (URL_REGEX.test(lower)) {
    return {
      allowed: false,
      reason: 'spam_link',
      message: 'External links and URLs are blocked to protect users from spam and phishing.',
    };
  }

  // Block off-platform contact / payment / OTP solicitation
  if (TELEGRAM_WHATSAPP_SOLICITATION_REGEX.test(lower) || PHONE_NUMBER_REGEX.test(trimmed)) {
    return {
      allowed: false,
      reason: 'solicitation',
      message:
        'Sharing phone numbers, social handles, OTPs, or payment/UPI details is not allowed.',
    };
  }

  // Word-boundary check for profanity & abusive terms
  for (const term of BLOCKED_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) {
      return {
        allowed: false,
        reason: 'profanity',
        message: 'Message blocked by safety filter due to inappropriate or abusive language.',
      };
    }
  }

  return { allowed: true };
}

export function sanitizeNickname(raw: string | undefined): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-\u0C00-\u0C7F ]/g, '').trim();
  return cleaned.slice(0, 24);
}

export function sanitizeInterests(raw: string | undefined): string {
  if (!raw) return '';
  const cleaned = raw
    .split(',')
    .map((item) => item.replace(/[^a-zA-Z0-9_\-\u0C00-\u0C7F ]/g, '').trim())
    .filter((item) => item.length > 0)
    .slice(0, 6)
    .join(', ');
  return cleaned.slice(0, 120);
}

// Sliding-window in-memory rate limiter for messages and chat creation
interface RateBucket {
  timestamps: number[];
  violations: number;
}

const messageRateMap = new Map<number, RateBucket>();
const queueRateMap = new Map<number, number[]>();

export function checkMessageRateLimit(guestId: number): {
  allowed: boolean;
  shouldAutoMute: boolean;
  retryAfterMs?: number;
} {
  const now = Date.now();
  const windowMs = 5000;
  const maxPerWindow = 6;

  let bucket = messageRateMap.get(guestId);
  if (!bucket) {
    bucket = { timestamps: [], violations: 0 };
    messageRateMap.set(guestId, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= maxPerWindow) {
    bucket.violations += 1;
    const oldest = bucket.timestamps[0] ?? now;
    return {
      allowed: false,
      shouldAutoMute: bucket.violations >= 3,
      retryAfterMs: Math.max(500, windowMs - (now - oldest)),
    };
  }

  bucket.timestamps.push(now);
  return { allowed: true, shouldAutoMute: false };
}

export function checkQueueJoinRateLimit(guestId: number): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxJoins = 15;
  const list = (queueRateMap.get(guestId) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= maxJoins) {
    queueRateMap.set(guestId, list);
    return false;
  }
  list.push(now);
  queueRateMap.set(guestId, list);
  return true;
}

// Automatically evaluate if a guest has accumulated repeated reports and apply temporary ban/mute
export async function evaluateReportEscalation(reportedGuestId: number): Promise<{
  autoBanned: boolean;
  autoMuted: boolean;
}> {
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const recentReports = await db
    .select({
      reporterGuestId: reports.reporterGuestId,
      reason: reports.reason,
    })
    .from(reports)
    .where(
      and(
        eq(reports.reportedGuestId, reportedGuestId),
        gte(reports.createdAt, twentyFourHoursAgo)
      )
    )
    .orderBy(desc(reports.createdAt));

  const uniqueReporters = new Set(recentReports.map((r) => r.reporterGuestId));
  const hasSevereReport = recentReports.some(
    (r) => r.reason === 'minor' || r.reason === 'threats'
  );

  // Auto-suspend for 24h if 3+ distinct reporters in 24h or 2+ severe reports
  if (uniqueReporters.size >= 3 || (hasSevereReport && uniqueReporters.size >= 2)) {
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await db
      .update(guests)
      .set({
        isBanned: true,
        banExpiresAt: expiresAt,
      })
      .where(eq(guests.id, reportedGuestId));

    await db.insert(bans).values({
      guestId: reportedGuestId,
      reason: 'Automated 24-hour suspension triggered by multiple safety reports.',
      expiresAt,
      createdByAdminId: null,
    });

    return { autoBanned: true, autoMuted: false };
  }

  // Auto-mute for 15 minutes on 2 distinct reports
  if (uniqueReporters.size >= 2) {
    const mutedUntil = new Date(Date.now() + 15 * 60 * 1000);
    await db
      .update(guests)
      .set({ mutedUntil })
      .where(eq(guests.id, reportedGuestId));
    return { autoBanned: false, autoMuted: true };
  }

  return { autoBanned: false, autoMuted: false };
}

export async function muteGuestTemporarily(guestId: number, minutes = 5): Promise<Date> {
  const mutedUntil = new Date(Date.now() + minutes * 60 * 1000);
  await db
    .update(guests)
    .set({ mutedUntil })
    .where(eq(guests.id, guestId));
  return mutedUntil;
}

export async function incrementGuestReportCount(guestId: number): Promise<void> {
  await db
    .update(guests)
    .set({ reportCount: sql`${guests.reportCount} + 1` })
    .where(eq(guests.id, guestId));
}
