// ============================================================================
// krunked FEZ — Clean-Room XNA 4.0 LZXD Decompressor
// Pure TypeScript, zero external dependencies, browser & Node safe.
// Implements the LZXD specification (MS-PATCH / XNA 4.0 Content Pipeline):
// - 16-bit little-endian word MSB-first bitstream reader
// - Canonical Huffman table builder (pretree, main, length, aligned)
// - Verbatim (type 1), Aligned Offset (type 2), and Uncompressed (type 3) blocks
// - LRU repeated match offsets (R0, R1, R2) & circular sliding window
// - XNA 4.0 chunk frame headers (0xFF explicit frame size vs 0x8000 default)
// - Intel E8 CALL relative-offset translation
// ============================================================================

const LZX_MIN_MATCH = 2;
const LZX_NUM_CHARS = 256;

export const LZX_BLOCKTYPE_INVALID = 0;
export const LZX_BLOCKTYPE_VERBATIM = 1;
export const LZX_BLOCKTYPE_ALIGNED = 2;
export const LZX_BLOCKTYPE_UNCOMPRESSED = 3;

const LZX_PRETREE_NUM_ELEMENTS = 20;
const LZX_ALIGNED_NUM_ELEMENTS = 8;
const LZX_NUM_PRIMARY_LENGTHS = 7;
const LZX_NUM_SECONDARY_LENGTHS = 249;

const LZX_PRETREE_MAXSYMBOLS = LZX_PRETREE_NUM_ELEMENTS;
const LZX_PRETREE_TABLEBITS = 6;

const LZX_MAINTREE_MAXSYMBOLS = LZX_NUM_CHARS + 50 * 8; // 656
const LZX_MAINTREE_TABLEBITS = 12;

const LZX_LENGTH_MAXSYMBOLS = LZX_NUM_SECONDARY_LENGTHS + 1; // 250
const LZX_LENGTH_TABLEBITS = 12;

const LZX_ALIGNED_MAXSYMBOLS = LZX_ALIGNED_NUM_ELEMENTS; // 8
const LZX_ALIGNED_TABLEBITS = 7;

const LZX_LENTABLE_SAFETY = 64;
const LZX_DEFAULT_FRAME_SIZE = 0x8000; // 32768

// Precomputed position slot tables (51 slots)
const EXTRA_BITS = new Uint8Array(51);
const POSITION_BASE = new Uint32Array(51);

(function initStaticTables() {
  for (let i = 0, j = 0; i <= 50; i += 2) {
    EXTRA_BITS[i] = j;
    if (i + 1 <= 50) {
      EXTRA_BITS[i + 1] = j;
    }
    if (i !== 0 && j < 17) {
      j++;
    }
  }
  let base = 0;
  for (let i = 0; i <= 50; i++) {
    POSITION_BASE[i] = base;
    base += 1 << EXTRA_BITS[i];
  }
})();

/**
 * Builds a canonical Huffman lookup + overflow binary tree table.
 * Direct lookup covers codes of length 1..nbits; longer codes up to 16 bits
 * traverse binary tree nodes stored starting at index (1 << nbits).
 */
export function makeDecodeTable(
  nsyms: number,
  nbits: number,
  lengths: Uint8Array,
  table: Uint16Array,
): boolean {
  let pos = 0;
  let bitNum = 1;
  let tableMask = 1 << nbits;
  let bitMask = tableMask >>> 1;
  let nextSymbol = bitMask;

  // Fill direct lookup entries for code lengths 1..nbits
  while (bitNum <= nbits) {
    for (let sym = 0; sym < nsyms; sym++) {
      if (lengths[sym] === bitNum) {
        const leaf = pos;
        pos += bitMask;
        if (pos > tableMask) {
          return false; // Over-subscribed table
        }
        table.fill(sym, leaf, leaf + bitMask);
      }
    }
    bitMask >>>= 1;
    bitNum++;
  }

  // If codes longer than nbits exist, build overflow binary tree
  if (pos !== tableMask) {
    table.fill(0, pos, tableMask);
    pos = (pos << 16) >>> 0;
    tableMask = (tableMask << 16) >>> 0;
    bitMask = 1 << 15;

    while (bitNum <= 16) {
      for (let sym = 0; sym < nsyms; sym++) {
        if (lengths[sym] === bitNum) {
          let leaf = pos >>> 16;
          for (let fill = 0; fill < bitNum - nbits; fill++) {
            if (table[leaf] === 0) {
              table[nextSymbol << 1] = 0;
              table[(nextSymbol << 1) + 1] = 0;
              table[leaf] = nextSymbol++;
            }
            leaf = table[leaf] << 1;
            if (((pos >>> (15 - fill)) & 1) !== 0) {
              leaf++;
            }
          }
          table[leaf] = sym;
          pos = (pos + bitMask) >>> 0;
          if (pos > tableMask) {
            return false; // Over-subscribed table
          }
        }
      }
      bitMask >>>= 1;
      bitNum++;
    }
  }

  if (pos === tableMask) {
    return true;
  }

  // An all-zero length table (unused tree) is legal in LZXD
  for (let sym = 0; sym < nsyms; sym++) {
    if (lengths[sym] !== 0) {
      return false;
    }
  }
  return true;
}

