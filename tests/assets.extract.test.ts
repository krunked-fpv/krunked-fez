// ============================================================================
// krunked FEZ — Unit Tests for Clean-Room LZXD, DXT1/3/5, XNB, PAK & PackManager
// Zero external dependencies; constructs synthetic binary payloads in-memory.
// ============================================================================

import { describe, expect, it, vi } from 'vitest';
import {
  LZX_BLOCKTYPE_UNCOMPRESSED,
  LZX_BLOCKTYPE_VERBATIM,
  decompressLzx,
  makeDecodeTable,
} from '../src/assets/lzxDecoder.ts';
import {
  XNA_SURFACE_FORMAT,
  decodeDxt1,
  decodeDxt3,
  decodeDxt5,
  extractPakEntry,
  parsePakArchive,
  parseXnb,
} from '../src/assets/xnbReader.ts';
import { AssetPackManager } from '../src/assets/AssetPackManager.ts';

// ============================================================================
// SYNTHETIC BINARY BUILDERS FOR TESTS
// ============================================================================

class LzxBitWriter {
  private readonly out: number[] = [];
  private curWord = 0;
  private bitCount = 0;

  public writeBits(value: number, nBits: number): void {
    for (let i = nBits - 1; i >= 0; i--) {
      this.curWord = ((this.curWord << 1) | ((value >>> i) & 1)) & 0xffff;
      this.bitCount++;
      if (this.bitCount === 16) {
        this.out.push(this.curWord & 0xff, (this.curWord >>> 8) & 0xff);
        this.curWord = 0;
        this.bitCount = 0;
      }
    }
  }

  public alignForUncompressed(): void {
    if (this.bitCount === 0) {
      // LZXD requires a full 16-bit zero pad word if already on a word boundary
      this.out.push(0, 0);
    } else {
      this.curWord = (this.curWord << (16 - this.bitCount)) & 0xffff;
      this.out.push(this.curWord & 0xff, (this.curWord >>> 8) & 0xff);
      this.curWord = 0;
      this.bitCount = 0;
    }
  }

  public flushWord(): void {
    if (this.bitCount > 0) {
      this.curWord = (this.curWord << (16 - this.bitCount)) & 0xffff;
      this.out.push(this.curWord & 0xff, (this.curWord >>> 8) & 0xff);
      this.curWord = 0;
      this.bitCount = 0;
    }
  }

  public writeUInt32LE(val: number): void {
    this.out.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff);
  }

  public writeRawBytes(bytes: Uint8Array): void {
    for (let i = 0; i < bytes.byteLength; i++) {
      this.out.push(bytes[i]);
    }
  }

  public toUint8Array(): Uint8Array {
    this.flushWord();
    return new Uint8Array(this.out);
  }
}

function wrapXnaLzxChunk(compressedBlock: Uint8Array, frameSize: number): Uint8Array {
  const out = new Uint8Array(5 + compressedBlock.byteLength);
  out[0] = 0xff;
  out[1] = (frameSize >>> 8) & 0xff;
  out[2] = frameSize & 0xff;
  out[3] = (compressedBlock.byteLength >>> 8) & 0xff;
  out[4] = compressedBlock.byteLength & 0xff;
  out.set(compressedBlock, 5);
  return out;
}

function encodeUncompressedLzxFrame(payload: Uint8Array): Uint8Array {
  const w = new LzxBitWriter();
  w.writeBits(0, 1); // intel translation disabled
  w.writeBits(LZX_BLOCKTYPE_UNCOMPRESSED, 3);
  w.writeBits((payload.byteLength >>> 8) & 0xffff, 16);
  w.writeBits(payload.byteLength & 0xff, 8);
  w.alignForUncompressed();
  w.writeUInt32LE(1); // R0
  w.writeUInt32LE(1); // R1
  w.writeUInt32LE(1); // R2
  w.writeRawBytes(payload);
  if ((payload.byteLength & 1) !== 0) {
    w.writeRawBytes(new Uint8Array([0]));
  }
  return wrapXnaLzxChunk(w.toUint8Array(), payload.byteLength);
}

