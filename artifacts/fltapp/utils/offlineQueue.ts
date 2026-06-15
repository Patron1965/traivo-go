import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { apiRequest } from '../lib/query-client';

// OBS: Varumärkesneutral nyckel — byt INTE till "plannix-"/"traivo-"-prefix.
// Att byta nyckeln vid uppgradering töms köade osynkade åtgärder för fältanvändaren.
const QUEUE_KEY = '@offline_queue';

interface QueuedAction {
  id: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  body?: any;
  createdAt: string;
  retries: number;
}

class OfflineQueue {
  private queue: QueuedAction[] = [];
  private processing = false;

  async init() {
    try {
      const stored = await AsyncStorage.getItem(QUEUE_KEY);
      if (stored) this.queue = JSON.parse(stored);
    } catch (e) {
      console.log('Failed to load offline queue:', e);
    }

    NetInfo.addEventListener(state => {
      if (state.isConnected && this.queue.length > 0) {
        this.processQueue();
      }
    });
  }

  async add(action: Omit<QueuedAction, 'id' | 'createdAt' | 'retries'>) {
    const item: QueuedAction = {
      ...action,
      id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      createdAt: new Date().toISOString(),
      retries: 0,
    };
    this.queue.push(item);
    await this.save();
  }

  async processQueue(authToken?: string | null) {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;

    const netState = await NetInfo.fetch();
    if (!netState.isConnected) {
      this.processing = false;
      return;
    }

    // Snapshot the in-flight batch. `toProcess` holds the same object refs as
    // `this.queue`, so incrementing `retries` below mutates them in place.
    const toProcess = [...this.queue];
    // Track only the items to REMOVE (succeeded or retry-exhausted). We must not
    // rebuild the queue from a stale snapshot: actions appended during the await
    // loop (e.g. an "Ångra"/undo PATCH enqueued mid-flight) live only in the
    // live `this.queue` and would be lost if we did `this.queue = failed`.
    const removeIds = new Set<string>();

    for (const action of toProcess) {
      try {
        await apiRequest(action.method, action.url, action.body, authToken);
        removeIds.add(action.id);
        console.log(`[OfflineQueue] Processed: ${action.method} ${action.url}`);
      } catch (e) {
        action.retries += 1;
        if (action.retries >= 5) {
          removeIds.add(action.id);
          console.warn(`[OfflineQueue] Dropped after 5 retries: ${action.url}`);
        }
      }
    }

    // Drop processed/exhausted items by id while preserving FIFO order and any
    // actions enqueued during processing.
    this.queue = this.queue.filter(item => !removeIds.has(item.id));
    await this.save();
    this.processing = false;
  }

  private async save() {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
  }

  get pendingCount(): number {
    return this.queue.length;
  }
}

export const offlineQueue = new OfflineQueue();
