// ============================================================================
// krunked FEZ — Clean-Room FEZ .pak Archive Parser & XNA 4.0 .xnb Reader
// Pure TypeScript, zero external dependencies, browser & Node safe.
// Supports:
// - FEZ .pak archives (uint32 count + 7-bit length-prefixed paths + payloads)
// - XNA 4.0 XNBv5 headers (uncompressed & LZXD 0x80 compressed)
// - Texture2DReader (SurfaceFormat 0=RGBA32, 4=DXT1, 5=DXT3, 6=DXT5)
// - SoundEffectReader -> playable RIFF/WAVE PCM wrapper
// - Raw Ogg Vorbis passthrough ('OggS' magic, e.g. Music.pak)
// - Generic XNB metadata fallback for custom FEZ types (Levels, TrileSets, etc.)
// ============================================================================

import { decompressLzx } from './lzxDecoder.ts';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export const XNA_SURFACE_FORMAT = {
  Color: 0,
  Bgr565: 1,
  Bgra5551: 2,
  Bgra4444: 3,
  Dxt1: 4,
  Dxt3: 5,
  Dxt5: 6,
} as const;

export interface PakEntry {
  name: string;
  normalizedName: string;
  offset: number;
  size: number;
}

export interface XnbHeader {
  platform: string;
  version: number;
  flags: number;
  hiDef: boolean;
  lzxCompressed: boolean;
  compressedSize: number;
  decompressedSize: number;
}

export interface XnbTypeReader {
  name: string;
  shortName: string;
  version: number;
}

export interface XnbTexture2DAsset {
  kind: 'texture2d';
  header: XnbHeader;
  typeReaders: XnbTypeReader[];
  width: number;
  height: number;
  mipCount: number;
  surfaceFormat: number;
  rgba: Uint8ClampedArray;
}

export interface XnbSoundEffectAsset {
  kind: 'soundeffect';
  header: XnbHeader;
  typeReaders: XnbTypeReader[];
  formatChunk: Uint8Array;
  sampleData: Uint8Array;
  wavBytes: Uint8Array;
  formatTag: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  loopStart: number;
  loopLength: number;
  durationMs: number;
}

export interface XnbOggAsset {
  kind: 'ogg';
  oggBytes: Uint8Array;
  byteLength: number;
}

export interface XnbGenericAsset {
  kind: 'generic';
  header: XnbHeader;
  typeReaders: XnbTypeReader[];
  primaryType: string;
  sharedResourceCount: number;
  payload: Uint8Array;
  embeddedTexture?: {
    width: number;
    height: number;
    surfaceFormat: number;
    rgba: Uint8ClampedArray;
  };
}

export interface XnbRawAsset {
  kind: 'raw';
  magic: string;
  byteLength: number;
  bytes: Uint8Array;
}

export type XnbAsset =
  | XnbTexture2DAsset
  | XnbSoundEffectAsset
  | XnbOggAsset
  | XnbGenericAsset
  | XnbRawAsset;

// ============================================================================
// BINARY READER HELPERS (Zero Node Buffer dependency — works in browser & Node)
// ============================================================================

const utf8Decoder = new TextDecoder('utf-8');

export class BinaryCursor {
  public readonly bytes: Uint8Array;
  public readonly view: DataView;
  public pos: number;

  constructor(bytes: Uint8Array, offset = 0) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = offset;
  }

  public get remaining(): number {
    return this.bytes.byteLength - this.pos;
  }

  public readByte(): number {
    if (this.pos >= this.bytes.byteLength) {
      throw new RangeError(`BinaryCursor EOF at ${this.pos}`);
    }
    return this.bytes[this.pos++];
  }

  public readUInt16LE(): number {
    const v = this.view.getUint16(this.pos, true);
    this.pos += 2;
    return v;
  }

  public readInt32LE(): number {
    const v = this.view.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }

  public readUInt32LE(): number {
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  public read7BitEncodedInt(): number {
    let result = 0;
    let shift = 0;
    while (shift < 35) {
      const b = this.readByte();
      result |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) {
        return result >>> 0;
      }
      shift += 7;
    }
    throw new Error('Invalid 7-bit encoded integer');
  }

  public readString(): string {
    const byteLen = this.read7BitEncodedInt();
    if (this.pos + byteLen > this.bytes.byteLength) {
      throw new RangeError(`String length ${byteLen} exceeds buffer at offset ${this.pos}`);
    }
    const slice = this.bytes.subarray(this.pos, this.pos + byteLen);
    this.pos += byteLen;
    return utf8Decoder.decode(slice);
  }

  public readBytes(len: number): Uint8Array {
    if (this.pos + len > this.bytes.byteLength) {
      throw new RangeError(`Byte read ${len} exceeds buffer at offset ${this.pos}`);
    }
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }
}