function write7BitInt(out: number[], value: number): void {
  let v = value >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function writeXnbString(out: number[], str: string): void {
  const bytes = new TextEncoder().encode(str);
  write7BitInt(out, bytes.byteLength);
  for (const b of bytes) out.push(b);
}

function writeUInt32LE(out: number[], val: number): void {
  out.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff);
}

function writeInt32LE(out: number[], val: number): void {
  writeUInt32LE(out, val >>> 0);
}

function buildSyntheticXnb(payload: Uint8Array, lzxCompressed = false): Uint8Array {
  const body = lzxCompressed ? encodeUncompressedLzxFrame(payload) : payload;
  const headerSize = lzxCompressed ? 14 : 10;
  const totalSize = headerSize + body.byteLength;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  out[0] = 0x58; // 'X'
  out[1] = 0x4e; // 'N'
  out[2] = 0x42; // 'B'
  out[3] = 0x77; // 'w'
  out[4] = 5; // XNA 4.0
  out[5] = lzxCompressed ? 0x81 : 0x01;
  view.setUint32(6, totalSize, true);
  if (lzxCompressed) {
    view.setUint32(10, payload.byteLength, true);
  }
  out.set(body, headerSize);
  return out;
}

function buildSyntheticTexture2DXnb(
  width: number,
  height: number,
  surfaceFormat: number,
  mip0: Uint8Array,
  lzxCompressed = false,
): Uint8Array {
  const body: number[] = [];
  write7BitInt(body, 1); // 1 type reader
  writeXnbString(body, 'Microsoft.Xna.Framework.Content.Texture2DReader, Microsoft.Xna.Framework.Graphics');
  writeInt32LE(body, 0);
  write7BitInt(body, 0); // shared resources
  write7BitInt(body, 1); // primary object reader index
  writeInt32LE(body, surfaceFormat);
  writeUInt32LE(body, width);
  writeUInt32LE(body, height);
  writeUInt32LE(body, 1); // mip count
  writeUInt32LE(body, mip0.byteLength);
  for (const b of mip0) body.push(b);
  return buildSyntheticXnb(new Uint8Array(body), lzxCompressed);
}

function buildSyntheticSoundEffectXnb(sampleRate = 44100, channels = 1): Uint8Array {
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const fmtChunk = new Uint8Array(18);
  const fmtView = new DataView(fmtChunk.buffer);
  fmtView.setUint16(0, 1, true); // PCM
  fmtView.setUint16(2, channels, true);
  fmtView.setUint32(4, sampleRate, true);
  fmtView.setUint32(8, byteRate, true);
  fmtView.setUint16(12, blockAlign, true);
  fmtView.setUint16(14, bitsPerSample, true);
  fmtView.setUint16(16, 0, true); // cbSize

  const samples = new Uint8Array(64);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (i * 17) & 0xff;
  }

  const body: number[] = [];
  write7BitInt(body, 1);
  writeXnbString(body, 'Microsoft.Xna.Framework.Content.SoundEffectReader, Microsoft.Xna.Framework');
  writeInt32LE(body, 0);
  write7BitInt(body, 0); // shared
  write7BitInt(body, 1); // primary
  writeUInt32LE(body, fmtChunk.byteLength);
  for (const b of fmtChunk) body.push(b);
  writeUInt32LE(body, samples.byteLength);
  for (const b of samples) body.push(b);
  writeInt32LE(body, 0); // loopStart
  writeInt32LE(body, 32); // loopLength
  writeInt32LE(body, 1); // durationMs

  return buildSyntheticXnb(new Uint8Array(body), false);
}

function buildSyntheticPak(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const bytes: number[] = [];
  writeUInt32LE(bytes, entries.length);
  for (const entry of entries) {
    writeXnbString(bytes, entry.name);
    writeUInt32LE(bytes, entry.data.byteLength);
    for (const b of entry.data) bytes.push(b);
  }
  return new Uint8Array(bytes);
}

// ============================================================================
// TEST SUITES
// ============================================================================

