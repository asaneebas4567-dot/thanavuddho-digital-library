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

    const cloudEnabled = isCloudDbEnabled();
    if (cloudEnabled) {
      const cloudUser = await cloudGetUserByEmail(email);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
      }
    }

    const result = redeemReward({
      userEmail: email,
      rewardId,
      recipientName,
      recipientPhone,
      shippingAddress,
      note
    });

    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }

    if (cloudEnabled) {
      const updatedUser = getUserByEmail(email);
      if (updatedUser) {
        await cloudUpsertUser(updatedUser);
      }
      if (result.redemption) {
        await cloudInsertRedemption(result.redemption);
      }
      const latestTx = getUserPointsHistory(email)[0];
      if (latestTx && latestTx.type === 'redeem_reward') {
        await cloudInsertPointTransaction(latestTx);
      }
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

