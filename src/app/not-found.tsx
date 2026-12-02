import Link from 'next/link';
import { BookOpen, Home, Search, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-[#F0F8FD] via-white to-slate-50 flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-slate-200/80 text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-[#079FE8] to-[#073B65] text-white shadow-lg shadow-sky-900/15 mb-6">
          <Compass size={38} />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-[#073B65] text-xs font-extrabold tracking-wider uppercase mb-3">
          Error 404 • ไม่พบหน้าที่ต้องการ
        </div>

        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mb-3">
          ขออภัย ไม่พบหน้าหรือเนื้อหานี้ในหอสมุด
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-8">
          ลิงก์ที่ท่านเปิดอาจถูกย้าย เปลี่ยนชื่อ หรือไม่มีอยู่ในระบบหอสมุดดิจิทัล พระครูปลัดสุวัฒนโพธิคุณ ท่านสามารถกลับไปยังหน้าแรกหรือสำรวจคลังหนังสือธรรมะได้จากปุ่มด้านล่างครับ
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#079FE8] to-[#073B65] hover:from-[#0588c7] hover:to-[#052946] text-white font-bold text-sm shadow-md transition-all active:scale-95"
          >
            <Home size={16} />
            <span>กลับหน้าแรกหอสมุด</span>
          </Link>

          <Link
            href="/books"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-sky-50 hover:bg-sky-100 text-[#073B65] font-bold text-sm border border-sky-200 transition-all active:scale-95"
          >
            <BookOpen size={16} />
            <span>คลังหนังสือธรรมะ</span>
          </Link>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#079FE8] hover:underline"
          >
            <Search size={14} />
            <span>ค้นหาหนังสือ วิดีโอ หรือข้อคิดธรรมะในระบบ</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
