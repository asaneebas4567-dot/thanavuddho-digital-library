'use client';

import { useState, useEffect, useCallback } from 'react';

export interface UserLearningState {
  isLoggedIn: boolean;
  userEmail: string;
  userName: string;
  userPicture: string;
  availablePoints: number;
  todayPoints: number;
  dailyLearningPoints: number; // 0..100 (daily casual learning cap)
  dailyLearningCap: number; // 100
  remainingDailyQuota: number; // 100 - dailyLearningPoints
  isDailyCapReached: boolean;
  chaptersReadToday: number;
  articlesReadToday: number;
  videoMinutesToday: number;
  audioMinutesToday: number;
  quizzesCompletedToday: number;
  recentTransactions: Array<{
    id: string;
    type: string;
    points: number;
    title: string;
    timestamp: string;
  }>;
}

export function useLearningPoints() {
  const [learningState, setLearningState] = useState<UserLearningState>({
    isLoggedIn: false,
    userEmail: '',
    userName: 'ผู้ศึกษาธรรม',
    userPicture: '',
    availablePoints: 0,
    todayPoints: 0,
    dailyLearningPoints: 0,
    dailyLearningCap: 100,
    remainingDailyQuota: 100,
    isDailyCapReached: false,
    chaptersReadToday: 0,
    articlesReadToday: 0,
    videoMinutesToday: 0,
    audioMinutesToday: 0,
    quizzesCompletedToday: 0,
    recentTransactions: []
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Load user & points strictly for logged-in members (guests always have 0 points)
  const refreshPoints = useCallback(async () => {
    if (typeof window === 'undefined') return;

    try {
      let email = '';
      let name = 'ผู้ศึกษาธรรม';
      let picture = '';
      let savedAuthPoints = 0;

      const savedUserStr = localStorage.getItem('thanavuddho_auth_user') || localStorage.getItem('dhamma_auth_user');
      if (savedUserStr) {
        try {
          const parsed = JSON.parse(savedUserStr);
          email = (parsed.email || '').trim().toLowerCase();
          name = parsed.name || 'ผู้ศึกษาธรรม';
          picture = parsed.picture || '';
          savedAuthPoints = Math.max(0, Number(parsed.points) || 0);
        } catch {}
      }

      // STRICT AUTH RULE: If not logged in (or guest email), reset balance to 0
      if (!email || email.startsWith('guest_') || !email.includes('@')) {
        setLearningState({
          isLoggedIn: false,
          userEmail: '',
          userName: 'ผู้ศึกษาธรรม',
          userPicture: '',
          availablePoints: 0,
          todayPoints: 0,
          dailyLearningPoints: 0,
          dailyLearningCap: 100,
          remainingDailyQuota: 100,
          isDailyCapReached: false,
          chaptersReadToday: 0,
          articlesReadToday: 0,
          videoMinutesToday: 0,
          audioMinutesToday: 0,
          quizzesCompletedToday: 0,
          recentTransactions: []
        });
        return;
      }

      // 2. Fetch authoritative balance from server API
      const res = await fetch(`/api/points?email=${encodeURIComponent(email)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const videoMins = Math.floor((data.today?.videoSeconds || 0) / 60);
          const audioMins = Math.floor((data.today?.audioSeconds || 0) / 60);

          const dailyLearning = data.today?.dailyLearningPoints ?? 0;
          const dailyCap = data.today?.dailyLearningCap ?? 100;
          const remainingQuota = Math.max(0, dailyCap - dailyLearning);
          const isCapReached = dailyLearning >= dailyCap;

          const serverPoints = Math.max(0, Number(data.user?.points) || 0);
          const isServerAuthoritative = Boolean(data.userExistsOnServer);
          const isCloudConnected = Boolean(data.cloudDbConnected);

          // When Supabase Cloud DB is connected, server is 100% authoritative across all devices & lambdas.
          // When running without Cloud DB on stateless serverless (e.g. Vercel /tmp fallback),
          // prevent a cold lambda returning stale seed JSON (e.g. 70 P) from wiping newly earned points.
          // (Note: Reward redemptions on /rewards immediately update savedAuthPoints downward, so deductions still stick.)
          const effectivePoints = isCloudConnected
            ? (isServerAuthoritative ? serverPoints : savedAuthPoints)
            : (isServerAuthoritative ? Math.max(serverPoints, savedAuthPoints) : savedAuthPoints);

          setLearningState({
            isLoggedIn: true,
            userEmail: email,
            userName: data.user?.name || name,
            userPicture: data.user?.picture || picture,
            availablePoints: effectivePoints,
            todayPoints: data.today?.pointsEarnedToday || 0,
            dailyLearningPoints: dailyLearning,
            dailyLearningCap: dailyCap,
            remainingDailyQuota: remainingQuota,
            isDailyCapReached: isCapReached,
            chaptersReadToday: data.today?.chaptersRead?.length || 0,
            articlesReadToday: data.today?.articlesRead?.length || 0,
            videoMinutesToday: videoMins,
            audioMinutesToday: audioMins,
            quizzesCompletedToday: data.today?.quizzesCompleted?.length || 0,
            recentTransactions: data.recentHistory || []
          });

          // Strictly align localStorage caches with the resolved member balance
          localStorage.setItem('dhamma_reward_points', effectivePoints.toString());
          if (savedUserStr && (isCloudConnected || effectivePoints !== savedAuthPoints)) {
            try {
              const parsedAuth = JSON.parse(savedUserStr);
              if (parsedAuth.points !== effectivePoints) {
                parsedAuth.points = effectivePoints;
                localStorage.setItem('thanavuddho_auth_user', JSON.stringify(parsedAuth));
                window.dispatchEvent(new CustomEvent('thanavuddho_points_synced', { detail: { points: effectivePoints } }));
              }
            } catch {}
          }
        }
      } else {
        setLearningState(prev => ({
          ...prev,
          isLoggedIn: true,
          userEmail: email,
          availablePoints: savedAuthPoints
        }));
      }
    } catch (err) {
      console.error('Failed to fetch learning points:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPoints();

    const handlePointsUpdated = () => {
      refreshPoints();
    };

    const handlePointsSynced = (event: Event) => {
      const custom = event as CustomEvent<{ points?: number }>;
      if (typeof custom.detail?.points === 'number') {
        const nextPoints = Math.max(0, custom.detail.points);
        setLearningState(prev => ({
          ...prev,
          availablePoints: nextPoints,
        }));
      }
    };

    window.addEventListener('dhamma_points_updated', handlePointsUpdated);
    window.addEventListener('thanavuddho_points_synced', handlePointsSynced);
    window.addEventListener('storage', handlePointsUpdated);

    return () => {
      window.removeEventListener('dhamma_points_updated', handlePointsUpdated);
      window.removeEventListener('thanavuddho_points_synced', handlePointsSynced);
      window.removeEventListener('storage', handlePointsUpdated);
    };
  }, [refreshPoints]);

  // Earn points action — STRICTLY for authenticated logged-in members only!
  const recordEarn = useCallback(async (params: {
    type: 
      | 'read_chapter' 
      | 'read_book_finish' 
      | 'read_article' 
      | 'watch_video' 
      | 'listen_podcast' 
      | 'quiz_chapter' 
      | 'quiz_book_finish'
      | 'daily_login'
      | 'reading_time_milestone';
    sourceId?: string;
    chapterIndex?: number;
    chapterTitle?: string;
    chapterPageCount?: number;
    durationSeconds?: number;
    customPoints?: number;
    customTitle?: string;
    customDetail?: string;
  }) => {
    if (typeof window === 'undefined') return null;

    let email = '';
    let knownBalance = learningState.availablePoints || 0;
    const savedUserStr = localStorage.getItem('thanavuddho_auth_user') || localStorage.getItem('dhamma_auth_user');
    if (savedUserStr) {
      try {
        const parsed = JSON.parse(savedUserStr);
        email = (parsed.email || '').trim().toLowerCase();
        if (typeof parsed.points === 'number') {
          knownBalance = Math.max(0, parsed.points);
        }
      } catch {}
    }

    // STRICT AUTH RULE: Do NOT award points to unauthenticated guests
    if (!email || email.startsWith('guest_') || !email.includes('@')) {
      return {
        success: false,
        requiresLogin: true,
        pointsEarned: 0,
        currentBalance: 0,
        message: 'กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อนเพื่อรับแต้มสะสม'
      };
    }

    try {
      const res = await fetch('/api/points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          clientKnownPoints: knownBalance,
          ...params
        })
      });

      if (res.ok) {
        const result = await res.json();
        if (result.success && result.pointsEarned > 0) {
          // Exact real addition: previous verified balance + newly earned points
          const expectedSum = knownBalance + result.pointsEarned;
          const nextBalance =
            typeof result.currentBalance === 'number' && result.currentBalance >= expectedSum
              ? result.currentBalance
              : expectedSum;

          setLearningState(prev => ({
            ...prev,
            availablePoints: nextBalance,
            todayPoints: (prev.todayPoints || 0) + result.pointsEarned,
          }));

          try {
            localStorage.setItem('dhamma_reward_points', nextBalance.toString());
            if (savedUserStr) {
              const parsedAuth = JSON.parse(savedUserStr);
              parsedAuth.points = nextBalance;
              localStorage.setItem('thanavuddho_auth_user', JSON.stringify(parsedAuth));
            }
          } catch {}

          // Sync immediately across AuthContext, Navbar, and all hooks without firing a redundant
          // GET /api/points that could hit a cold stateless Vercel lambda and return stale seed points.
          window.dispatchEvent(new CustomEvent('thanavuddho_points_synced', { detail: { points: nextBalance } }));

          return {
            ...result,
            currentBalance: nextBalance,
          };
        }
        return result;
      }
    } catch (err) {
      console.error('Error reporting earn points:', err);
    }
    return null;
  }, [learningState.availablePoints]);

  return {
    ...learningState,
    isLoading,
    refreshPoints,
    recordEarn
  };
}