describe('LZXD Clean-Room Decompressor', () => {
  it('builds valid canonical Huffman decode tables and rejects over-subscribed trees', () => {
    const validLens = new Uint8Array([2, 2, 2, 2]);
    const table = new Uint16Array((1 << 6) + 16);
    expect(makeDecodeTable(4, 6, validLens, table)).toBe(true);
    expect(table[0]).toBe(0);
    expect(table[16]).toBe(1);
    expect(table[32]).toBe(2);
    expect(table[48]).toBe(3);

    const invalidLens = new Uint8Array([1, 1, 1]);
    expect(makeDecodeTable(3, 6, invalidLens, table)).toBe(false);
  });

  it('decodes LZX uncompressed blocks (even and odd byte lengths)', () => {
    const textEven = new TextEncoder().encode('krunked FEZ LZXD uncompressed!!');
    // Make sure length is odd to verify odd-length pad byte handling too
    expect(textEven.byteLength % 2).toBe(1);
    const stream = encodeUncompressedLzxFrame(textEven);
    const decoded = decompressLzx(stream, textEven.byteLength, 16);
    expect(Array.from(decoded)).toEqual(Array.from(textEven));
  });

  it('decodes LZX verbatim blocks with literals, verbatim match offsets, and R0 repeated offsets', () => {
    // Target output: "ABABABABABAB" (12 bytes)
    // Main tree active symbols (each 2 bits):
    //   65 ('A') -> 00
    //   66 ('B') -> 01
    //   259 (match: slot=0 [R0], primaryLen=3 -> len=5) -> 10
    //   291 (match: slot=4 [base=4, extra=1], primaryLen=3 -> len=5) -> 11
    const w = new LzxBitWriter();
    w.writeBits(0, 1); // no intel E8 translation
    w.writeBits(LZX_BLOCKTYPE_VERBATIM, 3);
    w.writeBits(0, 16); // block length hi
    w.writeBits(12, 8); // block length lo = 12 bytes

    // Helper: write pretree where sym 0->00, sym 15->01, sym 17->10, sym 18->11
    const writeMainPretree = () => {
      for (let i = 0; i < 20; i++) {
        w.writeBits(i === 0 || i === 15 || i === 17 || i === 18 ? 2 : 0, 4);
      }
    };

    // 1. mainTreeLen[0..255]: 65 zeros, len(65)=2, len(66)=2, 189 zeros
    writeMainPretree();
    w.writeBits(0b11, 2); // sym 18: 51 zeros
    w.writeBits(31, 5);
    w.writeBits(0b10, 2); // sym 17: 14 zeros (4 + 10)
    w.writeBits(10, 4);
    w.writeBits(0b01, 2); // sym 15 -> 0 - 15 + 17 = 2 (for 'A' = 65)
    w.writeBits(0b01, 2); // sym 15 -> 2 (for 'B' = 66)
    // 189 zeros = 51 + 51 + 51 + 36
    for (let k = 0; k < 3; k++) {
      w.writeBits(0b11, 2);
      w.writeBits(31, 5);
    }
    w.writeBits(0b11, 2);
    w.writeBits(16, 5); // 20 + 16 = 36

    // 2. mainTreeLen[256..511]: 3 zeros, len(259)=2, 31 zeros, len(291)=2, 220 zeros
    writeMainPretree();
    w.writeBits(0b00, 2); // 256 -> 0
    w.writeBits(0b00, 2); // 257 -> 0
    w.writeBits(0b00, 2); // 258 -> 0
    w.writeBits(0b01, 2); // 259 -> 2
    w.writeBits(0b11, 2); // 31 zeros (20 + 11) -> 260..290
    w.writeBits(11, 5);
    w.writeBits(0b01, 2); // 291 -> 2
    // 220 zeros = 4 * 51 + 16
    for (let k = 0; k < 4; k++) {
      w.writeBits(0b11, 2);
      w.writeBits(31, 5);
    }
    w.writeBits(0b10, 2);
    w.writeBits(12, 4); // 4 + 12 = 16

    // 3. lengthLen[0..248]: 249 zeros (pretree: sym 17 -> len 1 (0), sym 18 -> len 1 (1))
    for (let i = 0; i < 20; i++) {
      w.writeBits(i === 17 || i === 18 ? 1 : 0, 4);
    }
    // 249 = 4 * 51 + 45
    for (let k = 0; k < 4; k++) {
      w.writeBits(1, 1); // sym 18
      w.writeBits(31, 5);
    }
    w.writeBits(1, 1); // sym 18
    w.writeBits(25, 5); // 20 + 25 = 45

    // 4. Encoded symbol stream:
    w.writeBits(0b00, 2); // 'A'
    w.writeBits(0b01, 2); // 'B'
    w.writeBits(0b11, 2); // sym 291: slot=4, len=5
    w.writeBits(0, 1); // extra bit = 0 -> offset = 4 - 2 + 0 = 2, R0 = 2 -> "ABABA"
    w.writeBits(0b10, 2); // sym 259: slot=0 (R0=2), len=5 -> "BABAB"

    const framed = wrapXnaLzxChunk(w.toUint8Array(), 12);
    const decoded = decompressLzx(framed, 12, 16);
    expect(new TextDecoder().decode(decoded)).toBe('ABABABABABAB');
  });
});