/**
 * MSB-first bitstream reader fed by 16-bit little-endian words (LZXD wire format).
 */
class LzxBitBuffer {
  private data: Uint8Array = new Uint8Array(0);
  public pos = 0;
  public end = 0;
  public bitbuf = 0; // uint32, left-aligned (next bit at bit 31)
  public bitsLeft = 0;

  public reset(data: Uint8Array, start: number, end: number): void {
    this.data = data;
    this.pos = start;
    this.end = end;
    this.bitbuf = 0;
    this.bitsLeft = 0;
  }

  public initBitStream(): void {
    this.bitbuf = 0;
    this.bitsLeft = 0;
  }

  public ensureBits(bits: number): void {
    while (this.bitsLeft < bits) {
      const lo = this.pos < this.end ? this.data[this.pos++] : 0;
      const hi = this.pos < this.end ? this.data[this.pos++] : 0;
      const word = (hi << 8) | lo;
      this.bitbuf = (this.bitbuf | (word << (16 - this.bitsLeft))) >>> 0;
      this.bitsLeft += 16;
    }
  }

  public peekBits(bits: number): number {
    if (bits === 0) return 0;
    return this.bitbuf >>> (32 - bits);
  }

  public removeBits(bits: number): void {
    if (bits === 0) return;
    this.bitbuf = (this.bitbuf << bits) >>> 0;
    this.bitsLeft -= bits;
  }

  public readBits(bits: number): number {
    if (bits === 0) return 0;
    if (bits <= 16) {
      this.ensureBits(bits);
      const val = this.bitbuf >>> (32 - bits);
      this.bitbuf = (this.bitbuf << bits) >>> 0;
      this.bitsLeft -= bits;
      return val;
    }
    const hiBits = bits - 16;
    const hi = this.readBits(hiBits);
    const lo = this.readBits(16);
    return ((hi << 16) | lo) >>> 0;
  }

  public alignForUncompressed(): void {
    // Pull up to 16 pad bits; if more than 16 bits are buffered, step back one word
    this.ensureBits(16);
    if (this.bitsLeft > 16) {
      this.pos -= 2;
    }
    this.bitbuf = 0;
    this.bitsLeft = 0;
  }

  public readRawUInt32LE(): number {
    const b0 = this.readRawByte();
    const b1 = this.readRawByte();
    const b2 = this.readRawByte();
    const b3 = this.readRawByte();
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
  }

  public readRawByte(): number {
    return this.pos < this.end ? this.data[this.pos++] : 0;
  }

  public skipRawByte(): void {
    if (this.pos < this.end) {
      this.pos++;
    }
  }
}

export class LzxDecoder {
  private readonly window: Uint8Array;
  private readonly windowSize: number;
  private readonly windowMask: number;
  private readonly mainElements: number;

  private windowPos = 0;
  private r0 = 1;
  private r1 = 1;
  private r2 = 1;

  private headerRead = false;
  private blockType = LZX_BLOCKTYPE_INVALID;
  private blockLength = 0;
  private blockRemaining = 0;

  private framesRead = 0;
  private intelFilesize = 0;
  private intelCurpos = 0;
  private intelStarted = false;

