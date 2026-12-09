'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { X, BookOpen, ArrowUpRight, Clock, CheckCircle2, Sparkles } from 'lucide-react';
import { PublicDhammaMoment } from '@/lib/dhammaMomentsEngine';

export interface DhammaMomentRewardOutcome {
  status: 'awarded' | 'already_earned' | 'requires_login' | 'completed';
  pointsEarned: number;
  message?: string;
}

interface DhammaMomentsCardProps {
  moment: PublicDhammaMoment | null;
  readDurationSeconds?: number;
  onCountdownComplete: (moment: PublicDhammaMoment) => Promise<DhammaMomentRewardOutcome | null>;
  onClose: () => void;
}

export default function DhammaMomentsCard({
  moment,
  readDurationSeconds = 10,
  onCountdownComplete,
  onClose,
}: DhammaMomentsCardProps) {
  const [visible, setVisible] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(readDurationSeconds);
  const [outcome, setOutcome] = useState<DhammaMomentRewardOutcome | null>(null);
  const completedForIdRef = useRef<string | null>(null);
  const onCountdownCompleteRef = useRef(onCountdownComplete);

  useEffect(() => {
    onCountdownCompleteRef.current = onCountdownComplete;
  }, [onCountdownComplete]);

  useEffect(() => {
    if (!moment) {
      setVisible(false);
      setSecondsLeft(readDurationSeconds);
      setOutcome(null);
      completedForIdRef.current = null;
      return;
    }

    setSecondsLeft(readDurationSeconds);
    setOutcome(null);
    completedForIdRef.current = null;
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, [moment, readDurationSeconds]);

  // 10-second reading timer: unlocks the Close (X) button and awards +150 P upon completion
  useEffect(() => {
    if (!moment) return;
    if (secondsLeft <= 0) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [moment, secondsLeft]);

  // Trigger reward settlement exactly once when countdown reaches 0
  useEffect(() => {
    if (!moment || secondsLeft > 0) return;
    if (completedForIdRef.current === moment.id) return;
    completedForIdRef.current = moment.id;

    let active = true;
    onCountdownCompleteRef.current(moment)
      .then((res) => {
        if (!active) return;
        setOutcome(
          res || {
            status: 'completed',
            pointsEarned: 0,
            message: 'อ่านข้อคิดธรรมะครบ 10 วินาทีแล้ว',
          }
        );
      })
      .catch(() => {
        if (!active) return;
        setOutcome({
          status: 'completed',
          pointsEarned: 0,
          message: 'อ่านข้อคิดธรรมะครบ 10 วินาทีแล้ว',
        });
      });

    return () => {
      active = false;
    };
  }, [moment, secondsLeft]);

  if (!moment) return null;

  const canClose = secondsLeft <= 0;
  const elapsedSeconds = readDurationSeconds - secondsLeft;
  const progressPct = Math.min(100, Math.round((elapsedSeconds / Math.max(1, readDurationSeconds)) * 100));

  return (
    <aside
      aria-label="ข้อคิดธรรมะระหว่างการอ่าน"
      aria-live="polite"
      className={`fixed z-[45] bottom-16 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[390px] max-w-[94vw] transition-all duration-300 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      <div className="relative rounded-2xl bg-white/98 backdrop-blur-md border border-[#BAE6FD] shadow-[0_18px_45px_-12px_rgba(7,59,101,0.28)] overflow-hidden text-[#073B65]">
        {/* Ocean Blue Accent Top Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#073B65] via-[#079FE8] to-[#38BDF8]" />

        <div className="p-4 sm:p-5">
          {/* Header Row: Title + Countdown (10s) -> Unlocks Close (X) Button */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-full bg-sky-50 border border-sky-200 text-[#079FE8] flex items-center justify-center shrink-0">
                <BookOpen size={14} />
              </span>
              <div className="min-w-0">
                <span className="text-xs font-extrabold tracking-wide text-[#073B65] block leading-tight">
                  ข้อคิดธรรมะระหว่างอ่าน
                </span>
                <span className="text-[10px] font-semibold text-[#079FE8]">
                  อ่านครบ {readDurationSeconds} วินาที รับ +150 แต้ม
                </span>
              </div>
            </div>

            {canClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่างข้อคิดธรรมะ"
                title="ปิดเพื่ออ่านหนังสือต่อ"
                className="w-8 h-8 rounded-full bg-sky-100 hover:bg-[#079FE8] text-[#073B65] hover:text-white border border-sky-200 flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-xs"
              >
                <X size={16} />
              </button>
            ) : (
              <div
                aria-label={`กรุณาอ่านข้อคิดธรรมะ เหลือเวลา ${secondsLeft} วินาที`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-[#073B65] text-[11px] font-bold shrink-0 tabular-nums"
              >
                <Clock size={12} className="text-[#079FE8]" />
                <span>{secondsLeft} วิ</span>
              </div>
            )}
          </div>

          {/* 10-Second Reading Progress Bar (Pure Blue) */}
          <div className="w-full h-1.5 rounded-full bg-sky-100 overflow-hidden mb-3">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#073B65] to-[#079FE8] transition-all duration-500 ease-linear"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Reflection Title */}
          <h3 className="text-sm sm:text-[15px] font-extrabold text-[#073B65] leading-snug mb-1.5 line-clamp-2">
            {moment.title}
          </h3>

          {/* Concise Reflection Content */}
          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed line-clamp-4">
            {moment.excerpt}
          </p>

          {/* Reward / Completion Status Banner (Pure Blue Theme) */}
          {canClose && outcome && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {outcome.status === 'awarded' ? (
                  <Sparkles size={15} className="text-[#079FE8] shrink-0" />
                ) : (
                  <CheckCircle2 size={15} className="text-[#079FE8] shrink-0" />
                )}
                <span className="text-[11px] sm:text-xs font-bold text-[#073B65] truncate">
                  {outcome.status === 'awarded'
                    ? `ได้รับ +${outcome.pointsEarned.toLocaleString()} แต้มเข้าบัญชีแล้ว!`
                    : outcome.status === 'already_earned'
                      ? 'อ่านครบแล้ว (เคยรับแต้มข้อคิดนี้แล้ว)'
                      : outcome.status === 'requires_login'
                        ? 'เข้าสู่ระบบสมาชิกเพื่อรับ +150 แต้ม'
                        : 'อ่านข้อคิดธรรมะครบ 10 วินาทีแล้ว'}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 rounded-lg bg-[#079FE8] hover:bg-[#073B65] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
              >
                ปิด (X)
              </button>
            </div>
          )}

          {/* Footer: Category / Source + Optional Read More Link */}
          <div className="mt-3.5 pt-3 border-t border-sky-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block text-[10.5px] font-bold text-[#073B65] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full truncate max-w-[180px]">
                {moment.categoryName}
              </span>
              <p className="text-[10px] text-slate-500 truncate mt-0.5">
                {moment.sourceLabel}
              </p>
            </div>

            {moment.detailUrl && (
              <Link
                href={moment.detailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#073B65] hover:text-white bg-sky-50 hover:bg-[#079FE8] px-2.5 py-1.5 rounded-lg border border-sky-200 transition-colors shrink-0 whitespace-nowrap"
              >
                <span>อ่านเพิ่มเติม</span>
                <ArrowUpRight size={13} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
