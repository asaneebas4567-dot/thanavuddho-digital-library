import { NextRequest, NextResponse } from 'next/server';
import { 
  processEarnPoints, 
  getUserPointsHistory, 
  getUserDailyActivity, 
  getUserMediaProgress,
  EarnEventParams 
} from '@/lib/learningPointsServer';
import { getUserByEmail } from '@/lib/serverUserStore';
import { UserSession } from '@/types/auth';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const email = (searchParams.get('email') || '').trim().toLowerCase();

  if (!email || email.startsWith('guest_') || !email.includes('@')) {
    return NextResponse.json({
      success: true,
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
    });
  }

  const foundUser = getUserByEmail(email);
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

  const daily = getUserDailyActivity(email);
  const fullUserHistory = getUserPointsHistory(email);
  const history = fullUserHistory.slice(0, 20); // Top 20 recent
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

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}
