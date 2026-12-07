import { NextRequest, NextResponse } from 'next/server';
import { registerMemberAccount, getUserByEmail } from '@/lib/serverUserStore';
import { grantWelcomeBonusServer } from '@/lib/learningPointsServer';
import {
  isCloudDbEnabled,
  cloudGetUserByEmail,
  cloudUpsertUser,
  cloudInsertPointTransaction,
} from '@/lib/supabaseDb';
import { attachLedgerCookie } from '@/lib/pointsLedgerCookie';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, email, phone, ageRange, password } = body;

    if (!email || !email.includes('@')) {
      return NextResponse.json({ success: false, message: 'กรุณากรอกอีเมลที่ถูกต้อง' }, { status: 400 });
    }

    if (!password || password.length < 6) {
      return NextResponse.json({ success: false, message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' }, { status: 400 });
    }

    // Prevent duplicate registrations across serverless instances when Supabase Cloud DB is enabled
    if (isCloudDbEnabled()) {
      const existingCloud = await cloudGetUserByEmail(email);
      if (existingCloud) {
        return NextResponse.json(
          { success: false, message: 'อีเมลนี้ถูกลงทะเบียนในระบบแล้ว กรุณาเข้าสู่ระบบแทน' },
          { status: 400 }
        );
      }
    }

    const result = registerMemberAccount({
      name: name || '',
      email,
      phone: phone || '',
      ageRange: ageRange || '18-25 ปี',
      password,
    });

    if (!result.success || !result.user) {
      return NextResponse.json({ success: false, message: result.message }, { status: 400 });
    }

    // Award Welcome Bonus of 500 Points (Atomic, Idempotent, Supabase + Points History synced)
    const bonusResult = await grantWelcomeBonusServer(result.user.email, result.user.id);
    const updatedUser = getUserByEmail(result.user.email) || {
      ...result.user,
      points: bonusResult.currentBalance
    };

    // Persist newly registered member + welcome bonus transaction to Supabase Cloud PostgreSQL
    let cloudWriteOk = false;
    if (isCloudDbEnabled()) {
      const saved = await cloudUpsertUser(updatedUser);
      if (saved) cloudWriteOk = true;
      if (bonusResult.pointsEarned > 0) {
        await cloudInsertPointTransaction({
          id: `tx_welcome_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: updatedUser.id,
          userEmail: updatedUser.email.toLowerCase(),
          type: 'welcome_bonus',
          points: bonusResult.pointsEarned,
          title: 'ต้อนรับสมาชิกใหม่หอสมุดดิจิทัล',
          detail: 'ได้รับคะแนนต้อนรับสมาชิกใหม่ +500 แต้ม',
          sourceId: 'welcome_bonus',
          timestamp: new Date().toISOString(),
        });
      }
    }

    const response = NextResponse.json({
      success: true,
      message: result.message,
      user: updatedUser,
      cloudDbConnected: cloudWriteOk,
      hasSignedLedger: true,
      welcomeBonus: {
        points: bonusResult.pointsEarned,
        isNewMemberWelcome: true,
        message: 'ยินดีต้อนรับสมาชิกใหม่! คุณได้รับคะแนนต้อนรับ 500 แต้ม'
      }
    });

    attachLedgerCookie(req, response, updatedUser.email, { points: updatedUser.points });
    return response;

  } catch (error: any) {
    console.error('Registration API Error:', error);
    return NextResponse.json(
      { success: false, message: 'เกิดข้อผิดพลาดในการลงทะเบียน กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}