// ============================================================================
// FEZ .PAK ARCHIVE PARSER
// ============================================================================

/**
 * Parses a FEZ `.pak` archive table of contents.
 * Format: uint32 entryCount, followed by `entryCount` records of:
 *   - 7-bit length-prefixed UTF-8 asset path
 *   - uint32 byteSize
 *   - `byteSize` raw payload bytes (XNB, compiled effect, or Ogg Vorbis)
 */
export function parsePakArchive(buffer: Uint8Array): PakEntry[] {
  if (buffer.byteLength < 4) {
    throw new Error('PAK archive too small (< 4 bytes)');
  }
  const cur = new BinaryCursor(buffer);
  const entryCount = cur.readUInt32LE();
  const entries: PakEntry[] = [];

  for (let i = 0; i < entryCount; i++) {
    const name = cur.readString();
    const size = cur.readUInt32LE();
    const offset = cur.pos;
    if (offset + size > buffer.byteLength) {
      throw new RangeError(
        `PAK entry "${name}" (${size}B at ${offset}) exceeds archive size (${buffer.byteLength}B)`,
      );
    }
    entries.push({
      name,
      normalizedName: name.replace(/\\/g, '/').toLowerCase(),
      offset,
      size,
    });
    cur.pos = offset + size;
  }

  return entries;
}

/**
 * Returns a zero-copy view of a single entry's raw payload inside a `.pak` buffer.
 */
export function extractPakEntry(buffer: Uint8Array, entry: PakEntry): Uint8Array {
  return buffer.subarray(entry.offset, entry.offset + entry.size);
}

// ============================================================================
// PURE-TS BLOCK COMPRESSION DECODERS (BC1 / DXT1, BC2 / DXT3, BC3 / DXT5)
// ============================================================================

function unpackRgb565(c: number, out: Uint8Array, idx: number): void {
  const r5 = (c >>> 11) & 0x1f;
  const g6 = (c >>> 5) & 0x3f;
  const b5 = c & 0x1f;
  out[idx] = (r5 << 3) | (r5 >>> 2);
  out[idx + 1] = (g6 << 2) | (g6 >>> 4);
  out[idx + 2] = (b5 << 3) | (b5 >>> 2);
}

function decodeDxtColorBlock(
  data: Uint8Array,
  off: number,
  allowTransparentMode: boolean,
  colors: Uint8Array,
): number {
  const c0 = data[off] | (data[off + 1] << 8);
  const c1 = data[off + 2] | (data[off + 3] << 8);
  const indices =
    (data[off + 4] |
      (data[off + 5] << 8) |
      (data[off + 6] << 16) |
      (data[off + 7] << 24)) >>>
    0;

  unpackRgb565(c0, colors, 0);
  colors[3] = 255;
  unpackRgb565(c1, colors, 4);
  colors[7] = 255;

  if (!allowTransparentMode || c0 > c1) {
    colors[8] = ((2 * colors[0] + colors[4]) / 3) | 0;
    colors[9] = ((2 * colors[1] + colors[5]) / 3) | 0;
    colors[10] = ((2 * colors[2] + colors[6]) / 3) | 0;
    colors[11] = 255;

    colors[12] = ((colors[0] + 2 * colors[4]) / 3) | 0;
    colors[13] = ((colors[1] + 2 * colors[5]) / 3) | 0;
    colors[14] = ((colors[2] + 2 * colors[6]) / 3) | 0;
    colors[15] = 255;
  } else {
    colors[8] = (colors[0] + colors[4]) >>> 1;
    colors[9] = (colors[1] + colors[5]) >>> 1;
    colors[10] = (colors[2] + colors[6]) >>> 1;
    colors[11] = 255;

    colors[12] = 0;
    colors[13] = 0;
    colors[14] = 0;
    colors[15] = 0;
  }

  return indices;
}

