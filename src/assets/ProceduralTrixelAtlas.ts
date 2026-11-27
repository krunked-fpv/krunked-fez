// ============================================================================
// krunked FEZ — Procedural 16x16x16-Trixel Pixel-Art Tile Atlas
// Deterministic handcrafted pixel-art tiles with strict NearestFilter,
// zero mipmaps, 1px edge-extrusion padding, and Node-safe inspection metadata.
// ============================================================================

import * as THREE from 'three';
import type { TrileDef } from '../contracts/index.ts';

export type TrileVisualStyle = TrileDef['visualStyle'];
export type TileFaceKind = 'top' | 'side' | 'bottom';

export type ArtTileStyle =
  | 'art_stucco'
  | 'art_window_dark'
  | 'art_window_lit'
  | 'art_leaf_light'
  | 'art_leaf_dark'
  | 'art_bark'
  | 'art_gold_metal'
  | 'art_marble'
  | 'art_obsidian'
  | 'art_arch_stone'
  | 'art_shingle_blue'
  | 'art_bell_bronze';

export interface TileUvRect {
  u0: number;
  v0: number; // bottom V (canvas bottom of tile)
  u1: number;
  v1: number; // top V (canvas top of tile)
  col: number;
  row: number;
  px: number;
  py: number;
}

export interface TrixelAtlasDescriptor {
  atlasWidth: number;
  atlasHeight: number;
  tileSize: number;
  cellSize: number;
  filterMode: 'NearestFilter';
  generateMipmaps: false;
  visualStyles: readonly TrileVisualStyle[];
  artStyles: readonly ArtTileStyle[];
  tileCount: number;
  uvTable: Readonly<Record<string, TileUvRect>>;
}

export interface TrixelAtlasBundle {
  descriptor: TrixelAtlasDescriptor;
  canvas: HTMLCanvasElement | null;
  texture: THREE.CanvasTexture | null;
  waterCausticTexture: THREE.CanvasTexture | null;
  waterfallTexture: THREE.CanvasTexture | null;
  foliageTexture: THREE.CanvasTexture | null;
  cloudShadowTexture: THREE.CanvasTexture | null;
  getFaceUV(style: TrileVisualStyle, face: TileFaceKind): TileUvRect;
  getArtUV(style: ArtTileStyle): TileUvRect;
  applyCustomAtlas(customCanvas: HTMLCanvasElement | null): void;
  dispose(): void;
}

export const ALL_VISUAL_STYLES: readonly TrileVisualStyle[] = [
  'grass_stone',
  'stone_block',
  'mossy_ruin',
  'village_brick',
  'village_timber',
  'roof_shingle',
  'wood_plank',
  'bridge_top',
  'ladder_block',
  'vine_stone',
  'gold_rune',
  'cyan_rune',
  'industrial_steel',
  'mine_rock',
  'sewer_brick',
  'lava_basalt',
  'grave_slate',
  'zu_monolith',
  'void_crystal',
  'bouncer_pad',
  'crumble_tile',
  'spin_tile',
  'destructible_brick',
  'water_trim',
];

export const ALL_ART_STYLES: readonly ArtTileStyle[] = [
  'art_stucco',
  'art_window_dark',
  'art_window_lit',
  'art_leaf_light',
  'art_leaf_dark',
  'art_bark',
  'art_gold_metal',
  'art_marble',
  'art_obsidian',
  'art_arch_stone',
  'art_shingle_blue',
  'art_bell_bronze',
];

const TILE_SIZE = 16;
const CELL_PAD = 1;
const CELL_SIZE = TILE_SIZE + CELL_PAD * 2; // 18px with 1px edge extrusion
const ATLAS_WIDTH = 512;
const ATLAS_HEIGHT = 256;
const COLS = Math.floor(ATLAS_WIDTH / CELL_SIZE); // 28

// ============================================================================
// DETERMINISTIC PIXEL NOISE & COLOR HELPERS (Zero Math.random)
// ============================================================================

function hash2d(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

interface RGB {
  r: number;
  g: number;
  b: number;
  a?: number;
}

function rgb(hex: string, a = 255): RGB {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const v = parseInt(clean, 16);
  return {
    r: (v >> 16) & 255,
    g: (v >> 8) & 255,
    b: v & 255,
    a,
  };
}

function mixRgb(c1: RGB, c2: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(c1.r + (c2.r - c1.r) * k),
    g: Math.round(c1.g + (c2.g - c1.g) * k),
    b: Math.round(c1.b + (c2.b - c1.b) * k),
    a: Math.round((c1.a ?? 255) + ((c2.a ?? 255) - (c1.a ?? 255)) * k),
  };
}

function shade(c: RGB, factor: number): RGB {
  return {
    r: Math.max(0, Math.min(255, Math.round(c.r * factor))),
    g: Math.max(0, Math.min(255, Math.round(c.g * factor))),
    b: Math.max(0, Math.min(255, Math.round(c.b * factor))),
    a: c.a ?? 255,
  };
}

class PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  set(x: number, y: number, c: RGB): void {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= this.width || yi >= this.height) return;
    const i = (yi * this.width + xi) * 4;
    this.data[i] = c.r;
    this.data[i + 1] = c.g;
    this.data[i + 2] = c.b;
    this.data[i + 3] = c.a ?? 255;
  }

  get(x: number, y: number): RGB {
    const xi = Math.max(0, Math.min(this.width - 1, x | 0));
    const yi = Math.max(0, Math.min(this.height - 1, y | 0));
    const i = (yi * this.width + xi) * 4;
    return {
      r: this.data[i],
      g: this.data[i + 1],
      b: this.data[i + 2],
      a: this.data[i + 3],
    };
  }

  fill(c: RGB): void {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        this.set(x, y, c);
      }
    }
  }

  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x + dx, y + dy, c);
      }
    }
  }

  blitWithExtrude(src: PixelBuffer, destX: number, destY: number): void {
    const w = src.width;
    const h = src.height;
    // Center 16x16
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        this.set(destX + x, destY + y, src.get(x, y));
      }
    }
    // Extrude 1px borders to prevent any UV seam bleed
    for (let x = 0; x < w; x++) {
      this.set(destX + x, destY - 1, src.get(x, 0));
      this.set(destX + x, destY + h, src.get(x, h - 1));
    }
    for (let y = 0; y < h; y++) {
      this.set(destX - 1, destY + y, src.get(0, y));
      this.set(destX + w, destY + y, src.get(w - 1, y));
    }
    this.set(destX - 1, destY - 1, src.get(0, 0));
    this.set(destX + w, destY - 1, src.get(w - 1, 0));
    this.set(destX - 1, destY + h, src.get(0, h - 1));
    this.set(destX + w, destY + h, src.get(w - 1, h - 1));
  }
}