  private readonly pretreeLen = new Uint8Array(LZX_PRETREE_MAXSYMBOLS + LZX_LENTABLE_SAFETY);
  private readonly pretreeTable = new Uint16Array(
    (1 << LZX_PRETREE_TABLEBITS) + (LZX_PRETREE_MAXSYMBOLS << 1) + 4,
  );

  private readonly mainTreeLen = new Uint8Array(LZX_MAINTREE_MAXSYMBOLS + LZX_LENTABLE_SAFETY);
  private readonly mainTreeTable = new Uint16Array(
    (1 << LZX_MAINTREE_TABLEBITS) + (LZX_MAINTREE_MAXSYMBOLS << 1) + 4,
  );

  private readonly lengthLen = new Uint8Array(LZX_LENGTH_MAXSYMBOLS + LZX_LENTABLE_SAFETY);
  private readonly lengthTable = new Uint16Array(
    (1 << LZX_LENGTH_TABLEBITS) + (LZX_LENGTH_MAXSYMBOLS << 1) + 4,
  );

  private readonly alignedLen = new Uint8Array(LZX_ALIGNED_MAXSYMBOLS + LZX_LENTABLE_SAFETY);
  private readonly alignedTable = new Uint16Array(
    (1 << LZX_ALIGNED_TABLEBITS) + (LZX_ALIGNED_MAXSYMBOLS << 1) + 4,
  );

  private readonly bitbuf = new LzxBitBuffer();

  constructor(windowBits = 16) {
    if (windowBits < 15 || windowBits > 21) {
      throw new RangeError(`LZX windowBits must be in [15, 21], got ${windowBits}`);
    }
    this.windowSize = 1 << windowBits;
    this.windowMask = this.windowSize - 1;
    this.window = new Uint8Array(this.windowSize);

    let posnSlots: number;
    if (windowBits === 20) {
      posnSlots = 42;
    } else if (windowBits === 21) {
      posnSlots = 50;
    } else {
      posnSlots = windowBits << 1;
    }
    this.mainElements = LZX_NUM_CHARS + (posnSlots << 3);
  }

  private readHuffSym(
    table: Uint16Array,
    lengths: Uint8Array,
    nsyms: number,
    tableBits: number,
  ): number {
    const bb = this.bitbuf;
    bb.ensureBits(16);
    let sym = table[bb.peekBits(tableBits)];
    if (sym >= nsyms) {
      let mask = (1 << (32 - tableBits)) >>> 0;
      do {
        mask >>>= 1;
        sym <<= 1;
        if ((bb.bitbuf & mask) !== 0) {
          sym |= 1;
        }
        if (mask === 0) {
          return 0;
        }
        sym = table[sym];
      } while (sym >= nsyms);
    }
    const len = lengths[sym];
    bb.removeBits(len);
    return sym;
  }

  private readLengths(lens: Uint8Array, first: number, last: number): void {
    const bb = this.bitbuf;
    for (let x = 0; x < LZX_PRETREE_NUM_ELEMENTS; x++) {
      this.pretreeLen[x] = bb.readBits(4);
    }
    if (
      !makeDecodeTable(
        LZX_PRETREE_MAXSYMBOLS,
        LZX_PRETREE_TABLEBITS,
        this.pretreeLen,
        this.pretreeTable,
      )
    ) {
      throw new Error('LZXD: Failed to build pretree Huffman decode table');
    }

    let x = first;
    while (x < last) {
      let z = this.readHuffSym(
        this.pretreeTable,
        this.pretreeLen,
        LZX_PRETREE_MAXSYMBOLS,
        LZX_PRETREE_TABLEBITS,
      );
      if (z === 17) {
        const run = bb.readBits(4) + 4;
        const end = Math.min(last, x + run);
        lens.fill(0, x, end);
        x = end;
      } else if (z === 18) {
        const run = bb.readBits(5) + 20;
        const end = Math.min(last, x + run);
        lens.fill(0, x, end);
        x = end;
      } else if (z === 19) {
        const run = bb.readBits(1) + 4;
        z = this.readHuffSym(
          this.pretreeTable,
          this.pretreeLen,
          LZX_PRETREE_MAXSYMBOLS,
          LZX_PRETREE_TABLEBITS,
        );
        z = lens[x] - z;
        if (z < 0) z += 17;
        const end = Math.min(last, x + run);
        lens.fill(z, x, end);
        x = end;
      } else {
        z = lens[x] - z;
        if (z < 0) z += 17;
        lens[x++] = z;
      }
    }
  }

