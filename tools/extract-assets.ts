// ============================================================================
// krunked FEZ — Read-Only Retail Asset Extractor (`npm run extract`)
// STRICTLY READ-ONLY against Steam FEZ (`C:\Program Files (x86)\Steam\steamapps\common\FEZ`).
// Decodes representative retail FEZ textures (PNG via pure-TS + node:zlib),
// Ogg Vorbis music tracks, and XNA SoundEffect WAVs into gitignored `.fez-assets/`
// and emits `.fez-assets/manifest.json` with 1:1 logical asset keys.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import {
  extractPakEntry,
  parsePakArchive,
  parseXnb,
  type PakEntry,
} from '../src/assets/xnbReader.ts';
import type {
  ExtractedAssetManifest,
  ManifestAudioEntry,
  ManifestTextureEntry,
} from '../src/assets/CustomPackLoader.ts';

const DEFAULT_STEAM_FEZ_DIR = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\FEZ';
const STEAM_FEZ_DIR = process.env.FEZ_STEAM_DIR || DEFAULT_STEAM_FEZ_DIR;
const CONTENT_DIR = path.join(STEAM_FEZ_DIR, 'Content');
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, '.fez-assets');

// ============================================================================
// PURE-TS MINIMAL PNG ENCODER (Zero extra npm dependencies, uses node:zlib)
// ============================================================================

const CRC32_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[n] = c >>> 0;
}

function crc32(chunks: Uint8Array[]): number {
  let crc = 0xffffffff;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.byteLength; i++) {
      crc = CRC32_TABLE[(crc ^ chunk[i]) & 0xff] ^ (crc >>> 8);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    typeBytes[i] = type.charCodeAt(i);
  }
  const chunk = new Uint8Array(12 + data.byteLength);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.byteLength, false);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.byteLength, crc32([typeBytes, data]), false);
  return chunk;
}

function encodePngRgba(width: number, height: number, rgba: Uint8ClampedArray): Uint8Array {
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const rawScanlines = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y++) {
    const dstOff = y * (1 + stride);
    rawScanlines[dstOff] = 0; // filter None
    rawScanlines.set(rgba.subarray(y * stride, (y + 1) * stride), dstOff + 1);
  }
  const compressed = new Uint8Array(deflateSync(rawScanlines, { level: 6 }));

  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', compressed);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(
    signature.byteLength + ihdrChunk.byteLength + idatChunk.byteLength + iendChunk.byteLength,
  );
  let pos = 0;
  out.set(signature, pos);
  pos += signature.byteLength;
  out.set(ihdrChunk, pos);
  pos += ihdrChunk.byteLength;
  out.set(idatChunk, pos);
  pos += idatChunk.byteLength;
  out.set(iendChunk, pos);
  return out;
}

// ============================================================================
// SOUNDLEVELS.SDL READ-ONLY PARSER
// ============================================================================

function parseSoundLevels(sdlPath: string): Map<string, number> {
  const map = new Map<string, number>();
  if (!fs.existsSync(sdlPath)) return map;
  const text = fs.readFileSync(sdlPath, 'utf-8');
  const rx = /sound\s+key="([^"]+)"\s*\{\s*level\s+([0-9.]+)F?\s*\}/gi;
  let match: RegExpExecArray | null;
  while ((match = rx.exec(text)) !== null) {
    const normKey = `sounds/${match[1].replace(/\\/g, '/').toLowerCase()}`;
    const level = Number.parseFloat(match[2]);
    if (Number.isFinite(level)) {
      map.set(normKey, level);
    }
  }
  return map;
}

// ============================================================================
// CURATED RETAIL ASSET EXTRACTION TARGETS (Fast, 1:1 Logical Mapping)
// ============================================================================

interface TextureTarget {
  logicalKey: string;
  outRelPath: string;
  pakName: 'Essentials.pak' | 'Other.pak' | 'Updates.pak';
  entryName: string;
  category: ManifestTextureEntry['category'];
}