// ============================================================================
// HANDCRAFTED 16x16 PIXEL-ART TILE PAINTERS
// ============================================================================

function paintSandstoneBase(
  buf: PixelBuffer,
  seed: number,
  light: RGB,
  mid: RGB,
  dark: RGB,
  mortar: RGB,
  rowOffsets = [0, 5, 11],
): void {
  buf.fill(mid);
  const rowBounds = [0, 5, 11, 16];
  for (let r = 0; r < 3; r++) {
    const y0 = rowBounds[r];
    const y1 = rowBounds[r + 1];
    const jointX = rowOffsets[r];
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < 16; x++) {
        const isHJoint = y === y1 - 1;
        const isVJoint = x === jointX || x === (jointX + 8) % 16;
        if (isHJoint || isVJoint) {
          buf.set(x, y, mortar);
          continue;
        }
        const n = hash2d(x, y, seed + r * 31);
        const isTopHighlight = y === y0;
        const isLeftBevel = x === (jointX + 1) % 16 || x === (jointX + 9) % 16;
        let col = mid;
        if (isTopHighlight) {
          col = n > 0.35 ? light : mixRgb(light, mid, 0.45);
        } else if (isLeftBevel && n > 0.3) {
          col = mixRgb(light, mid, 0.55);
        } else if (y === y1 - 2) {
          col = n > 0.45 ? dark : mixRgb(mid, dark, 0.5);
        } else if (n < 0.16) {
          col = dark;
        } else if (n > 0.84) {
          col = light;
        } else if ((x + y) % 2 === 0 && n > 0.58) {
          col = mixRgb(mid, light, 0.3);
        }
        buf.set(x, y, col);
      }
    }
  }
}

function paintGrassTop(buf: PixelBuffer, seed: number): void {
  const bright = rgb('#97ec64');
  const sunlit = rgb('#62d964');
  const lush = rgb('#39b85f');
  const deep = rgb('#248c4e');
  const rim = rgb('#1b6e42');

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = hash2d(x, y, seed);
      const n2 = hash2d(x >> 1, y >> 1, seed + 97);
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      let col = lush;
      if (border) {
        col = n > 0.45 ? deep : rim;
      } else if (x === 1 || y === 1) {
        col = n > 0.3 ? sunlit : bright;
      } else if (n2 > 0.65 && n > 0.45) {
        col = n > 0.8 ? bright : sunlit;
      } else if (n < 0.22) {
        col = deep;
      } else if ((x + y) % 2 === 0 && n > 0.52) {
        col = sunlit;
      }
      buf.set(x, y, col);
    }
  }
  // Tiny sunlit grass blades & cheerful occasional blossom pixels
  const flowers: Array<[number, number, RGB]> = [
    [4, 5, rgb('#ffe96b')],
    [11, 10, rgb('#ff87bd')],
    [7, 12, rgb('#ffffff')],
    [12, 4, rgb('#7ef0ff')],
  ];
  for (const [fx, fy, fc] of flowers) {
    buf.set(fx, fy, fc);
    if (fy + 1 < 15) buf.set(fx, fy + 1, deep);
  }
  // Crisp highlight blades
  buf.set(3, 3, bright);
  buf.set(9, 6, bright);
  buf.set(6, 9, bright);
  buf.set(13, 12, bright);
}

function paintGrassSide(buf: PixelBuffer, seed: number): void {
  // Warm sunlit carved sandstone ashlar base
  paintSandstoneBase(
    buf,
    seed + 13,
    rgb('#f5dfb5'),
    rgb('#dfbe8d'),
    rgb('#bc9564'),
    rgb('#8a6644'),
    [3, 10, 6],
  );
  // Sculpted 3-5px hanging emerald grass overhang across top
  const overhangDepths = [4, 5, 4, 3, 4, 5, 6, 5, 4, 3, 4, 5, 4, 5, 4, 3];
  const tipLight = rgb('#97ec64');
  const grassSun = rgb('#5ed662');
  const grassMid = rgb('#35b25b');
  const grassDeep = rgb('#218248');
  const castShadow = rgb('#705139');

  for (let x = 0; x < 16; x++) {
    const depth = overhangDepths[x];
    for (let y = 0; y < depth; y++) {
      const n = hash2d(x, y, seed + 201);
      let c = grassMid;
      if (y === 0) {
        c = n > 0.25 ? tipLight : grassSun;
      } else if (y === 1) {
        c = n > 0.35 ? grassSun : grassMid;
      } else if (y === depth - 1) {
        c = grassDeep;
      } else if (n > 0.65) {
        c = grassSun;
      } else if (n < 0.25) {
        c = grassDeep;
      }
      buf.set(x, y, c);
    }
    // Crisp 1px ambient-occlusion cast shadow beneath grass overhang
    if (depth < 16) {
      buf.set(x, depth, castShadow);
    }
  }
  // Tiny tiny sunlit clover pixel on overhang
  buf.set(6, 2, rgb('#ffe96b'));
  buf.set(13, 1, tipLight);
}

