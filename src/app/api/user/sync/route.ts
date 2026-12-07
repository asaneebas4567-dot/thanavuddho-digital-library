import { NextRequest, NextResponse } from 'next/server';
import { getUserByEmail, updateUserLoansAndPoints, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import { isCloudDbEnabled, cloudGetUserByEmail, cloudUpsertUser } from '@/lib/supabaseDb';
import { hydrateUserFromLedgerCookie, attachLedgerCookie } from '@/lib/pointsLedgerCookie';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const email = (searchParams.get('email') || '').trim().toLowerCase();

  if (!email) {
    return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมล' }, { status: 400 });
  }

  const cloudEnabled = isCloudDbEnabled();
  let user = getUserByEmail(email);
  let cloudVerified = false;

  if (cloudEnabled) {
    const cloudUser = await cloudGetUserByEmail(email);
    if (cloudUser) {
      user = hydrateUserIntoMemory(cloudUser);
      cloudVerified = true;
    } else if (user) {
      const seeded = await cloudUpsertUser(user);
      if (seeded) {
        user = hydrateUserIntoMemory(seeded);
        cloudVerified = true;
      }
    }
  }

  let hasSignedLedger = false;
  if (!cloudVerified) {
    const hydrated = hydrateUserFromLedgerCookie(req, email);
    if (hydrated.ledger && hydrated.user) {
      user = hydrated.user;
      hasSignedLedger = true;
    }
  }

  if (!user) {
    return NextResponse.json(
      { success: false, cloudDbConnected: cloudVerified, hasSignedLedger, message: 'ไม่พบข้อมูลผู้ใช้' },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, cloudDbConnected: cloudVerified, hasSignedLedger, user });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, loans, pointsDelta } = body;

    if (!email) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมล' }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cloudEnabled = isCloudDbEnabled();
    let cloudVerified = false;

    if (cloudEnabled) {
      const cloudUser = await cloudGetUserByEmail(cleanEmail);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
        cloudVerified = true;
      }
    }

    if (!cloudVerified) {
      hydrateUserFromLedgerCookie(req, cleanEmail);
    }

    const updated = updateUserLoansAndPoints(cleanEmail, Array.isArray(loans) ? loans : undefined, pointsDelta);
    if (!updated) {
      return NextResponse.json({ success: false, message: 'ไม่พบผู้ใช้ในระบบ' }, { status: 404 });
    }

    let cloudWriteOk = false;
    if (cloudEnabled) {
      const saved = await cloudUpsertUser(updated);
      if (saved) cloudWriteOk = true;
    }

    const response = NextResponse.json({
      success: true,
      cloudDbConnected: cloudVerified || cloudWriteOk,
      hasSignedLedger: true,
      user: updated,
    });

    attachLedgerCookie(req, response, cleanEmail, { points: updated.points });
    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
