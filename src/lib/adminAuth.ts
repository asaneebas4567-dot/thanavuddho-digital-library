import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { isUserAdmin } from '@/lib/serverUserStore';

export const ADMIN_COOKIE_NAME = 'thanavuddho_admin_token';

const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  'thanavuddho_digital_library_admin_hmac_2026_v2';

// Server-side only passcode verification (never exposed to browser bundle)
function getAllowedPasscodes(): string[] {
  const fromEnv = (process.env.ADMIN_PASSCODE || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (fromEnv.length > 0) return fromEnv;

  // Fallback server-side keys when ADMIN_PASSCODE env var is not configured
  return ['thanavuddho2026', 'admin69', '69001', 'thanavuddho-admin-2568', 'admin2568'];
}

export function validateAdminPasscode(input: string): boolean {
  const clean = (input || '').trim();
  if (!clean) return false;
  return getAllowedPasscodes().some((valid) => {
    const a = Buffer.from(clean);
    const b = Buffer.from(valid);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  });
}

export function createAdminSessionToken(subject: string = 'admin'): string {
  const issuedAt = Date.now().toString();
  const payload = `${subject}|${issuedAt}`;
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('hex');
  return Buffer.from(`${payload}|${signature}`).toString('base64url');
}

export function verifyAdminSessionToken(token?: string | null): boolean {
  if (!token) return false;
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = decoded.split('|');
    if (parts.length !== 3) return false;
    const [subject, issuedAtStr, signature] = parts;
    const issuedAt = Number(issuedAtStr);
    if (!Number.isFinite(issuedAt)) return false;

    // 24-hour session lifetime
    const MAX_AGE_MS = 24 * 60 * 60 * 1000;
    if (Date.now() - issuedAt > MAX_AGE_MS) return false;

    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${subject}|${issuedAtStr}`)
      .digest('hex');

    const a = Buffer.from(signature);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function isRequestAdmin(req: NextRequest): boolean {
  const cookieToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSessionToken(cookieToken)) {
    return true;
  }

  // Optional header fallback for trusted server-to-server or admin key header
  const headerKey = req.headers.get('x-admin-key');
  if (headerKey && validateAdminPasscode(headerKey)) {
    return true;
  }

  const headerEmail = req.headers.get('x-admin-email');
  if (headerEmail && isUserAdmin(headerEmail)) {
    return true;
  }

  return false;
}

export function requireAdmin(req: NextRequest): NextResponse | null {
  if (isRequestAdmin(req)) {
    return null;
  }
  return NextResponse.json(
    {
      success: false,
      message: 'ไม่มีสิทธิ์เข้าถึง (กรุณายืนยันตัวตนผู้ดูแลระบบก่อนดำเนินการ)',
    },
    { status: 401 }
  );
}
