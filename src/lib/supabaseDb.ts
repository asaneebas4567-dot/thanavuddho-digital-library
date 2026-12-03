import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { UserSession } from '@/types/auth';
import { PointTransaction, RewardRedemption, UserDailyActivity } from '@/lib/learningPointsServer';

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
const supabaseKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();

let serverClient: SupabaseClient | null = null;

export function isCloudDbEnabled(): boolean {
  return Boolean(
    supabaseUrl &&
      supabaseKey &&
      supabaseUrl.startsWith('https://') &&
      !supabaseUrl.includes('your-project')
  );
}

export function getServerSupabase(): SupabaseClient | null {
  if (!isCloudDbEnabled()) return null;
  if (!serverClient) {
    serverClient = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return serverClient;
}

// ---------------------------------------------------------------------------
// Row Mappers: library_users <-> UserSession
// ---------------------------------------------------------------------------
function rowToUser(row: any): UserSession {
  return {
    id: row.id,
    memberCardId: row.member_card_id || undefined,
    email: row.email,
    name: row.name || row.email.split('@')[0],
    phone: row.phone || undefined,
    ageRange: row.age_range || undefined,
    role: row.role === 'admin' ? 'admin' : 'member',
    picture:
      row.picture ||
      `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(row.email)}`,
    email_verified: Boolean(row.email_verified),
    passwordHash: row.password_hash || undefined,
    boundType: row.bound_type || 'email',
    points: Math.max(0, Number(row.points) || 0),
    loans: Array.isArray(row.loans) ? row.loans : [],
    createdAt: row.created_at || new Date().toISOString(),
    lastLoginAt: row.last_login_at || new Date().toISOString(),
  };
}

function userToRow(user: UserSession) {
  return {
    email: user.email.trim().toLowerCase(),
    id: user.id,
    member_card_id: user.memberCardId || null,
    name: user.name || user.email.split('@')[0],
    phone: user.phone || null,
    age_range: user.ageRange || null,
    role: user.role || 'member',
    picture: user.picture || null,
    email_verified: Boolean(user.email_verified),
    password_hash: user.passwordHash || null,
    bound_type: user.boundType || 'email',
    points: Math.max(0, Math.round(Number(user.points) || 0)),
    loans: Array.isArray(user.loans) ? user.loans : [],
    created_at: user.createdAt || new Date().toISOString(),
    last_login_at: user.lastLoginAt || new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Users CRUD (Cloud PostgreSQL keyed strictly by email)
// ---------------------------------------------------------------------------
export async function cloudGetUserByEmail(email: string): Promise<UserSession | null> {
  const sb = getServerSupabase();
  if (!sb || !email) return null;
  try {
    const { data, error } = await sb
      .from('library_users')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();
    if (error || !data) return null;
    return rowToUser(data);
  } catch (err) {
    console.warn('[Supabase] cloudGetUserByEmail failed:', err);
    return null;
  }
}

export async function cloudFindUserByIdentifier(identifier: string): Promise<UserSession | null> {
  const sb = getServerSupabase();
  if (!sb || !identifier) return null;
  const clean = identifier.trim().toLowerCase();
  const byEmail = await cloudGetUserByEmail(clean);
  if (byEmail) return byEmail;

  const cleanPhone = clean.replace(/\D/g, '');
  if (cleanPhone.length < 9) return null;

  try {
    const { data, error } = await sb
      .from('library_users')
      .select('*')
      .eq('phone', identifier.trim())
      .maybeSingle();
    if (!error && data) return rowToUser(data);
  } catch {
    // ignore
  }
  return null;
}

export async function cloudUpsertUser(user: UserSession): Promise<UserSession | null> {
  const sb = getServerSupabase();
  if (!sb || !user?.email) return null;
  try {
    const row = userToRow(user);
    const { data, error } = await sb
      .from('library_users')
      .upsert(row, { onConflict: 'email' })
      .select('*')
      .single();
    if (error || !data) {
      console.warn('[Supabase] cloudUpsertUser error:', error?.message);
      return null;
    }
    return rowToUser(data);
  } catch (err) {
    console.warn('[Supabase] cloudUpsertUser exception:', err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Points History CRUD
// ---------------------------------------------------------------------------
export async function cloudGetUserPointsHistory(email: string): Promise<PointTransaction[] | null> {
  const sb = getServerSupabase();
  if (!sb || !email) return null;
  try {
    const { data, error } = await sb
      .from('points_history')
      .select('*')
      .eq('user_email', email.trim().toLowerCase())
      .order('timestamp', { ascending: false })
      .limit(200);
    if (error || !data) return null;
    return data.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      userEmail: r.user_email,
      type: r.type,
      points: Number(r.points) || 0,
      title: r.title,
      detail: r.detail || undefined,
      sourceId: r.source_id || undefined,
      timestamp: r.timestamp,
    }));
  } catch (err) {
    console.warn('[Supabase] cloudGetUserPointsHistory failed:', err);
    return null;
  }
}

export async function cloudHasPointHistorySource(
  email: string,
  type: string,
  sourceId: string
): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb || !email || !sourceId) return false;
  try {
    const { data, error } = await sb
      .from('points_history')
      .select('id')
      .eq('user_email', email.trim().toLowerCase())
      .eq('type', type)
      .eq('source_id', sourceId)
      .limit(1);
    return Boolean(!error && data && data.length > 0);
  } catch {
    return false;
  }
}

export async function cloudInsertPointTransaction(tx: PointTransaction): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  try {
    const { error } = await sb.from('points_history').insert({
      id: tx.id,
      user_id: tx.userId,
      user_email: tx.userEmail.trim().toLowerCase(),
      type: tx.type,
      points: tx.points,
      title: tx.title,
      detail: tx.detail || null,
      source_id: tx.sourceId || null,
      timestamp: tx.timestamp,
    });
    if (error) {
      console.warn('[Supabase] cloudInsertPointTransaction error:', error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Daily Activity CRUD
// ---------------------------------------------------------------------------
export async function cloudGetDailyActivity(
  email: string,
  dateStr: string
): Promise<UserDailyActivity | null> {
  const sb = getServerSupabase();
  if (!sb || !email) return null;
  const key = `${email.trim().toLowerCase()}_${dateStr}`;
  try {
    const { data, error } = await sb
      .from('user_daily_activity')
      .select('*')
      .eq('activity_key', key)
      .maybeSingle();
    if (error || !data) return null;
    return {
      date: data.date,
      userEmail: data.user_email,
      chaptersRead: Array.isArray(data.chapters_read) ? data.chapters_read : [],
      articlesRead: Array.isArray(data.articles_read) ? data.articles_read : [],
      videoSeconds: Number(data.video_seconds) || 0,
      audioSeconds: Number(data.audio_seconds) || 0,
      quizzesCompleted: Array.isArray(data.quizzes_completed) ? data.quizzes_completed : [],
      pointsEarnedToday: Number(data.points_earned_today) || 0,
      dailyLearningPoints: Number(data.daily_learning_points) || 0,
    };
  } catch {
    return null;
  }
}

export async function cloudUpsertDailyActivity(daily: UserDailyActivity): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb || !daily?.userEmail) return false;
  const emailLower = daily.userEmail.trim().toLowerCase();
  const key = `${emailLower}_${daily.date}`;
  try {
    const { error } = await sb.from('user_daily_activity').upsert(
      {
        activity_key: key,
        user_email: emailLower,
        date: daily.date,
        chapters_read: daily.chaptersRead || [],
        articles_read: daily.articlesRead || [],
        video_seconds: daily.videoSeconds || 0,
        audio_seconds: daily.audioSeconds || 0,
        quizzes_completed: daily.quizzesCompleted || [],
        points_earned_today: daily.pointsEarnedToday || 0,
        daily_learning_points: daily.dailyLearningPoints || 0,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'activity_key' }
    );
    return !error;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Reward Redemptions CRUD
// ---------------------------------------------------------------------------
export async function cloudGetUserRedemptions(email: string): Promise<RewardRedemption[] | null> {
  const sb = getServerSupabase();
  if (!sb || !email) return null;
  try {
    const { data, error } = await sb
      .from('reward_redemptions')
      .select('*')
      .eq('user_email', email.trim().toLowerCase())
      .order('created_at', { ascending: false });
    if (error || !data) return null;
    return data.map((r: any) => ({
      id: r.id,
      rewardId: r.reward_id,
      rewardTitle: r.reward_title,
      rewardImage: r.reward_image || '',
      rewardCategory: r.reward_category || '',
      pointsDeducted: Number(r.points_deducted) || 0,
      userId: r.user_id,
      userEmail: r.user_email,
      userName: r.user_name || '',
      recipientName: r.recipient_name,
      recipientPhone: r.recipient_phone,
      shippingAddress: r.shipping_address,
      note: r.note || undefined,
      status: r.status || 'pending',
      trackingNumber: r.tracking_number || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  } catch {
    return null;
  }
}

export async function cloudInsertRedemption(redemption: RewardRedemption): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  try {
    const { error } = await sb.from('reward_redemptions').insert({
      id: redemption.id,
      reward_id: redemption.rewardId,
      reward_title: redemption.rewardTitle,
      reward_image: redemption.rewardImage || null,
      reward_category: redemption.rewardCategory || null,
      points_deducted: redemption.pointsDeducted,
      user_id: redemption.userId,
      user_email: redemption.userEmail.trim().toLowerCase(),
      user_name: redemption.userName || null,
      recipient_name: redemption.recipientName,
      recipient_phone: redemption.recipientPhone,
      shipping_address: redemption.shippingAddress,
      note: redemption.note || null,
      status: redemption.status,
      tracking_number: redemption.trackingNumber || null,
      created_at: redemption.createdAt,
      updated_at: redemption.updatedAt,
    });
    return !error;
  } catch {
    return false;
  }
}