export function decodeDxt1(data: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const blocksX = Math.max(1, (width + 3) >>> 2);
  const blocksY = Math.max(1, (height + 3) >>> 2);
  const colors = new Uint8Array(16);

  let off = 0;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 8 > data.byteLength) return rgba;
      const indices = decodeDxtColorBlock(data, off, true, colors);
      off += 8;

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const ci = ((indices >>> ((py * 4 + px) * 2)) & 0x3) * 4;
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[ci];
          rgba[dst + 1] = colors[ci + 1];
          rgba[dst + 2] = colors[ci + 2];
          rgba[dst + 3] = colors[ci + 3];
        }
      }
    }
  }
  return rgba;
}

export function decodeDxt3(data: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const blocksX = Math.max(1, (width + 3) >>> 2);
  const blocksY = Math.max(1, (height + 3) >>> 2);
  const colors = new Uint8Array(16);

  let off = 0;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 16 > data.byteLength) return rgba;
      const alphaBase = off;
      const indices = decodeDxtColorBlock(data, off + 8, false, colors);
      off += 16;

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const p = py * 4 + px;
          const a4 = (data[alphaBase + (p >>> 1)] >>> ((p & 1) * 4)) & 0x0f;
          const ci = ((indices >>> (p * 2)) & 0x3) * 4;
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[ci];
          rgba[dst + 1] = colors[ci + 1];
          rgba[dst + 2] = colors[ci + 2];
          rgba[dst + 3] = (a4 << 4) | a4;
        }
      }
    }
  }
  return rgba;
}

export function decodeDxt5(data: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const blocksX = Math.max(1, (width + 3) >>> 2);
  const blocksY = Math.max(1, (height + 3) >>> 2);
  const colors = new Uint8Array(16);
  const alphas = new Uint8Array(8);

  let off = 0;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 16 > data.byteLength) return rgba;
      const a0 = data[off];
      const a1 = data[off + 1];
      alphas[0] = a0;
      alphas[1] = a1;
      if (a0 > a1) {
        alphas[2] = ((6 * a0 + 1 * a1) / 7) | 0;
        alphas[3] = ((5 * a0 + 2 * a1) / 7) | 0;
        alphas[4] = ((4 * a0 + 3 * a1) / 7) | 0;
        alphas[5] = ((3 * a0 + 4 * a1) / 7) | 0;
        alphas[6] = ((2 * a0 + 5 * a1) / 7) | 0;
        alphas[7] = ((1 * a0 + 6 * a1) / 7) | 0;
      } else {
        alphas[2] = ((4 * a0 + 1 * a1) / 5) | 0;
        alphas[3] = ((3 * a0 + 2 * a1) / 5) | 0;
        alphas[4] = ((2 * a0 + 3 * a1) / 5) | 0;
        alphas[5] = ((1 * a0 + 4 * a1) / 5) | 0;
        alphas[6] = 0;
        alphas[7] = 255;
      }

      const alphaLo = data[off + 2] | (data[off + 3] << 8) | (data[off + 4] << 16);
      const alphaHi = data[off + 5] | (data[off + 6] << 8) | (data[off + 7] << 16);
      const indices = decodeDxtColorBlock(data, off + 8, false, colors);
      off += 16;

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const p = py * 4 + px;
          const ai =
            p < 8 ? (alphaLo >>> (p * 3)) & 0x7 : (alphaHi >>> ((p - 8) * 3)) & 0x7;
          const ci = ((indices >>> (p * 2)) & 0x3) * 4;
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[ci];
          rgba[dst + 1] = colors[ci + 1];
          rgba[dst + 2] = colors[ci + 2];
          rgba[dst + 3] = alphas[ai];
        }
      }
    }
  }
  return rgba;
}

export function decodeSurfaceToRgba(
  surfaceFormat: number,
  data: Uint8Array,
  width: number,
  height: number,
): Uint8ClampedArray {
  switch (surfaceFormat) {
    case XNA_SURFACE_FORMAT.Color: {
      const expected = width * height * 4;
      const rgba = new Uint8ClampedArray(expected);
      rgba.set(data.subarray(0, Math.min(expected, data.byteLength)));
      return rgba;
    }
    case XNA_SURFACE_FORMAT.Dxt1:
      return decodeDxt1(data, width, height);
    case XNA_SURFACE_FORMAT.Dxt3:
      return decodeDxt3(data, width, height);
    case XNA_SURFACE_FORMAT.Dxt5:
      return decodeDxt5(data, width, height);
    default:
      throw new Error(`Unsupported XNA Texture2D SurfaceFormat: ${surfaceFormat}`);
  }
}

