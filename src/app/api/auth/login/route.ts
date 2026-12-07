import { NextRequest, NextResponse } from 'next/server';
import { authenticateMember, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import { isCloudDbEnabled, cloudFindUserByIdentifier, cloudUpsertUser } from '@/lib/supabaseDb';
import { hydrateUserFromLedgerCookie, attachLedgerCookie } from '@/lib/pointsLedgerCookie';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { identifier, password } = body;

    if (!identifier || !identifier.trim()) {
      return NextResponse.json({ success: false, message: 'กรุณากรอกอีเมลหรือเบอร์โทรศัพท์' }, { status: 400 });
    }

    if (!password) {
      return NextResponse.json({ success: false, message: 'กรุณากรอกรหัสผ่าน' }, { status: 400 });
    }

    // Hydrate from Supabase Cloud PostgreSQL if configured
    let cloudVerified = false;
    if (isCloudDbEnabled()) {
      const cloudUser = await cloudFindUserByIdentifier(identifier.trim());
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
        cloudVerified = true;
      }
    }

    const result = authenticateMember(identifier.trim(), password);

    if (!result.success || !result.user) {
      return NextResponse.json({ success: false, message: result.message }, { status: 401 });
    }

    let finalUser = result.user;
    let hasSignedLedger = false;

    // If Supabase is NOT verified, restore member's verified balance from HMAC-signed cookie ledger
    if (!cloudVerified) {
      const hydrated = hydrateUserFromLedgerCookie(req, finalUser.email);
      if (hydrated.ledger && hydrated.user) {
        finalUser = { ...finalUser, points: hydrated.user.points };
        hasSignedLedger = true;
      }
    }

    // Persist lastLoginAt & ensure bundled accounts are synced to Supabase
    let cloudWriteOk = false;
    if (isCloudDbEnabled()) {
      const saved = await cloudUpsertUser(finalUser);
      if (saved) cloudWriteOk = true;
    }

    const response = NextResponse.json({
      success: true,
      message: result.message,
      user: finalUser,
      cloudDbConnected: cloudVerified || cloudWriteOk,
      hasSignedLedger,
    });

    if (cloudVerified || cloudWriteOk || hasSignedLedger) {
      attachLedgerCookie(req, response, finalUser.email, { points: finalUser.points });
    }
    return response;

  } catch (error: any) {
    console.error('Login API Error:', error);
    return NextResponse.json(
      { success: false, message: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}