function paintTrileTile(style: TrileVisualStyle, face: TileFaceKind): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  const faceSeed = face === 'top' ? 11 : face === 'side' ? 37 : 71;

  switch (style) {
    case 'grass_stone': {
      if (face === 'top') {
        paintGrassTop(buf, 101);
      } else if (face === 'side') {
        paintGrassSide(buf, 102);
      } else {
        paintSandstoneBase(buf, 103, rgb('#a68b72'), rgb('#8c7159'), rgb('#6e5744'), rgb('#523f31'), [4, 11, 2]);
      }
      return buf;
    }

    case 'stone_block': {
      if (face === 'top') {
        paintSandstoneBase(buf, 201, rgb('#f7e7c8'), rgb('#e3c99f'), rgb('#c7a77b'), rgb('#997a56'), [7, 2, 11]);
        // Subtle carved stone bevel frame
        for (let i = 0; i < 16; i++) {
          buf.set(i, 0, rgb('#fcf0d9'));
          buf.set(0, i, rgb('#f2dcb4'));
          buf.set(15, i, rgb('#ab8a62'));
          buf.set(i, 15, rgb('#9c7c57'));
        }
      } else if (face === 'side') {
        paintSandstoneBase(buf, 202, rgb('#f2dab2'), rgb('#d9ba8c'), rgb('#b89465'), rgb('#876747'), [4, 11, 7]);
      } else {
        paintSandstoneBase(buf, 203, rgb('#a3896e'), rgb('#876e56'), rgb('#695340'), rgb('#4d3c2d'), [5, 12, 3]);
      }
      return buf;
    }

    case 'mossy_ruin': {
      paintSandstoneBase(
        buf,
        300 + faceSeed,
        rgb('#d6d2be'),
        rgb('#b8b39e'),
        rgb('#918d7a'),
        rgb('#636052'),
        [5, 12, 2],
      );
      const mossLight = rgb('#6cd66c');
      const mossMid = rgb('#3ca856');
      const mossDark = rgb('#246e3c');
      if (face === 'top') {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const m = hash2d(x >> 1, y >> 1, 311) * 0.65 + hash2d(x, y, 319) * 0.35;
            if (m > 0.56) {
              buf.set(x, y, m > 0.78 ? mossLight : m > 0.66 ? mossMid : mossDark);
            }
          }
        }
      } else if (face === 'side') {
        const drips = [3, 4, 2, 1, 2, 5, 6, 4, 2, 1, 0, 2, 4, 3, 2, 1];
        for (let x = 0; x < 16; x++) {
          for (let y = 0; y < drips[x]; y++) {
            buf.set(x, y, y === 0 ? mossLight : y === drips[x] - 1 ? mossDark : mossMid);
          }
        }
        // Extra moss pockets in mortar seams
        buf.set(5, 10, mossMid);
        buf.set(6, 10, mossDark);
        buf.set(12, 5, mossMid);
      }
      return buf;
    }

    case 'village_brick': {
      const light = face === 'top' ? rgb('#f2aa83') : rgb('#e8946b');
      const mid = face === 'bottom' ? rgb('#994b38') : rgb('#cf7251');
      const dark = rgb('#a34d38');
      const mortar = rgb('#efe0c5');
      paintSandstoneBase(buf, 400 + faceSeed, light, mid, dark, mortar, [3, 9, 1]);
      return buf;
    }

    case 'village_timber': {
      const stuccoLight = rgb('#faf0dc');
      const stucco = rgb('#ede0c4');
      const stuccoShade = rgb('#d9c7a5');
      const woodLight = rgb('#7d5136');
      const woodMid = rgb('#5c3924');
      const woodDark = rgb('#3d2416');
      buf.fill(stucco);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash2d(x, y, 500 + faceSeed);
          if (n > 0.78) buf.set(x, y, stuccoLight);
          else if (n < 0.2) buf.set(x, y, stuccoShade);
        }
      }
      // Heavy Tudor beams along perimeter
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, woodLight);
        buf.set(i, 1, woodMid);
        buf.set(i, 14, woodMid);
        buf.set(i, 15, woodDark);
        buf.set(0, i, woodLight);
        buf.set(1, i, woodMid);
        buf.set(14, i, woodMid);
        buf.set(15, i, woodDark);
      }
      if (face === 'side') {
        // Horizontal crossbeam + diagonal brace
        for (let x = 2; x < 14; x++) {
          buf.set(x, 7, woodLight);
          buf.set(x, 8, woodDark);
        }
        for (let i = 2; i < 14; i++) {
          buf.set(i, i, woodMid);
          if (i + 1 < 14) buf.set(i + 1, i, woodDark);
        }
      } else {
        // Wooden ceiling/floor planks
        for (let y = 0; y < 16; y += 4) {
          for (let x = 0; x < 16; x++) {
            buf.set(x, y, woodDark);
            buf.set(x, y + 1, woodLight);
          }
        }
      }
      return buf;
    }

    case 'roof_shingle': {
      const shLight = rgb('#eb7759');
      const shMid = rgb('#cc5541');
      const shDark = rgb('#9c382c');
      const seam = rgb('#63201b');
      buf.fill(shMid);
      for (let row = 0; row < 4; row++) {
        const y0 = row * 4;
        const offset = (row % 2) * 4;
        for (let y = y0; y < y0 + 4; y++) {
          for (let x = 0; x < 16; x++) {
            const localX = (x + offset) % 8;
            if (y === y0 + 3) {
              buf.set(x, y, seam);
            } else if (localX === 0) {
              buf.set(x, y, shDark);
            } else if (y === y0) {
              buf.set(x, y, localX === 1 ? shLight : mixRgb(shLight, shMid, 0.35));
            } else {
              const n = hash2d(x, y, 600 + faceSeed);
              buf.set(x, y, n > 0.72 ? shLight : n < 0.25 ? shDark : shMid);
            }
          }
        }
      }
      return buf;
    }

    case 'wood_plank':
    case 'bridge_top': {
      const pLight = rgb('#dca063');
      const pMid = rgb('#bd7d45');
      const pDark = rgb('#8f592d');
      const gap = rgb('#4a2d18');
      const nail = rgb('#38343d');
      buf.fill(pMid);
      for (let y = 0; y < 16; y++) {
        const isGap = y % 4 === 3;
        const isHighlight = y % 4 === 0;
        for (let x = 0; x < 16; x++) {
          if (isGap) {
            buf.set(x, y, style === 'bridge_top' && face === 'top' && x % 4 === 0 ? rgb('#301c0f') : gap);
          } else {
            const grain = hash2d(x >> 1, y, 700 + faceSeed);
            let col = isHighlight ? pLight : grain < 0.25 ? pDark : grain > 0.8 ? pLight : pMid;
            if (style === 'bridge_top' && (x === 0 || x === 15)) {
              col = pDark;
            }
            buf.set(x, y, col);
          }
        }
      }
      // Iron rivets/nails
      for (const py of [1, 5, 9, 13]) {
        buf.set(2, py, nail);
        buf.set(13, py, nail);
      }
      return buf;
    }

    case 'ladder_block': {
      // Carved warm stone backdrop with crisp wooden ladder rails & rungs on side
      paintSandstoneBase(buf, 800 + faceSeed, rgb('#edd4ab'), rgb('#d4b383'), rgb('#b38f5f'), rgb('#806141'), [4, 10, 6]);
      if (face === 'side') {
        const railLight = rgb('#eab371');
        const railMid = rgb('#c28240');
        const railDark = rgb('#6e421d');
        const cast = rgb('#593d26');
        // Vertical rails at x=3..4 and x=11..12
        for (let y = 0; y < 16; y++) {
          buf.set(3, y, railLight);
          buf.set(4, y, railMid);
          buf.set(5, y, cast);
          buf.set(11, y, railLight);
          buf.set(12, y, railMid);
          buf.set(13, y, cast);
        }
        // Horizontal rungs at y=2, 6, 10, 14
        for (const ry of [2, 6, 10, 14]) {
          for (let x = 3; x <= 12; x++) {
            buf.set(x, ry, railLight);
            if (ry + 1 < 16) buf.set(x, ry + 1, railDark);
          }
        }
      }
      return buf;
    }

    case 'vine_stone': {
      paintSandstoneBase(buf, 900 + faceSeed, rgb('#e8d2ae'), rgb('#ccb188'), rgb('#a88c65'), rgb('#786043'), [3, 9, 13]);
      const vBright = rgb('#8be563');
      const vMid = rgb('#41b85c');
      const vDark = rgb('#1f6e3f');
      if (face === 'side') {
        // Vertical tangled ivy columns
        const stems = [3, 8, 12];
        for (const sx of stems) {
          for (let y = 0; y < 16; y++) {
            const sway = Math.round(Math.sin(y * 0.65 + sx) * 0.9);
            const vx = Math.max(1, Math.min(14, sx + sway));
            buf.set(vx, y, vDark);
            if (y % 2 === 0) {
              buf.set(vx - 1, y, vMid);
              buf.set(vx + 1, y, vBright);
            } else {
              buf.set(vx, y, vMid);
            }
          }
        }
      } else if (face === 'top') {
        for (let i = 0; i < 16; i++) {
          if (hash2d(i, 0, 912) > 0.35) {
            buf.set(i, 0, vMid);
            buf.set(i, 1, vBright);
            buf.set(i, 15, vDark);
          }
        }
      }
      return buf;
    }

    case 'gold_rune': {
      const bgDark = rgb('#1e2236');
      const bgMid = rgb('#2b324d');
      const bgLight = rgb('#3a4366');
      const goldBright = rgb('#fff5a8');
      const goldMid = rgb('#ffbe24');
      const goldDeep = rgb('#cc8214');
      buf.fill(bgMid);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          if (border) buf.set(x, y, bgDark);
          else if (x === 1 || y === 1) buf.set(x, y, bgLight);
        }
      }
      // Glowing carved FEZ Zuish geometric frame + central rune
      for (let i = 3; i <= 12; i++) {
        buf.set(i, 3, goldMid);
        buf.set(i, 12, goldDeep);
        buf.set(3, i, goldMid);
        buf.set(12, i, goldDeep);
      }
      // Inner golden glyph cross/tetromino circuit
      buf.rect(6, 5, 4, 2, goldBright);
      buf.rect(7, 7, 2, 4, goldMid);
      buf.set(5, 9, goldBright);
      buf.set(10, 9, goldBright);
      buf.set(3, 3, goldBright);
      buf.set(12, 3, goldBright);
      return buf;
    }

    case 'cyan_rune': {
      const bgDark = rgb('#121829');
      const bgMid = rgb('#1c2640');
      const bgLight = rgb('#29385c');
      const cyBright = rgb('#b8ffff');
      const cyMid = rgb('#35eeff');
      const cyDeep = rgb('#1499bd');
      buf.fill(bgMid);
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, bgDark);
        buf.set(i, 15, bgDark);
        buf.set(0, i, bgDark);
        buf.set(15, i, bgDark);
        if (i > 0 && i < 15) {
          buf.set(i, 1, bgLight);
          buf.set(1, i, bgLight);
        }
      }
      // Concentric mystic Zuish square glyph
      for (let i = 3; i <= 12; i++) {
        buf.set(i, 3, cyMid);
        buf.set(i, 12, cyDeep);
        buf.set(3, i, cyMid);
        buf.set(12, i, cyDeep);
      }
      buf.rect(6, 6, 4, 4, cyDeep);
      buf.rect(7, 7, 2, 2, cyBright);
      buf.set(8, 3, bgMid); // iconic Zuish notch
      buf.set(7, 12, cyBright);
      return buf;
    }

    case 'industrial_steel': {
      const hi = rgb('#95a3b8');
      const mid = rgb('#6c788a');
      const dark = rgb('#4a5363');
      const seam = rgb('#2b313d');
      buf.fill(mid);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || y === 0 || x === 15 || y === 15) buf.set(x, y, seam);
          else if (x === 1 || y === 1) buf.set(x, y, hi);
          else if (x === 14 || y === 14) buf.set(x, y, dark);
          else if (y === 8 && face === 'side') buf.set(x, y, dark);
          else if (hash2d(x, y, 1200 + faceSeed) < 0.14) buf.set(x, y, dark);
        }
      }
      // Corner rivets
      for (const [rx, ry] of [
        [3, 3],
        [12, 3],
        [3, 12],
        [12, 12],
      ]) {
        buf.set(rx, ry, hi);
        buf.set(rx + 1, ry + 1, seam);
      }
      return buf;
    }

    case 'mine_rock': {
      paintSandstoneBase(buf, 1300 + faceSeed, rgb('#9e745c'), rgb('#7c5643'), rgb('#5c3d30'), rgb('#3d261d'), [2, 8, 13]);
      // Golden mineral ore flecks
      const ore = rgb('#f7c652');
      const oreHi = rgb('#fff2b0');
      buf.set(5, 4, ore);
      buf.set(6, 4, oreHi);
      buf.set(11, 10, ore);
      buf.set(3, 12, ore);
      return buf;
    }

    case 'sewer_brick': {
      paintSandstoneBase(buf, 1400 + faceSeed, rgb('#6b948c'), rgb('#4c706b'), rgb('#355250'), rgb('#203333'), [4, 11, 7]);
      const algae = rgb('#52b872');
      const algaeDark = rgb('#2b784a');
      if (face !== 'bottom') {
        for (let x = 2; x < 14; x += 4) {
          buf.set(x, 1, algae);
          buf.set(x, 2, algaeDark);
          buf.set(x + 1, 5, algae);
        }
      }
      return buf;
    }

    case 'lava_basalt': {
      const dark = rgb('#1b161c');
      const mid = rgb('#2f2630');
      const light = rgb('#473947');
      const magma = rgb('#ff5b1f');
      const glow = rgb('#ffc233');
      const core = rgb('#fff3a1');
      buf.fill(mid);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash2d(x, y, 1500 + faceSeed);
          if (n > 0.8) buf.set(x, y, light);
          else if (n < 0.25) buf.set(x, y, dark);
        }
      }
      // Incandescent magma crack veins
      const crack: Array<[number, number]> = [
        [2, 2], [3, 3], [4, 4], [5, 4], [6, 5], [7, 6], [8, 7], [8, 8], [9, 9], [10, 10], [11, 11], [12, 12],
        [7, 7], [6, 8], [5, 9], [4, 10], [10, 6], [11, 5], [12, 4],
      ];
      for (const [cx, cy] of crack) {
        buf.set(cx, cy, magma);
        if ((cx + cy) % 3 === 0) buf.set(cx, cy, glow);
        if (cx === 7 && cy === 6) buf.set(cx, cy, core);
      }
      return buf;
    }

    case 'grave_slate': {
      paintSandstoneBase(buf, 1600 + faceSeed, rgb('#757899'), rgb('#535673'), rgb('#3b3d54'), rgb('#252638'), [6, 1, 10]);
      // Subtle moonlit edge sheen on top
      if (face === 'top') {
        for (let x = 1; x < 15; x++) buf.set(x, 1, rgb('#989cc2'));
      }
      return buf;
    }

    case 'zu_monolith': {
      const navyDark = rgb('#161f38');
      const navy = rgb('#243259');
      const navyLight = rgb('#36497d');
      const gold = rgb('#ffbe24');
      const goldHi = rgb('#ffe68a');
      buf.fill(navy);
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, navyDark);
        buf.set(i, 15, navyDark);
        buf.set(0, i, navyDark);
        buf.set(15, i, navyDark);
        if (i >= 1 && i <= 14) {
          buf.set(i, 1, navyLight);
          buf.set(1, i, navyLight);
        }
      }
      // Iconic royal gold inlaid geometric frame
      for (let i = 2; i <= 13; i++) {
        buf.set(i, 2, i % 2 === 0 ? goldHi : gold);
        buf.set(i, 13, gold);
      }
      buf.rect(6, 6, 4, 4, navyDark);
      buf.rect(7, 7, 2, 2, goldHi);
      return buf;
    }

    case 'void_crystal': {
      const deep = rgb('#150c29');
      const mid = rgb('#2a174f');
      const mag = rgb('#ff4fd8');
      const cy = rgb('#4bf2ff');
      const wht = rgb('#ffffff');
      buf.fill(deep);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = (x + y) % 8;
          if (d === 0) buf.set(x, y, cy);
          else if (d === 4) buf.set(x, y, mag);
          else if (hash2d(x, y, 1800 + faceSeed) > 0.65) buf.set(x, y, mid);
        }
      }
      buf.set(4, 4, wht);
      buf.set(11, 11, wht);
      return buf;
    }

    case 'bouncer_pad': {
      const brass = rgb('#c98f32');
      const brassDark = rgb('#7d5419');
      const red = rgb('#e63946');
      const redHi = rgb('#ff757f');
      const gold = rgb('#ffd447');
      if (face === 'top') {
        buf.fill(brassDark);
        buf.rect(1, 1, 14, 14, brass);
        buf.rect(2, 2, 12, 12, red);
        buf.rect(4, 4, 8, 8, redHi);
        // Upward spring chevron ring
        buf.rect(6, 5, 4, 2, gold);
        buf.rect(5, 7, 6, 2, gold);
        buf.rect(7, 9, 2, 2, rgb('#fff6b3'));
      } else {
        buf.fill(brass);
        buf.rect(0, 0, 16, 4, red);
        buf.rect(0, 0, 16, 1, redHi);
        buf.rect(0, 4, 16, 2, brassDark);
        // Spring coils
        for (let y = 7; y < 14; y += 2) {
          buf.rect(3, y, 10, 1, rgb('#362c2b'));
          buf.rect(4, y + 1, 8, 1, gold);
        }
        buf.rect(0, 14, 16, 2, brassDark);
      }
      return buf;
    }

    case 'crumble_tile': {
      paintSandstoneBase(buf, 2000 + faceSeed, rgb('#e0c194'), rgb('#c29f6e'), rgb('#99784c'), rgb('#5c4428'), [4, 11, 6]);
      // Dramatic jagged fracture lines
      const crack = rgb('#2b1d12');
      for (const [cx, cy] of [
        [3, 1], [4, 2], [5, 3], [5, 4], [6, 5], [7, 6], [8, 6], [9, 7], [10, 8], [10, 9], [11, 10], [12, 11], [13, 13],
        [7, 7], [6, 9], [5, 11], [4, 13],
      ]) {
        buf.set(cx, cy, crack);
      }
      return buf;
    }

    case 'spin_tile': {
      const teal = rgb('#2c6b78');
      const tealHi = rgb('#4ba3b3');
      const dark = rgb('#1a3d47');
      const gold = rgb('#ffbe24');
      buf.fill(teal);
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, dark);
        buf.set(i, 15, dark);
        buf.set(0, i, dark);
        buf.set(15, i, dark);
        if (i > 0 && i < 15) buf.set(i, 1, tealHi);
      }
      // Circular rotation arrow emblem
      for (let i = 4; i <= 11; i++) {
        buf.set(i, 4, gold);
        buf.set(i, 11, gold);
        buf.set(4, i, gold);
        buf.set(11, i, gold);
      }
      buf.set(11, 4, rgb('#fff29c'));
      buf.set(12, 5, rgb('#fff29c'));
      buf.set(10, 5, rgb('#fff29c'));
      return buf;
    }

    case 'destructible_brick': {
      paintSandstoneBase(buf, 2200 + faceSeed, rgb('#db8560'), rgb('#b86042'), rgb('#8a402a'), rgb('#4d2117'), [5, 11, 3]);
      // Glowing ember fissure cross indicating bombable wall
      const crack = rgb('#26110c');
      const ember = rgb('#ff7b29');
      for (let i = 3; i <= 12; i++) {
        buf.set(i, i, crack);
        buf.set(15 - i, i, crack);
      }
      buf.rect(7, 7, 2, 2, ember);
      return buf;
    }

    case 'water_trim': {
      paintSandstoneBase(buf, 2300 + faceSeed, rgb('#c7e6eb'), rgb('#9bc3cc'), rgb('#709aa6'), rgb('#4c707d'), [4, 10, 7]);
      if (face === 'side') {
        for (let x = 0; x < 16; x++) {
          buf.set(x, 14, rgb('#d9fcff'));
          buf.set(x, 15, rgb('#67d2eb'));
        }
      }
      return buf;
    }
  }
}

