'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  getClientVaultEntry,
  hasClientVaultSource,
  syncActiveUserPointsStorage,
} from '@/lib/clientPointsVault';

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

      // Instant hydrate from per-email client vault before network call (zero flicker)
      const vaultEntry = getClientVaultEntry(email);
      const localBaseline = Math.max(savedAuthPoints, vaultEntry?.points ?? 0);
      setLearningState(prev => ({
        ...prev,
        isLoggedIn: true,
        userEmail: email,
        userName: name,
        userPicture: picture,
        availablePoints: localBaseline,
        todayPoints: Math.max(prev.todayPoints, vaultEntry?.todayPoints ?? 0),
        dailyLearningPoints: Math.max(prev.dailyLearningPoints, vaultEntry?.dailyLearningPoints ?? 0),
      }));

      // 2. Fetch authoritative balance from server API (Supabase or HMAC-signed server cookie ledger)
      const res = await fetch(`/api/points?email=${encodeURIComponent(email)}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const videoMins = Math.floor((data.today?.videoSeconds || 0) / 60);
          const audioMins = Math.floor((data.today?.audioSeconds || 0) / 60);

          const serverDailyLearning = data.today?.dailyLearningPoints ?? 0;
          const serverTodayPoints = data.today?.pointsEarnedToday ?? 0;
          const dailyCap = data.today?.dailyLearningCap ?? 100;

          const serverPoints = Math.max(0, Number(data.user?.points) || 0);
          const isServerAuthoritative = Boolean(data.cloudDbConnected || data.hasSignedLedger);

          // When Supabase OR the HMAC-signed server cookie is present, trust server strictly
          // (so both earnings AND reward redemptions stay 100% accurate).
          // Only when neither exists yet (cold stateless server), preserve the higher verified local balance.
          const effectivePoints = isServerAuthoritative
            ? serverPoints
            : Math.max(serverPoints, localBaseline);

          const effectiveTodayPoints = isServerAuthoritative
            ? Math.max(serverTodayPoints, vaultEntry?.todayPoints ?? 0)
            : Math.max(serverTodayPoints, vaultEntry?.todayPoints ?? 0);
          const effectiveDailyLearning = Math.min(
            dailyCap,
            Math.max(serverDailyLearning, vaultEntry?.dailyLearningPoints ?? 0)
          );
          const remainingQuota = Math.max(0, dailyCap - effectiveDailyLearning);
          const isCapReached = effectiveDailyLearning >= dailyCap;

          setLearningState({
            isLoggedIn: true,
            userEmail: email,
            userName: data.user?.name || name,
            userPicture: data.user?.picture || picture,
            availablePoints: effectivePoints,
            todayPoints: effectiveTodayPoints,
            dailyLearningPoints: effectiveDailyLearning,
            dailyLearningCap: dailyCap,
            remainingDailyQuota: remainingQuota,
            isDailyCapReached: isCapReached,
            chaptersReadToday: data.today?.chaptersRead?.length || 0,
            articlesReadToday: data.today?.articlesRead?.length || 0,
            videoMinutesToday: videoMins,
            audioMinutesToday: audioMins,
            quizzesCompletedToday: data.today?.quizzesCompleted?.length || 0,
            recentTransactions: (data.recentHistory && data.recentHistory.length > 0)
              ? data.recentHistory
              : (vaultEntry?.transactions || [])
          });

          // Align per-email vault, localStorage & AuthContext with resolved balance
          syncActiveUserPointsStorage(email, effectivePoints, {
            todayPoints: effectiveTodayPoints,
            dailyLearningPoints: effectiveDailyLearning,
          });
        }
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
      const custom = event as CustomEvent<{
        points?: number;
        todayPoints?: number;
        dailyLearningPoints?: number;
      }>;
      if (typeof custom.detail?.points === 'number') {
        const nextPoints = Math.max(0, custom.detail.points);
        setLearningState(prev => ({
          ...prev,
          availablePoints: nextPoints,
          ...(typeof custom.detail?.todayPoints === 'number'
            ? { todayPoints: Math.max(0, custom.detail.todayPoints) }
            : {}),
          ...(typeof custom.detail?.dailyLearningPoints === 'number'
            ? {
                dailyLearningPoints: Math.min(prev.dailyLearningCap, Math.max(0, custom.detail.dailyLearningPoints)),
                remainingDailyQuota: Math.max(0, prev.dailyLearningCap - custom.detail.dailyLearningPoints),
                isDailyCapReached: custom.detail.dailyLearningPoints >= prev.dailyLearningCap,
              }
            : {}),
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
          knownBalance = Math.max(knownBalance, Math.max(0, parsed.points));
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

    const vaultEntry = getClientVaultEntry(email);
    if (vaultEntry && vaultEntry.points > knownBalance) {
      knownBalance = vaultEntry.points;
    }

    // Optimistically save deterministic awards (e.g. Book Quest +2,000 P, Quiz, Daily Check-In)
    // immediately BEFORE network roundtrip so navigating straight to /rewards never drops the earn!
    const optimisticPoints =
      typeof params.customPoints === 'number' &&
      params.customPoints > 0 &&
      !hasClientVaultSource(email, params.type, params.sourceId)
        ? Math.round(params.customPoints)
        : 0;

    let didOptimisticUpdate = false;
    const prevTodayPoints = Math.max(learningState.todayPoints || 0, vaultEntry?.todayPoints ?? 0);

    if (optimisticPoints > 0) {
      const optimisticBalance = knownBalance + optimisticPoints;
      const optimisticToday = prevTodayPoints + optimisticPoints;
      didOptimisticUpdate = true;
      setLearningState(prev => ({
        ...prev,
        availablePoints: optimisticBalance,
        todayPoints: optimisticToday,
      }));
      syncActiveUserPointsStorage(email, optimisticBalance, {
        todayPoints: optimisticToday,
        newTransaction: {
          id: `tx_local_${Date.now()}`,
          type: params.type,
          points: optimisticPoints,
          title: params.customTitle || params.chapterTitle || 'รับคะแนนสะสม',
          sourceId: params.sourceId,
          timestamp: new Date().toISOString(),
        },
      });
    }

    try {
      const res = await fetch('/api/points', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        keepalive: true,
        body: JSON.stringify({
          email,
          clientKnownPoints: knownBalance,
          ...params
        })
      });

      if (res.ok) {
        const result = await res.json();
        const isAuthoritative = Boolean(result.cloudDbConnected || result.hasSignedLedger);

        if (result.alreadyEarned) {
          if (didOptimisticUpdate) {
            const reverted = isAuthoritative && typeof result.currentBalance === 'number'
              ? Math.max(0, result.currentBalance)
              : knownBalance;
            setLearningState(prev => ({
              ...prev,
              availablePoints: reverted,
              todayPoints: prevTodayPoints,
            }));
            syncActiveUserPointsStorage(email, reverted, { todayPoints: prevTodayPoints });
          }
          return result;
        }

        if (result.success && result.pointsEarned > 0) {
          const expectedSum = knownBalance + result.pointsEarned;
          const nextBalance =
            typeof result.currentBalance === 'number'
              ? (isAuthoritative ? Math.max(result.currentBalance, expectedSum) : Math.max(result.currentBalance, expectedSum))
              : expectedSum;
          const nextToday = Math.max(
            prevTodayPoints + result.pointsEarned,
            Number(result.todayPoints) || 0
          );
          const nextDailyLearning = typeof result.dailyLearningPoints === 'number'
            ? result.dailyLearningPoints
            : undefined;

          setLearningState(prev => ({
            ...prev,
            availablePoints: nextBalance,
            todayPoints: nextToday,
            ...(nextDailyLearning !== undefined
              ? {
                  dailyLearningPoints: nextDailyLearning,
                  remainingDailyQuota: Math.max(0, prev.dailyLearningCap - nextDailyLearning),
                  isDailyCapReached: nextDailyLearning >= prev.dailyLearningCap,
                }
              : {}),
          }));

          syncActiveUserPointsStorage(email, nextBalance, {
            todayPoints: nextToday,
            dailyLearningPoints: nextDailyLearning,
            newTransaction: {
              id: `tx_srv_${Date.now()}`,
              type: params.type,
              points: result.pointsEarned,
              title: params.customTitle || params.chapterTitle || 'รับคะแนนสะสม',
              sourceId: params.sourceId,
              timestamp: new Date().toISOString(),
            },
          });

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
    return didOptimisticUpdate
      ? {
          success: true,
          pointsEarned: optimisticPoints,
          currentBalance: knownBalance + optimisticPoints,
          message: `บันทึกคะแนน +${optimisticPoints} แต้มเรียบร้อยแล้ว`,
        }
      : null;
  }, [learningState.availablePoints, learningState.todayPoints]);

  return {
    ...learningState,
    isLoading,
    refreshPoints,
    recordEarn
  };
}

