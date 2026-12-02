import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { dhamma as dhammaArticles, books as baseBooks } from '@/data/mockData';
import { libraryVideos } from '@/data/videoData';
import { INITIAL_PODCASTS } from '@/data/initialPodcasts';
import { requireAdmin } from '@/lib/adminAuth';

const DATA_DIR = path.join(process.cwd(), 'src', 'data');

function readPersistentFile<T>(filename: string, fallback: T): T {
  const primaryPath = path.join(DATA_DIR, filename);
  const tmpPath = path.join('/tmp', filename);

  for (const targetPath of [primaryPath, tmpPath]) {
    try {
      if (fs.existsSync(targetPath)) {
        const raw = fs.readFileSync(targetPath, 'utf-8');
        return JSON.parse(raw) as T;
      }
    } catch {
      // Try next fallback
    }
  }
  return fallback;
}

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;

    const persistentUsers = readPersistentFile<Record<string, unknown>>('persistentUsers.json', {});
    const persistentBooks = readPersistentFile<unknown[]>('persistentBooks.json', []);
    const persistentPodcasts = readPersistentFile<unknown[]>('persistentPodcasts.json', []);
    const persistentPointsHistory = readPersistentFile<unknown[]>('persistentPointsHistory.json', []);
    const userDailyActivity = readPersistentFile<Record<string, unknown>>('userDailyActivity.json', {});
    const userMediaProgress = readPersistentFile<Record<string, unknown>>('userMediaProgress.json', {});
    const bookReadingProgress = readPersistentFile<Record<string, unknown>>('bookReadingProgress.json', {});
    const bookReadStats = readPersistentFile<Record<string, unknown>>('bookReadStats.json', {});
    const rewardsCatalog = readPersistentFile<unknown[]>('rewardsCatalog.json', []);
    const rewardRedemptions = readPersistentFile<unknown[]>('rewardRedemptions.json', []);
    const customQuests = readPersistentFile<unknown[]>('customQuests.json', []);
    const persistentSurveys = readPersistentFile<unknown[]>('persistentSurveys.json', []);
    const homeShowcaseSettings = readPersistentFile<Record<string, unknown>>('homeShowcaseSettings.json', {});
    const dhammaMomentsConfig = readPersistentFile<Record<string, unknown>>('dhammaMomentsConfig.json', {});

    const backupPayload = {
      metadata: {
        system: 'Thanavuddho Digital Library',
        version: '2.5.0',
        backupFormat: 'full-snapshot-json',
        exportedAt: now.toISOString(),
        exportedAtThai: now.toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' }),
      },
      summary: {
        usersCount: Object.keys(persistentUsers).length,
        booksBaseCount: baseBooks.length,
        booksCustomCount: persistentBooks.length,
        dhammaArticlesCount: dhammaArticles.length,
        videosCount: libraryVideos.length,
        podcastsCount: INITIAL_PODCASTS.length + persistentPodcasts.length,
        pointsTransactionsCount: persistentPointsHistory.length,
        rewardsCatalogCount: rewardsCatalog.length,
        rewardRedemptionsCount: rewardRedemptions.length,
        readingProgressRecords: Object.keys(bookReadingProgress).length,
        surveysCount: persistentSurveys.length,
      },
      collections: {
        users: persistentUsers,
        customBooks: persistentBooks,
        customPodcasts: persistentPodcasts,
        pointsHistory: persistentPointsHistory,
        dailyActivity: userDailyActivity,
        mediaProgress: userMediaProgress,
        bookReadingProgress,
        bookReadStats,
        rewardsCatalog,
        rewardRedemptions,
        customQuests,
        surveys: persistentSurveys,
        homeShowcaseSettings,
        dhammaMomentsConfig,
      },
    };

    const jsonString = JSON.stringify(backupPayload, null, 2);

    return new NextResponse(jsonString, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="thanavuddho-db-backup-${dateStamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถสร้างไฟล์ Backup ได้';
    return NextResponse.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
