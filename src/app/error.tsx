'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application Error Boundary caught:', error);
  }, [error]);

  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-amber-50/40 via-white to-slate-50 flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-lg shadow-amber-900/15 mb-6">
          <AlertTriangle size={38} />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold tracking-wider uppercase mb-3">
          เกิดข้อผิดพลาดชั่วคราว
        </div>

        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-3">
          ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-8">
          ขออภัยในความไม่สะดวก ระบบหอสมุดดิจิทัลพบข้อผิดพลาดระหว่างโหลดข้อมูล ท่านสามารถกดปุ่มลองโหลดใหม่ หรือกลับไปยังหน้าแรกได้เลยครับ
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#079FE8] to-[#073B65] hover:from-[#0588c7] hover:to-[#052946] text-white font-bold text-sm shadow-md transition-all cursor-pointer active:scale-95"
          >
            <RotateCcw size={16} />
            <span>ลองโหลดหน้าใหม่อีกครั้ง</span>
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-all active:scale-95"
          >
            <Home size={16} />
            <span>กลับหน้าแรกหอสมุด</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
