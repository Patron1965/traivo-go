import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system';
import { apiRequest } from '../lib/query-client';

// Dedicated outbox for order/task photos. Photos are large base64 blobs, so we
// must NOT push them through the generic AsyncStorage-backed offlineQueue (it
// would bloat AsyncStorage and risk corruption). Instead the compressed JPEG is
// stored as a file under documentDirectory/photo-outbox/<clientId>.jpg and only
// a small metadata manifest lives in AsyncStorage. base64 is read just-in-time
// at upload. The server dedups on client_id (ON CONFLICT DO NOTHING), so a
// retry after a lost response can never create a duplicate row.

export type PhotoTag = 'fore' | 'under' | 'efter' | 'avvikelse';

// OBS: Varumärkesneutral nyckel — byt INTE prefix vid uppgradering, då töms
// köade osynkade foton för fältanvändaren.
const MANIFEST_KEY = '@photo_outbox_v1';
const OUTBOX_DIR = `${FileSystem.documentDirectory ?? ''}photo-outbox/`;
const MAX_RETRIES = 5;

export interface OutboxPhotoMeta {
  clientId: string;
  orderId: string;
  taskRef?: string | null;
  contextLabel?: string | null;
  tag?: PhotoTag | null;
  fileName: string;
  createdAt: string;
  retries: number;
}

export type UploadResultStatus = 'uploaded' | 'queued' | 'failed';

interface EnqueueParams {
  clientId: string;
  orderId: string;
  uri: string;
  taskRef?: string | null;
  contextLabel?: string | null;
  tag?: PhotoTag | null;
}

class PhotoUploadQueue {
  private manifest: OutboxPhotoMeta[] = [];
  private processing = false;
  private initialized = false;

  async init() {
    if (this.initialized) return;
    this.initialized = true;
    try {
      const stored = await AsyncStorage.getItem(MANIFEST_KEY);
      if (stored) this.manifest = JSON.parse(stored);
    } catch (e) {
      console.log('[PhotoOutbox] Failed to load manifest:', e);
    }
    await this.ensureDir();

    NetInfo.addEventListener(state => {
      if (state.isConnected && this.manifest.length > 0) {
        this.processOutbox();
      }
    });
  }

