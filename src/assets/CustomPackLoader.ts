// ============================================================================
// krunked FEZ — Browser-Safe Custom Asset Pack Loader
// Supports:
// - Client-side parsing of user-supplied FEZ `.pak` archives (LZX/XNB/Ogg)
// - Pre-extracted `.png`, `.ogg`, `.wav`, and `manifest.json` files
// - Dev-mode probing of `/fez-assets/manifest.json` via Vite middleware
// ZERO Node-only imports (runs cleanly in browser and Node/Vitest).
// ============================================================================

import { extractPakEntry, parsePakArchive, parseXnb } from './xnbReader.ts';

export interface ManifestTextureEntry {
  file: string;
  sourcePak: string;
  sourceEntry: string;
  width: number;
  height: number;
  surfaceFormat: number;
  category: 'gomez' | 'trileset' | 'sky' | 'ui' | 'other';
}

export interface ManifestAudioEntry {
  file: string;
  sourcePak: string;
  sourceEntry: string;
  format: 'ogg' | 'wav';
  byteLength: number;
  category: 'music' | 'sfx';
  soundLevel?: number;
}

export interface ExtractedAssetManifest {
  version: number;
  generatedAt: string;
  source: {
    steamDir: string;
    steamPresent: boolean;
    gameVersion: string;
    readOnly: true;
  };
  textures: Record<string, ManifestTextureEntry>;
  audio: Record<string, ManifestAudioEntry>;
  counts: {
    totalAssets: number;
    textures: number;
    audio: number;
    music: number;
    sfx: number;
    gomezSprites: number;
    trileSets: number;
    skiesAndUi: number;
  };
}

export interface LoadedTextureAsset {
  key: string;
  width: number;
  height: number;
  canvas: HTMLCanvasElement | null;
  rgba?: Uint8ClampedArray;
  blob?: Blob;
  sourceUrl?: string;
}

export interface LoadedAudioAsset {
  key: string;
  url: string;
  mimeType: string;
  blob?: Blob;
  isObjectUrl: boolean;
}

export interface CustomPackLoadResult {
  ok: boolean;
  count: number;
  message: string;
  textures: Map<string, LoadedTextureAsset>;
  audio: Map<string, LoadedAudioAsset>;
}

// Logical mapping hints for retail FEZ PAK entry paths -> krunked FEZ keys
const PAK_AUDIO_ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^villageville\/bed$/, 'music/village'],
  [/^tree\/creatures$/, 'music/nature'],
  [/^pentatonics\/day$/, 'music/bell'],
  [/^industrial\/hub_dawn$/, 'music/industrial'],
  [/^ambience\/underground_drips$/, 'music/sewer'],
  [/^mines\/layer_one$/, 'music/lava'],
  [/^grave\/rain$/, 'music/graveyard'],
  [/^zuins\/zuins_01$/, 'music/zu'],
  [/^spire\/melody$/, 'music/observatory'],
  [/^cycle\/dorian_mainarp_8bars$/, 'music/clock'],
  [/^ambience\/memory_core$/, 'music/memory'],
  [/^sounds\/collects\/collectcubeshard$/, 'sfx/collect_bit'],
  [/^sounds\/collects\/bitchime$/, 'sfx/collect_cube'],
  [/^sounds\/collects\/collectkey$/, 'sfx/collect_key'],
  [/^sounds\/collects\/collectartifact$/, 'sfx/collect_artifact'],
  [/^sounds\/collects\/opentreasure$/, 'sfx/open_chest'],
  [/^sounds\/collects\/collectfez$/, 'sfx/fez_awaken'],
  [/^sounds\/nature\/watersplash$/, 'sfx/splash'],
  [/^sounds\/ui\/menu\/confirm$/, 'sfx/door_enter'],
  [/^sounds\/dot\/talk$/, 'sfx/dot_speak'],
  [/^sounds\/gomez\/jump$/, 'sfx/jump'],
  [/^sounds\/gomez\/land$/, 'sfx/land'],
  [/^sounds\/gomez\/turnleft$/, 'sfx/rotate_start'],
];

