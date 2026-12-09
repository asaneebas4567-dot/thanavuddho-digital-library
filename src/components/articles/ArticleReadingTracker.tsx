'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, CheckCircle2, Gift } from 'lucide-react';
import { useLearningPoints } from '@/lib/useLearningPoints';

interface ArticleReadingTrackerProps {
  articleId: string;
  articleTitle: string;
}

export default function ArticleReadingTracker({ articleId, articleTitle }: ArticleReadingTrackerProps) {
  const { recordEarn } = useLearningPoints();
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [isAwarded, setIsAwarded] = useState<boolean>(false);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>('');

  const startTimeRef = useRef<number>(Date.now());
  const hasTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    // Check if already claimed in local cache
    const claimedKey = `dhamma_article_claimed_${articleId}`;
    if (localStorage.getItem(claimedKey)) {
      setIsAwarded(true);
      hasTriggeredRef.current = true;
    }

    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;

      const progress = Math.min(100, Math.round((scrollTop / docHeight) * 100));
      setScrollProgress(progress);

      // Trigger criteria: scroll >= 85% and time on page >= 10 seconds
      const elapsedSeconds = (Date.now() - startTimeRef.current) / 1000;
      if (progress >= 85 && elapsedSeconds >= 10 && !hasTriggeredRef.current) {
        hasTriggeredRef.current = true;

        recordEarn({
          type: 'read_article',
          sourceId: articleId,
          chapterTitle: articleTitle,
          customPoints: 150,
        }).then(res => {
          if (res && res.success) {
            localStorage.setItem(claimedKey, 'true');
            setIsAwarded(true);
            if (res.pointsEarned > 0) {
              setToastMessage(`สาธุ! คุณอ่านจบ "${articleTitle}" ได้รับ +${res.pointsEarned} P`);
              setShowCelebration(true);
              setTimeout(() => setShowCelebration(false), 5000);
            }
          } else if (res && res.alreadyEarned) {
            localStorage.setItem(claimedKey, 'true');
            setIsAwarded(true);
          }
        });
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [articleId, articleTitle, recordEarn]);

  return (
    <>
      {/* Top Floating Reading Progress Bar (Ocean Blue Theme) */}
      <div className="fixed top-0 left-0 right-0 z-50 h-1.5 bg-sky-100/80">
        <div 
          className="h-full bg-gradient-to-r from-[#073B65] via-[#079FE8] to-sky-400 transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Reading Reward Pill at bottom of screen (Blue Theme) */}
      <div className="fixed bottom-6 left-6 z-40 hidden sm:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 border border-sky-200 shadow-lg backdrop-blur-md text-xs">
        <span className="text-[#079FE8] font-bold">ข้อคิดธรรมะ:</span>
        {isAwarded ? (
          <span className="text-[#073B65] font-extrabold flex items-center gap-1">
            <CheckCircle2 size={14} className="text-[#079FE8]" />
            ได้รับ 150 P แล้ว
          </span>
        ) : (
          <span className="text-slate-600 font-mono">
            อ่านถึงท้ายเรื่อง รับ +150 P ({scrollProgress}%)
          </span>
        )}
      </div>

      {/* Celebration Toast upon earning points (Blue Theme) */}
      {showCelebration && (
        <div className="fixed bottom-8 right-8 z-50 p-4 rounded-2xl bg-gradient-to-r from-[#073B65] via-[#0A5A96] to-[#079FE8] text-white shadow-2xl border-2 border-sky-300 flex items-center gap-3 animate-in zoom-in-95 duration-300">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white shadow-inner">
            <Sparkles size={20} />
          </div>
          <div>
            <div className="text-xs text-sky-100 font-bold">อ่านจบข้อคิดธรรมะสำเร็จ!</div>
            <div className="text-sm font-black text-white">{toastMessage}</div>
            <div className="text-[11px] text-sky-200 mt-0.5">
              แต้มถูกบันทึกเข้าสู่บัญชีสมาชิกเรียบร้อยแล้ว
            </div>
          </div>
        </div>
      )}
    </>
  );
}