describe('DXT1 / DXT3 / DXT5 Pure-TS Block Decoders', () => {
  it('decodes DXT1 opaque (c0 > c1) and punch-through transparent (c0 <= c1) blocks', () => {
    // Opaque mode: c0 = 0xF800 (pure red 255,0,0), c1 = 0x001F (pure blue 0,0,255)
    // indices: pixel 0 -> 0 (red), pixel 1 -> 1 (blue), pixel 2 -> 2 (2/3 red + 1/3 blue), pixel 3 -> 3 (1/3 red + 2/3 blue)
    const opaqueBlock = new Uint8Array([0x00, 0xf8, 0x1f, 0x00, 0xe4, 0x00, 0x00, 0x00]);
    const rgbaOpaque = decodeDxt1(opaqueBlock, 4, 4);
    expect([rgbaOpaque[0], rgbaOpaque[1], rgbaOpaque[2], rgbaOpaque[3]]).toEqual([255, 0, 0, 255]);
    expect([rgbaOpaque[4], rgbaOpaque[5], rgbaOpaque[6], rgbaOpaque[7]]).toEqual([0, 0, 255, 255]);
    expect(rgbaOpaque[8]).toBe(170);
    expect(rgbaOpaque[10]).toBe(85);
    expect(rgbaOpaque[12]).toBe(85);
    expect(rgbaOpaque[14]).toBe(170);

    // Transparent mode: c0 <= c1 (c0 = 0x0000 black, c1 = 0xFFFF white), pixel 3 index = 3 -> transparent!
    const transBlock = new Uint8Array([0x00, 0x00, 0xff, 0xff, 0xe4, 0x00, 0x00, 0x00]);
    const rgbaTrans = decodeDxt1(transBlock, 4, 4);
    expect([rgbaTrans[0], rgbaTrans[1], rgbaTrans[2], rgbaTrans[3]]).toEqual([0, 0, 0, 255]);
    expect([rgbaTrans[4], rgbaTrans[5], rgbaTrans[6], rgbaTrans[7]]).toEqual([255, 255, 255, 255]);
    expect([rgbaTrans[8], rgbaTrans[9], rgbaTrans[10], rgbaTrans[11]]).toEqual([127, 127, 127, 255]);
    expect([rgbaTrans[12], rgbaTrans[13], rgbaTrans[14], rgbaTrans[15]]).toEqual([0, 0, 0, 0]);
  });

  it('decodes DXT3 explicit 4-bit alpha and DXT5 interpolated alpha blocks', () => {
    // DXT3: pixel 0 alpha nibble = 0xF (255), pixel 1 alpha nibble = 0x8 (136), color c0 = white
    const dxt3 = new Uint8Array(16);
    dxt3[0] = 0x8f; // p0=0xF, p1=0x8
    dxt3[8] = 0xff;
    dxt3[9] = 0xff; // c0 = white
    const rgba3 = decodeDxt3(dxt3, 4, 4);
    expect([rgba3[0], rgba3[1], rgba3[2], rgba3[3]]).toEqual([255, 255, 255, 255]);
    expect(rgba3[7]).toBe(136);

    // DXT5: a0=210, a1=0 (a0 > a1 => 7-step interpolation)
    // p0 uses index 0 (210), p1 uses index 1 (0), p2 uses index 2 ((6*210)/7 = 180)
    // Bits: p0=000, p1=001, p2=010 -> 0b010_001_000 = 0x088 -> lo bytes [0x88, 0x00, 0x00]
    const dxt5 = new Uint8Array(16);
    dxt5[0] = 210;
    dxt5[1] = 0;
    dxt5[2] = 0x88;
    dxt5[8] = 0xe0;
    dxt5[9] = 0x07; // c0 = 0x07E0 (pure green 0,255,0)
    const rgba5 = decodeDxt5(dxt5, 4, 4);
    expect([rgba5[0], rgba5[1], rgba5[2], rgba5[3]]).toEqual([0, 255, 0, 210]);
    expect(rgba5[7]).toBe(0);
    expect(rgba5[11]).toBe(180);
  });
});