export function rgbaToCanvas(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(width, height);
    imgData.data.set(rgba);
    ctx.putImageData(imgData, 0, 0);
  }
  return canvas;
}

export async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') {
    return null;
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bmp, 0, 0);
      bmp.close();
      return canvas;
    } catch {
      // Fallback to HTMLImageElement below
    }
  }
  if (typeof URL === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image blob'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  if (typeof canvas.toBlob !== 'function') {
    return null;
  }
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

function normalizeLogicalKey(rawPath: string): string {
  const cleaned = rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/^\.fez-assets\//i, '')
    .replace(/^fez-assets\//i, '')
    .replace(/\.(png|ogg|wav|xnb)$/i, '')
    .trim()
    .toLowerCase();
  return cleaned;
}

function mapPakEntryToLogicalTextureKey(normalizedName: string): string | null {
  if (normalizedName.startsWith('trile sets/')) {
    const setName = normalizedName.slice('trile sets/'.length);
    return `trileset/${setName}`;
  }
  if (normalizedName.startsWith('character animations/gomez/')) {
    const anim = normalizedName.slice('character animations/gomez/'.length);
    return `gomez/${anim}`;
  }
  if (normalizedName.startsWith('other textures/')) {
    const tex = normalizedName.slice('other textures/'.length);
    return `ui/${tex}`;
  }
  if (normalizedName.startsWith('skies/')) {
    const sky = normalizedName.slice('skies/'.length);
    return `sky/${sky}`;
  }
  if (normalizedName.startsWith('background planes/')) {
    const bg = normalizedName.slice('background planes/'.length);
    return `bg/${bg}`;
  }
  return normalizedName;
}

function mapPakEntryToLogicalAudioKeys(normalizedName: string): string[] {
  const keys = [normalizedName];
  for (const [rx, alias] of PAK_AUDIO_ALIASES) {
    if (rx.test(normalizedName)) {
      keys.push(alias);
    }
  }
  return keys;
}

function createAudioObjectUrl(bytes: Uint8Array, mimeType: string): { url: string; blob: Blob; isObjectUrl: boolean } {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return { url: URL.createObjectURL(blob), blob, isObjectUrl: true };
  }
  return { url: `memory://${mimeType}/${bytes.byteLength}`, blob, isObjectUrl: false };
}

/**
 * Parses a single FEZ `.pak` buffer directly in the browser (or Node) using
 * clean-room `parsePakArchive` + `parseXnb`. Caps decoded entries for responsive
 * interactive loading while prioritizing key trile sets, sprites, UI, music, and SFX.
 */
