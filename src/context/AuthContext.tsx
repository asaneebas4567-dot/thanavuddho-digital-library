'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserSession } from '@/types/auth';
import { LoanRecord } from '@/types';
import {
  getClientVaultEntry,
  syncActiveUserPointsStorage,
} from '@/lib/clientPointsVault';

interface RegisterData {
  name: string;
  email: string;
  phone?: string;
  ageRange?: string;
  password?: string;
}

interface AuthContextType {
  user: UserSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isHumanVerified: boolean;
  setIsHumanVerified: (v: boolean) => void;
  loginWithGoogleCredential: (credential: string) => Promise<{ success: boolean; message: string }>;
  loginWithCredentials: (identifier: string, password: string) => Promise<{ success: boolean; message: string }>;
  registerMember: (data: RegisterData) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  updateUserPoints: (delta: number) => Promise<void>;
  syncUserLoans: (loans: LoanRecord[]) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'thanavuddho_auth_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isHumanVerified, setIsHumanVerified] = useState(false);

  // Load user session on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: UserSession = JSON.parse(saved);
        const vaultOnMount = getClientVaultEntry(parsed.email);
        const initialPoints = Math.max(Number(parsed.points) || 0, vaultOnMount?.points ?? 0);
        setUser({ ...parsed, points: initialPoints });