// ============================================================================
// RIFF / WAVE PCM WRAPPER FOR XNA SoundEffect
// ============================================================================

export function buildWaveFile(formatChunk: Uint8Array, sampleData: Uint8Array): Uint8Array {
  // For standard PCM (formatTag == 1), 16-byte fmt chunk maximizes Web Audio compatibility
  const fmtView = new DataView(
    formatChunk.buffer,
    formatChunk.byteOffset,
    formatChunk.byteLength,
  );
  const formatTag = formatChunk.byteLength >= 2 ? fmtView.getUint16(0, true) : 1;
  const fmtOutLen = formatTag === 1 && formatChunk.byteLength >= 16 ? 16 : formatChunk.byteLength;
  const padByte = sampleData.byteLength & 1;

  const totalSize = 12 + 8 + fmtOutLen + 8 + sampleData.byteLength + padByte;
  const wav = new Uint8Array(totalSize);
  const view = new DataView(wav.buffer);

  // "RIFF"
  wav[0] = 0x52;
  wav[1] = 0x49;
  wav[2] = 0x46;
  wav[3] = 0x46;
  view.setUint32(4, totalSize - 8, true);
  // "WAVE"
  wav[8] = 0x57;
  wav[9] = 0x41;
  wav[10] = 0x56;
  wav[11] = 0x45;

  // "fmt "
  wav[12] = 0x66;
  wav[13] = 0x6d;
  wav[14] = 0x74;
  wav[15] = 0x20;
  view.setUint32(16, fmtOutLen, true);
  wav.set(formatChunk.subarray(0, fmtOutLen), 20);

  // "data"
  const dataOff = 20 + fmtOutLen;
  wav[dataOff] = 0x64;
  wav[dataOff + 1] = 0x61;
  wav[dataOff + 2] = 0x74;
  wav[dataOff + 3] = 0x61;
  view.setUint32(dataOff + 4, sampleData.byteLength, true);
  wav.set(sampleData, dataOff + 8);

  return wav;
}

// ============================================================================
// FEZ EMBEDDED TEXTURE DECODERS (AnimatedTexture & TrileSet TextureAtlas)
// ============================================================================

function tryDecodeFezAnimatedTexture(
  cur: BinaryCursor,
): { width: number; height: number; surfaceFormat: number; rgba: Uint8ClampedArray } | undefined {
  // FezEngine AnimatedTextureReader layout:
  // int32 textureWidth, int32 textureHeight, int32 frameWidth, int32 frameHeight,
  // int32 byteCount, byte[byteCount] rgbaData (Format 0 = Color RGBA32)
  if (cur.remaining < 20) return undefined;
  const saved = cur.pos;
  try {
    const texW = cur.readInt32LE();
    const texH = cur.readInt32LE();
    const frameW = cur.readInt32LE();
    const frameH = cur.readInt32LE();
    const dataLen = cur.readInt32LE();
    if (
      texW > 0 &&
      texW <= 4096 &&
      texH > 0 &&
      texH <= 4096 &&
      frameW > 0 &&
      frameH > 0 &&
      dataLen === texW * texH * 4 &&
      dataLen <= cur.remaining
    ) {
      const raw = cur.readBytes(dataLen);
      const rgba = new Uint8ClampedArray(dataLen);
      rgba.set(raw);
      return { width: texW, height: texH, surfaceFormat: XNA_SURFACE_FORMAT.Color, rgba };
    }
  } catch {
    // Fallback to generic metadata
  }
  cur.pos = saved;
  return undefined;
}

