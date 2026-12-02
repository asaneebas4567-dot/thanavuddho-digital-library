'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import DhammaMomentsCard from '@/components/reader/DhammaMomentsCard';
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

/**
 * Independent Dhamma Moments controller for the Book Reader.
 * - Completely decoupled from Book Quest, Easter Egg, and Points systems.
 * - Measures real active reading time (pauses on tab switch, window blur, user idle, or unmount).
 * - Never awards points and never modifies Book Quest or Reading Progress.
 */
export default function DhammaMomentsController({
  bookId,
  isBlockedByDialog = false,
  currentPage,
}: DhammaMomentsControllerProps) {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [intervalMinutes, setIntervalMinutes] = useState<number>(10);
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState<number>(90);
  const [pool, setPool] = useState<PublicDhammaMoment[]>([]);
  const [activeMoment, setActiveMoment] = useState<PublicDhammaMoment | null>(null);

  // Refs to prevent stale closures and prevent duplicate timers when props update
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
    isBlockedRef.current = isBlockedByDialog;
  }, [isBlockedByDialog]);

  useEffect(() => {
    activeMomentRef.current = activeMoment;
  }, [activeMoment]);

  useEffect(() => {
    poolRef.current = pool;
  }, [pool]);

  // Count page turns as genuine reader activity (especially helpful when reading PDF/iframe)
  useEffect(() => {
    lastActivityMsRef.current = Date.now();
  }, [currentPage, bookId]);

  // 1. Fetch global Dhamma Moments configuration & enabled pool from central repository
  useEffect(() => {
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

        // Initialize persisted real-reading timer state (prevents refresh double-popup)
        timerStateRef.current = loadDhammaTimerState(intervalMin * 60);
        saveDhammaTimerState(timerStateRef.current);
      })
      .catch(() => {
        // Silently stay inactive if config cannot be fetched; never disrupt reading
      });

    return () => {
      mounted = false;
    };
  }, []);

  // 2. Track real reader presence (tab visibility, window focus, pointer/keyboard/touch/scroll)
  useEffect(() => {
    if (typeof window === 'undefined') return;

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
      // Note: Clicking inside an embedded Google Drive/PubHTML5 iframe can blur parent window
      // while the tab remains visible. Only mark blurred if activeElement is NOT an iframe.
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
  }, []);

  // 3. Detect if any important DOM dialog/modal is currently open (e.g. Quest modal inside BookQuestManager)
  const detectBlockingDomDialog = useCallback((): boolean => {
    if (typeof document === 'undefined') return false;
    if (isBlockedRef.current) return true;
    // Check ARIA dialogs or explicit modal overlays (z-50 fixed inset-0)
    const openDialog = document.querySelector('[role="dialog"], [aria-modal="true"], [data-quest-modal-open="true"]');
    return Boolean(openDialog);
  }, []);

  // 4. Single clean 1-second real-reading ticker (automatically stops on unmount / leaving reader)
  useEffect(() => {
    if (!enabled || pool.length === 0) return;

    const intervalSeconds = intervalMinutes * 60;

    const ticker = setInterval(() => {
      const nowMs = Date.now();
      const isTabVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
      const isIframeFocused =
        typeof document !== 'undefined' &&
        document.activeElement !== null &&
        document.activeElement.tagName === 'IFRAME';

      // When reading an iframe book (Google Drive/PubHTML5), keep activity alive while tab is visible & focused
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

      // Persist timer state every 5 seconds or immediately on trigger
      if (shouldTriggerMoment || nextState.activeReadingSeconds % 5 === 0) {
        saveDhammaTimerState(nextState);
      }

      if (shouldTriggerMoment) {
        const currentHistory = loadDhammaHistory();
        const { moment, nextHistory } = selectNextDhammaMoment(poolRef.current, currentHistory);
        if (moment) {
          saveDhammaHistory(nextHistory);
          setActiveMoment(moment);
        }
      }
    }, 1000);

    return () => {
      clearInterval(ticker);
      saveDhammaTimerState(timerStateRef.current);
    };
  }, [enabled, intervalMinutes, idleTimeoutSeconds, pool.length, detectBlockingDomDialog]);

  const handleCloseMoment = useCallback(() => {
    // Closing NEVER resets accumulated reading time; next trigger is already scheduled +intervalSeconds ahead
    setActiveMoment(null);
  }, []);

  if (!enabled) return null;

  return <DhammaMomentsCard moment={activeMoment} onClose={handleCloseMoment} />;
}
