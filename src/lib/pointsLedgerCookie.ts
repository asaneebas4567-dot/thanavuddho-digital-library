import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { UserSession } from '@/types/auth';
import { getUserByEmail, hydrateUserIntoMemory } from '@/lib/serverUserStore';

export const POINTS_LEDGER_COOKIE_NAME = 'thanavuddho_pts_ledger';

const LEDGER_SECRET =
  process.env.POINTS_LEDGER_SECRET ||
  process.env.ADMIN_SESSION_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  'thanavuddho_points_ledger_hmac_2026_v1';

export interface EmailLedgerSnapshot {
  points: number;
  todayDate?: string;
  todayPoints?: number;
  dailyLearningPoints?: number;
  completedQuizzes?: string[];
  updatedAt: number;
}

type LedgerMap = Record<string, EmailLedgerSnapshot>;

function getBangkokDateStr(): string {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().split('T')[0];
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', LEDGER_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

export function encodeLedgerMap(map: LedgerMap): string {
  // Keep at most 5 most recently updated accounts to stay well within 4KB cookie limit
  const entries = Object.entries(map)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, 5);

  const trimmed: LedgerMap = {};
  for (const [email, snap] of entries) {
    trimmed[email] = {
      points: Math.max(0, Math.round(Number(snap.points) || 0)),
      todayDate: snap.todayDate,
      todayPoints: Math.max(0, Math.round(Number(snap.todayPoints) || 0)),
      dailyLearningPoints: Math.max(0, Math.round(Number(snap.dailyLearningPoints) || 0)),
      completedQuizzes: Array.isArray(snap.completedQuizzes)
        ? Array.from(new Set(snap.completedQuizzes)).slice(-40)
        : [],
      updatedAt: snap.updatedAt || Date.now(),
    };
  }

  const payloadB64 = Buffer.from(JSON.stringify(trimmed), 'utf-8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeLedgerMap(cookieValue?: string | null): LedgerMap {
  if (!cookieValue || !cookieValue.includes('.')) return {};
  try {
    const [payloadB64, sig] = cookieValue.split('.');
    if (!payloadB64 || !sig) return {};
    const expectedSig = signPayload(payloadB64);
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return {};
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (parsed && typeof parsed === 'object') {
      return parsed as LedgerMap;
    }
  } catch {
    // invalid cookie
  }
  return {};
}

export function readLedgerFromRequest(req: NextRequest): LedgerMap {
  const raw = req.cookies.get(POINTS_LEDGER_COOKIE_NAME)?.value;
  return decodeLedgerMap(raw);
}

export function getEmailLedger(req: NextRequest, email: string): EmailLedgerSnapshot | null {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return null;
  const map = readLedgerFromRequest(req);
  return map[clean] || null;
}

/**
 * Hydrates an existing or newly created UserSession into server memory using the verified
 * HMAC-signed cookie ledger so cold Vercel serverless instances always see the exact real balance.
 */
export function hydrateUserFromLedgerCookie(
  req: NextRequest,
  email: string
): { user: UserSession | null; ledger: EmailLedgerSnapshot | null } {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || clean.startsWith('guest_') || !clean.includes('@')) {
    return { user: null, ledger: null };
  }

  const ledger = getEmailLedger(req, clean);
  let user = getUserByEmail(clean);

  if (ledger) {
    if (user) {
      user = hydrateUserIntoMemory({
        ...user,
        points: Math.max(0, Math.round(Number(ledger.points) || 0)),
      });
    } else {
      user = hydrateUserIntoMemory({
        id: `usr_${Date.now()}`,
        memberCardId: `69${Math.floor(100 + Math.random() * 899)}`,
        email: clean,
        name: clean.split('@')[0],
        picture: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(clean)}`,
        email_verified: false,
        points: Math.max(0, Math.round(Number(ledger.points) || 0)),
        loans: [],
        boundType: 'email',
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      });
    }
  }

  return { user, ledger };
}

/**
 * Attaches an updated HMAC-signed points ledger cookie onto the NextResponse.
 */
export function attachLedgerCookie(
  req: NextRequest,
  res: NextResponse,
  email: string,
  update: Partial<EmailLedgerSnapshot> & { points: number }
): NextResponse {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || clean.startsWith('guest_') || !clean.includes('@')) {
    return res;
  }

  const map = readLedgerFromRequest(req);
  const prev = map[clean];
  const todayStr = getBangkokDateStr();
  const isSameDay = prev?.todayDate === todayStr;

  const mergedCompleted = Array.from(
    new Set([
      ...(prev?.completedQuizzes || []),
      ...(update.completedQuizzes || []),
    ])
  ).slice(-40);

  map[clean] = {
    points: Math.max(0, Math.round(Number(update.points) || 0)),
    todayDate: update.todayDate || todayStr,
    todayPoints:
      update.todayPoints !== undefined
        ? Math.max(0, Math.round(Number(update.todayPoints) || 0))
        : isSameDay
          ? (prev?.todayPoints || 0)
          : 0,
    dailyLearningPoints:
      update.dailyLearningPoints !== undefined
        ? Math.max(0, Math.round(Number(update.dailyLearningPoints) || 0))
        : isSameDay
          ? (prev?.dailyLearningPoints || 0)
          : 0,
    completedQuizzes: mergedCompleted,
    updatedAt: Date.now(),
  };

  const encoded = encodeLedgerMap(map);

  res.cookies.set(POINTS_LEDGER_COOKIE_NAME, encoded, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });

  return res;
}
