'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  Search, 
  Menu, 
  X, 
  User, 
  Bot, 
  Home,
  BookOpen,
  Sparkles,
  Headphones,
  Video,
  FileText,
  Trophy,
  Award,
  Gift,
  LogIn,
  LogOut,
  Compass,
  BookMarked
} from 'lucide-react';
import Image from 'next/image';
import { useLoan } from '@/context/LoanContext';
import { useLearningPoints } from '@/lib/useLearningPoints';
import { useAuth } from '@/context/AuthContext';

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [searchInput, setSearchInput] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { activeLoanCount } = useLoan();
  const { availablePoints } = useLearningPoints();
  const { user, isAuthenticated, logout } = useAuth();

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchInput.trim())}`);
    } else {
      router.push('/search');
    }
  };

  const navLinks = [
    { 
      label: 'หน้าแรก', 
      href: '/', 
      icon: Home,
      iconColor: 'text-amber-200 group-hover:text-amber-100',
      activeIconColor: 'text-amber-500'
    },
    { 
      label: 'หนังสือ', 
      href: '/books', 
      icon: BookOpen,
      iconColor: 'text-sky-200 group-hover:text-white',
      activeIconColor: 'text-sky-600'
    },
    { 
      label: 'พอดแคสต์', 
      href: '/audios', 
      icon: Headphones,
      iconColor: 'text-purple-200 group-hover:text-purple-100',
      activeIconColor: 'text-purple-600'
    },
    { 
      label: 'วิดีโอ', 
      href: '/videos', 
      icon: Video,
      iconColor: 'text-rose-200 group-hover:text-rose-100',
      activeIconColor: 'text-rose-600'
    },
    { 
      label: 'ข้อคิดธรรมะ', 
      href: '/articles', 
      icon: FileText,
      iconColor: 'text-emerald-200 group-hover:text-emerald-100',
      activeIconColor: 'text-emerald-600'
    },
    { 
      label: 'แบบทดสอบ', 
      href: '/quiz', 
      icon: Trophy,
      iconColor: 'text-sky-100 group-hover:text-white',
      activeIconColor: 'text-sky-600'
    },
    { 
      label: 'ร้านรางวัล', 
      href: '/rewards', 
      icon: Gift,
      iconColor: 'text-amber-200 group-hover:text-amber-100',
      activeIconColor: 'text-[#D9A441]'
    },
    { 
      label: 'ผู้ใช้งาน', 
      href: '/dashboard', 
      icon: User,
      iconColor: 'text-sky-200 group-hover:text-white',
      activeIconColor: 'text-[#079FE8]',
      badge: activeLoanCount > 0 ? `${activeLoanCount}` : undefined
    },
  ];

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#079FE8] via-[#068fd1] to-[#073B65] shadow-md transition-colors select-none text-white">
      
      {/* 1. Top Bar: Logo, Centered Search, and User Controls */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2 pb-2 sm:pt-3 sm:pb-3">
        <div className="flex items-center justify-between gap-1.5 sm:gap-5">
          
          {/* Left: Brand Identity (Logo + Thanavuddho Library) */}
          <Link href="/" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 group">
            <div className="w-7.5 h-7.5 min-[360px]:w-8 min-[360px]:h-8 sm:w-10 sm:h-10 bg-white rounded-xl flex items-center justify-center p-0.5 shadow-sm group-hover:scale-105 transition-transform border border-white/80 shrink-0 overflow-hidden">
              <Image 
                src="/images/thanavuddho-logo.svg" 
                alt="Thanavuddho Digital Library Logo" 
                width={40} 
                height={40} 
                className="w-full h-full object-contain"
                priority
              />
            </div>
            <div className="block min-w-0">
              <span className="font-bold text-xs sm:text-base md:text-lg text-white tracking-tight block leading-tight truncate">
                Thanavuddho <span className="text-sky-200 font-bold">Library</span>
              </span>
              <span className="text-[9px] sm:text-[11px] text-white/90 font-medium hidden sm:block truncate">
                พระครูปลัดสุวัฒนโพธิคุณ
              </span>
            </div>
          </Link>

          {/* Center: Search Bar (Desktop / Tablet: sm:block) */}
          <div className="hidden sm:block flex-1 max-w-xl mx-2 sm:mx-4">
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <input
                type="text"
                placeholder="ค้นหาหนังสือ, วิดีโอ, ข้อคิดธรรมะ..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full bg-white text-[#243447] placeholder-slate-400 pl-4 pr-10 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-medium shadow-inner focus:outline-none focus:ring-2 focus:ring-[#079FE8] transition-all border border-[#DCEAF3]"
              />
              <button 
                type="submit"
                aria-label="ค้นหา"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#079FE8] hover:text-[#073B65] transition-colors cursor-pointer p-1"
              >
                <Search size={17} />
              </button>
            </form>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center space-x-1 sm:space-x-2 shrink-0">
            {/* Mobile Search Toggle Button */}
            <button
              onClick={() => setIsMobileSearchOpen(!isMobileSearchOpen)}
              className="sm:hidden p-1.5 text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors cursor-pointer"
              title="ค้นหา"
              aria-label="เปิดช่องค้นหา"
            >
              <Search size={16} />
            </button>

            {/* Daily Login Streak Quick Trigger */}
            <button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('open_daily_login_modal'));
                }
              }}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-sky-500 via-[#079FE8] to-blue-600 hover:brightness-110 shadow-xs transition-all cursor-pointer border border-white/20 active:scale-95 shrink-0"
              title="เช็คอินรับแต้มธรรมะรายวัน (รีเซ็ตทุกเที่ยงคืน)"
            >
              <span className="text-xs sm:text-sm">🔥</span>
              <span className="hidden sm:inline text-[11px] font-black">เช็คอิน</span>
            </button>

            {/* Live Rewards Points Quick Pill */}
            <Link 
              href="/rewards" 
              id="navbar-points-pill"
              className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold text-[#073B65] bg-white hover:bg-sky-50 shadow-xs transition-all cursor-pointer border border-[#DCEAF3] active:scale-95 shrink-0"
              title="ร้านแลกของรางวัลธรรมะ"
            >
              <span className="text-xs sm:text-sm">🪙</span>
              <span className="font-mono text-[#D9A441] font-bold text-[11px] sm:text-xs" suppressHydrationWarning>
                {mounted ? availablePoints.toLocaleString() : '0'}
              </span>
              <span className="text-[9px] sm:text-[10px] text-[#64748B] hidden min-[380px]:inline">แต้ม</span>
            </Link>

            {/* User Profile or Login CTA */}
            {mounted && isAuthenticated && user ? (
              <Link 
                href="/dashboard" 
                className="relative flex items-center gap-1 sm:gap-2 p-1 sm:pl-2 sm:pr-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 transition-all cursor-pointer text-xs font-bold active:scale-95"
                title={`เข้าสู่ระบบแล้ว: ${user.name}`}
              >
                <div className="w-6 h-6 rounded-full bg-white text-sky-700 font-bold text-[11px] flex items-center justify-center overflow-hidden border border-white/40">
                  {user.picture ? (
                    <Image src={user.picture} alt={user.name} width={24} height={24} className="object-cover" unoptimized />
                  ) : (
                    <span>{user.name?.slice(0, 1).toUpperCase() || 'U'}</span>
                  )}
                </div>
                <span className="max-w-[70px] sm:max-w-[90px] truncate hidden sm:inline">{user.name}</span>
                {activeLoanCount > 0 && (
                  <span className="bg-white text-sky-700 text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center shadow-xs">
                    {activeLoanCount}
                  </span>
                )}
              </Link>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <Link
                  href="/welcome"
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-sky-200 hover:text-white bg-white/10 hover:bg-white/20 transition-all border border-white/15"
                  title="หน้าแนะนำเว็บไซต์ & สิทธิ์การใช้งาน"
                >
                  <Compass size={12} className="text-[#FEF08A]" />
                  <span>แนะนำบริการ</span>
                </Link>
                <Link 
                  href="/login" 
                  className="hidden xs:inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold text-white bg-white/15 hover:bg-white/25 transition-all cursor-pointer border border-white/25 active:scale-95 shrink-0"
                  title="เข้าสู่ระบบ / สมัครสมาชิก"
                >
                  <LogIn size={13} />
                  <span>เข้าสู่ระบบ</span>
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle Button */}
            <button 
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-1.5 sm:p-2 text-white hover:bg-white/20 rounded-xl transition-colors cursor-pointer shrink-0"
              aria-label="เมนูหลัก"
            >
              {isMobileMenuOpen ? <X size={20} className="sm:w-[22px] sm:h-[22px]" /> : <Menu size={20} className="sm:w-[22px] sm:h-[22px]" />}
            </button>
          </div>

        </div>

        {/* Mobile Full-width Search Drawer */}
        {isMobileSearchOpen && (
          <div className="sm:hidden pt-2.5 pb-1 border-t border-white/10 animate-in slide-in-from-top-2">
            <form onSubmit={handleSearchSubmit} className="relative w-full">
              <input
                type="text"
                placeholder="ค้นหาหนังสือ, วิดีโอ, ข้อคิดธรรมะ..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                autoFocus
                className="w-full bg-white text-[#243447] placeholder-slate-400 pl-4 pr-10 py-2 rounded-full text-xs font-medium shadow-inner focus:outline-none focus:ring-2 focus:ring-[#079FE8]"
              />
              <button 
                type="submit" 
                aria-label="ค้นหา" 
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#079FE8] p-1 cursor-pointer"
              >
                <Search size={16} />
              </button>
            </form>
          </div>
        )}

      </div>

      {/* 2. Sub-Nav Bar (Clean Navigation Bar with prominent readable tabs like MEB) */}
      <div className="hidden lg:block border-t border-white/15 bg-[#073B65]/95 backdrop-blur-md shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center space-x-3 py-2.5">
            {navLinks.map((link) => {
              const active = isActive(link.href);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`group relative inline-flex items-center gap-2 px-5 py-2 rounded-xl text-[14.5px] font-semibold font-ui transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-white text-[#073B65] shadow-md font-bold scale-[1.03] ring-2 ring-sky-300'
                      : 'bg-white/10 hover:bg-white/20 text-white/95 hover:text-white border border-white/20 hover:border-white/40 shadow-xs hover:scale-[1.01]'
                  }`}
                >
                  <Icon size={17} className={active ? 'text-[#079FE8]' : 'text-white/80 group-hover:text-white'} />
                  <span className="tracking-wide">{link.label}</span>
                  {(link as any).badge && (
                    <span className="bg-[#079FE8] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                      {(link as any).badge}
                    </span>
                  )}
                  {active && (
                    <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-8 h-1 bg-[#079FE8] rounded-full" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Mobile Drawer Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-white text-slate-900 border-b border-sky-200 px-4 pt-4 pb-6 space-y-3 animate-in slide-in-from-top-2 shadow-2xl">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`p-3 rounded-2xl text-xs font-bold text-center border transition-all flex items-center justify-center gap-2 shadow-xs ${
                    active
                      ? 'bg-gradient-to-r from-sky-500 to-sky-600 text-white border-sky-500 shadow-md'
                      : 'bg-stone-50 text-slate-800 border-slate-200/90 hover:bg-sky-50 hover:text-sky-700'
                  }`}
                >
                  <Icon size={16} className={active ? 'text-white' : 'text-sky-600'} />
                  <span>{link.label}</span>
                  {(link as any).badge && (
                    <span className="bg-[#079FE8] text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full shadow-xs">
                      {(link as any).badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>

          <div className="pt-2 border-t border-gray-100 flex flex-col gap-2">
            <Link
              href="/dashboard"
              onClick={() => setIsMobileMenuOpen(false)}
              className="w-full py-2.5 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-slate-800 font-semibold text-xs text-center flex items-center justify-center gap-1.5 transition-colors"
            >
              <User size={15} /> ชั้นหนังสือของฉัน ({activeLoanCount})
            </Link>

            {mounted && isAuthenticated && user ? (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-amber-500 text-white font-bold text-xs flex items-center justify-center overflow-hidden">
                    {user.picture ? (
                      <Image src={user.picture} alt={user.name} width={28} height={28} className="object-cover" unoptimized />
                    ) : (
                      <span>{user.name?.slice(0, 1) || 'U'}</span>
                    )}
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-slate-900 block truncate max-w-[150px]">{user.name}</span>
                    <span className="text-[10px] text-amber-700">{user.email}</span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    logout();
                    setIsMobileMenuOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold text-xs hover:bg-rose-100 transition-colors"
                >
                  ออกจากระบบ
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Link
                  href="/welcome"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-full py-2.5 px-3 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-extrabold text-xs text-center flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <Compass size={15} className="text-sky-600" /> แนะนำบริการ & สิทธิ์การใช้งาน
                </Link>
                <Link
                  href="/login"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D9A441] to-amber-500 text-[#073B65] font-black text-xs text-center flex items-center justify-center gap-1.5 shadow-md"
                >
                  <LogIn size={15} /> เข้าสู่ระบบ / สมัครสมาชิก
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

    </header>
  );
}