function paintArtTile(style: ArtTileStyle): PixelBuffer {
  const buf = new PixelBuffer(TILE_SIZE, TILE_SIZE);
  switch (style) {
    case 'art_stucco': {
      const a = rgb('#fbf2df');
      const b = rgb('#efe1c5');
      const c = rgb('#dbc9a7');
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash2d(x, y, 3001);
          buf.set(x, y, n > 0.72 ? a : n < 0.2 ? c : b);
        }
      }
      return buf;
    }
    case 'art_window_dark': {
      const frame = rgb('#593824');
      const glass = rgb('#3a5473');
      const glint = rgb('#7aa6cc');
      buf.fill(frame);
      buf.rect(2, 2, 12, 12, glass);
      buf.rect(7, 2, 2, 12, frame);
      buf.rect(2, 7, 12, 2, frame);
      buf.set(3, 3, glint);
      buf.set(4, 3, glint);
      buf.set(3, 4, glint);
      return buf;
    }
    case 'art_window_lit': {
      const frame = rgb('#593824');
      const warm = rgb('#ffcb59');
      const hot = rgb('#fff5b8');
      const amber = rgb('#f29c38');
      buf.fill(frame);
      buf.rect(2, 2, 12, 12, warm);
      buf.rect(3, 3, 4, 4, hot);
      buf.rect(9, 9, 4, 4, amber);
      buf.rect(7, 2, 2, 12, frame);
      buf.rect(2, 7, 12, 2, frame);
      return buf;
    }
    case 'art_leaf_light': {
      const hi = rgb('#9cf268');
      const mid = rgb('#52cc62');
      const lo = rgb('#2e944e');
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash2d(x, y, 3044);
          const cluster = ((x ^ y) & 3) === 0;
          buf.set(x, y, cluster || n > 0.7 ? hi : n < 0.28 ? lo : mid);
        }
      }
      return buf;
    }
    case 'art_leaf_dark': {
      const hi = rgb('#4ac45c');
      const mid = rgb('#2b8f4c');
      const lo = rgb('#195c37');
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash2d(x, y, 3055);
          buf.set(x, y, n > 0.72 ? hi : n < 0.35 ? lo : mid);
        }
      }
      return buf;
    }
    case 'art_bark': {
      const hi = rgb('#8a5b3c');
      const mid = rgb('#66412a');
      const lo = rgb('#42291a');
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const groove = x % 4 === 0 || (x % 4 === 2 && (y + x) % 5 === 0);
          const n = hash2d(x, y >> 1, 3066);
          buf.set(x, y, groove ? lo : n > 0.68 ? hi : mid);
        }
      }
      return buf;
    }
    case 'art_gold_metal': {
      const hi = rgb('#fff5a6');
      const mid = rgb('#ffbe24');
      const lo = rgb('#bf7e15');
      buf.fill(mid);
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, hi);
        buf.set(0, i, hi);
        buf.set(i, 15, lo);
        buf.set(15, i, lo);
      }
      buf.rect(3, 3, 3, 3, hi);
      return buf;
    }
    case 'art_marble': {
      const hi = rgb('#f7f4ec');
      const mid = rgb('#dfd9cc');
      const vein = rgb('#b5ae9e');
      buf.fill(mid);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if ((x + y * 2) % 11 === 0) buf.set(x, y, vein);
          else if (hash2d(x, y, 3088) > 0.65) buf.set(x, y, hi);
        }
      }
      return buf;
    }
    case 'art_obsidian': {
      const hi = rgb('#3a4063');
      const mid = rgb('#1d2036');
      const lo = rgb('#101221');
      const cy = rgb('#3cf0ff');
      buf.fill(mid);
      for (let i = 0; i < 16; i++) {
        buf.set(i, 0, hi);
        buf.set(0, i, hi);
        buf.set(i, 15, lo);
        buf.set(15, i, lo);
      }
      buf.rect(6, 2, 4, 12, lo);
      buf.rect(7, 3, 2, 10, cy);
      return buf;
    }
    case 'art_arch_stone': {
      paintSandstoneBase(buf, 3099, rgb('#f0dbb6'), rgb('#d6b98b'), rgb('#b39264'), rgb('#806544'), [0, 8, 4]);
      return buf;
    }
    case 'art_shingle_blue': {
      const hi = rgb('#5d89b3');
      const mid = rgb('#3f648a');
      const lo = rgb('#27415e');
      buf.fill(mid);
      for (let row = 0; row < 4; row++) {
        const y0 = row * 4;
        for (let x = 0; x < 16; x++) {
          buf.set(x, y0, hi);
          buf.set(x, y0 + 3, lo);
          if ((x + (row % 2) * 4) % 8 === 0) {
            buf.set(x, y0 + 1, lo);
            buf.set(x, y0 + 2, lo);
          }
        }
      }
      return buf;
    }
    case 'art_bell_bronze': {
      const hi = rgb('#ffe17d');
      const mid = rgb('#d99b38');
      const lo = rgb('#8a571c');
      const patina = rgb('#4a9984');
      buf.fill(mid);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y === 2 || y === 13) buf.set(x, y, lo);
          else if (y === 3 || x === 3) buf.set(x, y, hi);
          else if (hash2d(x, y, 3112) > 0.9) buf.set(x, y, patina);
        }
      }
      return buf;
    }
  }
}

