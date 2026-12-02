'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';

export function useAdminSession() {
  const { user } = useAuth();
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let active = true;

    async function verify() {
      try {
        // 1. Check existing httpOnly admin cookie
        const res = await fetch('/api/admin/auth', { cache: 'no-store' });
        const data = await res.json();
        if (active && data.authenticated) {
          setIsUnlocked(true);
          setIsChecking(false);
          return;
        }

        // 2. If logged-in Google/email user is a registered admin, auto-issue httpOnly cookie
        if (user?.email && (user.role === 'admin' || user.email === 'asaneebas4567@gmail.com' || user.email === 'thanavuddho.dhamma@gmail.com')) {
          const authRes = await fetch('/api/admin/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: user.email }),
          });
          if (active && authRes.ok) {
            setIsUnlocked(true);
            setIsChecking(false);
            return;
          }
        }
      } catch {
        // ignore network errors
      } finally {
        if (active) setIsChecking(false);
      }
    }

    verify();
    return () => {
      active = false;
    };
  }, [user]);

  const unlockWithPasscode = useCallback(async (passcode: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsUnlocked(true);
        return { success: true };
      }
      return { success: false, message: data.message || 'รหัสผ่านไม่ถูกต้อง' };
    } catch {
      return { success: false, message: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้' };
    }
  }, []);

  const lockSession = useCallback(async () => {
    try {
      await fetch('/api/admin/auth', { method: 'DELETE' });
    } catch {}
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('thanavuddho_admin_session');
      localStorage.removeItem('thanavuddho_admin_session');
    }
    setIsUnlocked(false);
  }, []);

  return { isUnlocked, isChecking, unlockWithPasscode, lockSession };
}