export async function loadPakBufferIntoMaps(
  buffer: Uint8Array,
  textures: Map<string, LoadedTextureAsset>,
  audio: Map<string, LoadedAudioAsset>,
  maxDecodedEntries = 96,
): Promise<number> {
  const entries = parsePakArchive(buffer);
  let loaded = 0;

  // Prioritize known playable assets first
  const prioritized = entries.slice().sort((a, b) => {
    const score = (n: string): number => {
      if (n.startsWith('trile sets/standard') || n.startsWith('trile sets/tree')) return 0;
      if (n.startsWith('trile sets/')) return 1;
      if (n.startsWith('character animations/gomez/')) return 2;
      if (PAK_AUDIO_ALIASES.some(([rx]) => rx.test(n))) return 3;
      if (n.startsWith('other textures/')) return 4;
      if (n.startsWith('sounds/')) return 5;
      return 6;
    };
    return score(a.normalizedName) - score(b.normalizedName);
  });

  for (const entry of prioritized) {
    if (loaded >= maxDecodedEntries) break;
    try {
      const payload = extractPakEntry(buffer, entry);
      const parsed = parseXnb(payload);

      if (parsed.kind === 'texture2d') {
        const key = mapPakEntryToLogicalTextureKey(entry.normalizedName);
        if (!key) continue;
        const canvas = rgbaToCanvas(parsed.rgba, parsed.width, parsed.height);
        const blob = canvas ? (await canvasToPngBlob(canvas)) ?? undefined : undefined;
        textures.set(key, {
          key,
          width: parsed.width,
          height: parsed.height,
          canvas,
          rgba: parsed.rgba,
          blob,
        });
        loaded++;
      } else if (parsed.kind === 'generic' && parsed.embeddedTexture) {
        const key = mapPakEntryToLogicalTextureKey(entry.normalizedName);
        if (!key) continue;
        const tex = parsed.embeddedTexture;
        const canvas = rgbaToCanvas(tex.rgba, tex.width, tex.height);
        const blob = canvas ? (await canvasToPngBlob(canvas)) ?? undefined : undefined;
        textures.set(key, {
          key,
          width: tex.width,
          height: tex.height,
          canvas,
          rgba: tex.rgba,
          blob,
        });
        loaded++;
      } else if (parsed.kind === 'soundeffect') {
        const { url, blob, isObjectUrl } = createAudioObjectUrl(parsed.wavBytes, 'audio/wav');
        const keys = mapPakEntryToLogicalAudioKeys(entry.normalizedName);
        for (const k of keys) {
          audio.set(k, { key: k, url, mimeType: 'audio/wav', blob, isObjectUrl });
        }
        loaded++;
      } else if (parsed.kind === 'ogg') {
        const { url, blob, isObjectUrl } = createAudioObjectUrl(parsed.oggBytes, 'audio/ogg');
        const keys = mapPakEntryToLogicalAudioKeys(entry.normalizedName);
        for (const k of keys) {
          audio.set(k, { key: k, url, mimeType: 'audio/ogg', blob, isObjectUrl });
        }
        loaded++;
      }
    } catch {
      // Skip unsupported or non-media XNB types gracefully
    }
  }

  return loaded;
}

/**
 * Loads user-selected `FileList | File[]`: supports `.pak`, `.png`, `.ogg`, `.wav`, and `manifest.json`.
 */
export async function loadCustomPackFiles(
  files: FileList | File[],
): Promise<CustomPackLoadResult> {
  const fileArray = Array.from(files);
  const textures = new Map<string, LoadedTextureAsset>();
  const audio = new Map<string, LoadedAudioAsset>();

  if (fileArray.length === 0) {
    return {
      ok: false,
      count: 0,
      message: 'No files selected.',
      textures,
      audio,
    };
  }

  // First pass: look for manifest.json to map relative file paths -> logical keys
  const fileToTextureKey = new Map<string, string>();
  const fileToAudioKey = new Map<string, string>();

  for (const file of fileArray) {
    if (file.name.toLowerCase() === 'manifest.json') {
      try {
        const parsed = JSON.parse(await file.text()) as Partial<ExtractedAssetManifest>;
        if (parsed.textures) {
          for (const [key, entry] of Object.entries(parsed.textures)) {
            if (entry?.file) {
              const normFile = entry.file.replace(/\\/g, '/').toLowerCase();
              fileToTextureKey.set(normFile, key);
              const base = normFile.split('/').pop();
              if (base) fileToTextureKey.set(base, key);
            }
          }
        }
        if (parsed.audio) {
          for (const [key, entry] of Object.entries(parsed.audio)) {
            if (entry?.file) {
              const normFile = entry.file.replace(/\\/g, '/').toLowerCase();
              fileToAudioKey.set(normFile, key);
              const base = normFile.split('/').pop();
              if (base) fileToAudioKey.set(base, key);
            }
          }
        }
      } catch {
        // Ignore malformed manifest and fall back to filename keys
      }
    }
  }

  let totalLoaded = 0;
  let pakCount = 0;

  for (const file of fileArray) {
    const lowerName = file.name.toLowerCase();
    const relPath =
      ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name)
        .replace(/\\/g, '/')
        .toLowerCase();

    if (lowerName.endsWith('.pak')) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = await loadPakBufferIntoMaps(bytes, textures, audio);
        totalLoaded += decoded;
        pakCount++;
      } catch {
        // Continue loading other files
      }
    } else if (lowerName.endsWith('.png')) {
      const key =
        fileToTextureKey.get(relPath) ??
        fileToTextureKey.get(lowerName) ??
        normalizeLogicalKey(relPath);
      const canvas = await blobToCanvas(file);
      textures.set(key, {
        key,
        width: canvas?.width ?? 0,
        height: canvas?.height ?? 0,
        canvas,
        blob: file,
      });
      totalLoaded++;
    } else if (lowerName.endsWith('.ogg') || lowerName.endsWith('.wav')) {
      const mimeType = lowerName.endsWith('.ogg') ? 'audio/ogg' : 'audio/wav';
      const key =
        fileToAudioKey.get(relPath) ??
        fileToAudioKey.get(lowerName) ??
        normalizeLogicalKey(relPath);
      const url =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : `memory://${key}`;
      audio.set(key, {
        key,
        url,
        mimeType,
        blob: file,
        isObjectUrl: typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function',
      });
      totalLoaded++;
    }
  }

  const uniqueKeys = textures.size + audio.size;
  if (uniqueKeys === 0) {
    return {
      ok: false,
      count: 0,
      message: 'No supported FEZ .pak, .png, .ogg, or .wav assets found in selection.',
      textures,
      audio,
    };
  }

  const pakNote = pakCount > 0 ? ` (decoded from ${pakCount} .pak archive${pakCount > 1 ? 's' : ''})` : '';
  return {
    ok: true,
    count: uniqueKeys,
    message: `Loaded ${textures.size} textures & ${audio.size} audio keys${pakNote} (${totalLoaded} items).`,
    textures,
    audio,
  };
}