interface AudioTarget {
  logicalKey: string;
  outRelPath: string;
  pakName: 'Essentials.pak' | 'Other.pak' | 'Music.pak';
  entryName: string;
  category: ManifestAudioEntry['category'];
}

const TEXTURE_TARGETS: readonly TextureTarget[] = [
  // Key Gomez sprites (AnimatedTexture embedded RGBA32)
  {
    logicalKey: 'gomez/idle',
    outRelPath: 'textures/gomez/idle.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/idlewink',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/walk',
    outRelPath: 'textures/gomez/walk.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/walk',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/run',
    outRelPath: 'textures/gomez/run.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/run',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/jump',
    outRelPath: 'textures/gomez/jump.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/jump',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/climbfront',
    outRelPath: 'textures/gomez/climbfront.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/climbfront',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/swim',
    outRelPath: 'textures/gomez/swim.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/swim',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/teeter',
    outRelPath: 'textures/gomez/teeter.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/teeter',
    category: 'gomez',
  },
  {
    logicalKey: 'gomez/cornerledgegrab',
    outRelPath: 'textures/gomez/cornerledgegrab.png',
    pakName: 'Other.pak',
    entryName: 'character animations/gomez/cornerledgegrab',
    category: 'gomez',
  },

  // Key TrileSet texture atlases (embedded Texture2D inside TrileSetReader)
  {
    logicalKey: 'trileset/standard',
    outRelPath: 'textures/trilesets/standard.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/standard',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/tree',
    outRelPath: 'textures/trilesets/tree.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/tree',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/industrial',
    outRelPath: 'textures/trilesets/industrial.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/industrial',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/sewer',
    outRelPath: 'textures/trilesets/sewer.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/sewer',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/lava',
    outRelPath: 'textures/trilesets/lava.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/lava',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/grave',
    outRelPath: 'textures/trilesets/grave.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/grave',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/zu',
    outRelPath: 'textures/trilesets/zu.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/zu',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/cmycave',
    outRelPath: 'textures/trilesets/cmycave.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/cmycave',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/new_mines',
    outRelPath: 'textures/trilesets/new_mines.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/new_mines',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/pyramid',
    outRelPath: 'textures/trilesets/pyramid.png',
    pakName: 'Other.pak',
    entryName: 'trile sets/pyramid',
    category: 'trileset',
  },
  {
    logicalKey: 'trileset/xu',
    outRelPath: 'textures/trilesets/xu.png',
    pakName: 'Updates.pak',
    entryName: 'trile sets/xu',
    category: 'trileset',
  },

  // Key UI & Sky textures (Texture2DReader: RGBA32, DXT1, DXT5)
  {
    logicalKey: 'ui/credits_logo',
    outRelPath: 'textures/ui/credits_logo.png',
    pakName: 'Other.pak',
    entryName: 'other textures/credits_logo',
    category: 'ui',
  },
  {
    logicalKey: 'ui/menu_cube_cover',
    outRelPath: 'textures/ui/menu_cube_cover.png',
    pakName: 'Other.pak',
    entryName: 'other textures/menu_cube_cover',
    category: 'ui',
  },
  {
    logicalKey: 'ui/final_caustics',
    outRelPath: 'textures/ui/final_caustics.png',
    pakName: 'Other.pak',
    entryName: 'other textures/final_caustics',
    category: 'ui',
  },
  {
    logicalKey: 'ui/hud_normal_cube',
    outRelPath: 'textures/ui/hud_normal_cube.png',
    pakName: 'Other.pak',
    entryName: 'other textures/hud/normal_cube',
    category: 'ui',
  },
  {
    logicalKey: 'ui/hud_anti_cube',
    outRelPath: 'textures/ui/hud_anti_cube.png',
    pakName: 'Other.pak',
    entryName: 'other textures/hud/anti_cube',
    category: 'ui',
  },
  {
    logicalKey: 'ui/hud_key_cube',
    outRelPath: 'textures/ui/hud_key_cube.png',
    pakName: 'Other.pak',
    entryName: 'other textures/hud/key_cube',
    category: 'ui',
  },
  {
    logicalKey: 'ui/hud_starback',
    outRelPath: 'textures/ui/hud_starback.png',
    pakName: 'Other.pak',
    entryName: 'other textures/hud/starback',
    category: 'ui',
  },
  {
    logicalKey: 'sky/above_a',
    outRelPath: 'textures/skies/above_a.png',
    pakName: 'Other.pak',
    entryName: 'skies/above/above_a',
    category: 'sky',
  },
  {
    logicalKey: 'sky/above_stars',
    outRelPath: 'textures/skies/above_stars.png',
    pakName: 'Other.pak',
    entryName: 'skies/above/stars',
    category: 'sky',
  },
  {
    logicalKey: 'sky/blue_shadows',
    outRelPath: 'textures/skies/blue_shadows.png',
    pakName: 'Other.pak',
    entryName: 'skies/blue/shadows',
    category: 'sky',
  },
  {
    logicalKey: 'sky/crypt_sky_a',
    outRelPath: 'textures/skies/crypt_sky_a.png',
    pakName: 'Other.pak',
    entryName: 'skies/crypt/crypt_sky_a',
    category: 'sky',
  },
];

