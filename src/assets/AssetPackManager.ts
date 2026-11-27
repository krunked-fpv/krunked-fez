// ============================================================================
// krunked FEZ — AssetPackManager (AssetPackProvider)
// Manages live Built-In <-> Custom Asset Pack hot-swapping, IndexedDB blob
// persistence (`krunked_fez_packs_v1`, safely guarded in Node/non-IDB envs),
// and local Vite dev `/fez-assets/manifest.json` probing.
// ============================================================================

import type { AssetPackMode, AssetPackProvider, TrileSetId } from '../contracts/index.ts';
import {
  blobToCanvas,
  loadCustomPackFiles,
  probeViteDevManifest,
  type LoadedAudioAsset,
  type LoadedTextureAsset,
} from './CustomPackLoader.ts';

const IDB_NAME = 'krunked_fez_packs_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'assets';
const BUILTIN_KEY_COUNT = 107;

interface PersistedPackRecord {
  id: string;
  kind: 'texture' | 'audio';
  key: string;
  mimeType: string;
  width?: number;
  height?: number;
  blob: Blob;
}

const TRILESET_FALLBACKS: Partial<Record<TrileSetId, TrileSetId>> = {
  village: 'standard',
  coastal: 'standard',
  bell: 'standard',
  observatory: 'zu',
  clock: 'zu',
};

function hasIndexedDb(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.indexedDB !== 'undefined';
}

function openPackDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }
  return new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveRecordsToIndexedDb(records: PersistedPackRecord[]): Promise<void> {
  if (records.length === 0) return;
  const db = await openPackDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const rec of records) {
        store.put(rec);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function loadRecordsFromIndexedDb(): Promise<PersistedPackRecord[]> {
  const db = await openPackDb();
  if (!db) return [];

  return new Promise<PersistedPackRecord[]>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        resolve((req.result as PersistedPackRecord[]) ?? []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function clearIndexedDb(): Promise<void> {
  const db = await openPackDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export class AssetPackManager implements AssetPackProvider {
  private mode: AssetPackMode = 'builtin';
  private readonly textures = new Map<string, LoadedTextureAsset>();
  private readonly audio = new Map<string, LoadedAudioAsset>();
  private readonly listeners = new Set<() => void>();

  public getMode(): AssetPackMode {
    return this.mode;
  }

  public isCustomAvailable(): boolean {
    return this.textures.size > 0 || this.audio.size > 0;
  }

  public getLoadedKeyCount(): number {
    if (this.mode === 'custom' && this.isCustomAvailable()) {
      return this.textures.size + this.audio.size;
    }
    return BUILTIN_KEY_COUNT;
  }

  public getCustomKeyCount(): number {
    return this.textures.size + this.audio.size;
  }

  public async setMode(mode: AssetPackMode): Promise<boolean> {
    if (mode === 'custom' && !this.isCustomAvailable()) {
      return false;
    }
    if (this.mode === mode) {
      return true;
    }
    this.mode = mode;
    this.notifyListeners();
    return true;
  }

  public async loadCustomFiles(
    files: FileList | File[],
  ): Promise<{ ok: boolean; count: number; message: string }> {
    const result = await loadCustomPackFiles(files);
    if (!result.ok) {
      return { ok: false, count: 0, message: result.message };
    }

    this.replaceAssets(result.textures, result.audio);
    await this.persistCurrentBlobs();
    this.notifyListeners();

    return {
      ok: true,
      count: result.count,
      message: result.message,
    };
  }

  /**
   * Probes Vite's local `/fez-assets/manifest.json` middleware for extracted local retail assets.
   * Returns true if a local dev pack was mounted.
   */
  public async probeLocalDevAssets(baseUrl = '/fez-assets'): Promise<boolean> {
    const result = await probeViteDevManifest(baseUrl);
    if (!result || !result.ok) {
      return false;
    }
    this.replaceAssets(result.textures, result.audio);
    this.notifyListeners();
    return true;
  }

  /**
   * Restores previously imported custom pack blobs from IndexedDB (`krunked_fez_packs_v1`).
   */
  public async restoreFromStorage(): Promise<boolean> {
    const records = await loadRecordsFromIndexedDb();
    if (records.length === 0) {
      return false;
    }

    const restoredTextures = new Map<string, LoadedTextureAsset>();
    const restoredAudio = new Map<string, LoadedAudioAsset>();

    for (const rec of records) {
      if (rec.kind === 'texture') {
        const canvas = await blobToCanvas(rec.blob);
        restoredTextures.set(rec.key, {
          key: rec.key,
          width: canvas?.width ?? rec.width ?? 0,
          height: canvas?.height ?? rec.height ?? 0,
          canvas,
          blob: rec.blob,
        });
      } else if (rec.kind === 'audio') {
        const isObj = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
        const url = isObj ? URL.createObjectURL(rec.blob) : `memory://${rec.key}`;
        restoredAudio.set(rec.key, {
          key: rec.key,
          url,
          mimeType: rec.mimeType,
          blob: rec.blob,
          isObjectUrl: isObj,
        });
      }
    }

    if (restoredTextures.size === 0 && restoredAudio.size === 0) {
      return false;
    }

    this.replaceAssets(restoredTextures, restoredAudio);
    this.notifyListeners();
    return true;
  }

  /**
   * Programmatic registration helper (useful for headless tests and in-memory packs).
   */
  public registerCustomAssets(
    textures?: Iterable<LoadedTextureAsset>,
    audio?: Iterable<LoadedAudioAsset>,
  ): void {
    if (textures) {
      for (const tex of textures) {
        this.textures.set(tex.key.toLowerCase(), tex);
      }
    }
    if (audio) {
      for (const snd of audio) {
        this.audio.set(snd.key.toLowerCase(), snd);
      }
    }
    this.notifyListeners();
  }

  public async clearCustomPack(): Promise<void> {
    this.revokeObjectUrls();
    this.textures.clear();
    this.audio.clear();
    this.mode = 'builtin';
    await clearIndexedDb();
    this.notifyListeners();
  }

  public getCustomTextureCanvas(logicalKey: string): HTMLCanvasElement | null {
    if (this.mode !== 'custom') {
      return null;
    }
    const norm = logicalKey.toLowerCase();
    return this.textures.get(norm)?.canvas ?? null;
  }

  public getTrileSetTexture(setId: TrileSetId): HTMLCanvasElement | null {
    if (this.mode !== 'custom') {
      return null;
    }
    const direct =
      this.textures.get(`trileset/${setId}`)?.canvas ??
      this.textures.get(setId)?.canvas ??
      null;
    if (direct) return direct;

    const fallbackId = TRILESET_FALLBACKS[setId];
    if (fallbackId) {
      return this.textures.get(`trileset/${fallbackId}`)?.canvas ?? null;
    }
    return this.textures.get('trileset/standard')?.canvas ?? null;
  }

  public getCustomAudioUrl(logicalKey: string): string | null {
    if (this.mode !== 'custom') {
      return null;
    }
    const norm = logicalKey.toLowerCase();
    return this.audio.get(norm)?.url ?? null;
  }

  public onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public dispose(): void {
    this.revokeObjectUrls();
    this.textures.clear();
    this.audio.clear();
    this.listeners.clear();
  }

  private replaceAssets(
    nextTextures: Map<string, LoadedTextureAsset>,
    nextAudio: Map<string, LoadedAudioAsset>,
  ): void {
    this.revokeObjectUrls();
    this.textures.clear();
    this.audio.clear();

    for (const [k, v] of nextTextures) {
      this.textures.set(k.toLowerCase(), v);
    }
    for (const [k, v] of nextAudio) {
      this.audio.set(k.toLowerCase(), v);
    }
  }

  private revokeObjectUrls(): void {
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
      return;
    }
    const seen = new Set<string>();
    for (const item of this.audio.values()) {
      if (item.isObjectUrl && !seen.has(item.url)) {
        seen.add(item.url);
        try {
          URL.revokeObjectURL(item.url);
        } catch {
          // Ignore revocation errors
        }
      }
    }
  }

  private async persistCurrentBlobs(): Promise<void> {
    if (!hasIndexedDb()) return;
    const records: PersistedPackRecord[] = [];

    for (const [key, tex] of this.textures) {
      if (!tex.blob) continue;
      records.push({
        id: `tex:${key}`,
        kind: 'texture',
        key,
        mimeType: tex.blob.type || 'image/png',
        width: tex.width,
        height: tex.height,
        blob: tex.blob,
      });
    }

    for (const [key, snd] of this.audio) {
      if (!snd.blob) continue;
      records.push({
        id: `aud:${key}`,
        kind: 'audio',
        key,
        mimeType: snd.mimeType,
        blob: snd.blob,
      });
    }

    await saveRecordsToIndexedDb(records);
  }

  private notifyListeners(): void {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {
        // Never allow one subscriber error to block others
      }
    }
  }
}
