import AsyncStorage from '@react-native-async-storage/async-storage';

// Local, on-device history used to derive "smart defaults" for forms.
// No server-side ML — defaults come purely from the driver's recent entries.

const DEVIATIONS_KEY = '@smart_defaults_deviations_v1';
const MATERIALS_KEY = '@smart_defaults_materials_v1';
const MAX_DEVIATIONS = 25;
const MAX_MATERIALS = 40;

export interface RecentDeviation {
  category: string;
  severity: string | null;
  description?: string;
  ts: number;
}

export interface RecentMaterial {
  articleId: string | number;
  articleName: string;
  quantity: number;
  unit?: string;
  note?: string;
  ts: number;
}

export interface DeviationDefaults {
  category: string | null;
  severity: string | null;
  source: 'history' | null;
}

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeList<T>(key: string, list: T[]): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Best-effort: losing a history entry must never break a submission.
  }
}

export async function recordDeviation(entry: Omit<RecentDeviation, 'ts'>): Promise<void> {
  const list = await readList<RecentDeviation>(DEVIATIONS_KEY);
  list.unshift({ ...entry, ts: Date.now() });
  await writeList(DEVIATIONS_KEY, list.slice(0, MAX_DEVIATIONS));
}

export async function recordMaterial(entry: Omit<RecentMaterial, 'ts'>): Promise<void> {
  const list = await readList<RecentMaterial>(MATERIALS_KEY);
  list.unshift({ ...entry, ts: Date.now() });
  await writeList(MATERIALS_KEY, list.slice(0, MAX_MATERIALS));
}

/**
 * Smart default for the deviation form: the most frequently reported category in
 * recent history (ties broken by recency), plus the severity most recently used
 * for that category.
 */
export async function getDeviationDefaults(): Promise<DeviationDefaults> {
  const list = await readList<RecentDeviation>(DEVIATIONS_KEY);
  if (list.length === 0) return { category: null, severity: null, source: null };

  const freq = new Map<string, number>();
  for (const d of list) {
    freq.set(d.category, (freq.get(d.category) || 0) + 1);
  }

  // list is newest-first, so the first category reaching the max frequency is
  // also the most recent among the most frequent.
  let bestCategory = list[0].category;
  let bestCount = -1;
  for (const d of list) {
    const count = freq.get(d.category) || 0;
    if (count > bestCount) {
      bestCount = count;
      bestCategory = d.category;
    }
  }

  const severity = list.find(d => d.category === bestCategory && d.severity)?.severity ?? null;
  return { category: bestCategory, severity, source: 'history' };
}

/** Most recent non-empty description used for a given deviation category. */
export async function getRecentDescriptionForCategory(category: string): Promise<string | null> {
  const list = await readList<RecentDeviation>(DEVIATIONS_KEY);
  const found = list.find(
    d => d.category === category && typeof d.description === 'string' && d.description.trim().length > 0
  );
  return found?.description?.trim() ?? null;
}

/** Most recent quantity logged for a given article, if any. */
export async function getQuantityForArticle(articleId: string | number): Promise<number | null> {
  const list = await readList<RecentMaterial>(MATERIALS_KEY);
  const found = list.find(m => String(m.articleId) === String(articleId));
  return found ? found.quantity : null;
}