// ============================================================================
// AUXILIARY PROCEDURAL PIXEL TEXTURES (Water, Waterfall, Foliage, Cloud Shadow)
// ============================================================================

function makeCanvasFromBuffer(buf: PixelBuffer): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(buf.width, buf.height);
    img.data.set(buf.data);
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}

function makeNearestTexture(
  canvas: HTMLCanvasElement | null,
  wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping,
): THREE.CanvasTexture | null {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWaterCausticBuffer(): PixelBuffer {
  const w = 64;
  const h = 64;
  const buf = new PixelBuffer(w, h);
  // Seeded Voronoi-like tileable points for crisp sparkling pixel caustics
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 18; i++) {
    pts.push([hash2d(i, 1, 777) * w, hash2d(i, 2, 777) * h]);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let d1 = 999;
      let d2 = 999;
      for (const [px, py] of pts) {
        let dx = Math.abs(x - px);
        let dy = Math.abs(y - py);
        if (dx > w * 0.5) dx = w - dx;
        if (dy > h * 0.5) dy = h - dy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
      const edge = d2 - d1;
      if (edge < 1.35) {
        buf.set(x, y, { r: 235, g: 254, b: 255, a: 255 });
      } else if (edge < 2.6) {
        buf.set(x, y, { r: 120, g: 235, b: 255, a: 205 });
      } else {
        buf.set(x, y, { r: 30, g: 138, b: 196, a: 110 });
      }
    }
  }
  return buf;
}

