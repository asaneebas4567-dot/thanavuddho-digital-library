import fs from 'fs';
import path from 'path';
import { dhamma as originalDhammaArticles, categories as originalCategories } from '@/data/mockData';

export interface DhammaMomentOverride {
  enabled?: boolean;
  title?: string;
  excerpt?: string;
  category_id?: string;
  updatedAt?: string;
}

export interface DhammaMomentsConfig {
  enabled: boolean;
  intervalMinutes: number;
  idleTimeoutSeconds: number;
  overrides: Record<string, DhammaMomentOverride>;
  updatedAt: string;
}

export interface DhammaMomentItem {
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

const DATA_DIR = path.join(process.cwd(), 'src', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'dhammaMomentsConfig.json');
const TMP_CONFIG_FILE = path.join('/tmp', 'dhammaMomentsConfig.json');

const DEFAULT_CONFIG: DhammaMomentsConfig = {
  enabled: true,
  intervalMinutes: 10,
  idleTimeoutSeconds: 90,
  overrides: {},
  updatedAt: new Date().toISOString(),
};

let inMemoryConfig: DhammaMomentsConfig | null = null;

function ensureConfigExists() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(CONFIG_FILE)) {
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
    }
  } catch {
    // Read-only filesystem fallback (Vercel)
  }
}

export function getDhammaMomentsConfig(): DhammaMomentsConfig {
  if (inMemoryConfig) return inMemoryConfig;
  ensureConfigExists();

  for (const target of [CONFIG_FILE, TMP_CONFIG_FILE]) {
    try {
      if (fs.existsSync(target)) {
        const parsed = JSON.parse(fs.readFileSync(target, 'utf-8'));
        inMemoryConfig = {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          intervalMinutes:
            typeof parsed.intervalMinutes === 'number' && parsed.intervalMinutes >= 1 && parsed.intervalMinutes <= 60
              ? parsed.intervalMinutes
              : 10,
          idleTimeoutSeconds:
            typeof parsed.idleTimeoutSeconds === 'number' && parsed.idleTimeoutSeconds >= 30
              ? parsed.idleTimeoutSeconds
              : 90,
          overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
        return inMemoryConfig;
      }
    } catch {
      // Try next storage path
    }
  }

  inMemoryConfig = { ...DEFAULT_CONFIG, overrides: {} };
  return inMemoryConfig;
}

export function saveDhammaMomentsConfig(nextConfig: DhammaMomentsConfig): DhammaMomentsConfig {
  const sanitized: DhammaMomentsConfig = {
    enabled: Boolean(nextConfig.enabled),
    intervalMinutes: Math.min(60, Math.max(1, Number(nextConfig.intervalMinutes) || 10)),
    idleTimeoutSeconds: Math.min(600, Math.max(30, Number(nextConfig.idleTimeoutSeconds) || 90)),
    overrides: nextConfig.overrides || {},
    updatedAt: new Date().toISOString(),
  };

  inMemoryConfig = sanitized;
  ensureConfigExists();

  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(sanitized, null, 2), 'utf-8');
  } catch {
    try {
      fs.writeFileSync(TMP_CONFIG_FILE, JSON.stringify(sanitized, null, 2), 'utf-8');
    } catch {
      // In-memory cache remains active
    }
  }

  return sanitized;
}

// Build a calm, concise Thai excerpt from existing description or content without altering original records
function buildConciseExcerpt(description?: string, content?: string): string {
  const cleanDesc = (description || '').replace(/\s+/g, ' ').trim();
  if (cleanDesc.length >= 24) {
    return cleanDesc.length > 220 ? cleanDesc.slice(0, 217).trimEnd() + '…' : cleanDesc;
  }

  const cleanContent = (content || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleanContent) return cleanDesc;
  return cleanContent.length > 220 ? cleanContent.slice(0, 217).trimEnd() + '…' : cleanContent;
}