/**
 * Probes `/fez-assets/manifest.json` served by the Vite dev middleware (`vite.config.ts`).
 * Returns null cleanly when running in production, offline, or Node environments.
 */
export async function probeViteDevManifest(
  baseUrl = '/fez-assets',
): Promise<CustomPackLoadResult | null> {
  if (typeof fetch !== 'function') {
    return null;
  }

  try {
    const manifestUrl = `${baseUrl.replace(/\/$/, '')}/manifest.json`;
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) {
      return null;
    }
    const manifest = (await res.json()) as Partial<ExtractedAssetManifest>;
    if (!manifest || (!manifest.textures && !manifest.audio)) {
      return null;
    }

    const textures = new Map<string, LoadedTextureAsset>();
    const audio = new Map<string, LoadedAudioAsset>();
    const root = baseUrl.replace(/\/$/, '');

    if (manifest.textures) {
      const entries = Object.entries(manifest.textures);
      await Promise.all(
        entries.map(async ([key, meta]) => {
          if (!meta?.file) return;
          const fileUrl = `${root}/${meta.file.replace(/^\/+/, '')}`;
          try {
            const imgRes = await fetch(fileUrl);
            if (!imgRes.ok) return;
            const blob = await imgRes.blob();
            const canvas = await blobToCanvas(blob);
            textures.set(key, {
              key,
              width: canvas?.width ?? meta.width ?? 0,
              height: canvas?.height ?? meta.height ?? 0,
              canvas,
              sourceUrl: fileUrl,
            });
          } catch {
            // Skip missing individual texture file
          }
        }),
      );
    }

    if (manifest.audio) {
      for (const [key, meta] of Object.entries(manifest.audio)) {
        if (!meta?.file) continue;
        const fileUrl = `${root}/${meta.file.replace(/^\/+/, '')}`;
        audio.set(key, {
          key,
          url: fileUrl,
          mimeType: meta.format === 'ogg' ? 'audio/ogg' : 'audio/wav',
          isObjectUrl: false,
        });
      }
    }

    const count = textures.size + audio.size;
    if (count === 0) {
      return null;
    }

    return {
      ok: true,
      count,
      message: `Mounted local dev pack from ${manifestUrl} (${textures.size} textures, ${audio.size} audio).`,
      textures,
      audio,
    };
  } catch {
    return null;
  }
}
