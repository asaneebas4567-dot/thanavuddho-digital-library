import { NextRequest, NextResponse } from 'next/server';
import { upsertGoogleUser, getUserByEmail, getAllUsers, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import { grantWelcomeBonusServer } from '@/lib/learningPointsServer';
import { GoogleJwtPayload } from '@/types/auth';
import {
  isCloudDbEnabled,
  cloudGetUserByEmail,
  cloudUpsertUser,
  cloudInsertPointTransaction,
} from '@/lib/supabaseDb';
import { hydrateUserFromLedgerCookie, attachLedgerCookie } from '@/lib/pointsLedgerCookie';

function parseJwt(token: string): GoogleJwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (err) {
    console.error('Failed to parse JWT token:', err);
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { credential } = body;

    if (!credential) {
      return NextResponse.json(
        { success: false, message: 'ไม่พบ Credential โทเค็นจาก Google' },
        { status: 400 }
      );
    }

    // Parse Google JWT ID Token
    const payload = parseJwt(credential);

    if (!payload || !payload.email) {
      return NextResponse.json(
        { success: false, message: 'โทเค็นของ Google ไม่ถูกต้องหรือหมดอายุ' },
        { status: 400 }
      );
    }

    // Verify issuer is Google
    if (payload.iss && !payload.iss.includes('accounts.google.com')) {
      return NextResponse.json(
        { success: false, message: 'ผู้ให้บริการโทเค็นไม่ใช่ Google Account' },
        { status: 400 }
      );
    }

    const emailKey = payload.email.toLowerCase();

    // Hydrate existing user from Supabase Cloud PostgreSQL before checking first-time status
    let cloudUser = null;
    if (isCloudDbEnabled()) {
      cloudUser = await cloudGetUserByEmail(emailKey);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
      }
    }

    let hasSignedLedger = false;
    if (!cloudUser) {
      const hydrated = hydrateUserFromLedgerCookie(req, emailKey);
      if (hydrated.ledger && hydrated.user) {
        hasSignedLedger = true;
      }
    }

    const existingUsers = getAllUsers();
    const isFirstTimeUser = !cloudUser && !hasSignedLedger && !existingUsers[emailKey];

    // Upsert into persistent server store
    let userSession = upsertGoogleUser(payload);
    let welcomeBonusInfo: any = null;

    if (isFirstTimeUser) {
      const bonusRes = await grantWelcomeBonusServer(userSession.email, userSession.id);
      userSession = getUserByEmail(userSession.email) || userSession;
      welcomeBonusInfo = {
        points: bonusRes.pointsEarned,
        isNewMemberWelcome: true,
        message: 'ยินดีต้อนรับสมาชิกใหม่! คุณได้รับคะแนนต้อนรับ 500 แต้ม'
      };
    }

    // Persist Google user session & optional welcome bonus to Supabase Cloud PostgreSQL
    let cloudWriteOk = false;
    if (isCloudDbEnabled()) {
      const saved = await cloudUpsertUser(userSession);
      if (saved) cloudWriteOk = true;
      if (isFirstTimeUser && welcomeBonusInfo?.points > 0) {
        await cloudInsertPointTransaction({
          id: `tx_welcome_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: userSession.id,
          userEmail: emailKey,
          type: 'welcome_bonus',
          points: welcomeBonusInfo.points,
          title: 'ต้อนรับสมาชิกใหม่หอสมุดดิจิทัล',
          detail: 'ได้รับคะแนนต้อนรับสมาชิกใหม่ +500 แต้ม',
          sourceId: 'welcome_bonus',
          timestamp: new Date().toISOString(),
        });
      }
    }

    const response = NextResponse.json({
      success: true,
      message: 'เข้าสู่ระบบด้วย Google สำเร็จเรียบร้อย',
      user: userSession,
      welcomeBonus: welcomeBonusInfo,
      cloudDbConnected: Boolean(cloudUser || cloudWriteOk),
      hasSignedLedger: true,
    });

    attachLedgerCookie(req, response, userSession.email, { points: userSession.points });
    return response;
  } catch (error: any) {
    console.error('Google Auth Verify Error:', error);
    return NextResponse.json(
      { success: false, message: error.message || 'เกิดข้อผิดพลาดในการตรวจสอบบัญชี Google' },
      { status: 500 }
    );
  }
}
