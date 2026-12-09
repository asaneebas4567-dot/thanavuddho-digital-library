'use client';

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { BookOpen } from 'lucide-react';
import DhammaMomentsCard, { DhammaMomentRewardOutcome } from '@/components/reader/DhammaMomentsCard';
import { getBookQuests } from '@/data/bookEasterEggQuests';
import { useLearningPoints } from '@/lib/useLearningPoints';
import {
  PublicDhammaMoment,
  advanceDhammaTimer,
  loadDhammaHistory,
  loadDhammaTimerState,
  saveDhammaHistory,
  saveDhammaTimerState,
  selectNextDhammaMoment,
  DhammaTimerState,
} from '@/lib/dhammaMomentsEngine';

interface DhammaMomentsControllerProps {
  bookId: string;
  /** True whenever any important modal/dialog (Quest, Reward, Exit summary, Drawer) is currently open */
  isBlockedByDialog?: boolean;
  /** Optional current page number — changing pages counts as real active reading interaction */
  currentPage?: number;
}

const MILESTONE_PAGES = [3, 10, 18, 28, 40, 55, 70];

/**
 * Dhamma Moments controller for books WITHOUT native Book Quests.
 * - Automatically skips books that already have dedicated Book Quests
 *   (e.g. มงคลชีวิต 38 ประการ, ทำใจให้พร้อมบวก, อยู่สุขในยุคดิจิทัล, ผู้สูญเสียที่ไม่เสียศูนย์).
 * - Randomly pulls real Dhamma reflections from the 50+ central Dhamma articles (non-repeating).
 * - Shows an Ocean Blue card with a 10-second reading timer that unlocks the Close (X) button
 *   and awards +150 Learning Points (once per unique article per logged-in member).
 */