  private async ensureDir() {
    if (!FileSystem.documentDirectory) return;
    try {
      const info = await FileSystem.getInfoAsync(OUTBOX_DIR);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(OUTBOX_DIR, { intermediates: true });
      }
    } catch (e) {
      console.log('[PhotoOutbox] Failed to ensure dir:', e);
    }
  }

  // Copy the compressed JPEG into the outbox and record its metadata. Idempotent
  // per clientId: enqueuing the same clientId twice is a no-op.
  async enqueuePhoto(params: EnqueueParams): Promise<void> {
    await this.init();
    if (this.manifest.some(m => m.clientId === params.clientId)) return;

    await this.ensureDir();
    const fileName = `${params.clientId}.jpg`;
    const dest = `${OUTBOX_DIR}${fileName}`;
    try {
      await FileSystem.copyAsync({ from: params.uri, to: dest });
    } catch (e) {
      console.log('[PhotoOutbox] Failed to copy photo into outbox:', e);
      throw new Error('Kunde inte spara fotot lokalt.');
    }

    this.manifest.push({
      clientId: params.clientId,
      orderId: params.orderId,
      taskRef: params.taskRef ?? null,
      contextLabel: params.contextLabel ?? null,
      tag: params.tag ?? null,
      fileName,
      createdAt: new Date().toISOString(),
      retries: 0,
    });
    await this.save();
  }

  // Remove a queued photo (e.g. swipe-to-delete before it has uploaded).
  async removePhoto(clientId: string): Promise<void> {
    const entry = this.manifest.find(m => m.clientId === clientId);
    if (entry) await this.deleteFile(entry.fileName);
    this.manifest = this.manifest.filter(m => m.clientId !== clientId);
    await this.save();
  }

  private async deleteFile(fileName: string) {
    try {
      await FileSystem.deleteAsync(`${OUTBOX_DIR}${fileName}`, { idempotent: true });
    } catch (e) {
      console.log('[PhotoOutbox] Failed to delete file:', e);
    }
  }

  // Attempt to upload everything in the outbox, grouped per order. Returns a map
  // of clientId -> final status for this pass so the caller can update UI.
  async processOutbox(token?: string | null): Promise<Map<string, UploadResultStatus>> {
    const results = new Map<string, UploadResultStatus>();
    await this.init();
    if (this.processing || this.manifest.length === 0) return results;

    const netState = await NetInfo.fetch();
    if (!netState.isConnected) {
      this.manifest.forEach(m => results.set(m.clientId, 'queued'));
      return results;
    }

    this.processing = true;
    try {
      // Group by order so each request is a batch upsert.
      const byOrder = new Map<string, OutboxPhotoMeta[]>();
      for (const entry of this.manifest) {
        const list = byOrder.get(entry.orderId) ?? [];
        list.push(entry);
        byOrder.set(entry.orderId, list);
      }

      const removeIds = new Set<string>();

      for (const [orderId, entries] of byOrder) {
        const photos: any[] = [];
        const usable: OutboxPhotoMeta[] = [];
        for (const entry of entries) {
          try {
            const base64Data = await FileSystem.readAsStringAsync(
              `${OUTBOX_DIR}${entry.fileName}`,
              { encoding: FileSystem.EncodingType.Base64 },
            );
            photos.push({
              clientId: entry.clientId,
              base64Data,
              tag: entry.tag ?? undefined,
              taskRef: entry.taskRef ?? undefined,
              contextLabel: entry.contextLabel ?? undefined,
            });
            usable.push(entry);
          } catch (e) {
            // File missing/corrupt — can't ever upload it. Drop it.
            console.log('[PhotoOutbox] Missing local file, dropping:', entry.clientId);
            removeIds.add(entry.clientId);
            results.set(entry.clientId, 'failed');
          }
        }

        if (photos.length === 0) continue;

        try {
          const res = await apiRequest('POST', `/api/mobile/orders/${orderId}/photos`, { photos }, token);
          // uploaded includes both freshly-inserted and duplicate rows; both mean
          // the server has the photo, so we can safely delete the local copy.
          const uploadedIds = new Set<string>((res?.uploaded ?? []).map((u: any) => u.clientId));
          const errored = new Map<string, string>(
            (res?.errors ?? []).map((er: any) => [er.clientId, er.error]),
          );
          for (const entry of usable) {
            if (uploadedIds.has(entry.clientId)) {
              removeIds.add(entry.clientId);
              results.set(entry.clientId, 'uploaded');
            } else if (errored.has(entry.clientId)) {
              // Validation failure (too large / malformed) — permanent. Drop so
              // it doesn't loop forever.
              removeIds.add(entry.clientId);
              results.set(entry.clientId, 'failed');
            } else {
              results.set(entry.clientId, 'queued');
            }
          }
        } catch (e: any) {
          // A batch-level throw is NEVER treated as permanent here: an expired
          // token (401), a transient access-check outage the server now reports
          // as 503, a 403, or a network failure must all keep the photos queued
          // so a reconnect/reauth can still upload them. Photos are only dropped
          // permanently via explicit per-photo validation errors (above), a
          // missing local file, or exhausting the retry cap. This is what
          // guarantees "offline upload with no data loss".
          for (const entry of usable) {
            entry.retries += 1;
            if (entry.retries >= MAX_RETRIES) {
              removeIds.add(entry.clientId);
              results.set(entry.clientId, 'failed');
            } else {
              results.set(entry.clientId, 'queued');
            }
          }
        }
      }

      // Delete the local file for everything we're removing (uploaded, dropped,
      // or retry-exhausted all no longer need their cached copy), then drop them
      // from the manifest.
      for (const entry of this.manifest) {
        if (removeIds.has(entry.clientId)) {
          await this.deleteFile(entry.fileName);
        }
      }
      this.manifest = this.manifest.filter(m => !removeIds.has(m.clientId));
      await this.save();
    } finally {
      this.processing = false;
    }

    return results;
  }

  private async save() {
    try {
      await AsyncStorage.setItem(MANIFEST_KEY, JSON.stringify(this.manifest));
    } catch (e) {
      console.log('[PhotoOutbox] Failed to save manifest:', e);
    }
  }

  get pendingCount(): number {
    return this.manifest.length;
  }

  pendingForOrder(orderId: string): number {
    return this.manifest.filter(m => m.orderId === orderId).length;
  }
}

export const photoUploadQueue = new PhotoUploadQueue();
