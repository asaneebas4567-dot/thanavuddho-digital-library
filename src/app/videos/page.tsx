'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { officialChannelProfile, libraryVideos } from '@/data/videoData';
import { Video } from '@/types';
import ChannelHeader from '@/components/videos/ChannelHeader';
import VideoTabs, { VideoFilterTab } from '@/components/videos/VideoTabs';
import VideoCard from '@/components/videos/VideoCard';
import VideoWatchView from '@/components/videos/VideoWatchView';
import { Search, Sparkles, Filter, ChevronDown } from 'lucide-react';

function VideosMainContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialVideoId = searchParams.get('id');

  // Filter Tab State: 'all' | 'horizontal' | 'vertical'
  const [activeTab, setActiveTab] = useState<VideoFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState<number>(16);

  const [videos, setVideos] = useState<Video[]>(libraryVideos);

  // Selected Video for Watch Mode
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(() => {
    if (initialVideoId) {
      return libraryVideos.find(v => v.id === initialVideoId) || null;
    }
    return null;
  });

  // Fetch live YouTube views and custom videos from admin storage
  useEffect(() => {
    // 1. Fetch persistent videos (including newly added TikTok and YouTube videos)
    fetch('/api/admin/videos')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.videos) && data.videos.length > 0) {
          const customVideos: Video[] = data.videos.map((item: any) => {
            const isTikTok = item.platform === 'tiktok' || !!item.tiktokId || item.url?.includes('tiktok.com');
            return {
              id: item.id,
              title: item.title,
              description: item.description || '',
              video_url: item.url,
              youtubeId: item.youtubeId,
              tiktokId: item.tiktokId,
              platform: isTikTok ? 'tiktok' : (item.platform || 'youtube'),
              thumbnail: item.thumbnail || (isTikTok ? 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&q=80&w=600' : '/images/books/book-placeholder.jpg'),
              duration: item.duration || '',
              video_type: isTikTok ? 'tiktok_short' : 'dhamma',
              orientation: isTikTok ? 'vertical' : (item.orientation || 'horizontal'),
              aspect_ratio: isTikTok ? '9:16' : '16:9',
              category_ids: ['cat_001', 'cat_006'],
              tags: item.tags || [],
              published_date: item.publishedDate || '2026-11-15',
              view_count: item.recommendCount ? item.recommendCount * 120 : 15200,
              author: item.channelName || (isTikTok ? 'Thanavuddho Story (TikTok @thanavuddhostory)' : 'พระครูปลัดสุวัฒนโพธิคุณ'),
              channel_handle: item.channelHandle || (isTikTok ? '@thanavuddhostory' : '@ThanavuddhoStory'),
              is_available: true
            };
          });

          setVideos(prev => {
            const existingIds = new Set(prev.map(v => v.id));
            const newOnes = customVideos.filter(v => !existingIds.has(v.id));
            return [...newOnes, ...prev];
          });
        }
      })
      .catch(() => {});

    // 2. Fetch live YouTube views & real durations
    fetch('/api/youtube/views')
      .then(res => res.json())
      .then(data => {
        if (data.success && (data.views || data.durations)) {
          setVideos(prev => prev.map(v => {
            if (!v.youtubeId) return v;
            const liveView = data.views?.[v.youtubeId];
            const liveDuration = data.durations?.[v.youtubeId];
            if (liveView !== undefined || liveDuration) {
              return {
                ...v,
                ...(liveView !== undefined ? { view_count: liveView } : {}),
                ...(liveDuration ? { duration: liveDuration } : {}),
              };
            }
            return v;
          }));
          if (selectedVideo && selectedVideo.youtubeId) {
            const liveView = data.views?.[selectedVideo.youtubeId];
            const liveDuration = data.durations?.[selectedVideo.youtubeId];
            if (liveView !== undefined || liveDuration) {
              setSelectedVideo(prev => prev ? {
                ...prev,
                ...(liveView !== undefined ? { view_count: liveView } : {}),
                ...(liveDuration ? { duration: liveDuration } : {}),
              } : null);
            }
          }
        }
      })
      .catch(() => {});
  }, []);

  // Keep state synchronized with URL query params
  useEffect(() => {
    if (initialVideoId) {
      const match = videos.find(v => v.id === initialVideoId);
      if (match) {
        setSelectedVideo(match);
      }
    } else {
      setSelectedVideo(null);
    }
  }, [initialVideoId, videos]);

  // Compute counts for tabs
  const counts = useMemo(() => {
    const nonTikTok = videos.filter(v => v.platform !== 'tiktok' && !v.tiktokId && !v.video_url?.includes('tiktok.com'));
    const horizontal = nonTikTok.filter(v => v.orientation === 'horizontal').length;
    const vertical = nonTikTok.filter(v => v.orientation === 'vertical').length;
    const tiktok = videos.filter(v => v.platform === 'tiktok' || !!v.tiktokId || v.video_url?.includes('tiktok.com')).length;
    const ready = nonTikTok.filter(v => v.is_available).length;
    return {
      all: nonTikTok.length,
      horizontal,
      vertical,
      tiktok,
      ready
    };
  }, [videos]);

  // Filtered videos based on activeTab and optional search
  const filteredVideos = useMemo(() => {
    return videos.filter(v => {
      const isTikTok = v.platform === 'tiktok' || !!v.tiktokId || v.video_url?.includes('tiktok.com');

      // TikTok is strictly kept in its own tab! Never mixed into 'all', 'horizontal', or 'vertical'!
      if (activeTab === 'all' && isTikTok) return false;
      if (activeTab === 'horizontal' && (v.orientation !== 'horizontal' || isTikTok)) return false;
      if (activeTab === 'vertical' && (v.orientation !== 'vertical' || isTikTok)) return false;
      if (activeTab === 'tiktok' && !isTikTok) return false;

      // Search keyword filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = v.title.toLowerCase().includes(q);
        const matchDesc = v.description.toLowerCase().includes(q);
        const matchTag = v.tags?.some(t => t.toLowerCase().includes(q));
        if (!matchTitle && !matchDesc && !matchTag) return false;
      }

      return true;
    });
  }, [activeTab, searchQuery, videos]);

  // Handle switching video / opening watch view
  const handleSelectVideo = (video: Video) => {
    setSelectedVideo(video);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const newUrl = `/videos?id=${video.id}`;
      window.history.pushState({ ...window.history.state, as: newUrl, url: newUrl }, '', newUrl);
    } catch {
      // ignore
    }
  };

  // Handle back to grid
  const handleBackToGrid = () => {
    setSelectedVideo(null);
    try {
      window.history.pushState({ ...window.history.state, as: '/videos', url: '/videos' }, '', '/videos');
    } catch {
      // ignore
    }
  };

  // Reset pagination when tab or search changes
  const handleTabChange = (tab: VideoFilterTab) => {
    setActiveTab(tab);
    setVisibleCount(12);
  };

  // If in Watch Mode, display the dedicated VideoWatchView (which handles both 16:9 and 9:16)
  if (selectedVideo) {
    return (
      <VideoWatchView
        video={selectedVideo}
        allVideos={videos}
        onBackToGrid={handleBackToGrid}
        onSelectVideo={handleSelectVideo}
      />
    );
  }

  // Grid displayed count
  const displayedVideos = filteredVideos.slice(0, visibleCount);
  const hasMore = visibleCount < filteredVideos.length;

  return (
    <div className="min-h-screen bg-[#fafaf9] flex flex-col font-sans">
      
      {/* 1. Profile Header for Video Channel */}
      <ChannelHeader
        channel={officialChannelProfile}
        totalCount={counts.all}
        horizontalCount={counts.horizontal}
        verticalCount={counts.vertical}
        readyCount={counts.ready}
      />

      {/* 2. Tabs Bar for filtering videos */}
      <VideoTabs
        activeTab={activeTab}
        onChangeTab={handleTabChange}
        counts={counts}
      />

      {/* 3. Main Gallery / Grid Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex-1">
        
        {/* Controls Toolbar: Search & Information Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground tracking-tight">
              {activeTab === 'all' && 'วิดีโอทั้งหมดในคลังดิจิทัล'}
              {activeTab === 'horizontal' && 'วิดีโอแนวนอน 16:9'}
              {activeTab === 'vertical' && '🔥 วิดีโอสั้นแนวตั้ง (Shorts & TikTok)'}
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold border border-zinc-200">
              พบ {filteredVideos.length} รายการ
            </span>
          </div>

          {/* Quick Search Input */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="ค้นหาชื่อวิดีโอหรือหัวข้อธรรมะ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white border border-border/70 text-xs sm:text-sm text-foreground placeholder-zinc-400 focus:outline-none focus:border-[#079FE8] focus:ring-1 focus:ring-[#079FE8] shadow-2xs"
            />
          </div>
        </div>

        {/* Video Cards Grid */}
        {displayedVideos.length > 0 ? (
          <div 
            className={`grid gap-6 ${
              activeTab === 'vertical'
                ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
            }`}
          >
            {displayedVideos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                onSelect={handleSelectVideo}
              />
            ))}
          </div>
        ) : (
          /* Empty Search Result */
          <div className="py-20 text-center rounded-3xl bg-white border border-dashed border-zinc-200 p-8">
            <div className="w-16 h-16 rounded-full bg-sky-50 flex items-center justify-center mx-auto mb-4 text-[#079FE8]">
              <Filter className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-foreground mb-1">ไม่พบวิดีโอที่ตรงกับคำค้นหา</h3>
            <p className="text-xs text-foreground/60 max-w-sm mx-auto mb-4">
              ลองค้นหาด้วยคำอื่น หรือเลือกแท็บ &quot;วิดีโอทั้งหมด&quot; เพื่อดูเนื้อหาในคลัง
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setActiveTab('all');
              }}
              className="px-4 py-2 rounded-xl bg-[#079FE8] hover:bg-[#068fd1] text-white font-bold text-xs transition-colors cursor-pointer shadow-xs"
            >
              แสดงวิดีโอทั้งหมด
            </button>
          </div>
        )}

        {/* 4. Pagination / Load More Button */}
        {hasMore && (
          <div className="mt-10 mb-6 flex flex-col items-center justify-center gap-2">
            <button
              onClick={() => setVisibleCount(prev => prev + 16)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white hover:bg-sky-50/50 border border-zinc-300 hover:border-[#079FE8] text-foreground text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer group"
            >
              <span>โหลดวิดีโอเพิ่มเติม</span>
              <ChevronDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform text-[#079FE8]" />
            </button>
            <span className="text-[11px] text-foreground/50">
              แสดงแล้ว {displayedVideos.length} จากทั้งหมด {filteredVideos.length} รายการ
            </span>
          </div>
        )}

      </div>

    </div>
  );
}

export default function VideosPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#fafaf9] flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#079FE8] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-zinc-600">กำลังเปิดคลังวิดีโอ Thanavuddho Library...</p>
        </div>
      </div>
    }>
      <VideosMainContent />
    </Suspense>
  );
}
