import { NextRequest, NextResponse } from 'next/server';
import { claimSurveyRewardForUser, checkUserSurveyRewardStatus } from '@/lib/serverSurveyStore';
import { getUserByEmail, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import {
  isCloudDbEnabled,
  cloudGetUserByEmail,
  cloudHasPointHistorySource,
  cloudUpsertUser,
  cloudInsertPointTransaction,
} from '@/lib/supabaseDb';
import { hydrateUserFromLedgerCookie, attachLedgerCookie } from '@/lib/pointsLedgerCookie';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get('email');

    if (!email) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมล' }, { status: 400 });
    }

    if (isCloudDbEnabled()) {
      const cloudUser = await cloudGetUserByEmail(email);
      if (cloudUser) hydrateUserIntoMemory(cloudUser);
      const claimedInCloud = await cloudHasPointHistorySource(email, 'website_survey', 'google_form_dialog');
      const status = checkUserSurveyRewardStatus(email);
      return NextResponse.json({
        success: true,
        ...status,
        claimed: claimedInCloud || status.claimed,
        points: cloudUser ? cloudUser.points : status.points,
        cloudDbConnected: true,
      });
    }

    const status = checkUserSurveyRewardStatus(email);
    return NextResponse.json({
      success: true,
      ...status,
      cloudDbConnected: false,
    });
  } catch (err: any) {
    console.error('Error checking survey reward status:', err);
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุอีเมลผู้ใช้งาน' }, { status: 400 });
    }

    let cloudVerified = false;
    if (isCloudDbEnabled()) {
      const cloudUser = await cloudGetUserByEmail(email);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
        cloudVerified = true;
      }
      const alreadyClaimedCloud = await cloudHasPointHistorySource(email, 'website_survey', 'google_form_dialog');
      if (alreadyClaimedCloud) {
        return NextResponse.json(
          {
            success: false,
            alreadyAwarded: true,
            message: 'สมาชิกท่านนี้ได้รับคะแนน 200 แต้มจากแบบประเมินนี้แล้ว (จำกัด 1 สิทธิ์/คน)',
            pointsAwarded: 0,
            currentBalance: cloudUser?.points ?? 0,
          },
          { status: 409 }
        );
      }
    }

    if (!cloudVerified) {
      hydrateUserFromLedgerCookie(req, email);
    }

    const result = claimSurveyRewardForUser(email);

    let cloudWriteOk = false;
    if (result.success && isCloudDbEnabled()) {
      const updatedUser = getUserByEmail(email);
      if (updatedUser) {
        const saved = await cloudUpsertUser(updatedUser);
        if (saved) cloudWriteOk = true;
        await cloudInsertPointTransaction({
          id: result.transactionId || `tx_survey_${Date.now()}`,
          userId: updatedUser.id,
          userEmail: updatedUser.email.toLowerCase(),
          type: 'website_survey',
          points: result.pointsAwarded || 200,
          title: 'ทำแบบประเมินคุณภาพเว็บไซต์ Thanavuddho Library',
          detail: 'ประเมินคุณภาพเว็บไซต์และหนังสือดิจิทัล (Google Forms) (+200 P)',
          sourceId: 'google_form_dialog',
          timestamp: new Date().toISOString(),
        });
      }
    }

    const response = NextResponse.json(
      { ...result, cloudDbConnected: cloudVerified || cloudWriteOk, hasSignedLedger: true },
      { status: result.success ? 200 : (result.alreadyAwarded ? 409 : 400) }
    );

    if (result.success && typeof result.currentBalance === 'number') {
      attachLedgerCookie(req, response, email, { points: result.currentBalance });
    }

    return response;
  } catch (err: any) {
    console.error('Error claiming survey reward:', err);
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

