import { NextRequest, NextResponse } from 'next/server';
import { redeemReward, getUserPointsHistory } from '@/lib/learningPointsServer';
import { getUserByEmail, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import {
  isCloudDbEnabled,
  cloudGetUserByEmail,
  cloudUpsertUser,
  cloudInsertRedemption,
  cloudInsertPointTransaction,
} from '@/lib/supabaseDb';
import {
  hydrateUserFromLedgerCookie,
  attachLedgerCookie,
} from '@/lib/pointsLedgerCookie';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { 
      email, 
      rewardId, 
      recipientName, 
      recipientPhone, 
      shippingAddress, 
      note 
    } = body;

    if (!email || !rewardId || !recipientName || !recipientPhone || !shippingAddress) {
      return NextResponse.json({ 
        success: false, 
        message: 'กรุณากรอกข้อมูลชื่อผู้รับ เบอร์โทรศัพท์ และที่อยู่จัดส่งให้ครบถ้วน' 
      }, { status: 400 });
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

    const result = redeemReward({
      userEmail: cleanEmail,
      rewardId,
      recipientName,
      recipientPhone,
      shippingAddress,
      note
    });

    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }

    let cloudWriteOk = false;
    if (cloudEnabled) {
      const updatedUser = getUserByEmail(cleanEmail);
      if (updatedUser) {
        const saved = await cloudUpsertUser(updatedUser);
        if (saved) cloudWriteOk = true;
      }
      if (result.redemption) {
        await cloudInsertRedemption(result.redemption);
      }
      const latestTx = getUserPointsHistory(cleanEmail)[0];
      if (latestTx && latestTx.type === 'redeem_reward') {
        await cloudInsertPointTransaction(latestTx);
      }
    }

    const response = NextResponse.json({
      ...result,
      cloudDbConnected: cloudVerified || cloudWriteOk,
      hasSignedLedger: true,
    });

    if (typeof result.remainingPoints === 'number') {
      attachLedgerCookie(req, response, cleanEmail, {
        points: Math.max(0, result.remainingPoints),
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

