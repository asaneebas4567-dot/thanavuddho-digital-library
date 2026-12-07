'use client';

export interface ClientVaultTransaction {
  id: string;
  type: string;
  points: number;
  title: string;
  sourceId?: string;
  timestamp: string;
}

export interface ClientPointsVaultEntry {
  points: number;
  todayDate: string;
  todayPoints: number;
  dailyLearningPoints: number;
  transactions: ClientVaultTransaction[];
  updatedAt: number;
}

type ClientVaultMap = Record<string, ClientPointsVaultEntry>;

const VAULT_STORAGE_KEY = 'thanavuddho_points_vault_v1';
const AUTH_STORAGE_KEY = 'thanavuddho_auth_user';
const REWARD_POINTS_KEY = 'dhamma_reward_points';

export function getClientBangkokDate(): string {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().split('T')[0];
}

function readVaultMap(): ClientVaultMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVaultMap(map: ClientVaultMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function getClientVaultEntry(email: string): ClientPointsVaultEntry | null {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || clean.startsWith('guest_') || !clean.includes('@')) return null;
  const map = readVaultMap();
  const entry = map[clean];
  if (!entry) return null;

  const today = getClientBangkokDate();
  if (entry.todayDate !== today) {
    return {
      ...entry,
      todayDate: today,
      todayPoints: 0,
      dailyLearningPoints: 0,
    };
  }
  return entry;
}

export function hasClientVaultSource(email: string, type: string, sourceId?: string): boolean {
  if (!sourceId) return false;
  const entry = getClientVaultEntry(email);
  if (!entry || !Array.isArray(entry.transactions)) return false;
  return entry.transactions.some((tx) => tx.type === type && tx.sourceId === sourceId);
}

export function setClientVaultBalance(
  email: string,
  points: number,
  extras?: {
    todayPoints?: number;
    dailyLearningPoints?: number;
    newTransaction?: ClientVaultTransaction;
  }
): ClientPointsVaultEntry | null {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || clean.startsWith('guest_') || !clean.includes('@')) return null;

  const map = readVaultMap();
  const today = getClientBangkokDate();
  const prev = map[clean];
  const isSameDay = prev?.todayDate === today;

  const nextTransactions = Array.isArray(prev?.transactions) ? [...prev.transactions] : [];
  if (extras?.newTransaction) {
    const exists = nextTransactions.some((t) => t.id === extras.newTransaction!.id);
    if (!exists) {
      nextTransactions.unshift(extras.newTransaction);
    }
  }

  const nextEntry: ClientPointsVaultEntry = {
    points: Math.max(0, Math.round(Number(points) || 0)),
    todayDate: today,
    todayPoints:
      extras?.todayPoints !== undefined
        ? Math.max(0, Math.round(Number(extras.todayPoints) || 0))
        : isSameDay
          ? (prev?.todayPoints || 0)
          : 0,
    dailyLearningPoints:
      extras?.dailyLearningPoints !== undefined
        ? Math.max(0, Math.round(Number(extras.dailyLearningPoints) || 0))
        : isSameDay
          ? (prev?.dailyLearningPoints || 0)
          : 0,
    transactions: nextTransactions.slice(0, 60),
    updatedAt: Date.now(),
  };

  map[clean] = nextEntry;
  writeVaultMap(map);
  return nextEntry;
}

/**
 * Atomically syncs the member's points across:
 * 1. Per-email vault (survives logout & re-login)
 * 2. Active session `thanavuddho_auth_user`
 * 3. `dhamma_reward_points`
 * 4. Real-time CustomEvent `thanavuddho_points_synced`
 */
export function syncActiveUserPointsStorage(
  email: string,
  points: number,
  extras?: {
    todayPoints?: number;
    dailyLearningPoints?: number;
    newTransaction?: ClientVaultTransaction;
  }
): void {
  if (typeof window === 'undefined') return;
  const clean = (email || '').trim().toLowerCase();
  if (!clean || clean.startsWith('guest_') || !clean.includes('@')) return;

  const safePoints = Math.max(0, Math.round(Number(points) || 0));
  setClientVaultBalance(clean, safePoints, extras);

  try {
    localStorage.setItem(REWARD_POINTS_KEY, safePoints.toString());
    const savedAuth = localStorage.getItem(AUTH_STORAGE_KEY);
    if (savedAuth) {
      const parsed = JSON.parse(savedAuth);
      if ((parsed.email || '').trim().toLowerCase() === clean) {
        parsed.points = safePoints;
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(parsed));
      }
    }
  } catch {
    // ignore
  }

  window.dispatchEvent(
    new CustomEvent('thanavuddho_points_synced', {
      detail: {
        email: clean,
        points: safePoints,
        todayPoints: extras?.todayPoints,
        dailyLearningPoints: extras?.dailyLearningPoints,
      },
    })
  );
}
