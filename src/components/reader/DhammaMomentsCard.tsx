'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { X, BookOpen, ArrowUpRight } from 'lucide-react';
import { PublicDhammaMoment } from '@/lib/dhammaMomentsEngine';

interface DhammaMomentsCardProps {
  moment: PublicDhammaMoment | null;
  onClose: () => void;
}

export default function DhammaMomentsCard({ moment, onClose }: DhammaMomentsCardProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!moment) {
      setVisible(false);
      return;
    }
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, [moment]);

  if (!moment) return null;

  return (
    <aside
      aria-label="ข้อคิดธรรมะระหว่างการอ่าน"
      aria-live="polite"
      className={`fixed z-[45] bottom-16 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[360px] max-w-[94vw] transition-all duration-300 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      <div className="relative rounded-2xl bg-[#FCF9F2]/98 backdrop-blur-md border border-[#E6D5B8] shadow-[0_14px_38px_-12px_rgba(92,66,24,0.22)] overflow-hidden text-[#2C241B]">
        {/* Subtle Warm Gold Accent Top Hairline */}
        <div className="h-1 w-full bg-gradient-to-r from-[#D4AF6A] via-[#E8CC93] to-[#C69C53]" />

        <div className="p-4 sm:p-5">
          {/* Header Row: Title "ข้อคิดธรรมะ" + Clear Close Button */}
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="inline-flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#F3E7CE] border border-[#E3CCA2] text-[#8C6B32] flex items-center justify-center shrink-0">
                <BookOpen size={13} />
              </span>
              <span className="text-xs font-bold tracking-wide text-[#7C5C24] font-ui">
                ข้อคิดธรรมะ
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างข้อคิดธรรมะ"
              title="ปิดเพื่ออ่านหนังสือต่อ"
              className="w-7 h-7 rounded-full text-[#8A775C] hover:text-[#2C241B] hover:bg-[#EFE5D1] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          {/* Reflection Title */}
          <h3 className="text-sm sm:text-[15px] font-bold text-[#2C241B] leading-snug mb-1.5 font-heading line-clamp-2">
            {moment.title}
          </h3>

          {/* Concise Reflection Content */}
          <p className="text-xs sm:text-[13px] text-[#4E4133] leading-relaxed font-reading line-clamp-4">
            {moment.excerpt}
          </p>

          {/* Footer: Category / Source + Optional Read More Link */}
          <div className="mt-3.5 pt-3 border-t border-[#ECE0C8] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block text-[10.5px] font-semibold text-[#8C6B32] bg-[#F5ECD9] border border-[#E6D5B8] px-2 py-0.5 rounded-full truncate max-w-[180px]">
                {moment.categoryName}
              </span>
              <p className="text-[10px] text-[#8A775C] truncate mt-0.5 font-reading">
                {moment.sourceLabel}
              </p>
            </div>

            {moment.detailUrl && (
              <Link
                href={moment.detailUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#7C5C24] hover:text-[#4E3812] bg-[#F5ECD9]/80 hover:bg-[#EFE1C2] px-2.5 py-1.5 rounded-lg border border-[#E6D5B8] transition-colors shrink-0 whitespace-nowrap"
              >
                <span>อ่านข้อคิดเพิ่มเติม</span>
                <ArrowUpRight size={13} />
              </Link>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
