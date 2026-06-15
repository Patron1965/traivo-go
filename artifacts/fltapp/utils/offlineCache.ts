import AsyncStorage from '@react-native-async-storage/async-storage';

// OBS: AsyncStorage-nycklarna nedan är medvetet varumärkesneutrala — byt INTE till
// "plannix-"/"traivo-"-prefix. Att byta dem vid uppgradering raderar orders-cache och
// ruttcache för fältanvändare som arbetar offline.
const CACHE_PREFIX = '@offline_cache_';
const ROUTE_CACHE_PREFIX = '@route_cache_';
const ORDER_CACHE_KEY = '@order_cache';
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export async function cacheData(key: string, data: any): Promise<void> {
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({
      data,
      cachedAt: Date.now(),
    }));
  } catch {}
}

export async function getCachedData(key: string): Promise<any | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Date.now() - parsed.cachedAt < CACHE_MAX_AGE_MS) {
        return parsed.data;
      }
    }
  } catch {}
  return null;
}

export async function cacheRouteData(routeData: any): Promise<void> {
  try {
    const dateKey = new Date().toISOString().split('T')[0];
    await AsyncStorage.setItem(`${ROUTE_CACHE_PREFIX}${dateKey}`, JSON.stringify({
      data: routeData,
      cachedAt: Date.now(),
    }));
    await cleanOldRouteCaches();
  } catch {}
}

export async function getCachedRouteData(): Promise<any | null> {
  try {
    const dateKey = new Date().toISOString().split('T')[0];
    const raw = await AsyncStorage.getItem(`${ROUTE_CACHE_PREFIX}${dateKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Date.now() - parsed.cachedAt < CACHE_MAX_AGE_MS) {
        return parsed.data;
      }
      await AsyncStorage.removeItem(`${ROUTE_CACHE_PREFIX}${dateKey}`);
    }
  } catch {}
  return null;
}

export async function cacheOrderData(orders: any[]): Promise<void> {
  try {
    await AsyncStorage.setItem(ORDER_CACHE_KEY, JSON.stringify({
      data: orders,
      cachedAt: Date.now(),
    }));
  } catch {}
}

export async function getCachedOrderData(): Promise<any[] | null> {
  try {
    const raw = await AsyncStorage.getItem(ORDER_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Date.now() - parsed.cachedAt < CACHE_MAX_AGE_MS) {
        return parsed.data;
      }
      await AsyncStorage.removeItem(ORDER_CACHE_KEY);
    }
  } catch {}
  return null;
}

async function cleanOldRouteCaches(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const routeKeys = keys.filter(k => k.startsWith(ROUTE_CACHE_PREFIX));
    for (const key of routeKeys) {
      const raw = await AsyncStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.cachedAt >= CACHE_MAX_AGE_MS) {
          await AsyncStorage.removeItem(key);
        }
      }
    }
  } catch {}
}
