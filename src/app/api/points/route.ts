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
import {
  hydrateUserFromLedgerCookie,
  attachLedgerCookie,
} from '@/lib/pointsLedgerCookie';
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
      cloudDbConnected: false,
      hasSignedLedger: false,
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
  let cloudVerified = false;
  let cloudHistory = null;
  let cloudDaily = null;

  // 1. If Supabase Cloud DB is enabled, read authoritative member record & verify actual DB success
  if (cloudEnabled) {
    const cloudUser = await cloudGetUserByEmail(email);
    if (cloudUser) {
      foundUser = hydrateUserIntoMemory(cloudUser);
      cloudVerified = true;
    } else if (foundUser) {
      const seeded = await cloudUpsertUser(foundUser);
      if (seeded) {
        foundUser = hydrateUserIntoMemory(seeded);
        cloudVerified = true;
      }
    }
    if (cloudVerified) {
      cloudHistory = await cloudGetUserPointsHistory(email);
      cloudDaily = await cloudGetDailyActivity(email, getTodayStr());
    }
  }

  // 2. If Supabase Cloud DB is NOT active/verified, hydrate from HMAC-signed server cookie ledger
  let ledgerSnapshot = null;
  if (!cloudVerified) {
    const hydrated = hydrateUserFromLedgerCookie(req, email);
    if (hydrated.ledger && hydrated.user) {
      foundUser = hydrated.user;
      ledgerSnapshot = hydrated.ledger;
    }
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

  const todayStr = getTodayStr();
  const baseDaily = cloudDaily || getUserDailyActivity(email);
  const daily = ledgerSnapshot && ledgerSnapshot.todayDate === todayStr
    ? {
        ...baseDaily,
        pointsEarnedToday: Math.max(baseDaily.pointsEarnedToday || 0, ledgerSnapshot.todayPoints || 0),
        dailyLearningPoints: Math.max(baseDaily.dailyLearningPoints || 0, ledgerSnapshot.dailyLearningPoints || 0),
      }
    : baseDaily;

  const fullUserHistory = cloudHistory ?? getUserPointsHistory(email);
  const history = fullUserHistory.slice(0, 20);
  const completedQuizIds = Array.from(
    new Set([
      ...fullUserHistory
        .filter((h) => h.type === 'quiz_chapter' && h.sourceId)
        .map((h) => h.sourceId as string),
      ...(ledgerSnapshot?.completedQuizzes || []),
    ])
  );
  const videoProgress = getUserMediaProgress(email, 'video');
  const audioProgress = getUserMediaProgress(email, 'audio');

  return NextResponse.json({
    success: true,
    cloudDbConnected: cloudVerified,
    hasSignedLedger: Boolean(ledgerSnapshot),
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
    const todayStr = getTodayStr();
    let cloudVerified = false;

    // 1. Hydrate latest Cloud user, history & daily activity if Supabase is active
    if (cloudEnabled) {
      const cloudUser = await cloudGetUserByEmail(cleanEmail);
      if (cloudUser) {
        hydrateUserIntoMemory(cloudUser);
        cloudVerified = true;
      }
      const cloudHist = await cloudGetUserPointsHistory(cleanEmail);
      if (cloudHist && cloudHist.length > 0) {
        const localHist = getAllPointsHistory();
        const existingIds = new Set(localHist.map((h) => h.id));
        const merged = [...cloudHist.filter((h) => !existingIds.has(h.id)), ...localHist];
        saveAllPointsHistory(merged);
      }
      const cloudDaily = await cloudGetDailyActivity(cleanEmail, todayStr);
      if (cloudDaily) {
        updateUserDailyActivity(cleanEmail, cloudDaily);
      }
    }

    // 2. If Supabase wasn't verified, hydrate exact balance & today stats from HMAC-signed cookie ledger
    let ledgerSnapshot = null;
    if (!cloudVerified) {
      const hydrated = hydrateUserFromLedgerCookie(req, cleanEmail);
      ledgerSnapshot = hydrated.ledger;

      if (ledgerSnapshot) {
        if (ledgerSnapshot.todayDate === todayStr) {
          const curDaily = getUserDailyActivity(cleanEmail);
          updateUserDailyActivity(cleanEmail, {
            pointsEarnedToday: Math.max(curDaily.pointsEarnedToday || 0, ledgerSnapshot.todayPoints || 0),
            dailyLearningPoints: Math.max(curDaily.dailyLearningPoints || 0, ledgerSnapshot.dailyLearningPoints || 0),
          });
        }
        // Prevent duplicate one-shot chapter quiz credit across cold lambdas via signed cookie
        if (
          type === 'quiz_chapter' &&
          sourceId &&
          Array.isArray(ledgerSnapshot.completedQuizzes) &&
          ledgerSnapshot.completedQuizzes.includes(sourceId)
        ) {
          const dupRes = NextResponse.json({
            success: true,
            pointsEarned: 0,
            currentBalance: ledgerSnapshot.points,
            alreadyEarned: true,
            cloudDbConnected: false,
            hasSignedLedger: true,
            message: 'ท่านเคยบันทึกผลเควสต์นี้ไปแล้ว (ทำได้ 1 ครั้งต่อบัญชี)',
          });
          return dupRes;
        }
      } else if (typeof clientKnownPoints === 'number' && clientKnownPoints > 0) {
        // First-time bridge when user has verified local balance before signed cookie existed
        const existingMem = getUserByEmail(cleanEmail);
        if (existingMem && clientKnownPoints > existingMem.points) {
          hydrateUserIntoMemory({
            ...existingMem,
            points: Math.round(clientKnownPoints),
          });
        }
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

    const updatedUser = getUserByEmail(cleanEmail);
    const updatedDaily = getUserDailyActivity(cleanEmail);
    let cloudWriteOk = false;

    // 3. Persist updated balance, transaction, and daily activity straight to Supabase Cloud DB
    if (cloudEnabled && result.success) {
      if (updatedUser) {
        const saved = await cloudUpsertUser(updatedUser);
        if (saved) cloudWriteOk = true;
      }
      const latestTx = getUserPointsHistory(cleanEmail)[0];
      if (latestTx && latestTx.id !== prevTopTxId) {
        await cloudInsertPointTransaction(latestTx);
      }
      await cloudUpsertDailyActivity(updatedDaily);
    }

    const finalBalance = updatedUser ? updatedUser.points : result.currentBalance;
    const response = NextResponse.json({
      ...result,
      currentBalance: finalBalance,
      todayPoints: updatedDaily.pointsEarnedToday || 0,
      dailyLearningPoints: updatedDaily.dailyLearningPoints || 0,
      cloudDbConnected: cloudVerified || cloudWriteOk,
      hasSignedLedger: true,
    });

    // 4. ALWAYS attach updated HMAC-signed cookie ledger so cold Vercel lambdas never lose points!
    if (result.success) {
      attachLedgerCookie(req, response, cleanEmail, {
        points: finalBalance,
        todayDate: todayStr,
        todayPoints: updatedDaily.pointsEarnedToday || 0,
        dailyLearningPoints: updatedDaily.dailyLearningPoints || 0,
        completedQuizzes: type === 'quiz_chapter' && sourceId ? [sourceId] : [],
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
