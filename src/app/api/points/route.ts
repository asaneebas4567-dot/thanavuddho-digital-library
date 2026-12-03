import { NextRequest, NextResponse } from 'next/server';
import { 
  processEarnPoints, 
  getUserPointsHistory, 
  getUserDailyActivity, 
  updateUserDailyActivity,
  getUserMediaProgress,
  getAllPointsHistory,
  saveAllPointsHistory,
} from '@/lib/learningPointsServer';
import { getUserByEmail, hydrateUserIntoMemory } from '@/lib/serverUserStore';
import {
  isCloudDbEnabled,
  cloudGetUserByEmail,
  cloudUpsertUser,
  cloudGetUserPointsHistory,
  cloudInsertPointTransaction,
  cloudGetDailyActivity,
  cloudUpsertDailyActivity,
} from '@/lib/supabaseDb';
import { UserSession } from '@/types/auth';

function getTodayStr(): string {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().split('T')[0];
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const email = (searchParams.get('email') || '').trim().toLowerCase();
  const cloudEnabled = isCloudDbEnabled();

  if (!email || email.startsWith('guest_') || !email.includes('@')) {
    return NextResponse.json({
      success: true,
      cloudDbConnected: cloudEnabled,
      userExistsOnServer: false,
      user: null,
      today: {
        dailyLearningPoints: 0,
        dailyLearningCap: 100,
        remainingDailyQuota: 100,
        isDailyCapReached: false,
        pointsEarnedToday: 0,
        chaptersRead: [],
        articlesRead: [],
        videoSeconds: 0,
        audioSeconds: 0,
        quizzesCompleted: [],
      },
      recentHistory: [],
      completedQuizIds: [],
    });
  }

  let foundUser = getUserByEmail(email);

  // If Supabase Cloud DB is enabled, read authoritative member record & history from Cloud
  let cloudHistory = null;
  let cloudDaily = null;
  if (cloudEnabled) {
    const cloudUser = await cloudGetUserByEmail(email);
    if (cloudUser) {
      foundUser = hydrateUserIntoMemory(cloudUser);
    } else if (foundUser) {
      // Seed existing local user into Cloud once
      await cloudUpsertUser(foundUser);
    }
    cloudHistory = await cloudGetUserPointsHistory(email);
    cloudDaily = await cloudGetDailyActivity(email, getTodayStr());
  }

  const activeUser: UserSession = foundUser || {
    id: `usr_${Date.now()}`,
    memberCardId: `MB-${Math.floor(1000 + Math.random() * 9000)}`,
    email,
    name: email.split('@')[0],
    picture: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(email)}`,
    email_verified: false,
    points: 0,
    loans: [],
    boundType: 'email',
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString()
  };

  const daily = cloudDaily || getUserDailyActivity(email);
  const fullUserHistory = cloudHistory ?? getUserPointsHistory(email);
  const history = fullUserHistory.slice(0, 20);
  const completedQuizIds = Array.from(
    new Set(
      fullUserHistory
        .filter((h) => h.type === 'quiz_chapter' && h.sourceId)
        .map((h) => h.sourceId as string)
    )
  );
  const videoProgress = getUserMediaProgress(email, 'video');
  const audioProgress = getUserMediaProgress(email, 'audio');

  return NextResponse.json({
    success: true,
    cloudDbConnected: cloudEnabled,
    userExistsOnServer: Boolean(foundUser),
    user: {
      id: activeUser.id,
      name: activeUser.name,
      email: activeUser.email,
      points: activeUser.points,
      picture: activeUser.picture
    },
    today: {
      ...daily,
      dailyLearningCap: 100,
      remainingDailyQuota: Math.max(0, 100 - (daily.dailyLearningPoints || 0)),
      isDailyCapReached: (daily.dailyLearningPoints || 0) >= 100
    },
    recentHistory: history,
    completedQuizIds,
    videoProgress,
    audioProgress
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { 
      email, 
      type, 
      sourceId, 
      chapterIndex, 
      chapterTitle, 
      chapterPageCount, 
      durationSeconds,
      customPoints,
      customTitle,
      customDetail,
      clientKnownPoints
    } = body;

    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || cleanEmail.startsWith('guest_') || !cleanEmail.includes('@')) {
      return NextResponse.json(
        { success: false, requiresLogin: true, pointsEarned: 0, message: 'กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อนสะสมแต้ม' },
        { status: 401 }
      );
    }

    if (!type) {
      return NextResponse.json({ success: false, message: 'ข้อมูลไม่ครบถ้วน' }, { status: 400 });
    }

    const cloudEnabled = isCloudDbEnabled();

    // Hydrate latest Cloud user, history & daily activity before processing so multi-lambda Vercel never loses points or resets daily stats
    if (cloudEnabled) {
      const cloudUser = await cloudGetUserByEmail(cleanEmail);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
      }
      const cloudHist = await cloudGetUserPointsHistory(cleanEmail);
      if (cloudHist && cloudHist.length > 0) {
        const localHist = getAllPointsHistory();
        const existingIds = new Set(localHist.map((h) => h.id));
        const merged = [...cloudHist.filter((h) => !existingIds.has(h.id)), ...localHist];
        saveAllPointsHistory(merged);
      }
      const cloudDaily = await cloudGetDailyActivity(cleanEmail, getTodayStr());
      if (cloudDaily) {
        updateUserDailyActivity(cleanEmail, cloudDaily);
      }
    }

    const prevTopTxId = getUserPointsHistory(cleanEmail)[0]?.id;

    const result = processEarnPoints({
      userEmail: cleanEmail,
      type,
      sourceId,
      chapterIndex,
      chapterTitle,
      chapterPageCount,
      durationSeconds,
      customPoints,
      customTitle,
      customDetail,
      clientKnownPoints
    });

    // Persist updated balance, transaction, and daily activity straight to Supabase Cloud DB
    if (cloudEnabled && result.success) {
      const updatedUser = getUserByEmail(cleanEmail);
      if (updatedUser) {
        await cloudUpsertUser(updatedUser);
      }
      const latestTx = getUserPointsHistory(cleanEmail)[0];
      if (latestTx && latestTx.id !== prevTopTxId) {
        await cloudInsertPointTransaction(latestTx);
      }
      const updatedDaily = getUserDailyActivity(cleanEmail);
      await cloudUpsertDailyActivity(updatedDaily);
    }

    return NextResponse.json({
      ...result,
      cloudDbConnected: cloudEnabled,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