function buildWaterfallBuffer(): PixelBuffer {
  const w = 32;
  const h = 64;
  const buf = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const colNoise = hash2d(x >> 1, 0, 888);
      const streak = Math.sin(((y + colNoise * 64) / h) * Math.PI * 6);
      const edgeFoam = x <= 2 || x >= w - 3;
      if (edgeFoam) {
        buf.set(x, y, { r: 235, g: 252, b: 255, a: 235 });
      } else if (streak > 0.55) {
        buf.set(x, y, { r: 222, g: 250, b: 255, a: 225 });
      } else if (streak > -0.1) {
        buf.set(x, y, { r: 94, g: 214, b: 245, a: 195 });
      } else {
        buf.set(x, y, { r: 44, g: 158, b: 214, a: 165 });
      }
    }
  }
  return buf;
}

function buildFoliageBuffer(): PixelBuffer {
  const w = 64;
  const h = 32;
  const buf = new PixelBuffer(w, h);
  const gHi = rgb('#97ec64');
  const gMid = rgb('#41bd5d');
  const gLo = rgb('#217845');
  const flY = rgb('#ffe85e');
  const flP = rgb('#ff7eb6');
  const flW = rgb('#ffffff');
  const flC = rgb('#6befff');

  // 4 lush pixel tuft silhouettes across 64px width
  for (let tuft = 0; tuft < 4; tuft++) {
    const cx = tuft * 16 + 8;
    for (let y = 10; y < 32; y++) {
      for (let x = tuft * 16; x < tuft * 16 + 16; x++) {
        const dx = (x - cx) / 7.2;
        const dy = (y - 24) / 10.5;
        const n = hash2d(x, y, 950 + tuft * 17);
        const r = dx * dx + dy * dy;
        if (r < 0.82 + (n - 0.5) * 0.45 && y < 31) {
          const c = y < 18 || n > 0.72 ? gHi : y > 26 || n < 0.25 ? gLo : gMid;
          buf.set(x, y, c);
        }
      }
    }
    // Blossoms on tufts
    const flowerColor = tuft === 0 ? flY : tuft === 1 ? flP : tuft === 2 ? flW : flC;
    buf.set(cx - 2, 16, flowerColor);
    buf.set(cx + 3, 18, flowerColor);
    buf.set(cx, 13, flY);
  }
  return buf;
}

