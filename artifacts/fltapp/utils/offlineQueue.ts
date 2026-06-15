import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';
import { apiRequest, queryClient } from '../lib/query-client';

// OBS: Varumärkesneutrala nycklar — byt INTE till "plannix-"/"traivo-"-prefix.
// Att byta nyckeln vid uppgradering töms köade osynkade åtgärder för fältanvändaren.
const QUEUE_KEY = '@offline_queue';
const AUDIT_KEY = '@offline_conflict_audit';
const MAX_RETRIES = 5;
const MAX_AUDIT = 100;

export interface ConflictSnapshot {
  status?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface QueuedActionMetadata {
  /** Logisk entitet som åtgärden rör, t.ex. 'order'. */
  entityType?: string;
  entityId?: string;
  /** Människoläsbar etikett (svenska) som visas i konfliktdialogen. */
  actionLabel?: string;
  /** Serverläget åtgärden baserades på, används för optimistlås-/konfliktkontroll. */
  baseSnapshot?: ConflictSnapshot;
  /** Om "Behåll mitt" (force-override) ska erbjudas vid konflikt. */
  allowOverride?: boolean;
}

export interface ConflictInfo {
  entityType?: string;
  entityId?: string;
  server?: any;
  mine?: any;
  base?: any;
  reason?: string;
}

export type QueuedActionState = 'pending' | 'conflict';

export interface QueuedAction {
  id: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  body?: any;
  createdAt: string;
  retries: number;
  state: QueuedActionState;
  /** Sammanslagningsnyckel: idempotenta uppdateringar med samma nyckel slås ihop. */
  dedupeKey?: string;
  metadata?: QueuedActionMetadata;
  conflict?: ConflictInfo;
}

export type ConflictResolution = 'keepMine' | 'acceptTheirs';

export interface ConflictAuditEntry {
  id: string;
  at: string;
  entityType?: string;
  entityId?: string;
  actionLabel?: string;
  resolution: ConflictResolution;
  reason?: string;
}

type AddInput = {
  method: QueuedAction['method'];
  url: string;
  body?: any;
  dedupeKey?: string;
  metadata?: QueuedActionMetadata;
};

function genId(prefix = 'q'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeLoaded(a: any): QueuedAction {
  return {
    ...a,
    retries: typeof a.retries === 'number' ? a.retries : 0,
    state: a.state === 'conflict' ? 'conflict' : 'pending',
  };
}

function extractConflict(e: any, action: QueuedAction): ConflictInfo {
  const fromBody = e?.body?.conflict;
  if (fromBody && typeof fromBody === 'object') return fromBody;
  return {
    entityType: action.metadata?.entityType,
    entityId: action.metadata?.entityId,
    base: action.metadata?.baseSnapshot,
    mine: action.body,
    reason: e?.message ?? 'Konflikt upptäckt.',
  };
}

/**
 * Den enda offline-mutationskön i appen. Hanterar enqueue/dequeue/retry/dedupe
 * samt HTTP 409-konflikter (paus + lösning). Foto-uppladdningar går medvetet via
 * `photoUploadQueue` och ska INTE läggas här (binära payloads).
 */
class OfflineQueue {
  private queue: QueuedAction[] = [];
  private processing = false;
  private initialized = false;
  private pendingListeners = new Set<(count: number) => void>();
  private conflictListeners = new Set<(conflicts: QueuedAction[]) => void>();

  /** Idempotent. Laddar kön och kopplar reconnect-lyssnare (en gång). */
  async init() {
    if (this.initialized) {
      this.processQueue();
      return;
    }
    this.initialized = true;

    try {
      const stored = await AsyncStorage.getItem(QUEUE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.queue = Array.isArray(parsed) ? parsed.map(normalizeLoaded) : [];
      }
    } catch (e) {
      console.log('Failed to load offline queue:', e);
    }

    this.notifyPending();
    if (this.getConflicts().length > 0) this.notifyConflict();

    NetInfo.addEventListener(state => {
      if (state.isConnected) this.processQueue();
    });

    AppState.addEventListener('change', state => {
      if (state === 'active') this.processQueue();
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('online', () => this.processQueue());
    }

    this.processQueue();
  }

  /**
   * Lägg till en åtgärd i kön. Icke-POST-åtgärder dedupliceras på `method:url`
   * (eller en explicit `dedupeKey`): en befintlig väntande post med samma nyckel
   * uppdateras på plats med den senaste bodyn men behåller sitt id/createdAt så
   * FIFO-ordningen och identiteten är stabila. POST behålls distinkta som standard.
   */
  async add(action: AddInput): Promise<string> {
    const dedupeKey = action.dedupeKey
      ?? (action.method !== 'POST' ? `${action.method}:${action.url}` : undefined);

    if (dedupeKey) {
      const existing = this.queue.find(
        i => i.dedupeKey === dedupeKey && i.state === 'pending',
      );
      if (existing) {
        existing.method = action.method;
        existing.url = action.url;
        existing.body = action.body;
        if (action.metadata) existing.metadata = action.metadata;
        existing.retries = 0;
        await this.save();
        return existing.id;
      }
    }

    const item: QueuedAction = {
      id: genId(),
      method: action.method,
      url: action.url,
      body: action.body,
      createdAt: new Date().toISOString(),
      retries: 0,
      state: 'pending',
      dedupeKey,
      metadata: action.metadata,
    };
    this.queue.push(item);
    await this.save();
    return item.id;
  }

  /**
   * Köa en åtgärd som redan har stött på en konflikt online (omedelbar 409). Den
   * läggs i kön men markeras direkt 'conflict' så konfliktlösaren tar över i
   * stället för att åtgärden replayas eller släpps tyst.
   */
  async addAsConflict(action: AddInput, conflict?: ConflictInfo | null): Promise<string> {
    const id = await this.add(action);
    const item = this.queue.find(i => i.id === id);
    if (item) {
      item.state = 'conflict';
      item.conflict = conflict ?? extractConflict({ body: { conflict } }, item);
      await this.save();
      this.notifyConflict();
    }
    return id;
  }

  async processQueue(authToken?: string | null) {
    if (this.processing) return;
    if (this.getPendingCount() === 0) return;
    this.processing = true;

    try {
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) return;

      // Snapshot endast väntande poster. `toProcess` delar objekt-referenser med
      // `this.queue`, så mutationer (retries/state) nedan slår igenom direkt.
      const toProcess = this.queue.filter(i => i.state === 'pending');
      const removeIds = new Set<string>();
      let conflictDetected = false;

      for (const action of toProcess) {
        // Posten kan ha lösts/tagits bort under await-loopen.
        if (action.state !== 'pending') continue;
        try {
          await apiRequest(action.method, action.url, action.body, authToken);
          removeIds.add(action.id);
          console.log(`[OfflineQueue] Processed: ${action.method} ${action.url}`);
        } catch (e: any) {
          if (e?.status === 409) {
            // Konflikt: pausa posten (varken retry eller drop) och låt
            // konfliktlösaren visa "Behåll mitt / Acceptera ändring / Visa båda".
            action.state = 'conflict';
            action.conflict = extractConflict(e, action);
            conflictDetected = true;
            console.warn(`[OfflineQueue] Conflict (409): ${action.url}`);
          } else {
            action.retries += 1;
            if (action.retries >= MAX_RETRIES) {
              removeIds.add(action.id);
              console.warn(`[OfflineQueue] Dropped after ${MAX_RETRIES} retries: ${action.url}`);
            }
          }
        }
      }

      // Ta bort klara/utmattade poster per id, behåll FIFO-ordning och poster som
      // köats under processningen (rebuild från en stale snapshot förbjuden).
      this.queue = this.queue.filter(item => !removeIds.has(item.id));
      await this.save();
      if (conflictDetected) this.notifyConflict();
    } finally {
      this.processing = false;
    }
  }

  /**
   * Lös en konflikt:
   *  - 'keepMine'     → replaya med force/keep_mine-flaggor, logga revision.
   *  - 'acceptTheirs' → släng min åtgärd, invalidera queries så serverns läge antas.
   */
  async resolveConflict(id: string, resolution: ConflictResolution, authToken?: string | null) {
    const item = this.queue.find(i => i.id === id);
    if (!item || item.state !== 'conflict') return;

    if (resolution === 'acceptTheirs') {
      this.queue = this.queue.filter(i => i.id !== id);
      await this.save();
      await this.recordAudit(item, 'acceptTheirs');
      this.invalidateForEntity(item);
      this.notifyConflict();
      return;
    }

    const forcedBody = {
      ...(item.body ?? {}),
      force: true,
      conflictResolution: 'keep_mine',
    };
    try {
      await apiRequest(item.method, item.url, forcedBody, authToken);
      this.queue = this.queue.filter(i => i.id !== id);
      await this.save();
      await this.recordAudit(item, 'keepMine');
      this.invalidateForEntity(item);
      this.notifyConflict();
    } catch {
      // Force-replayen misslyckades (t.ex. offline igen). Återgå till 'pending'
      // med force-bodyn så den ordinarie replayen tar den senare utan ny 409.
      item.state = 'pending';
      item.body = forcedBody;
      item.conflict = undefined;
      item.retries = 0;
      await this.save();
      this.notifyConflict();
    }
  }

  private async recordAudit(item: QueuedAction, resolution: ConflictResolution) {
    const entry: ConflictAuditEntry = {
      id: genId('audit'),
      at: new Date().toISOString(),
      entityType: item.metadata?.entityType ?? item.conflict?.entityType,
      entityId: item.metadata?.entityId ?? item.conflict?.entityId,
      actionLabel: item.metadata?.actionLabel,
      resolution,
      reason: item.conflict?.reason,
    };
    try {
      const raw = await AsyncStorage.getItem(AUDIT_KEY);
      const log: ConflictAuditEntry[] = raw ? JSON.parse(raw) : [];
      log.push(entry);
      while (log.length > MAX_AUDIT) log.shift();
      await AsyncStorage.setItem(AUDIT_KEY, JSON.stringify(log));
    } catch {}
    // Bästa-möjliga serverlogg; får aldrig blockera lösningen.
    apiRequest('POST', '/api/mobile/sync/audit', {
      entityType: entry.entityType,
      entityId: entry.entityId,
      actionLabel: entry.actionLabel,
      resolution: entry.resolution,
      reason: entry.reason,
      clientAuditId: entry.id,
      at: entry.at,
    }).catch(() => {});
  }

  private invalidateForEntity(item: QueuedAction) {
    try {
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/my-orders'] });
      queryClient.invalidateQueries({ queryKey: ['/api/mobile/summary'] });
      const entityId = item.metadata?.entityId ?? item.conflict?.entityId;
      if (entityId) {
        queryClient.invalidateQueries({ queryKey: [`/api/mobile/v2/orders/${entityId}`] });
        queryClient.invalidateQueries({ queryKey: [`/api/mobile/orders/${entityId}`] });
      }
    } catch {}
  }

  private async save() {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    this.notifyPending();
  }

  // --- Prenumerationer / läsare ---

  subscribePending(listener: (count: number) => void): () => void {
    this.pendingListeners.add(listener);
    listener(this.getPendingCount());
    return () => { this.pendingListeners.delete(listener); };
  }

  subscribeConflict(listener: (conflicts: QueuedAction[]) => void): () => void {
    this.conflictListeners.add(listener);
    listener(this.getConflicts());
    return () => { this.conflictListeners.delete(listener); };
  }

  getPendingCount(): number {
    return this.queue.filter(i => i.state === 'pending').length;
  }

  getConflicts(): QueuedAction[] {
    return this.queue.filter(i => i.state === 'conflict');
  }

  /** Bakåtkompatibel getter (motsvarar getPendingCount). */
  get pendingCount(): number {
    return this.getPendingCount();
  }

  private notifyPending() {
    const c = this.getPendingCount();
    this.pendingListeners.forEach(fn => fn(c));
  }

  private notifyConflict() {
    const conflicts = this.getConflicts();
    this.conflictListeners.forEach(fn => fn(conflicts));
  }
}

export const offlineQueue = new OfflineQueue();