const AUDIO_TARGETS: readonly AudioTarget[] = [
  // Representative Ogg music stems mapped 1:1 to krunked FEZ's 11 biome suites
  {
    logicalKey: 'music/village',
    outRelPath: 'audio/music/village.ogg',
    pakName: 'Music.pak',
    entryName: 'villageville/bed',
    category: 'music',
  },
  {
    logicalKey: 'music/nature',
    outRelPath: 'audio/music/nature.ogg',
    pakName: 'Music.pak',
    entryName: 'tree/creatures',
    category: 'music',
  },
  {
    logicalKey: 'music/bell',
    outRelPath: 'audio/music/bell.ogg',
    pakName: 'Music.pak',
    entryName: 'pentatonics/day',
    category: 'music',
  },
  {
    logicalKey: 'music/industrial',
    outRelPath: 'audio/music/industrial.ogg',
    pakName: 'Music.pak',
    entryName: 'industrial/hub_dawn',
    category: 'music',
  },
  {
    logicalKey: 'music/sewer',
    outRelPath: 'audio/music/sewer.ogg',
    pakName: 'Music.pak',
    entryName: 'ambience/underground_drips',
    category: 'music',
  },
  {
    logicalKey: 'music/lava',
    outRelPath: 'audio/music/lava.ogg',
    pakName: 'Music.pak',
    entryName: 'mines/layer_one',
    category: 'music',
  },
  {
    logicalKey: 'music/graveyard',
    outRelPath: 'audio/music/graveyard.ogg',
    pakName: 'Music.pak',
    entryName: 'grave/rain',
    category: 'music',
  },
  {
    logicalKey: 'music/zu',
    outRelPath: 'audio/music/zu.ogg',
    pakName: 'Music.pak',
    entryName: 'zuins/zuins_01',
    category: 'music',
  },
  {
    logicalKey: 'music/observatory',
    outRelPath: 'audio/music/observatory.ogg',
    pakName: 'Music.pak',
    entryName: 'spire/melody',
    category: 'music',
  },
  {
    logicalKey: 'music/clock',
    outRelPath: 'audio/music/clock.ogg',
    pakName: 'Music.pak',
    entryName: 'cycle/dorian_mainarp_8bars',
    category: 'music',
  },
  {
    logicalKey: 'music/memory',
    outRelPath: 'audio/music/memory.ogg',
    pakName: 'Music.pak',
    entryName: 'ambience/memory_core',
    category: 'music',
  },

  // Key SFX decoded from XNA SoundEffectReader -> playable RIFF/WAVE
  {
    logicalKey: 'sfx/jump',
    outRelPath: 'audio/sfx/jump.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/jump',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/land',
    outRelPath: 'audio/sfx/land.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/land',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/climb_step',
    outRelPath: 'audio/sfx/climb_step.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/climbladder',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/grab_ledge',
    outRelPath: 'audio/sfx/grab_ledge.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/ledgegrab',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/pull_up',
    outRelPath: 'audio/sfx/pull_up.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/cornerledgehoist',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/lift_crate',
    outRelPath: 'audio/sfx/lift_crate.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/liftlightpickup',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/throw_crate',
    outRelPath: 'audio/sfx/throw_crate.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/droplightpickup',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/door_enter',
    outRelPath: 'audio/sfx/door_enter.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/enterdoor',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/bouncer_launch',
    outRelPath: 'audio/sfx/bouncer_launch.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/bouncehigh',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/freefall_start',
    outRelPath: 'audio/sfx/freefall_start.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/gomez/airpanic',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/collect_bit',
    outRelPath: 'audio/sfx/collect_bit.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/collectcubeshard',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/collect_cube',
    outRelPath: 'audio/sfx/collect_cube.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/bitchime',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/collect_key',
    outRelPath: 'audio/sfx/collect_key.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/collectkey',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/collect_artifact',
    outRelPath: 'audio/sfx/collect_artifact.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/collectartifact',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/open_chest',
    outRelPath: 'audio/sfx/open_chest.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/opentreasure',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/fez_awaken',
    outRelPath: 'audio/sfx/fez_awaken.wav',
    pakName: 'Other.pak',
    entryName: 'sounds/collects/collectfez',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/splash',
    outRelPath: 'audio/sfx/splash.wav',
    pakName: 'Essentials.pak',
    entryName: 'sounds/nature/watersplash',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/dot_speak',
    outRelPath: 'audio/sfx/dot_speak.wav',
    pakName: 'Essentials.pak',
    entryName: 'sounds/dot/talk',
    category: 'sfx',
  },
  {
    logicalKey: 'sfx/rotate_start',
    outRelPath: 'audio/sfx/rotate_start.wav',
    pakName: 'Essentials.pak',
    entryName: 'sounds/ui/menu/confirm',
    category: 'sfx',
  },
];