  /**
   * Decompresses a single LZXD frame from `input[inStart..inEnd]` producing `frameSize` bytes.
   */
  public decompressFrame(
    input: Uint8Array,
    inStart: number,
    inEnd: number,
    frameSize: number,
  ): Uint8Array {
    const bb = this.bitbuf;
    bb.reset(input, inStart, inEnd);

    if (!this.headerRead) {
      const intelFlag = bb.readBits(1);
      if (intelFlag !== 0) {
        const hi = bb.readBits(16);
        const lo = bb.readBits(16);
        this.intelFilesize = ((hi << 16) | lo) | 0;
      }
      this.headerRead = true;
    }

    const startWindowPos = this.windowPos;
    let togo = frameSize;

    while (togo > 0) {
      if (this.blockRemaining === 0) {
        this.blockType = bb.readBits(3);
        const hiLen = bb.readBits(16);
        const loLen = bb.readBits(8);
        this.blockRemaining = this.blockLength = ((hiLen << 8) | loLen) >>> 0;
        if (this.blockLength === 0) {
          throw new Error('LZXD: Invalid zero-length block');
        }

        switch (this.blockType) {
          case LZX_BLOCKTYPE_ALIGNED: {
            for (let i = 0; i < LZX_ALIGNED_NUM_ELEMENTS; i++) {
              this.alignedLen[i] = bb.readBits(3);
            }
            if (
              !makeDecodeTable(
                LZX_ALIGNED_MAXSYMBOLS,
                LZX_ALIGNED_TABLEBITS,
                this.alignedLen,
                this.alignedTable,
              )
            ) {
              throw new Error('LZXD: Failed to build aligned Huffman table');
            }
            // Fall through to verbatim tree decoding
            this.readLengths(this.mainTreeLen, 0, LZX_NUM_CHARS);
            this.readLengths(this.mainTreeLen, LZX_NUM_CHARS, this.mainElements);
            if (
              !makeDecodeTable(
                LZX_MAINTREE_MAXSYMBOLS,
                LZX_MAINTREE_TABLEBITS,
                this.mainTreeLen,
                this.mainTreeTable,
              )
            ) {
              throw new Error('LZXD: Failed to build main Huffman table (aligned)');
            }
            if (this.mainTreeLen[0xe8] !== 0) {
              this.intelStarted = true;
            }
            this.readLengths(this.lengthLen, 0, LZX_NUM_SECONDARY_LENGTHS);
            if (
              !makeDecodeTable(
                LZX_LENGTH_MAXSYMBOLS,
                LZX_LENGTH_TABLEBITS,
                this.lengthLen,
                this.lengthTable,
              )
            ) {
              throw new Error('LZXD: Failed to build length Huffman table (aligned)');
            }
            break;
          }

          case LZX_BLOCKTYPE_VERBATIM: {
            this.readLengths(this.mainTreeLen, 0, LZX_NUM_CHARS);
            this.readLengths(this.mainTreeLen, LZX_NUM_CHARS, this.mainElements);
            if (
              !makeDecodeTable(
                LZX_MAINTREE_MAXSYMBOLS,
                LZX_MAINTREE_TABLEBITS,
                this.mainTreeLen,
                this.mainTreeTable,
              )
            ) {
              throw new Error('LZXD: Failed to build main Huffman table (verbatim)');
            }
            if (this.mainTreeLen[0xe8] !== 0) {
              this.intelStarted = true;
            }
            this.readLengths(this.lengthLen, 0, LZX_NUM_SECONDARY_LENGTHS);
            if (
              !makeDecodeTable(
                LZX_LENGTH_MAXSYMBOLS,
                LZX_LENGTH_TABLEBITS,
                this.lengthLen,
                this.lengthTable,
              )
            ) {
              throw new Error('LZXD: Failed to build length Huffman table (verbatim)');
            }
            break;
          }

          case LZX_BLOCKTYPE_UNCOMPRESSED: {
            this.intelStarted = true;
            bb.alignForUncompressed();
            this.r0 = bb.readRawUInt32LE();
            this.r1 = bb.readRawUInt32LE();
            this.r2 = bb.readRawUInt32LE();
            break;
          }

          default:
            throw new Error(`LZXD: Invalid block type ${this.blockType}`);
        }
      }

      let thisRun = this.blockRemaining;
      if (thisRun > togo) {
        thisRun = togo;
      }
      togo -= thisRun;
      this.blockRemaining -= thisRun;

      if (this.blockType === LZX_BLOCKTYPE_VERBATIM || this.blockType === LZX_BLOCKTYPE_ALIGNED) {
        const isAligned = this.blockType === LZX_BLOCKTYPE_ALIGNED;
        let r0 = this.r0;
        let r1 = this.r1;
        let r2 = this.r2;
        const win = this.window;
        const winMask = this.windowMask;
        let winPos = this.windowPos;

        while (thisRun > 0) {
          let mainElem = this.readHuffSym(
            this.mainTreeTable,
            this.mainTreeLen,
            LZX_MAINTREE_MAXSYMBOLS,
            LZX_MAINTREE_TABLEBITS,
          );

          if (mainElem < LZX_NUM_CHARS) {
            // Literal byte
            win[winPos] = mainElem;
            winPos = (winPos + 1) & winMask;
            thisRun--;
          } else {
            // Match
            mainElem -= LZX_NUM_CHARS;
            let matchLength = mainElem & LZX_NUM_PRIMARY_LENGTHS;
            if (matchLength === LZX_NUM_PRIMARY_LENGTHS) {
              matchLength += this.readHuffSym(
                this.lengthTable,
                this.lengthLen,
                LZX_LENGTH_MAXSYMBOLS,
                LZX_LENGTH_TABLEBITS,
              );
            }
            matchLength += LZX_MIN_MATCH;

            let matchOffset = mainElem >>> 3;
            if (matchOffset > 2) {
              if (!isAligned) {
                if (matchOffset !== 3) {
                  const extra = EXTRA_BITS[matchOffset];
                  const verbatimBits = bb.readBits(extra);
                  matchOffset = POSITION_BASE[matchOffset] - 2 + verbatimBits;
                } else {
                  matchOffset = 1;
                }
              } else {
                const extra = EXTRA_BITS[matchOffset];
                matchOffset = POSITION_BASE[matchOffset] - 2;
                if (extra > 3) {
                  const verbatimBits = bb.readBits(extra - 3);
                  const alignedBits = this.readHuffSym(
                    this.alignedTable,
                    this.alignedLen,
                    LZX_ALIGNED_MAXSYMBOLS,
                    LZX_ALIGNED_TABLEBITS,
                  );
                  matchOffset += (verbatimBits << 3) + alignedBits;
                } else if (extra === 3) {
                  matchOffset += this.readHuffSym(
                    this.alignedTable,
                    this.alignedLen,
                    LZX_ALIGNED_MAXSYMBOLS,
                    LZX_ALIGNED_TABLEBITS,
                  );
                } else if (extra > 0) {
                  matchOffset += bb.readBits(extra);
                } else {
                  matchOffset = 1;
                }
              }
              r2 = r1;
              r1 = r0;
              r0 = matchOffset;
            } else if (matchOffset === 0) {
              matchOffset = r0;
            } else if (matchOffset === 1) {
              matchOffset = r1;
              r1 = r0;
              r0 = matchOffset;
            } else {
              matchOffset = r2;
              r2 = r0;
              r0 = matchOffset;
            }

            let runSrc = (winPos - matchOffset) & winMask;
            for (let k = 0; k < matchLength; k++) {
              win[winPos] = win[runSrc];
              winPos = (winPos + 1) & winMask;
              runSrc = (runSrc + 1) & winMask;
            }
            thisRun -= matchLength;
          }
        }

        if (thisRun < 0) {
          throw new Error(`LZXD: Match overran block boundary by ${-thisRun} bytes`);
        }

        this.windowPos = winPos;
        this.r0 = r0;
        this.r1 = r1;
        this.r2 = r2;
      } else if (this.blockType === LZX_BLOCKTYPE_UNCOMPRESSED) {
        const win = this.window;
        const winMask = this.windowMask;
        let winPos = this.windowPos;
        for (let k = 0; k < thisRun; k++) {
          win[winPos] = bb.readRawByte();
          winPos = (winPos + 1) & winMask;
        }
        this.windowPos = winPos;

        if (this.blockRemaining === 0) {
          if ((this.blockLength & 1) !== 0) {
            bb.skipRawByte();
          }
          bb.initBitStream();
        }
      } else {
        throw new Error(`LZXD: Invalid active block type ${this.blockType}`);
      }
    }

    // Copy decoded frame out of circular window (without mutating window!)
    const frameOut = new Uint8Array(frameSize);
    const firstPart = Math.min(frameSize, this.windowSize - startWindowPos);
    frameOut.set(this.window.subarray(startWindowPos, startWindowPos + firstPart), 0);
    if (firstPart < frameSize) {
      frameOut.set(this.window.subarray(0, frameSize - firstPart), firstPart);
    }

    // Apply Intel E8 CALL translation if active in header
    if (this.framesRead++ < 32768 && this.intelFilesize !== 0) {
      if (frameSize <= 6 || !this.intelStarted) {
        this.intelCurpos += frameSize;
      } else {
        const filesize = this.intelFilesize;
        let curpos = this.intelCurpos;
        const limit = frameSize - 10;
        let p = 0;
        while (p < limit) {
          if (frameOut[p++] !== 0xe8) {
            curpos++;
            continue;
          }
          const absOff =
            (frameOut[p] |
              (frameOut[p + 1] << 8) |
              (frameOut[p + 2] << 16) |
              (frameOut[p + 3] << 24)) |
            0;
          if (absOff >= -curpos && absOff < filesize) {
            const relOff = (absOff >= 0 ? absOff - curpos : absOff + filesize) | 0;
            frameOut[p] = relOff & 0xff;
            frameOut[p + 1] = (relOff >>> 8) & 0xff;
            frameOut[p + 2] = (relOff >>> 16) & 0xff;
            frameOut[p + 3] = (relOff >>> 24) & 0xff;
          }
          p += 4;
          curpos += 5;
        }
        this.intelCurpos += frameSize;
      }
    }

    return frameOut;
  }
}

