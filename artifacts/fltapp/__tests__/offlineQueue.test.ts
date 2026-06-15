import { beforeEach, describe, expect, it, vi } from 'vitest';

// Delade, hissade fixturer: en in-memory AsyncStorage, en apiRequest-spion och
// ett styrbart nätverkstillstånd. Refereras från vi.mock-fabrikerna nedan.
const h = vi.hoisted(() => ({
  store: new Map<string, string>(),
  apiRequest: vi.fn(),
  netState: { isConnected: true },
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(h.store.has(k) ? h.store.get(k)! : null),
    setItem: (k: string, v: string) => {
      h.store.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      h.store.delete(k);
      return Promise.resolve();
    },
  },
}));

vi.mock('@react-native-community/netinfo', () => ({
  default: {
    fetch: () => Promise.resolve({ isConnected: h.netState.isConnected }),
    addEventListener: () => () => {},
  },
}));

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  Platform: { OS: 'ios' },
}));

vi.mock('../lib/query-client', () => ({
  apiRequest: h.apiRequest,
  queryClient: { invalidateQueries: () => {} },
}));

type OfflineQueueModule = typeof import('../utils/offlineQueue');
let mod: OfflineQueueModule;

beforeEach(async () => {
  h.store.clear();
  h.apiRequest.mockReset();
  h.netState.isConnected = true;
  // Färsk singleton per test så köstatus inte läcker mellan testfall.
  vi.resetModules();
  mod = await import('../utils/offlineQueue');
});

describe('offlineQueue — enqueue & dedupe', () => {
  it('köar en åtgärd och rapporterar pending-antal', async () => {
    const id = await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: { a: 1 } });
    expect(typeof id).toBe('string');
    expect(mod.offlineQueue.getPendingCount()).toBe(1);
  });

  it('dedupliserar icke-POST på method:url och behåller senaste body', async () => {
    h.apiRequest.mockResolvedValue(undefined);
    await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: { v: 1 } });
    await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: { v: 2 } });
    expect(mod.offlineQueue.getPendingCount()).toBe(1);

    await mod.offlineQueue.processQueue();
    expect(h.apiRequest).toHaveBeenCalledTimes(1);
    expect(h.apiRequest).toHaveBeenCalledWith('PUT', '/api/x', { v: 2 }, undefined);
  });

  it('håller POST-åtgärder distinkta', async () => {
    await mod.offlineQueue.add({ method: 'POST', url: '/api/x', body: { v: 1 } });
    await mod.offlineQueue.add({ method: 'POST', url: '/api/x', body: { v: 2 } });
    expect(mod.offlineQueue.getPendingCount()).toBe(2);
  });
});

describe('offlineQueue — processQueue dequeue/retry/konflikt', () => {
  it('tar bort åtgärder efter lyckad sändning (dequeue)', async () => {
    h.apiRequest.mockResolvedValue(undefined);
    await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: {} });
    await mod.offlineQueue.processQueue();
    expect(mod.offlineQueue.getPendingCount()).toBe(0);
    expect(h.apiRequest).toHaveBeenCalledTimes(1);
  });

  it('skickar inte när enheten är offline', async () => {
    h.netState.isConnected = false;
    h.apiRequest.mockResolvedValue(undefined);
    await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: {} });
    await mod.offlineQueue.processQueue();
    expect(h.apiRequest).not.toHaveBeenCalled();
    expect(mod.offlineQueue.getPendingCount()).toBe(1);
  });

  it('gör retry vid tillfälligt fel och släpper efter retry-gränsen', async () => {
    h.apiRequest.mockRejectedValue(new Error('network down'));
    await mod.offlineQueue.add({ method: 'PUT', url: '/api/x', body: {} });

    // MAX_RETRIES = 5: posten är kvar (pending) tills femte försöket släpper den.
    for (let i = 0; i < 4; i++) {
      await mod.offlineQueue.processQueue();
      expect(mod.offlineQueue.getPendingCount()).toBe(1);
    }
    await mod.offlineQueue.processQueue();
    expect(h.apiRequest).toHaveBeenCalledTimes(5);
    expect(mod.offlineQueue.getPendingCount()).toBe(0);
  });

  it('pausar en åtgärd som konflikt vid HTTP 409', async () => {
    h.apiRequest.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409 }));
    await mod.offlineQueue.add({
      method: 'PUT',
      url: '/api/x',
      body: {},
      metadata: { entityType: 'order', entityId: '1' },
    });
    await mod.offlineQueue.processQueue();
    expect(mod.offlineQueue.getPendingCount()).toBe(0);

    const conflicts = mod.offlineQueue.getConflicts();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].state).toBe('conflict');
    expect(conflicts[0].conflict?.entityType).toBe('order');
    expect(conflicts[0].conflict?.entityId).toBe('1');
  });
});
