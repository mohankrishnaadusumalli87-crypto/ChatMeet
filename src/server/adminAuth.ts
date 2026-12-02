import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { admins, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

const EPHEMERAL_ADMIN_SECRET = crypto.randomBytes(32).toString('hex');

function getAdminSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.SESSION_SECRET || EPHEMERAL_ADMIN_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export interface AdminTokenPayload {
  adminId: number;
  email: string;
  role: string;
  exp: number;
}

export function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const fullPayload: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAdminSecret())
    .update(encoded)
    .digest('base64url');
  return `cmadm.${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  if (!token.startsWith('cmadm.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAdminSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Ensure env-configured admin exists if ADMIN_EMAIL & ADMIN_PASSWORD are provided
export async function syncEnvAdminIfConfigured(): Promise<void> {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!envEmail || !envPassword) return;

  const existing = await db
    .select()
    .from(admins)
    .where(eq(admins.email, envEmail))
    .limit(1);

  const passwordHash = hashPassword(envPassword);
  if (existing.length === 0) {
    await db.insert(admins).values({
      email: envEmail,
      passwordHash,
      role: 'super_admin',
    });
  }
}

export interface AdminRequest extends Request {
  admin?: {
    id: number;
    email: string;
    role: string;
  };
}

export async function requireAdmin(
  req: AdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing admin credentials' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check custom signed admin session token (from Email/Password or exchanged Firebase session)
  const verified = verifyAdminToken(token);
  if (verified) {
    req.admin = {
      id: verified.adminId,
      email: verified.email,
      role: verified.role,
    };
    next();
    return;
  }

  // 2. Fallback: verify Firebase ID Token directly
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      res.status(401).json({ error: 'Unauthorized: Firebase account has no email' });
      return;
    }

    const email = decoded.email.toLowerCase();
    // Upsert into users table per Cloud SQL + Firebase Auth integration pattern
    await db
      .insert(users)
      .values({ uid: decoded.uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      });

    const foundAdmins = await db
      .select()
      .from(admins)
      .where(eq(admins.email, email))
      .limit(1);

    if (foundAdmins.length === 0) {
      res.status(403).json({ error: 'Forbidden: Account is not registered as an administrator' });
      return;
    }

    req.admin = {
      id: foundAdmins[0].id,
      email: foundAdmins[0].email,
      role: foundAdmins[0].role,
    };
    next();
  } catch (err) {
    console.error('Admin auth verification error:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired admin token' });
  }
}
