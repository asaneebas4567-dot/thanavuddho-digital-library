import { NextRequest, NextResponse } from 'next/server';
import { authenticateMember, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import { isCloudDbEnabled, cloudFindUserByIdentifier, cloudUpsertUser } from '@/lib/supabaseDb';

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
    if (isCloudDbEnabled()) {
      const cloudUser = await cloudFindUserByIdentifier(identifier.trim());
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
      }
    }

    const result = authenticateMember(identifier.trim(), password);

    if (!result.success || !result.user) {
      return NextResponse.json({ success: false, message: result.message }, { status: 401 });
    }

    // Persist lastLoginAt & ensure bundled accounts are synced to Supabase
    if (isCloudDbEnabled()) {
      await cloudUpsertUser(result.user);
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      user: result.user,
      cloudDbConnected: isCloudDbEnabled(),
    });

  } catch (error: any) {
    console.error('Login API Error:', error);
    return NextResponse.json(
      { success: false, message: 'เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}