interface LoadedPak {
  buffer: Uint8Array;
  byNormalizedName: Map<string, PakEntry>;
}

function loadPakReadOnly(pakPath: string): LoadedPak | null {
  if (!fs.existsSync(pakPath)) return null;
  const raw = fs.readFileSync(pakPath);
  const buffer = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  const entries = parsePakArchive(buffer);
  const byNormalizedName = new Map<string, PakEntry>();
  for (const e of entries) {
    byNormalizedName.set(e.normalizedName, e);
  }
  return { buffer, byNormalizedName };
}

function writeOutFile(relPath: string, data: Uint8Array): void {
  const fullPath = path.join(OUT_DIR, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, data);
}

function main(): void {
  const t0 = Date.now();
  const steamPresent = fs.existsSync(CONTENT_DIR);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const texturesManifest: Record<string, ManifestTextureEntry> = {};
  const audioManifest: Record<string, ManifestAudioEntry> = {};

  let gomezSprites = 0;
  let trileSets = 0;
  let skiesAndUi = 0;
  let musicCount = 0;
  let sfxCount = 0;

  if (steamPresent) {
    const soundLevels = parseSoundLevels(path.join(CONTENT_DIR, 'Sounds', 'SoundLevels.sdl'));

    const pakCache = new Map<string, LoadedPak | null>();
    const getPak = (pakName: string): LoadedPak | null => {
      if (!pakCache.has(pakName)) {
        pakCache.set(pakName, loadPakReadOnly(path.join(CONTENT_DIR, pakName)));
      }
      return pakCache.get(pakName) ?? null;
    };

    // Extract curated textures -> PNG
    for (const target of TEXTURE_TARGETS) {
      const pak = getPak(target.pakName);
      if (!pak) continue;
      const entry = pak.byNormalizedName.get(target.entryName);
      if (!entry) continue;

      const parsed = parseXnb(extractPakEntry(pak.buffer, entry));
      let width = 0;
      let height = 0;
      let surfaceFormat = 0;
      let rgba: Uint8ClampedArray | null = null;

      if (parsed.kind === 'texture2d') {
        width = parsed.width;
        height = parsed.height;
        surfaceFormat = parsed.surfaceFormat;
        rgba = parsed.rgba;
      } else if (parsed.kind === 'generic' && parsed.embeddedTexture) {
        width = parsed.embeddedTexture.width;
        height = parsed.embeddedTexture.height;
        surfaceFormat = parsed.embeddedTexture.surfaceFormat;
        rgba = parsed.embeddedTexture.rgba;
      }

      if (!rgba || width <= 0 || height <= 0) continue;
      const pngBytes = encodePngRgba(width, height, rgba);
      writeOutFile(target.outRelPath, pngBytes);

      texturesManifest[target.logicalKey] = {
        file: target.outRelPath,
        sourcePak: target.pakName,
        sourceEntry: entry.name,
        width,
        height,
        surfaceFormat,
        category: target.category,
      };

      if (target.category === 'gomez') gomezSprites++;
      else if (target.category === 'trileset') trileSets++;
      else skiesAndUi++;
    }

    // Extract curated music Ogg stems + SFX WAVs
    for (const target of AUDIO_TARGETS) {
      const pak = getPak(target.pakName);
      if (!pak) continue;
      const entry = pak.byNormalizedName.get(target.entryName);
      if (!entry) continue;

      const parsed = parseXnb(extractPakEntry(pak.buffer, entry));
      if (parsed.kind === 'ogg') {
        writeOutFile(target.outRelPath, parsed.oggBytes);
        audioManifest[target.logicalKey] = {
          file: target.outRelPath,
          sourcePak: target.pakName,
          sourceEntry: entry.name,
          format: 'ogg',
          byteLength: parsed.oggBytes.byteLength,
          category: target.category,
        };
        musicCount++;
      } else if (parsed.kind === 'soundeffect') {
        writeOutFile(target.outRelPath, parsed.wavBytes);
        const level = soundLevels.get(entry.normalizedName);
        audioManifest[target.logicalKey] = {
          file: target.outRelPath,
          sourcePak: target.pakName,
          sourceEntry: entry.name,
          format: 'wav',
          byteLength: parsed.wavBytes.byteLength,
          category: target.category,
          ...(level !== undefined ? { soundLevel: level } : {}),
        };
        sfxCount++;
      }
    }
  } else {
    console.warn(
      `[extract-assets] Steam FEZ Content directory not found at "${CONTENT_DIR}". Writing empty local manifest.`,
    );
  }

  const textureTotal = Object.keys(texturesManifest).length;
  const audioTotal = Object.keys(audioManifest).length;
  const manifest: ExtractedAssetManifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    source: {
      steamDir: STEAM_FEZ_DIR,
      steamPresent,
      gameVersion: '1.12.0.0',
      readOnly: true,
    },
    textures: texturesManifest,
    audio: audioManifest,
    counts: {
      totalAssets: textureTotal + audioTotal,
      textures: textureTotal,
      audio: audioTotal,
      music: musicCount,
      sfx: sfxCount,
      gomezSprites,
      trileSets,
      skiesAndUi,
    },
  };

  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');

  console.log(
    `[extract-assets] Done in ${Date.now() - t0}ms -> ${path.relative(ROOT_DIR, manifestPath)}`,
  );
  console.log(
    `[extract-assets] Extracted ${manifest.counts.totalAssets} assets (${textureTotal} PNGs: ${gomezSprites} Gomez, ${trileSets} TrileSets, ${skiesAndUi} Sky/UI; ${audioTotal} Audio: ${musicCount} Ogg music, ${sfxCount} WAV SFX).`,
  );
}

main();