function getCategoryNameById(categoryId: string): string {
  const found = originalCategories.find((c) => c.id === categoryId);
  return found ? found.name : 'ข้อคิดธรรมะประจำวัน';
}

export function getAvailableDhammaCategories() {
  return originalCategories.map((c) => ({ id: c.id, name: c.name }));
}

// Combine all 50+ authentic dhamma articles from mockData.ts with non-destructive admin overrides
export function getAllDhammaMoments(onlyEnabled = false): DhammaMomentItem[] {
  const config = getDhammaMomentsConfig();

  const items: DhammaMomentItem[] = originalDhammaArticles.map((article) => {
    const ov = config.overrides[article.id];
    const originalCategoryId = article.category_ids?.[0] || 'cat_dharma';
    const originalExcerpt = buildConciseExcerpt(article.description, article.content);

    const effectiveCategoryId = ov?.category_id || originalCategoryId;
    const effectiveTitle = (ov?.title && ov.title.trim()) || article.title;
    const effectiveExcerpt = (ov?.excerpt && ov.excerpt.trim()) || originalExcerpt;
    const isEnabled = ov && typeof ov.enabled === 'boolean' ? ov.enabled : true;

    const sourceLabel =
      article.source_type === 'video'
        ? 'ธรรมบรรยาย พระครูปลัดสุวัฒนโพธิคุณ'
        : 'คลังข้อคิดธรรมะ พระครูปลัดสุวัฒนโพธิคุณ';

    return {
      id: article.id,
      title: effectiveTitle,
      excerpt: effectiveExcerpt,
      category_id: effectiveCategoryId,
      categoryName: getCategoryNameById(effectiveCategoryId),
      sourceLabel,
      detailUrl: `/articles/${article.id}`,
      enabled: isEnabled,
      hasOverride: Boolean(ov && (ov.title || ov.excerpt || ov.category_id || ov.enabled === false)),
      originalTitle: article.title,
      originalExcerpt,
      originalCategoryId,
    };
  });

  return onlyEnabled ? items.filter((item) => item.enabled) : items;
}

export function updateDhammaMomentsGlobalSettings(params: {
  enabled?: boolean;
  intervalMinutes?: number;
  idleTimeoutSeconds?: number;
}): DhammaMomentsConfig {
  const current = getDhammaMomentsConfig();
  return saveDhammaMomentsConfig({
    ...current,
    enabled: typeof params.enabled === 'boolean' ? params.enabled : current.enabled,
    intervalMinutes:
      typeof params.intervalMinutes === 'number' ? params.intervalMinutes : current.intervalMinutes,
    idleTimeoutSeconds:
      typeof params.idleTimeoutSeconds === 'number' ? params.idleTimeoutSeconds : current.idleTimeoutSeconds,
  });
}

export function updateDhammaMomentItemOverride(params: {
  id: string;
  enabled?: boolean;
  title?: string;
  excerpt?: string;
  category_id?: string;
  resetOverride?: boolean;
}): DhammaMomentsConfig | null {
  const exists = originalDhammaArticles.some((a) => a.id === params.id);
  if (!exists) return null;

  const current = getDhammaMomentsConfig();
  const nextOverrides = { ...current.overrides };

  if (params.resetOverride) {
    delete nextOverrides[params.id];
  } else {
    const prev = nextOverrides[params.id] || {};
    nextOverrides[params.id] = {
      ...prev,
      ...(typeof params.enabled === 'boolean' ? { enabled: params.enabled } : {}),
      ...(typeof params.title === 'string' ? { title: params.title.trim() } : {}),
      ...(typeof params.excerpt === 'string' ? { excerpt: params.excerpt.trim() } : {}),
      ...(typeof params.category_id === 'string' && params.category_id ? { category_id: params.category_id } : {}),
      updatedAt: new Date().toISOString(),
    };
  }

  return saveDhammaMomentsConfig({
    ...current,
    overrides: nextOverrides,
  });
}