function tryDecodeFezTrileSetAtlas(
  cur: BinaryCursor,
  typeReaders: XnbTypeReader[],
): { width: number; height: number; surfaceFormat: number; rgba: Uint8ClampedArray } | undefined {
  // FezEngine TrileSetReader layout:
  // string Name, Dictionary<int, Trile> Triles (skipped? Actually TrileSetReader reads:
  //   string name, Dictionary<int, Trile> triles, Texture2D textureAtlas! Wait:
  //   let's check the exact field order empirically or scan for Texture2DReader index!)
  // Wait: in FezEngine TrileSetReader, TextureAtlas is stored right after Name (field 2) OR after Triles.
  // Let's check the first string + next 7-bit type reader index cleanly!
  const texReaderIdx =
    typeReaders.findIndex((r) => r.shortName.includes('Texture2DReader')) + 1;
  if (texReaderIdx <= 0) return undefined;

  const saved = cur.pos;
  try {
    // Field 1: string Name
    const _name = cur.readString();
    void _name;
    // Check if TextureAtlas object comes immediately (typeReaderIndex == texReaderIdx)
    const objIdx = cur.read7BitEncodedInt();
    if (objIdx === texReaderIdx && cur.remaining >= 20) {
      const sf = cur.readInt32LE();
      const w = cur.readUInt32LE();
      const h = cur.readUInt32LE();
      const mips = cur.readUInt32LE();
      const mip0Size = cur.readUInt32LE();
      if (
        w > 0 &&
        w <= 4096 &&
        h > 0 &&
        h <= 4096 &&
        mips >= 1 &&
        mips <= 16 &&
        mip0Size <= cur.remaining
      ) {
        const mip0 = cur.readBytes(mip0Size);
        const rgba = decodeSurfaceToRgba(sf, mip0, w, h);
        return { width: w, height: h, surfaceFormat: sf, rgba };
      }
    }
  } catch {
    // Fall through to scan fallback
  }
  cur.pos = saved;

  // Fallback: scan payload for an embedded Texture2DReader block matching valid dimensions & mip0 size
  const bytes = cur.bytes;
  const view = cur.view;
  for (let p = saved; p + 21 < bytes.byteLength; p++) {
    if (bytes[p] !== texReaderIdx) continue;
    const sf = view.getInt32(p + 1, true);
    if (
      sf !== XNA_SURFACE_FORMAT.Color &&
      sf !== XNA_SURFACE_FORMAT.Dxt1 &&
      sf !== XNA_SURFACE_FORMAT.Dxt3 &&
      sf !== XNA_SURFACE_FORMAT.Dxt5
    ) {
      continue;
    }
    const w = view.getUint32(p + 5, true);
    const h = view.getUint32(p + 9, true);
    const mips = view.getUint32(p + 13, true);
    const mip0Size = view.getUint32(p + 17, true);
    if (w < 16 || w > 4096 || h < 16 || h > 4096 || mips < 1 || mips > 14) continue;
    const expectedMip0 =
      sf === XNA_SURFACE_FORMAT.Color
        ? w * h * 4
        : sf === XNA_SURFACE_FORMAT.Dxt1
          ? Math.max(1, (w + 3) >>> 2) * Math.max(1, (h + 3) >>> 2) * 8
          : Math.max(1, (w + 3) >>> 2) * Math.max(1, (h + 3) >>> 2) * 16;
    if (mip0Size === expectedMip0 && p + 21 + mip0Size <= bytes.byteLength) {
      const mip0 = bytes.subarray(p + 21, p + 21 + mip0Size);
      const rgba = decodeSurfaceToRgba(sf, mip0, w, h);
      return { width: w, height: h, surfaceFormat: sf, rgba };
    }
  }

  return undefined;
}

// ============================================================================
// XNA 4.0 XNB PARSER
// ============================================================================

