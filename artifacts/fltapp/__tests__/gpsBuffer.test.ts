import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  store: new Map<string, string>(),
  apiRequest: vi.fn(),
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

vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

vi.mock('../lib/query-client', () => ({
  apiRequest: h.apiRequest,
  queryClient: { invalidateQueries: () => {} },
}));

vi.mock('../lib/haptics', () => ({
  triggerNotification: () => Promise.resolve(),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

vi.mock('../lib/settings', () => ({
  getSettings: () => ({ powerSaving: false }),
  subscribeSettings: () => () => {},
}));

import {
  MAX_BUFFER_SIZE,
  POSITION_BUFFER_KEY,
  bufferPosition,
  flushPositionBuffer,
  sendPositionGlobal,
} from '../hooks/useGpsTracking';
import type { GpsPosition } from '../types';

function mkPos(lat: number): GpsPosition {
  return { latitude: lat, longitude: lat, accuracy: 5, timestamp: 1_700_000_000_000 + lat };
}

function readBuffer(): GpsPosition[] {
  const raw = h.store.get(POSITION_BUFFER_KEY);
  return raw ? (JSON.parse(raw) as GpsPosition[]) : [];
}

beforeEach(() => {
  h.store.clear();
  h.apiRequest.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('GPS-buffring — batch & overflow', () => {
  it('lägger till positioner i bufferten i ordning', async () => {
    await bufferPosition(mkPos(1));
    await bufferPosition(mkPos(2));
    const buf = readBuffer();
    expect(buf).toHaveLength(2);
    expect(buf[0].latitude).toBe(1);
    expect(buf[1].latitude).toBe(2);
  });

  it('begränsar bufferten till MAX_BUFFER_SIZE och behåller de senaste', async () => {
    for (let i = 0; i < MAX_BUFFER_SIZE + 5; i++) {
      await bufferPosition(mkPos(i));
    }
    const buf = readBuffer();
    expect(buf).toHaveLength(MAX_BUFFER_SIZE);
    // De 5 äldsta slängs → första kvarvarande är index 5, sista är den nyaste.
    expect(buf[0].latitude).toBe(5);
    expect(buf[buf.length - 1].latitude).toBe(MAX_BUFFER_SIZE + 4);
  });
});

describe('GPS-buffring — flush', () => {
  it('skickar varje buffrad position och tömmer sedan bufferten', async () => {
    h.apiRequest.mockResolvedValue(undefined);
    h.store.set(POSITION_BUFFER_KEY, JSON.stringify([mkPos(1), mkPos(2), mkPos(3)]));
    await flushPositionBuffer();
    expect(h.apiRequest).toHaveBeenCalledTimes(3);
    expect(h.apiRequest).toHaveBeenNthCalledWith(
      1,
      'POST',
      '/api/mobile/position',
      expect.objectContaining({ latitude: 1, longitude: 1 }),
    );
    expect(readBuffer()).toHaveLength(0);
  });

  it('är en no-op när bufferten är tom', async () => {
    await flushPositionBuffer();
    expect(h.apiRequest).not.toHaveBeenCalled();
  });
});

describe('GPS-sändning — retry sedan buffring', () => {
  it('skickar direkt vid lyckat anrop utan att buffra', async () => {
    h.apiRequest.mockResolvedValue(undefined);
    await sendPositionGlobal(mkPos(1));
    expect(h.apiRequest).toHaveBeenCalledWith(
      'POST',
      '/api/mobile/position',
      expect.objectContaining({ latitude: 1, longitude: 1 }),
    );
    expect(readBuffer()).toHaveLength(0);
  });

  it('gör retry det angivna antalet gånger och buffrar sedan positionen', async () => {
    vi.useFakeTimers();
    h.apiRequest.mockRejectedValue(new Error('network down'));
    const p = sendPositionGlobal(mkPos(7), 2);
    await vi.runAllTimersAsync();
    await p;
    expect(h.apiRequest).toHaveBeenCalledTimes(3); // initialt + 2 retries
    const buf = readBuffer();
    expect(buf).toHaveLength(1);
    expect(buf[0].latitude).toBe(7);
  });

  it('slutar göra retry när ett försök lyckas', async () => {
    vi.useFakeTimers();
    h.apiRequest.mockRejectedValueOnce(new Error('blip')).mockResolvedValue(undefined);
    const p = sendPositionGlobal(mkPos(9), 2);
    await vi.runAllTimersAsync();
    await p;
    expect(h.apiRequest).toHaveBeenCalledTimes(2); // första misslyckas, retry lyckas
    expect(readBuffer()).toHaveLength(0);
  });
});