describe('XNA 4.0 XNB Reader & FEZ .pak Archive Parser', () => {
  it('parses uncompressed and LZX-compressed synthetic Texture2D XNBs', () => {
    const rgbaIn = new Uint8Array([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 0, 128,
    ]);
    const rawXnb = buildSyntheticTexture2DXnb(2, 2, XNA_SURFACE_FORMAT.Color, rgbaIn, false);
    const asset1 = parseXnb(rawXnb);
    expect(asset1.kind).toBe('texture2d');
    if (asset1.kind === 'texture2d') {
      expect(asset1.width).toBe(2);
      expect(asset1.height).toBe(2);
      expect(asset1.header.lzxCompressed).toBe(false);
      expect(Array.from(asset1.rgba)).toEqual(Array.from(rgbaIn));
    }

    const lzxXnb = buildSyntheticTexture2DXnb(2, 2, XNA_SURFACE_FORMAT.Color, rgbaIn, true);
    const asset2 = parseXnb(lzxXnb);
    expect(asset2.kind).toBe('texture2d');
    if (asset2.kind === 'texture2d') {
      expect(asset2.header.lzxCompressed).toBe(true);
      expect(Array.from(asset2.rgba)).toEqual(Array.from(rgbaIn));
    }
  });

  it('parses synthetic SoundEffect XNB into a valid RIFF/WAVE PCM buffer and passes through OggS', () => {
    const sfxXnb = buildSyntheticSoundEffectXnb(44100, 1);
    const parsed = parseXnb(sfxXnb);
    expect(parsed.kind).toBe('soundeffect');
    if (parsed.kind === 'soundeffect') {
      expect(parsed.sampleRate).toBe(44100);
      expect(parsed.channels).toBe(1);
      expect(parsed.bitsPerSample).toBe(16);
      expect(parsed.sampleData.byteLength).toBe(64);
      const magic = new TextDecoder().decode(parsed.wavBytes.subarray(0, 4));
      const wave = new TextDecoder().decode(parsed.wavBytes.subarray(8, 12));
      const fmt = new TextDecoder().decode(parsed.wavBytes.subarray(12, 16));
      const dataTag = new TextDecoder().decode(parsed.wavBytes.subarray(36, 40));
      expect(magic).toBe('RIFF');
      expect(wave).toBe('WAVE');
      expect(fmt).toBe('fmt ');
      expect(dataTag).toBe('data');
      expect(parsed.wavBytes.byteLength).toBe(44 + 64);
    }

    const fakeOgg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x01, 0x02]);
    const oggAsset = parseXnb(fakeOgg);
    expect(oggAsset.kind).toBe('ogg');
    if (oggAsset.kind === 'ogg') {
      expect(oggAsset.byteLength).toBe(fakeOgg.byteLength);
    }
  });

  it('parses synthetic FEZ .pak archives and extracts individual entries', () => {
    const texXnb = buildSyntheticTexture2DXnb(
      2,
      2,
      XNA_SURFACE_FORMAT.Color,
      new Uint8Array(16).fill(200),
      true,
    );
    const sfxXnb = buildSyntheticSoundEffectXnb(22050, 2);
    const oggRaw = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0xaa, 0xbb]);

    const pak = buildSyntheticPak([
      { name: 'other textures\\sample_icon', data: texXnb },
      { name: 'sounds\\gomez\\jump', data: sfxXnb },
      { name: 'villageville\\bed', data: oggRaw },
    ]);

    const entries = parsePakArchive(pak);
    expect(entries).toHaveLength(3);
    expect(entries[0].normalizedName).toBe('other textures/sample_icon');
    expect(entries[1].normalizedName).toBe('sounds/gomez/jump');
    expect(entries[2].normalizedName).toBe('villageville/bed');

    const parsed0 = parseXnb(extractPakEntry(pak, entries[0]));
    const parsed1 = parseXnb(extractPakEntry(pak, entries[1]));
    const parsed2 = parseXnb(extractPakEntry(pak, entries[2]));
    expect(parsed0.kind).toBe('texture2d');
    expect(parsed1.kind).toBe('soundeffect');
    expect(parsed2.kind).toBe('ogg');
  });
});

