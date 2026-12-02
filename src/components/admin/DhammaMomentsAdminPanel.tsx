'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Search,
  Clock,
  Power,
  Edit3,
  RotateCcw,
  CheckCircle2,
  X,
  ExternalLink,
  RefreshCw,
  BookOpen,
} from 'lucide-react';

interface AdminDhammaMomentItem {
  id: string;
  title: string;
  excerpt: string;
  category_id: string;
  categoryName: string;
  sourceLabel: string;
  detailUrl: string;
  enabled: boolean;
  hasOverride: boolean;
  originalTitle: string;
  originalExcerpt: string;
  originalCategoryId: string;
}

interface CategoryOption {
  id: string;
  name: string;
}

export default function DhammaMomentsAdminPanel() {
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [intervalMinutes, setIntervalMinutes] = useState(10);
  const [items, setItems] = useState<AdminDhammaMomentItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [stats, setStats] = useState({ totalCount: 0, activeCount: 0, disabledCount: 0 });

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  // Edit modal state
  const [editingItem, setEditingItem] = useState<AdminDhammaMomentItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editExcerpt, setEditExcerpt] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/dhamma-moments', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setEnabled(Boolean(data.config?.enabled));
        setIntervalMinutes(Number(data.config?.intervalMinutes) || 10);
        setItems(data.items || []);
        setCategories(data.categories || []);
        setStats(data.stats || { totalCount: 0, activeCount: 0, disabledCount: 0 });
      } else {
        showToast(data.message || 'ไม่สามารถโหลดข้อมูลได้', 'error');
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveGlobalSettings = async (nextEnabled: boolean, nextInterval: number) => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/dhamma-moments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_settings',
          enabled: nextEnabled,
          intervalMinutes: nextInterval,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEnabled(Boolean(data.config?.enabled));
        setIntervalMinutes(Number(data.config?.intervalMinutes) || nextInterval);
        showToast(data.message || 'บันทึกการตั้งค่าเรียบร้อยแล้ว');
      } else {
        showToast(data.message || 'บันทึกการตั้งค่าไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('ไม่สามารถบันทึกการตั้งค่าได้', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleItem = async (item: AdminDhammaMomentItem) => {
    setSavingItemId(item.id);
    try {
      const res = await fetch('/api/admin/dhamma-moments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_item',
          id: item.id,
          enabled: !item.enabled,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setItems(data.items || []);
        setStats(data.stats || stats);
        showToast(!item.enabled ? `เปิดใช้งาน "${item.title}" แล้ว` : `ปิดการใช้งาน "${item.title}" ชั่วคราวแล้ว`);
      } else {
        showToast(data.message || 'อัปเดตสถานะไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการอัปเดตสถานะ', 'error');
    } finally {
      setSavingItemId(null);
    }
  };

  const openEditModal = (item: AdminDhammaMomentItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditExcerpt(item.excerpt);
    setEditCategoryId(item.category_id);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingItemId(editingItem.id);
    try {
      const res = await fetch('/api/admin/dhamma-moments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_item',
          id: editingItem.id,
          title: editTitle,
          excerpt: editExcerpt,
          category_id: editCategoryId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setItems(data.items || []);
        setStats(data.stats || stats);
        setEditingItem(null);
        showToast('บันทึกการแก้ไขข้อคิดธรรมะเรียบร้อยแล้ว');
      } else {
        showToast(data.message || 'บันทึกไม่สำเร็จ', 'error');
      }
    } catch {
      showToast('เกิดข้อผิดพลาดในการบันทึก', 'error');
    } finally {
      setSavingItemId(null);
    }
  };

  const handleResetItem = async (id: string) => {
    setSavingItemId(id);
    try {
      const res = await fetch('/api/admin/dhamma-moments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_item',
          id,
          resetOverride: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setItems(data.items || []);
        setStats(data.stats || stats);
        setEditingItem(null);
        showToast('คืนค่าข้อคิดธรรมะเป็นต้นฉบับเรียบร้อยแล้ว');
      }
    } catch {
      showToast('ไม่สามารถคืนค่าได้', 'error');
    } finally {
      setSavingItemId(null);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter === 'enabled' && !item.enabled) return false;
      if (statusFilter === 'disabled' && item.enabled) return false;
      if (categoryFilter !== 'all' && item.category_id !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.excerpt.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.categoryName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, searchQuery, categoryFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 border shadow-sm ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <CheckCircle2 size={16} className={toast.type === 'error' ? 'text-rose-600' : 'text-emerald-600'} />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Global Settings & Stats Card */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-amber-200/80 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold mb-1.5">
              <BookOpen size={12} />
              <span>ระบบกลาง (แยกจาก Book Quest โดยเด็ดขาด)</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              จัดการระบบ Dhamma Moments (ข้อคิดธรรมะระหว่างอ่านหนังสือ)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              ดึงข้อมูลจากคลังข้อคิดธรรมะเดิมโดยตรง ไม่แก้ไขข้อมูลต้นฉบับ สุ่มแสดงระหว่างการอ่านหนังสือทุกเล่มตามเวลาอ่านจริง
            </p>
          </div>

          {/* Global System Enable/Disable Toggle */}
          <button
            type="button"
            disabled={savingSettings}
            onClick={() => handleSaveGlobalSettings(!enabled, intervalMinutes)}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl font-extrabold text-xs sm:text-sm transition-all cursor-pointer shrink-0 border shadow-xs active:scale-95 ${
              enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300'
            }`}
          >
            <Power size={16} />
            <span>{enabled ? 'เปิดใช้งานทั้งเว็บไซต์ (ON)' : 'ปิดระบบชั่วคราว (OFF)'}</span>
          </button>
        </div>

        {/* Summary Counters + Interval Selector */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-100">
          <div className="md:col-span-5 grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 text-center">
              <div className="text-[11px] text-slate-500 font-semibold">คลังทั้งหมด</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">{stats.totalCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/70 text-center">
              <div className="text-[11px] text-emerald-700 font-semibold">พร้อมสุ่ม</div>
              <div className="text-xl font-black text-emerald-700 mt-0.5">{stats.activeCount}</div>
            </div>
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/70 text-center">
              <div className="text-[11px] text-amber-800 font-semibold">ปิดชั่วคราว</div>
              <div className="text-xl font-black text-amber-800 mt-0.5">{stats.disabledCount}</div>
            </div>
          </div>

          <div className="md:col-span-7 p-3.5 rounded-2xl bg-[#FCF9F2] border border-[#E6D5B8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-[#8C6B32] shrink-0" />
              <div>
                <div className="text-xs font-extrabold text-[#2C241B]">ช่วงเวลาสุ่มแสดงข้อคิด (เวลาอ่านจริง)</div>
                <div className="text-[11px] text-[#7A6A53]">
                  ปัจจุบัน: แสดงครั้งแรกเมื่ออ่านครบ {intervalMinutes} นาที และทุกๆ {intervalMinutes} นาที
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[5, 10, 15].map((min) => (
                <button
                  key={min}
                  type="button"
                  disabled={savingSettings}
                  onClick={() => handleSaveGlobalSettings(enabled, min)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    intervalMinutes === min
                      ? 'bg-[#8C6B32] text-white shadow-xs'
                      : 'bg-white text-[#5C4A2E] border border-[#E6D5B8] hover:bg-[#F5ECD9]'
                  }`}
                >
                  {min} นาที
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Items Management Table */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Sparkles size={18} className="text-amber-600" />
            <span>รายการข้อคิดธรรมะในคลัง ({filteredItems.length} / {items.length})</span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อหรือเนื้อหา..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs w-48 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-700"
            >
              <option value="all">ทุกหมวดหมู่</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'enabled' | 'disabled')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white font-semibold text-slate-700"
            >
              <option value="all">ทุกสถานะ</option>
              <option value="enabled">เปิดใช้งาน (พร้อมสุ่ม)</option>
              <option value="disabled">ปิดชั่วคราว</option>
            </select>

            <button
              type="button"
              onClick={loadData}
              className="p-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="รีเฟรชรายการ"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">กำลังโหลดคลังข้อคิดธรรมะ...</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto pr-1">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className={`py-3.5 px-3 rounded-2xl transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  item.enabled ? 'hover:bg-amber-50/30' : 'bg-slate-50/70 opacity-75'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {item.id}
                    </span>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80">
                      {item.categoryName}
                    </span>
                    {item.hasOverride && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                        ปรับแต่งแล้ว
                      </span>
                    )}
                  </div>

                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1">{item.title}</h4>
                  <p className="text-[11px] sm:text-xs text-slate-600 line-clamp-2 mt-0.5 font-reading">
                    {item.excerpt}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingItemId === item.id}
                    onClick={() => handleToggleItem(item)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      item.enabled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300'
                    }`}
                  >
                    {item.enabled ? 'เปิดสุ่ม' : 'ปิดอยู่'}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-900 border border-slate-200 cursor-pointer"
                  >
                    <Edit3 size={13} />
                    <span>แก้ไข</span>
                  </button>

                  <Link
                    href={item.detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-500 hover:text-sky-700"
                    title="ดูหน้ารายละเอียดต้นฉบับ"
                  >
                    <ExternalLink size={14} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {editingItem && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">แก้ไขข้อความแสดงใน Dhamma Moments</h3>
                <p className="text-[11px] text-slate-500">
                  รหัส {editingItem.id} • การแก้ไขจะไม่กระทบเนื้อหาต้นฉบับในคลังบทความ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">หัวข้อข้อคิดธรรมะ</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ข้อความสั้นที่แสดงในการ์ด</label>
                <textarea
                  rows={4}
                  required
                  value={editExcerpt}
                  onChange={(e) => setEditExcerpt(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-reading focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">หมวดหมู่</label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2">
                {editingItem.hasOverride ? (
                  <button
                    type="button"
                    onClick={() => handleResetItem(editingItem.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>คืนค่าต้นฉบับ</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingItemId === editingItem.id}
                    className="px-5 py-2 rounded-xl text-xs font-extrabold bg-[#8C6B32] hover:bg-[#705425] text-white shadow-sm cursor-pointer"
                  >
                    บันทึกการเปลี่ยนแปลง
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