function buildCloudShadowBuffer(): PixelBuffer {
  const w = 128;
  const h = 128;
  const buf = new PixelBuffer(w, h);
  // Tileable pixel-stepped stylized cloud blobs (1.0 = sunlit, 0.52 = shaded)
  const blobs: Array<[number, number, number, number]> = [
    [28, 30, 22, 14],
    [42, 34, 18, 12],
    [92, 24, 24, 15],
    [82, 86, 26, 16],
    [102, 92, 18, 12],
    [24, 96, 20, 14],
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Snap to 4px texels for crisp stylized pixel-cloud shadow silhouettes
      const qx = (x >> 2) * 4 + 2;
      const qy = (y >> 2) * 4 + 2;
      let cover = 0;
      for (const [bx, by, rx, ry] of blobs) {
        let dx = Math.abs(qx - bx);
        let dy = Math.abs(qy - by);
        if (dx > w * 0.5) dx = w - dx;
        if (dy > h * 0.5) dy = h - dy;
        const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (d < 1.0) {
          cover = Math.max(cover, 1.0 - d);
        }
      }
      const lit = Math.round((1.0 - Math.min(1, cover * 1.25) * 0.45) * 255);
      buf.set(x, y, { r: lit, g: lit, b: Math.min(255, lit + 10), a: 255 });
    }
  }
  return buf;
}