        // Fetch fresh authoritative data from server (Supabase or HMAC-signed cookie ledger)
        fetch(`/api/user/sync?email=${encodeURIComponent(parsed.email)}`, {
          cache: 'no-store',
          credentials: 'include',
        })
          .then(res => res.json())
          .then(data => {
            if (data.success && data.user) {
              const serverPoints = Math.max(0, Number(data.user.points) || 0);
              const localPoints = Math.max(0, initialPoints);
              const isAuthoritative = Boolean(data.cloudDbConnected || data.hasSignedLedger);

              const effectivePoints = isAuthoritative
                ? serverPoints
                : Math.max(serverPoints, localPoints);

              const syncedUser: UserSession = {
                ...data.user,
                points: effectivePoints
              };

              setUser(syncedUser);
              localStorage.setItem(STORAGE_KEY, JSON.stringify(syncedUser));
              syncActiveUserPointsStorage(syncedUser.email, effectivePoints);
            }
          })
          .catch(() => {});
      }
    } catch (e) {
      console.error('Failed to load user session:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Keep AuthContext user.points synchronized in real time when points are earned or deducted (e.g. reward redemption)
  useEffect(() => {
    const handlePointsSynced = (event: Event) => {
      const customEvent = event as CustomEvent<{ points?: number }>;
      if (typeof customEvent.detail?.points === 'number') {
        const nextPoints = Math.max(0, customEvent.detail.points);
        setUser(prev => {
          if (!prev) return prev;
          const updated = { ...prev, points: nextPoints };
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
            localStorage.setItem('dhamma_reward_points', nextPoints.toString());
          } catch {}
          return updated;
        });
      }
    };

    window.addEventListener('thanavuddho_points_synced', handlePointsSynced);
    return () => {
      window.removeEventListener('thanavuddho_points_synced', handlePointsSynced);
    };
  }, []);

  // Login with Email/Phone + Password
  const loginWithCredentials = async (identifier: string, password: string): Promise<{ success: boolean; message: string }> => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();
      if (data.success && data.user) {
        const isAuthoritative = Boolean(data.cloudDbConnected || data.hasSignedLedger);
        const vaultEntry = getClientVaultEntry(data.user.email);
        const serverPoints = Math.max(0, Number(data.user.points) || 0);
        const resolvedPoints = isAuthoritative
          ? serverPoints
          : Math.max(serverPoints, vaultEntry?.points ?? 0);
        const hydratedUser = { ...data.user, points: resolvedPoints };

        setUser(hydratedUser);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hydratedUser));
        syncActiveUserPointsStorage(hydratedUser.email, resolvedPoints);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('dhamma_points_updated'));
        }

        if (data.welcomeBonus?.isNewMemberWelcome && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('thanavuddho_new_member_welcome', {
            detail: {
              points: data.welcomeBonus.points || 500,
              userName: data.user.name
            }
          }));
        }

        return { success: true, message: data.message || 'เข้าสู่ระบบสำเร็จ' };
      } else {
        return { success: false, message: data.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์' };
    } finally {
      setIsLoading(false);
    }
  };

  // Register New Member
  const registerMember = async (data: RegisterData): Promise<{ success: boolean; message: string }> => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });

      const resData = await res.json();
      if (resData.success && resData.user) {
        setUser(resData.user);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(resData.user));
        syncActiveUserPointsStorage(resData.user.email, Math.max(0, resData.user.points || 0));

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('dhamma_points_updated'));
        }

        if (resData.welcomeBonus?.isNewMemberWelcome && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('thanavuddho_new_member_welcome', {
            detail: {
              points: resData.welcomeBonus.points || 500,
              userName: resData.user.name
            }
          }));
        }

        return { success: true, message: resData.message || 'ลงทะเบียนสมาชิกสำเร็จ' };
      } else {
        return { success: false, message: resData.message || 'การลงทะเบียนล้มเหลว' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์' };
    } finally {
      setIsLoading(false);
    }
  };

  // Login with Google verified token
  const loginWithGoogleCredential = async (credential: string): Promise<{ success: boolean; message: string }> => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/auth/google/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ credential }),
      });

      const data = await res.json();

      if (data.success && data.user) {
        const isAuthoritative = Boolean(data.cloudDbConnected || data.hasSignedLedger);
        const vaultEntry = getClientVaultEntry(data.user.email);
        const serverPoints = Math.max(0, Number(data.user.points) || 0);
        const resolvedPoints = isAuthoritative
          ? serverPoints
          : Math.max(serverPoints, vaultEntry?.points ?? 0);
        const hydratedUser = { ...data.user, points: resolvedPoints };

        setUser(hydratedUser);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hydratedUser));
        syncActiveUserPointsStorage(hydratedUser.email, resolvedPoints);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('dhamma_points_updated'));
        }

        if (data.welcomeBonus?.isNewMemberWelcome && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('thanavuddho_new_member_welcome', {
            detail: {
              points: data.welcomeBonus.points || 500,
              userName: data.user.name
            }
          }));
        }

        return { success: true, message: data.message || 'เข้าสู่ระบบสำเร็จ' };
      } else {
        return { success: false, message: data.message || 'การตรวจสอบบัญชีล้มเหลว' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์' };
    } finally {
      setIsLoading(false);
    }
  };

  // Logout — strictly clears cached points & loans so guests start clean at 0
  const logout = () => {
    setUser(null);
    setIsHumanVerified(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('dhamma_reward_points');
      localStorage.removeItem('thanavuddho_loans');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('thanavuddho_points_synced', { detail: { points: 0 } }));
        window.dispatchEvent(new Event('dhamma_points_updated'));
      }
    } catch {}
  };

  // Update points
  const updateUserPoints = async (delta: number) => {
    if (!user) return;
    const newPoints = Math.max(0, user.points + delta);
    const updated = { ...user, points: newPoints };
    setUser(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

    try {
      await fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, loans: user.loans, pointsDelta: delta }),
      });
    } catch (e) {
      console.error('Failed to sync points to server:', e);
    }
  };

  // Sync loans
  const syncUserLoans = async (loans: LoanRecord[]) => {
    if (!user) return;
    const updated = { ...user, loans };
    setUser(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

    try {
      await fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, loans }),
      });
    } catch (e) {
      console.error('Failed to sync loans to server:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user && user.email),
        isLoading,
        isHumanVerified,
        setIsHumanVerified,
        loginWithGoogleCredential,
        loginWithCredentials,
        registerMember,
        logout,
        updateUserPoints,
        syncUserLoans,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
