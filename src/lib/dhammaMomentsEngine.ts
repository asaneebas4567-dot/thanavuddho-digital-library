export interface PublicDhammaMoment {
  id: string;
  title: string;
  excerpt: string;
  category_id: string;
  categoryName: string;
  sourceLabel: string;
  detailUrl: string;
}

export interface DhammaMomentHistoryState {
  lastShownId: string | null;
  shownCycleIds: string[];
}

export interface DhammaTimerState {
  activeReadingSeconds: number;
  nextTriggerSeconds: number;
  lastShownAtMs: number;
}

const HISTORY_STORAGE_KEY = 'thanavuddho_dm_history_v1';
const TIMER_STORAGE_KEY = 'thanavuddho_dm_timer_v1';

/**
 * Pure non-repeating random rotation across the active Dhamma Moments pool.
 * - Never selects the same ID consecutively (when pool size > 1).
 * - Cycles through all available items before resetting the cycle for maximum variety.
 */
export function selectNextDhammaMoment(
  pool: PublicDhammaMoment[],
  history: DhammaMomentHistoryState,
  randomFn: () => number = Math.random
): { moment: PublicDhammaMoment | null; nextHistory: DhammaMomentHistoryState } {
  if (!pool || pool.length === 0) {
    return { moment: null, nextHistory: history };
  }

  if (pool.length === 1) {
    const only = pool[0];
    return {
      moment: only,
      nextHistory: {
        lastShownId: only.id,
        shownCycleIds: [only.id],
      },
    };
  }

  const validIds = new Set(pool.map((item) => item.id));
  const cleanShown = (history.shownCycleIds || []).filter((id) => validIds.has(id));
  const shownSet = new Set(cleanShown);

  // Candidates not yet shown in the current cycle AND not the immediately previous item
  let candidates = pool.filter((item) => !shownSet.has(item.id) && item.id !== history.lastShownId);
  let nextCycle = [...cleanShown];

  // If current cycle is exhausted, start a fresh cycle while still excluding lastShownId
  if (candidates.length === 0) {
    nextCycle = [];
    candidates = pool.filter((item) => item.id !== history.lastShownId);
  }

  // Defensive fallback
  if (candidates.length === 0) {
    candidates = pool;
  }

  const pickIndex = Math.min(candidates.length - 1, Math.floor(randomFn() * candidates.length));
  const chosen = candidates[pickIndex];

  return {
    moment: chosen,
    nextHistory: {
      lastShownId: chosen.id,
      shownCycleIds: [...nextCycle, chosen.id],
    },
  };
}

export function loadDhammaHistory(): DhammaMomentHistoryState {
  if (typeof window === 'undefined') {
    return { lastShownId: null, shownCycleIds: [] };
  }
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return { lastShownId: null, shownCycleIds: [] };
    const parsed = JSON.parse(raw);
    return {
      lastShownId: typeof parsed.lastShownId === 'string' ? parsed.lastShownId : null,
      shownCycleIds: Array.isArray(parsed.shownCycleIds) ? parsed.shownCycleIds : [],
    };
  } catch {
    return { lastShownId: null, shownCycleIds: [] };
  }
}

export function saveDhammaHistory(history: DhammaMomentHistoryState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // ignore quota errors
  }
}

export function loadDhammaTimerState(intervalSeconds: number): DhammaTimerState {
  const safeInterval = Math.max(60, intervalSeconds);
  const initial: DhammaTimerState = {
    activeReadingSeconds: 0,
    nextTriggerSeconds: safeInterval,
    lastShownAtMs: 0,
  };

  if (typeof window === 'undefined') return initial;

  try {
    const raw = sessionStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw);
    const active = Math.max(0, Number(parsed.activeReadingSeconds) || 0);
    let nextTrigger = Number(parsed.nextTriggerSeconds);
    if (!Number.isFinite(nextTrigger) || nextTrigger <= active) {
      // Prevent immediate repeat popup right after a refresh
      nextTrigger = active + safeInterval;
    } else if (nextTrigger - active > safeInterval) {
      // Respect newly shortened admin interval without firing immediately
      nextTrigger = active + safeInterval;
    }

    return {
      activeReadingSeconds: active,
      nextTriggerSeconds: nextTrigger,
      lastShownAtMs: Number(parsed.lastShownAtMs) || 0,
    };
  } catch {
    return initial;
  }
}

export function saveDhammaTimerState(state: DhammaTimerState): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/**
 * Pure timer step helper for predictable testing and clean state transitions.
 */
export function advanceDhammaTimer(
  state: DhammaTimerState,
  deltaSeconds: number,
  intervalSeconds: number,
  options: {
    isActiveReader: boolean;
    isTabVisible: boolean;
    isWindowFocused: boolean;
    isUserIdle: boolean;
    isBlockedByDialog: boolean;
    isMomentCurrentlyOpen: boolean;
    nowMs: number;
  }
): { nextState: DhammaTimerState; shouldTriggerMoment: boolean } {
  const safeInterval = Math.max(60, intervalSeconds);

  // Pause timer if reader not active, tab hidden, window unfocused, or user idle
  const shouldCount =
    options.isActiveReader &&
    options.isTabVisible &&
    options.isWindowFocused &&
    !options.isUserIdle;

  if (!shouldCount) {
    return { nextState: state, shouldTriggerMoment: false };
  }

  // Keep counting real reading seconds cleanly without resetting when a card opens/closes
  const updatedActive = state.activeReadingSeconds + Math.max(0, deltaSeconds);

  // Prevent overlapping popups or interrupting important dialogs (e.g. Quest, Reward, Exit)
  if (options.isBlockedByDialog || options.isMomentCurrentlyOpen) {
    return {
      nextState: {
        ...state,
        activeReadingSeconds: updatedActive,
      },
      shouldTriggerMoment: false,
    };
  }

  // Enforce cooldown guard (at least 10s wall-clock guard in addition to active reading interval)
  const cooldownOk = options.nowMs - state.lastShownAtMs >= 10_000;

  if (updatedActive >= state.nextTriggerSeconds && cooldownOk) {
    return {
      nextState: {
        activeReadingSeconds: updatedActive,
        nextTriggerSeconds: updatedActive + safeInterval,
        lastShownAtMs: options.nowMs,
      },
      shouldTriggerMoment: true,
    };
  }

  return {
    nextState: {
      ...state,
      activeReadingSeconds: updatedActive,
    },
    shouldTriggerMoment: false,
  };
}
