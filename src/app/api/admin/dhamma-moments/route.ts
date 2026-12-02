import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/adminAuth';
import {
  getAllDhammaMoments,
  getAvailableDhammaCategories,
  getDhammaMomentsConfig,
  updateDhammaMomentItemOverride,
  updateDhammaMomentsGlobalSettings,
} from '@/lib/serverDhammaMomentsStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const config = getDhammaMomentsConfig();
    const items = getAllDhammaMoments(false);
    const activeCount = items.filter((item) => item.enabled).length;

    return NextResponse.json({
      success: true,
      config: {
        enabled: config.enabled,
        intervalMinutes: config.intervalMinutes,
        idleTimeoutSeconds: config.idleTimeoutSeconds,
        updatedAt: config.updatedAt,
      },
      stats: {
        totalCount: items.length,
        activeCount,
        disabledCount: items.length - activeCount,
      },
      categories: getAvailableDhammaCategories(),
      items,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'ไม่สามารถโหลดข้อมูล Dhamma Moments ได้';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const { action } = body || {};

    if (action === 'update_settings') {
      const updatedConfig = updateDhammaMomentsGlobalSettings({
        enabled: body.enabled,
        intervalMinutes: body.intervalMinutes,
        idleTimeoutSeconds: body.idleTimeoutSeconds,
      });

      return NextResponse.json({
        success: true,
        message: 'บันทึกการตั้งค่าระบบ Dhamma Moments เรียบร้อยแล้ว',
        config: updatedConfig,
      });
    }

    if (action === 'update_item') {
      if (!body.id) {
        return NextResponse.json({ success: false, message: 'กรุณาระบุรหัสข้อคิดธรรมะ' }, { status: 400 });
      }
      const updatedConfig = updateDhammaMomentItemOverride({
        id: body.id,
        enabled: body.enabled,
        title: body.title,
        excerpt: body.excerpt,
        category_id: body.category_id,
        resetOverride: Boolean(body.resetOverride),
      });

      if (!updatedConfig) {
        return NextResponse.json({ success: false, message: 'ไม่พบข้อคิดธรรมะรายการนี้' }, { status: 404 });
      }

      const items = getAllDhammaMoments(false);
      const activeCount = items.filter((item) => item.enabled).length;

      return NextResponse.json({
        success: true,
        message: body.resetOverride ? 'คืนค่าข้อคิดธรรมะเป็นต้นฉบับเรียบร้อยแล้ว' : 'อัปเดตข้อคิดธรรมะเรียบร้อยแล้ว',
        stats: {
          totalCount: items.length,
          activeCount,
          disabledCount: items.length - activeCount,
        },
        items,
      });
    }

    return NextResponse.json({ success: false, message: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