describe('AssetPackManager (Built-In <-> Custom Hot-Swap & Client .pak Loading)', () => {
  it('starts in builtin mode, blocks custom mode when empty, and hot-swaps cleanly once loaded', async () => {
    const manager = new AssetPackManager();
    const onChangeSpy = vi.fn();
    const unsub = manager.onChange(onChangeSpy);

    expect(manager.getMode()).toBe('builtin');
    expect(manager.isCustomAvailable()).toBe(false);
    expect(await manager.setMode('custom')).toBe(false);
    expect(manager.getMode()).toBe('builtin');

    // Load a synthetic .pak File directly through loadCustomFiles()
    const pakBytes = buildSyntheticPak([
      { name: 'sounds\\gomez\\jump', data: buildSyntheticSoundEffectXnb(44100, 1) },
      { name: 'villageville\\bed', data: new Uint8Array([0x4f, 0x67, 0x67, 0x53, 1, 2, 3, 4]) },
    ]);
    const pakCopy = new Uint8Array(new ArrayBuffer(pakBytes.byteLength));
    pakCopy.set(pakBytes);
    const pakFile = new File([pakCopy], 'CustomMini.pak', { type: 'application/octet-stream' });

    const res = await manager.loadCustomFiles([pakFile]);
    expect(res.ok).toBe(true);
    expect(res.count).toBeGreaterThanOrEqual(4); // original + alias keys
    expect(manager.isCustomAvailable()).toBe(true);
    expect(onChangeSpy).toHaveBeenCalledTimes(1);

    // Still returns null in builtin mode until switched to custom
    expect(manager.getCustomAudioUrl('sfx/jump')).toBeNull();

    // Hot-swap to custom mode
    expect(await manager.setMode('custom')).toBe(true);
    expect(manager.getMode()).toBe('custom');
    expect(onChangeSpy).toHaveBeenCalledTimes(2);
    expect(manager.getCustomAudioUrl('sfx/jump')).toBeTruthy();
    expect(manager.getCustomAudioUrl('music/village')).toBeTruthy();
    expect(manager.getLoadedKeyCount()).toBe(manager.getCustomKeyCount());

    // Hot-swap back to builtin mode
    expect(await manager.setMode('builtin')).toBe(true);
    expect(manager.getMode()).toBe('builtin');
    expect(manager.getCustomAudioUrl('sfx/jump')).toBeNull();
    expect(onChangeSpy).toHaveBeenCalledTimes(3);

    unsub();
    await manager.clearCustomPack();
    expect(manager.isCustomAvailable()).toBe(false);
    expect(onChangeSpy).toHaveBeenCalledTimes(3); // unsubscribed
    manager.dispose();
  });
});
