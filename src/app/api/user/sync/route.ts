import { NextRequest, NextResponse } from 'next/server';
import { getUserByEmail, updateUserLoansAndPoints, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import { isCloudDbEnabled, cloudGetUserByEmail, cloudUpsertUser } from '@/lib/supabaseDb';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const email = (searchParams.get('email') || '').trim().toLowerCase();

  if (!email) {
    return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมล' }, { status: 400 });
  }

  const cloudEnabled = isCloudDbEnabled();
  let user = getUserByEmail(email);

  if (cloudEnabled) {
    const cloudUser = await cloudGetUserByEmail(email);
    if (cloudUser) {
      user = hydrateUserIntoMemory(cloudUser);
    } else if (user) {
      await cloudUpsertUser(user);
    }
  }

  if (!user) {
    return NextResponse.json({ success: false, cloudDbConnected: cloudEnabled, message: 'ไม่พบข้อมูลผู้ใช้' }, { status: 404 });
  }

  return NextResponse.json({ success: true, cloudDbConnected: cloudEnabled, user });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, loans, pointsDelta } = body;

    if (!email) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมล' }, { status: 400 });
    }

    const cloudEnabled = isCloudDbEnabled();
    if (cloudEnabled) {
      const cloudUser = await cloudGetUserByEmail(email);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
      }
    }

    const updated = updateUserLoansAndPoints(email, Array.isArray(loans) ? loans : undefined, pointsDelta);
    if (!updated) {
      return NextResponse.json({ success: false, message: 'ไม่พบผู้ใช้ในระบบ' }, { status: 404 });
    }

    if (cloudEnabled) {
      await cloudUpsertUser(updated);
    }

    return NextResponse.json({ success: true, cloudDbConnected: cloudEnabled, user: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
