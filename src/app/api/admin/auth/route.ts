import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  createAdminSessionToken,
  isRequestAdmin,
  validateAdminPasscode,
} from '@/lib/adminAuth';
import { isUserAdmin } from '@/lib/serverUserStore';

export async function GET(req: NextRequest) {
  const authenticated = isRequestAdmin(req);
  return NextResponse.json({
    success: true,
    authenticated,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { passcode, email } = body || {};

    let authorizedSubject: string | null = null;

    if (typeof passcode === 'string' && validateAdminPasscode(passcode)) {
      authorizedSubject = 'admin_passcode';
    } else if (typeof email === 'string' && isUserAdmin(email)) {
      authorizedSubject = email.trim().toLowerCase();
    }

    if (!authorizedSubject) {
      return NextResponse.json(
        {
          success: false,
          authenticated: false,
          message: 'รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',
        },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken(authorizedSubject);
    const response = NextResponse.json({
      success: true,
      authenticated: true,
      message: 'ยืนยันตัวตนผู้ดูแลระบบสำเร็จ',
    });

    response.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: 'คำขอไม่ถูกต้อง' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({
    success: true,
    authenticated: false,
    message: 'ล็อกเซสชันผู้ดูแลระบบเรียบร้อยแล้ว',
  });

  response.cookies.set(ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });

  return response;
}