export function parseXnb(data: Uint8Array): XnbAsset {
  if (data.byteLength >= 4) {
    // Raw Ogg Vorbis passthrough (e.g. Music.pak entries)
    if (data[0] === 0x4f && data[1] === 0x67 && data[2] === 0x67 && data[3] === 0x53) {
      return {
        kind: 'ogg',
        oggBytes: data,
        byteLength: data.byteLength,
      };
    }
  }

  if (
    data.byteLength < 10 ||
    data[0] !== 0x58 || // 'X'
    data[1] !== 0x4e || // 'N'
    data[2] !== 0x42 // 'B'
  ) {
    const magic = Array.from(data.subarray(0, Math.min(4, data.byteLength)))
      .map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : `\\x${b.toString(16).padStart(2, '0')}`))
      .join('');
    return {
      kind: 'raw',
      magic,
      byteLength: data.byteLength,
      bytes: data,
    };
  }

  const headView = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const platform = String.fromCharCode(data[3]);
  const version = data[4];
  const flags = data[5];
  const hiDef = (flags & 0x01) !== 0;
  const lzxCompressed = (flags & 0x80) !== 0;
  const compressedSize = headView.getUint32(6, true);

  let decompressedSize: number;
  let payload: Uint8Array;

  if (lzxCompressed) {
    if (data.byteLength < 14) {
      throw new Error('XNB: LZX-compressed file truncated before decompressedSize');
    }
    decompressedSize = headView.getUint32(10, true);
    const lzxSlice = data.subarray(14, Math.min(data.byteLength, compressedSize));
    payload = decompressLzx(lzxSlice, decompressedSize, 16);
  } else {
    const bodyEnd = Math.min(data.byteLength, compressedSize);
    payload = data.subarray(10, bodyEnd);
    decompressedSize = payload.byteLength;
  }

  const header: XnbHeader = {
    platform,
    version,
    flags,
    hiDef,
    lzxCompressed,
    compressedSize,
    decompressedSize,
  };

  const cur = new BinaryCursor(payload);
  const typeReaderCount = cur.read7BitEncodedInt();
  const typeReaders: XnbTypeReader[] = [];
  for (let i = 0; i < typeReaderCount; i++) {
    const name = cur.readString();
    const readerVersion = cur.readInt32LE();
    const shortName = name.split(',')[0]?.trim() ?? name;
    typeReaders.push({ name, shortName, version: readerVersion });
  }

  const sharedResourceCount = cur.read7BitEncodedInt();
  const primaryTypeIndex = cur.remaining > 0 ? cur.read7BitEncodedInt() : 0;
  const primaryReader =
    primaryTypeIndex > 0 && primaryTypeIndex <= typeReaders.length
      ? typeReaders[primaryTypeIndex - 1]
      : undefined;
  const primaryShort = primaryReader?.shortName ?? '';

  // 1. Texture2DReader
  if (primaryShort.includes('Texture2DReader')) {
    const surfaceFormat = cur.readInt32LE();
    const width = cur.readUInt32LE();
    const height = cur.readUInt32LE();
    const mipCount = cur.readUInt32LE();
    const mip0Size = cur.readUInt32LE();
    const mip0Data = cur.readBytes(mip0Size);
    const rgba = decodeSurfaceToRgba(surfaceFormat, mip0Data, width, height);
    return {
      kind: 'texture2d',
      header,
      typeReaders,
      width,
      height,
      mipCount,
      surfaceFormat,
      rgba,
    };
  }

  // 2. SoundEffectReader
  if (primaryShort.includes('SoundEffectReader')) {
    const formatSize = cur.readUInt32LE();
    const formatChunk = cur.readBytes(formatSize).slice();
    const dataSize = cur.readUInt32LE();
    const sampleData = cur.readBytes(dataSize).slice();
    const loopStart = cur.remaining >= 4 ? cur.readInt32LE() : 0;
    const loopLength = cur.remaining >= 4 ? cur.readInt32LE() : 0;
    const durationMs = cur.remaining >= 4 ? cur.readInt32LE() : 0;

    const fmtView = new DataView(
      formatChunk.buffer,
      formatChunk.byteOffset,
      formatChunk.byteLength,
    );
    const formatTag = formatChunk.byteLength >= 2 ? fmtView.getUint16(0, true) : 1;
    const channels = formatChunk.byteLength >= 4 ? fmtView.getUint16(2, true) : 1;
    const sampleRate = formatChunk.byteLength >= 8 ? fmtView.getUint32(4, true) : 44100;
    const bitsPerSample = formatChunk.byteLength >= 16 ? fmtView.getUint16(14, true) : 16;
    const wavBytes = buildWaveFile(formatChunk, sampleData);

    return {
      kind: 'soundeffect',
      header,
      typeReaders,
      formatChunk,
      sampleData,
      wavBytes,
      formatTag,
      channels,
      sampleRate,
      bitsPerSample,
      loopStart,
      loopLength,
      durationMs,
    };
  }

  // 3. Generic XNB (including FEZ custom readers: AnimatedTexture, TrileSet, Level, Sky, ArtObject)
  let embeddedTexture: XnbGenericAsset['embeddedTexture'];
  if (primaryShort.includes('AnimatedTextureReader')) {
    embeddedTexture = tryDecodeFezAnimatedTexture(cur);
  } else if (primaryShort.includes('TrileSetReader')) {
    embeddedTexture = tryDecodeFezTrileSetAtlas(cur, typeReaders);
  }

  return {
    kind: 'generic',
    header,
    typeReaders,
    primaryType: primaryShort || 'Unknown',
    sharedResourceCount,
    payload,
    embeddedTexture,
  };
}
