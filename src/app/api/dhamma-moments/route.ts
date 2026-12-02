import { NextResponse } from 'next/server';
import { getAllDhammaMoments, getDhammaMomentsConfig } from '@/lib/serverDhammaMomentsStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = getDhammaMomentsConfig();
    const activeItems = getAllDhammaMoments(true);

    return NextResponse.json({
      success: true,
      enabled: config.enabled,
      intervalMinutes: config.intervalMinutes,
      idleTimeoutSeconds: config.idleTimeoutSeconds,
      totalActive: activeItems.length,
      items: activeItems.map((item) => ({
        id: item.id,
        title: item.title,
        excerpt: item.excerpt,
        category_id: item.category_id,
        categoryName: item.categoryName,
        sourceLabel: item.sourceLabel,
        detailUrl: item.detailUrl,
      })),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดคลังข้อคิดธรรมะได้';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
