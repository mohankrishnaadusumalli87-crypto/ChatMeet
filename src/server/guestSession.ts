import crypto from 'crypto';
import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { guests } from '../db/schema.ts';

export const GUEST_COOKIE_NAME = 'cm_guest';

// In-memory secret fallback per SecureCoder guidelines (not committed to .env.example)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export function hashGuestToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function computeDeviceSignalHash(ip: string, userAgent: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${ip}|${userAgent}`)
    .digest('hex');
}

export function generateAnonymousNickname(): string {
  const num = 1000 + crypto.randomInt(9000);
  return `Guest_${num}`;
}

export function setGuestCookie(res: Response, rawToken: string): void {
  res.cookie(GUEST_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    path: '/',
  });
}

export function clearGuestCookie(res: Response): void {
  res.clearCookie(GUEST_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export function extractGuestTokenFromRequest(req: Request): string | null {
  const cookieToken = req.cookies?.[GUEST_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length >= 32) {
    return cookieToken;
  }
  const headerToken = req.headers['x-guest-token'];
  if (typeof headerToken === 'string' && headerToken.length >= 32) {
    return headerToken;
  }
  return null;
}

export async function getOrCreateGuest(req: Request, res: Response) {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.ip) || 'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';
  const deviceSignalHash = computeDeviceSignalHash(ip, userAgent);

  const existingRawToken = extractGuestTokenFromRequest(req);
  if (existingRawToken) {
    const tokenHash = hashGuestToken(existingRawToken);
    const found = await db
      .select()
      .from(guests)
      .where(eq(guests.guestTokenHash, tokenHash))
      .limit(1);

    if (found.length > 0) {
      let guest = found[0];
      // Auto-expire temporary bans whose expiration has passed
      if (guest.isBanned && guest.banExpiresAt && guest.banExpiresAt <= new Date()) {
        const [updated] = await db
          .update(guests)
          .set({ isBanned: false, banExpiresAt: null, lastActiveAt: new Date() })
          .where(eq(guests.id, guest.id))
          .returning();
        guest = updated;
      } else {
        await db
          .update(guests)
          .set({ lastActiveAt: new Date(), deviceSignalHash })
          .where(eq(guests.id, guest.id));
      }
      return { guest, rawToken: existingRawToken };
    }
  }

  // Create fresh anonymous guest session
  const rawToken = crypto.randomBytes(32).toString('hex');
  const guestTokenHash = hashGuestToken(rawToken);
  const nickname = generateAnonymousNickname();

  const [created] = await db
    .insert(guests)
    .values({
      guestTokenHash,
      deviceSignalHash,
      gender: 'other',
      ageConfirmed: false,
      nickname,
      interests: '',
    })
    .returning();

  setGuestCookie(res, rawToken);
  return { guest: created, rawToken };
}

export async function findGuestByRawToken(rawToken: string) {
  if (!rawToken || rawToken.length < 32) return null;
  const tokenHash = hashGuestToken(rawToken);
  const found = await db
    .select()
    .from(guests)
    .where(eq(guests.guestTokenHash, tokenHash))
    .limit(1);
  if (!found.length) return null;

  let guest = found[0];
  if (guest.isBanned && guest.banExpiresAt && guest.banExpiresAt <= new Date()) {
    const [updated] = await db
      .update(guests)
      .set({ isBanned: false, banExpiresAt: null })
      .where(eq(guests.id, guest.id))
      .returning();
    guest = updated;
  }
  return guest;
}

export function sanitizeGuestForSelf(
  guest: typeof guests.$inferSelect,
  rawToken?: string
) {
  return {
    gender: guest.gender as 'male' | 'female' | 'other',
    ageConfirmed: guest.ageConfirmed,
    nickname: guest.nickname,
    interests: guest.interests,
    isBanned: guest.isBanned,
    banExpiresAt: guest.banExpiresAt ? guest.banExpiresAt.toISOString() : null,
    mutedUntil:
      guest.mutedUntil && guest.mutedUntil > new Date()
        ? guest.mutedUntil.toISOString()
        : null,
    sessionToken: rawToken ?? null,
  };
}