// ============================================================================
// DESCRIPTOR & BUNDLE FACTORY
// ============================================================================

function buildUvTable(): Record<string, TileUvRect> {
  const table: Record<string, TileUvRect> = {};
  let index = 0;

  const register = (key: string): void => {
    const col = index % COLS;
    const row = Math.floor(index / COLS);
    const px = col * CELL_SIZE + CELL_PAD;
    const py = row * CELL_SIZE + CELL_PAD;
    const u0 = px / ATLAS_WIDTH;
    const u1 = (px + TILE_SIZE) / ATLAS_WIDTH;
    // Canvas y=0 corresponds to Three.js texture v=1 (flipY=true)
    const v1 = 1.0 - py / ATLAS_HEIGHT;
    const v0 = 1.0 - (py + TILE_SIZE) / ATLAS_HEIGHT;
    table[key] = { u0, v0, u1, v1, col, row, px, py };
    index++;
  };

  for (const style of ALL_VISUAL_STYLES) {
    register(`${style}:top`);
    register(`${style}:side`);
    register(`${style}:bottom`);
  }
  for (const artStyle of ALL_ART_STYLES) {
    register(artStyle);
  }
  return table;
}

export function getTrixelAtlasDescriptor(): TrixelAtlasDescriptor {
  const uvTable = buildUvTable();
  return {
    atlasWidth: ATLAS_WIDTH,
    atlasHeight: ATLAS_HEIGHT,
    tileSize: TILE_SIZE,
    cellSize: CELL_SIZE,
    filterMode: 'NearestFilter',
    generateMipmaps: false,
    visualStyles: ALL_VISUAL_STYLES,
    artStyles: ALL_ART_STYLES,
    tileCount: Object.keys(uvTable).length,
    uvTable,
  };
}

export function createProceduralTrixelAtlas(): TrixelAtlasBundle {
  const descriptor = getTrixelAtlasDescriptor();
  const atlasBuf = new PixelBuffer(ATLAS_WIDTH, ATLAS_HEIGHT);
  // Warm neutral backing in unused regions
  atlasBuf.fill(shade(rgb('#d9ba8c'), 0.8));

  for (const style of ALL_VISUAL_STYLES) {
    for (const face of ['top', 'side', 'bottom'] as const) {
      const rect = descriptor.uvTable[`${style}:${face}`];
      const tile = paintTrileTile(style, face);
      atlasBuf.blitWithExtrude(tile, rect.px, rect.py);
    }
  }

  for (const artStyle of ALL_ART_STYLES) {
    const rect = descriptor.uvTable[artStyle];
    const tile = paintArtTile(artStyle);
    atlasBuf.blitWithExtrude(tile, rect.px, rect.py);
  }

  const builtinCanvas = makeCanvasFromBuffer(atlasBuf);
  const texture = makeNearestTexture(builtinCanvas, THREE.ClampToEdgeWrapping);

  const waterCausticTexture = makeNearestTexture(
    makeCanvasFromBuffer(buildWaterCausticBuffer()),
    THREE.RepeatWrapping,
  );
  const waterfallTexture = makeNearestTexture(
    makeCanvasFromBuffer(buildWaterfallBuffer()),
    THREE.RepeatWrapping,
  );
  const foliageTexture = makeNearestTexture(
    makeCanvasFromBuffer(buildFoliageBuffer()),
    THREE.ClampToEdgeWrapping,
  );
  const cloudShadowTexture = makeNearestTexture(
    makeCanvasFromBuffer(buildCloudShadowBuffer()),
    THREE.RepeatWrapping,
  );

  const fallbackUv = descriptor.uvTable['stone_block:side'];

  return {
    descriptor,
    canvas: builtinCanvas,
    texture,
    waterCausticTexture,
    waterfallTexture,
    foliageTexture,
    cloudShadowTexture,
    getFaceUV(style: TrileVisualStyle, face: TileFaceKind): TileUvRect {
      return descriptor.uvTable[`${style}:${face}`] ?? fallbackUv;
    },
    getArtUV(style: ArtTileStyle): TileUvRect {
      return descriptor.uvTable[style] ?? fallbackUv;
    },
    applyCustomAtlas(customCanvas: HTMLCanvasElement | null): void {
      if (!texture) return;
      if (customCanvas) {
        texture.image = customCanvas;
      } else if (builtinCanvas) {
        texture.image = builtinCanvas;
      }
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.needsUpdate = true;
    },
    dispose(): void {
      texture?.dispose();
      waterCausticTexture?.dispose();
      waterfallTexture?.dispose();
      foliageTexture?.dispose();
      cloudShadowTexture?.dispose();
    },
  };
}