export default function DhammaMomentsController({
  bookId,
  isBlockedByDialog = false,
  currentPage,
}: DhammaMomentsControllerProps) {
  // Strictly skip books that already have native Book Quests
  const hasNativeBookQuests = useMemo(() => getBookQuests(bookId).length > 0, [bookId]);

  const { recordEarn } = useLearningPoints();
  const [enabled, setEnabled] = useState<boolean>(false);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(10);
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState<number>(90);
  const [pool, setPool] = useState<PublicDhammaMoment[]>([]);
  const [activeMoment, setActiveMoment] = useState<PublicDhammaMoment | null>(null);

  // Track which milestone pages have already triggered in this book session
  const triggeredPagesRef = useRef<Set<number>>(new Set());

  // Refs to prevent stale closures and duplicate timers
  const isBlockedRef = useRef<boolean>(isBlockedByDialog);
  const activeMomentRef = useRef<PublicDhammaMoment | null>(null);
  const poolRef = useRef<PublicDhammaMoment[]>([]);
  const lastActivityMsRef = useRef<number>(Date.now());
  const isFocusedRef = useRef<boolean>(true);
  const timerStateRef = useRef<DhammaTimerState>({
    activeReadingSeconds: 0,
    nextTriggerSeconds: 600,
    lastShownAtMs: 0,
  });

  useEffect(() => {
    triggeredPagesRef.current = new Set();
    setActiveMoment(null);
  }, [bookId]);

  useEffect(() => {
    isBlockedRef.current = isBlockedByDialog;
  }, [isBlockedByDialog]);

  useEffect(() => {
    activeMomentRef.current = activeMoment;
  }, [activeMoment]);

  useEffect(() => {
    poolRef.current = pool;
  }, [pool]);

  // Count page turns as genuine reader activity
  useEffect(() => {
    lastActivityMsRef.current = Date.now();
  }, [currentPage, bookId]);

  // Helper to pick and show the next non-repeating random Dhamma Moment
  const triggerNextMoment = useCallback(() => {
    if (poolRef.current.length === 0 || activeMomentRef.current) return;
    const currentHistory = loadDhammaHistory();
    const { moment, nextHistory } = selectNextDhammaMoment(poolRef.current, currentHistory);
    if (moment) {
      saveDhammaHistory(nextHistory);
      setActiveMoment(moment);
    }
  }, []);

  // 1. Fetch global Dhamma Moments configuration & enabled pool from central 50+ Dhamma repository
  useEffect(() => {
    if (hasNativeBookQuests) return;
    let mounted = true;
    fetch('/api/dhamma-moments', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!mounted || !data?.success) return;
        const intervalMin = Math.max(1, Number(data.intervalMinutes) || 10);
        const idleSec = Math.max(30, Number(data.idleTimeoutSeconds) || 90);
        const items: PublicDhammaMoment[] = Array.isArray(data.items) ? data.items : [];

        setEnabled(Boolean(data.enabled) && items.length > 0);
        setIntervalMinutes(intervalMin);
        setIdleTimeoutSeconds(idleSec);
        setPool(items);

        timerStateRef.current = loadDhammaTimerState(intervalMin * 60);
        saveDhammaTimerState(timerStateRef.current);
      })
      .catch(() => {
        // Silently stay inactive if config cannot be fetched
      });

    return () => {
      mounted = false;
    };
  }, [hasNativeBookQuests]);

  // 2. Track real reader presence (tab visibility, window focus, pointer/keyboard/touch/scroll)
  useEffect(() => {
    if (hasNativeBookQuests || typeof window === 'undefined') return;

    isFocusedRef.current = document.hasFocus();
    lastActivityMsRef.current = Date.now();

    const markActive = () => {
      lastActivityMsRef.current = Date.now();
    };

    const handleFocus = () => {
      isFocusedRef.current = true;
      lastActivityMsRef.current = Date.now();
    };

    const handleBlur = () => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'IFRAME') {
        isFocusedRef.current = true;
        lastActivityMsRef.current = Date.now();
        return;
      }
      isFocusedRef.current = false;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastActivityMsRef.current = Date.now();
      }
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'touchstart',
      'scroll',
    ];

    activityEvents.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, markActive));
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [hasNativeBookQuests]);

  // 3. Detect if any important DOM dialog/modal is currently open
  const detectBlockingDomDialog = useCallback((): boolean => {
    if (typeof document === 'undefined') return false;
    if (isBlockedRef.current) return true;
    const openDialog = document.querySelector('[role="dialog"], [aria-modal="true"], [data-quest-modal-open="true"]');
    return Boolean(openDialog);
  }, []);

  // 4. Trigger automatically on reading milestone pages (e.g. page 3, 10, 18...) in non-Quest books
  useEffect(() => {
    if (hasNativeBookQuests || !enabled || pool.length === 0) return;
    if (typeof currentPage !== 'number' || !MILESTONE_PAGES.includes(currentPage)) return;
    if (triggeredPagesRef.current.has(currentPage)) return;
    if (activeMomentRef.current || detectBlockingDomDialog()) return;

    const timeout = setTimeout(() => {
      if (activeMomentRef.current || detectBlockingDomDialog()) return;
      triggeredPagesRef.current.add(currentPage);
      triggerNextMoment();
    }, 2500);

    return () => clearTimeout(timeout);
  }, [hasNativeBookQuests, enabled, pool.length, currentPage, detectBlockingDomDialog, triggerNextMoment]);

  // 5. Real-reading time ticker (also triggers automatically every intervalMinutes on books without page turn events)
  useEffect(() => {
    if (hasNativeBookQuests || !enabled || pool.length === 0) return;

    const intervalSeconds = intervalMinutes * 60;

    const ticker = setInterval(() => {
      const nowMs = Date.now();
      const isTabVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
      const isIframeFocused =
        typeof document !== 'undefined' &&
        document.activeElement !== null &&
        document.activeElement.tagName === 'IFRAME';

      if (isIframeFocused && isTabVisible) {
        lastActivityMsRef.current = nowMs;
      }

      const idleSeconds = (nowMs - lastActivityMsRef.current) / 1000;
      const isUserIdle = idleSeconds >= idleTimeoutSeconds;
      const isBlocked = detectBlockingDomDialog();

      const { nextState, shouldTriggerMoment } = advanceDhammaTimer(
        timerStateRef.current,
        1,
        intervalSeconds,
        {
          isActiveReader: true,
          isTabVisible,
          isWindowFocused: isFocusedRef.current || isIframeFocused,
          isUserIdle,
          isBlockedByDialog: isBlocked,
          isMomentCurrentlyOpen: Boolean(activeMomentRef.current),
          nowMs,
        }
      );

      timerStateRef.current = nextState;

      if (shouldTriggerMoment || nextState.activeReadingSeconds % 5 === 0) {
        saveDhammaTimerState(nextState);
      }

      if (shouldTriggerMoment) {
        triggerNextMoment();
      }
    }, 1000);

    return () => {
      clearInterval(ticker);
      saveDhammaTimerState(timerStateRef.current);
    };
  }, [hasNativeBookQuests, enabled, intervalMinutes, idleTimeoutSeconds, pool.length, detectBlockingDomDialog, triggerNextMoment]);

  // Award +150 real Learning Points when the user completes reading the 10-second Dhamma Moment
  const handleCountdownComplete = useCallback(
    async (moment: PublicDhammaMoment): Promise<DhammaMomentRewardOutcome | null> => {
      const res = await recordEarn({
        type: 'read_article',
        sourceId: moment.id,
        chapterTitle: moment.title,
        customPoints: 150,
        customTitle: `ข้อคิดธรรมะระหว่างอ่าน: ${moment.title}`,
        customDetail: 'อ่านข้อคิดธรรมะครบ 10 วินาที (+150 P)',
      });

      if (!res) {
        return { status: 'completed', pointsEarned: 0 };
      }
      if ((res as any).requiresLogin) {
        return { status: 'requires_login', pointsEarned: 0, message: res.message };
      }
      if (res.alreadyEarned) {
        return { status: 'already_earned', pointsEarned: 0, message: res.message };
      }
      if (res.success && res.pointsEarned > 0) {
        return { status: 'awarded', pointsEarned: res.pointsEarned, message: res.message };
      }
      return { status: 'completed', pointsEarned: 0, message: res.message };
    },
    [recordEarn]
  );

  const handleCloseMoment = useCallback(() => {
    setActiveMoment(null);
  }, []);

  // Do NOT render on books that already have native Book Quests
  if (hasNativeBookQuests || !enabled) return null;

  return (
    <>
      {/* Subtle Ocean Blue Trigger Pill at Top-Right on Non-Quest Books */}
      {!activeMoment && (
        <div className="fixed top-14 sm:top-16 right-3 sm:right-5 z-40">
          <button
            type="button"
            onClick={triggerNextMoment}
            title="สุ่มเปิดข้อคิดธรรมะระหว่างอ่าน (อ่านครบ 10 วิ รับ +150 แต้ม)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#073B65] to-[#079FE8] hover:brightness-110 text-white text-xs font-bold shadow-lg border border-sky-300/60 transition-all cursor-pointer active:scale-95"
          >
            <BookOpen size={13} className="text-sky-100" />
            <span>ข้อคิดธรรมะ (+150 P)</span>
          </button>
        </div>
      )}

      <DhammaMomentsCard
        moment={activeMoment}
        readDurationSeconds={10}
        onCountdownComplete={handleCountdownComplete}
        onClose={handleCloseMoment}
      />
    </>
  );
}