/**
 * Decompresses an XNA 4.0 LZXD framed byte stream into `expectedOutputSize` bytes.
 * Each XNA frame begins with either:
 *   - `[0xFF, frameHi, frameLo, compHi, compLo]` (explicit uncompressed frame size)
 *   - `[compHi, compLo]` (implicit 0x8000 = 32768-byte uncompressed frame size)
 */
export function decompressLzx(
  input: Uint8Array,
  expectedOutputSize: number,
  windowBits = 16,
): Uint8Array {
  if (expectedOutputSize === 0) {
    return new Uint8Array(0);
  }
  const decoder = new LzxDecoder(windowBits);
  const output = new Uint8Array(expectedOutputSize);

  let inPos = 0;
  let outPos = 0;

  while (outPos < expectedOutputSize && inPos + 1 < input.length) {
    const hi = input[inPos++];
    const lo = input[inPos++];

    let frameSize = LZX_DEFAULT_FRAME_SIZE;
    let blockSize = (hi << 8) | lo;

    if (hi === 0xff) {
      if (inPos + 2 >= input.length) {
        break;
      }
      const frameLo = input[inPos++];
      frameSize = (lo << 8) | frameLo;
      const compHi = input[inPos++];
      const compLo = input[inPos++];
      blockSize = (compHi << 8) | compLo;
    }

    if (blockSize === 0 || frameSize === 0) {
      break;
    }

    const chunkEnd = Math.min(input.length, inPos + blockSize);
    const frameBytes = decoder.decompressFrame(input, inPos, chunkEnd, frameSize);
    inPos = chunkEnd;

    const toCopy = Math.min(frameBytes.length, expectedOutputSize - outPos);
    output.set(frameBytes.subarray(0, toCopy), outPos);
    outPos += toCopy;
  }

  if (outPos < expectedOutputSize) {
    throw new Error(
      `LZXD: Truncated stream (decoded ${outPos} of ${expectedOutputSize} expected bytes)`,
    );
  }

  return output;
}
