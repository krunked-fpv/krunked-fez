// ============================================================================
// krunked FEZ — Procedural Pixel-Art Protagonist & Entity Sprite Sheets
// Handcrafted 16x24 protagonist animations + 24x24 entity/collectible sprites.
// Strict THREE.NearestFilter, generateMipmaps = false, deterministic & Node-safe.
// ============================================================================

import * as THREE from 'three';
import type { ActionType, ArtifactId } from '../contracts/index.ts';

export type PlayerAnimKey =
  | 'Idle'
  | 'IdleWink'
  | 'Walk'
  | 'Run'
  | 'Turn'
  | 'Jump'
  | 'Fall'
  | 'FreeFall'
  | 'Land'
  | 'Teeter'
  | 'ClimbLadder'
  | 'ClimbVine'
  | 'GrabCornerLedge'
  | 'PullUpCornerLedge'
  | 'GrabStraightLedge'
  | 'Shimmy'
  | 'CarryIdle'
  | 'CarryWalk'
  | 'Swim'
  | 'CollectCube'
  | 'HitBell'
  | 'AwakenFez'
  | 'Suffer'
  | 'Die';

export type EntitySpriteKey =
  | 'villager_0'
  | 'villager_1'
  | 'chest_closed'
  | 'chest_open'
  | 'crate_light'
  | 'crate_heavy'
  | 'bomb'
  | 'owl_0'
  | 'owl_1'
  | 'bell'
  | 'golden_cube'
  | 'anti_cube'
  | 'cube_shard'
  | 'skeleton_key'
  | 'heart_cube'
  | 'artifact_tome'
  | 'artifact_writing_cube'
  | 'artifact_counting_cube'
  | 'artifact_skull'
  | 'signpost'
  | 'fez_pedestal'
  | 'tuning_fork'
  | 'lantern';

export interface SpriteUvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface SpritePackDescriptor {
  playerSheetWidth: number;
  playerSheetHeight: number;
  playerFrameWidth: number;
  playerFrameHeight: number;
  entitySheetWidth: number;
  entitySheetHeight: number;
  entityFrameSize: number;
  filterMode: 'NearestFilter';
  generateMipmaps: false;
  playerFrameCounts: Readonly<Record<PlayerAnimKey, number>>;
  entityKeys: readonly EntitySpriteKey[];
}

export interface SpritePackBundle {
  descriptor: SpritePackDescriptor;
  playerCanvas: HTMLCanvasElement | null;
  playerTexture: THREE.CanvasTexture | null;
  entityCanvas: HTMLCanvasElement | null;
  entityTexture: THREE.CanvasTexture | null;
  getPlayerUV(action: ActionType, animFrame: number): SpriteUvRect;
  getEntityUV(key: EntitySpriteKey): SpriteUvRect;
  applyCustomPlayerSheet(canvas: HTMLCanvasElement | null): void;
  applyCustomEntitySheet(canvas: HTMLCanvasElement | null): void;
  dispose(): void;
}

const PLAYER_W = 16;
const PLAYER_H = 24;
const PLAYER_CELL_W = 18;
const PLAYER_CELL_H = 26;
const PLAYER_COLS = 14;
const PLAYER_SHEET_W = 256;
const PLAYER_SHEET_H = 256;

const ENTITY_SIZE = 24;
const ENTITY_CELL = 26;
const ENTITY_COLS = 9;
const ENTITY_SHEET_W = 256;
const ENTITY_SHEET_H = 128;

export const PLAYER_ANIM_FRAME_COUNTS: Readonly<Record<PlayerAnimKey, number>> = {
  Idle: 4,
  IdleWink: 4,
  Walk: 6,
  Run: 6,
  Turn: 2,
  Jump: 2,
  Fall: 2,
  FreeFall: 4,
  Land: 2,
  Teeter: 4,
  ClimbLadder: 4,
  ClimbVine: 4,
  GrabCornerLedge: 2,
  PullUpCornerLedge: 3,
  GrabStraightLedge: 2,
  Shimmy: 4,
  CarryIdle: 2,
  CarryWalk: 6,
  Swim: 4,
  CollectCube: 4,
  HitBell: 3,
  AwakenFez: 4,
  Suffer: 2,
  Die: 3,
};

export const ALL_ENTITY_SPRITE_KEYS: readonly EntitySpriteKey[] = [
  'villager_0',
  'villager_1',
  'chest_closed',
  'chest_open',
  'crate_light',
  'crate_heavy',
  'bomb',
  'owl_0',
  'owl_1',
  'bell',
  'golden_cube',
  'anti_cube',
  'cube_shard',
  'skeleton_key',
  'heart_cube',
  'artifact_tome',
  'artifact_writing_cube',
  'artifact_counting_cube',
  'artifact_skull',
  'signpost',
  'fez_pedestal',
  'tuning_fork',
  'lantern',
];

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

function rgba(hex: string, a = 255): RGBA {
  const c = hex.startsWith('#') ? hex.slice(1) : hex;
  const v = parseInt(c, 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a };
}

class SpriteBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  px(x: number, y: number, c: RGBA): void {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= this.width || yi >= this.height) return;
    const i = (yi * this.width + xi) * 4;
    this.data[i] = c.r;
    this.data[i + 1] = c.g;
    this.data[i + 2] = c.b;
    this.data[i + 3] = c.a;
  }

  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, c);
      }
    }
  }

  alphaAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.data[(y * this.width + x) * 4 + 3];
  }

  addOutline(outlineColor: RGBA): void {
    const copy = new Uint8ClampedArray(this.data);
    const hasOpaque = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
      return copy[(y * this.width + x) * 4 + 3] > 200;
    };
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (hasOpaque(x, y)) continue;
        if (
          hasOpaque(x - 1, y) ||
          hasOpaque(x + 1, y) ||
          hasOpaque(x, y - 1) ||
          hasOpaque(x, y + 1)
        ) {
          this.px(x, y, outlineColor);
        }
      }
    }
  }

  blitTo(target: SpriteBuffer, dx: number, dy: number): void {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = (y * this.width + x) * 4;
        const a = this.data[i + 3];
        if (a === 0) continue;
        target.px(dx + x, dy + y, {
          r: this.data[i],
          g: this.data[i + 1],
          b: this.data[i + 2],
          a,
        });
      }
    }
  }
}

// ============================================================================
// PROTAGONIST POSE PAINTER (Adorable Pixel Hero + Iconic Crimson Fez & Tassel)
// ============================================================================

const COL_OUTLINE = rgba('#1c1828');
const COL_FEZ_HI = rgba('#ff5c6c');
const COL_FEZ_MID = rgba('#e3263a');
const COL_FEZ_LO = rgba('#a11326');
const COL_TASSEL_HI = rgba('#ffe45e');
const COL_TASSEL_LO = rgba('#f29e18');
const COL_BODY_HI = rgba('#fffdf6');
const COL_BODY_MID = rgba('#f4efe2');
const COL_BODY_LO = rgba('#d4cab6');
const COL_EYE = rgba('#1c1828');
const COL_BLUSH = rgba('#ffa8b8');
const COL_GOLD_AURA = rgba('#ffde59');

interface HeroPose {
  headDx?: number;
  headDy?: number;
  fezLift?: number;
  tasselDx?: number;
  tasselDy?: number;
  eyeMode?: 'normal' | 'wink' | 'happy' | 'panic' | 'hurt' | 'back' | 'dizzy';
  leftArm?: [number, number];
  rightArm?: [number, number];
  leftLeg?: [number, number];
  rightLeg?: [number, number];
  bodySquash?: number;
  backFacing?: boolean;
  sparkle?: boolean;
  swimRipple?: boolean;
  collapsed?: boolean;
}

function paintHeroFrame(pose: HeroPose): SpriteBuffer {
  const b = new SpriteBuffer(PLAYER_W, PLAYER_H);

  if (pose.collapsed) {
    // Dizzy knocked-out sprite lying near feet
    b.rect(3, 17, 10, 5, COL_BODY_MID);
    b.rect(4, 17, 8, 2, COL_BODY_HI);
    b.rect(3, 21, 10, 1, COL_BODY_LO);
    // Fez tumbled beside hero
    b.rect(11, 16, 4, 4, COL_FEZ_MID);
    b.rect(11, 16, 2, 2, COL_FEZ_HI);
    b.px(14, 17, COL_TASSEL_HI);
    b.px(14, 18, COL_TASSEL_LO);
    // Dizzy X eyes
    b.px(5, 19, COL_EYE);
    b.px(8, 19, COL_EYE);
    b.addOutline(COL_OUTLINE);
    return b;
  }

  const hdx = pose.headDx ?? 0;
  const hdy = (pose.headDy ?? 0) + (pose.bodySquash ?? 0);
  const hx = 4 + hdx;
  const hy = 7 + hdy;

  // 1) Iconic Crimson Fez Hat + Swinging Gold Tassel
  const fx = hx + 2;
  const fy = hy - 5 - (pose.fezLift ?? 0);
  b.rect(fx, fy + 1, 5, 4, COL_FEZ_MID);
  b.rect(fx + 1, fy, 3, 1, COL_FEZ_HI);
  b.rect(fx, fy + 1, 2, 3, COL_FEZ_HI);
  b.rect(fx + 4, fy + 2, 1, 3, COL_FEZ_LO);

  // Gold Tassel draped off hat
  const tdx = pose.tasselDx ?? -1;
  const tdy = pose.tasselDy ?? 0;
  b.px(fx + 1, fy, COL_TASSEL_HI);
  b.px(fx + tdx, fy + 1 + tdy, COL_TASSEL_HI);
  b.px(fx + tdx - 1, fy + 2 + tdy, COL_TASSEL_LO);
  b.px(fx + tdx - 1, fy + 3 + tdy, COL_TASSEL_HI);

  // 2) Adorable Blocky Pixel Head (8x7)
  b.rect(hx, hy, 8, 7, COL_BODY_HI);
  b.rect(hx, hy + 5, 8, 2, COL_BODY_MID);
  b.rect(hx + 6, hy + 1, 2, 5, COL_BODY_LO);
  b.px(hx + 7, hy + 6, COL_BODY_LO);

  // 3) Facial Expressions (facing right by default; flipped by sprite scale.x)
  if (!pose.backFacing) {
    const ey = hy + 3;
    const lx = hx + 3;
    const rx = hx + 6;
    switch (pose.eyeMode ?? 'normal') {
      case 'normal':
        b.px(lx, ey, COL_EYE);
        b.px(lx, ey + 1, COL_EYE);
        b.px(rx, ey, COL_EYE);
        b.px(rx, ey + 1, COL_EYE);
        break;
      case 'wink':
        b.px(lx, ey, COL_EYE);
        b.px(lx, ey + 1, COL_EYE);
        b.px(rx - 1, ey + 1, COL_EYE);
        b.px(rx, ey + 1, COL_EYE);
        b.px(lx - 1, ey + 2, COL_BLUSH);
        break;
      case 'happy':
        b.px(lx - 1, ey + 1, COL_EYE);
        b.px(lx, ey, COL_EYE);
        b.px(rx, ey, COL_EYE);
        b.px(rx + 1, ey + 1, COL_EYE);
        b.px(lx - 1, ey + 2, COL_BLUSH);
        b.px(rx + 1, ey + 2, COL_BLUSH);
        break;
      case 'panic':
        b.rect(lx - 1, ey, 2, 2, COL_EYE);
        b.rect(rx, ey, 2, 2, COL_EYE);
        b.px(lx + 1, ey + 2, COL_FEZ_MID); // open shouting mouth!
        break;
      case 'hurt':
        b.px(lx - 1, ey, COL_EYE);
        b.px(lx, ey + 1, COL_EYE);
        b.px(rx + 1, ey, COL_EYE);
        b.px(rx, ey + 1, COL_EYE);
        break;
      case 'dizzy':
        b.px(lx, ey, COL_EYE);
        b.px(rx, ey + 1, COL_EYE);
        break;
      case 'back':
        break;
    }
  } else {
    // Back of head shading
    b.rect(hx + 1, hy + 1, 6, 5, COL_BODY_MID);
    b.rect(hx + 1, hy + 5, 6, 2, COL_BODY_LO);
  }

  // 4) Cute Tunic Torso (6x5)
  const tx = 5 + Math.round(hdx * 0.5);
  const ty = 14 + (pose.bodySquash ?? 0);
  const th = 5 - (pose.bodySquash ?? 0);
  b.rect(tx, ty, 6, Math.max(3, th), COL_BODY_MID);
  b.rect(tx, ty, 4, Math.max(2, th - 1), COL_BODY_HI);
  b.rect(tx + 4, ty, 2, Math.max(3, th), COL_BODY_LO);

  // 5) Arms
  const [lax, lay] = pose.leftArm ?? [tx - 1, ty + 1];
  const [rax, ray] = pose.rightArm ?? [tx + 6, ty + 1];
  b.rect(lax, lay, 2, 2, COL_BODY_HI);
  b.rect(rax, ray, 2, 2, COL_BODY_LO);

  // 6) Legs / Feet
  if (!pose.swimRipple) {
    const [llx, lly] = pose.leftLeg ?? [tx + 1, 19];
    const [rlx, rly] = pose.rightLeg ?? [tx + 4, 19];
    b.rect(llx, lly, 2, 3, COL_BODY_MID);
    b.px(llx, lly + 2, COL_BODY_LO);
    b.rect(rlx, rly, 2, 3, COL_BODY_LO);
  } else {
    // Water ripple around hero when swimming
    const foam = rgba('#d4fbff');
    const aqua = rgba('#54d3f5');
    for (let x = 2; x <= 13; x++) {
      b.px(x, 19, x % 3 === 0 ? foam : aqua);
      if (x % 2 === 0) b.px(x, 20, aqua);
    }
  }

  // Crisp 1px dark silhouette outline so hero pops on every background
  b.addOutline(COL_OUTLINE);

  // Optional golden transcendence sparkles (CollectCube / AwakenFez)
  if (pose.sparkle) {
    b.px(2, 3, COL_GOLD_AURA);
    b.px(13, 4, COL_GOLD_AURA);
    b.px(1, 10, rgba('#fff7b8'));
    b.px(14, 11, rgba('#fff7b8'));
  }

  return b;
}

function buildPlayerPose(anim: PlayerAnimKey, frame: number): HeroPose {
  switch (anim) {
    case 'Idle':
      return {
        headDy: frame === 2 ? 1 : 0,
        tasselDx: frame % 2 === 0 ? -1 : -2,
        leftArm: [4, 15 + (frame === 2 ? 1 : 0)],
        rightArm: [11, 15 + (frame === 2 ? 1 : 0)],
      };
    case 'IdleWink':
      return {
        eyeMode: frame === 1 || frame === 2 ? 'wink' : 'normal',
        headDy: frame === 1 ? 1 : 0,
        tasselDx: -1,
      };
    case 'Walk': {
      const cycle = [
        { ll: [5, 19], rl: [9, 19], dy: 0, la: [4, 15], ra: [11, 15], td: -1 },
        { ll: [4, 19], rl: [10, 18], dy: -1, la: [3, 15], ra: [11, 14], td: -2 },
        { ll: [5, 18], rl: [9, 19], dy: 0, la: [4, 14], ra: [11, 15], td: -2 },
        { ll: [6, 19], rl: [8, 19], dy: 0, la: [4, 15], ra: [10, 15], td: -1 },
        { ll: [10, 18], rl: [4, 19], dy: -1, la: [5, 14], ra: [12, 15], td: -2 },
        { ll: [9, 19], rl: [5, 18], dy: 0, la: [4, 15], ra: [11, 14], td: -1 },
      ][frame % 6];
      return {
        headDy: cycle.dy,
        tasselDx: cycle.td,
        leftLeg: cycle.ll as [number, number],
        rightLeg: cycle.rl as [number, number],
        leftArm: cycle.la as [number, number],
        rightArm: cycle.ra as [number, number],
      };
    }
    case 'Run': {
      const cycle = [
        { ll: [3, 18], rl: [10, 19], dy: -1, la: [3, 14], ra: [12, 13], td: -3 },
        { ll: [5, 19], rl: [9, 18], dy: 0, la: [4, 15], ra: [11, 14], td: -3 },
        { ll: [9, 18], rl: [4, 19], dy: -1, la: [3, 13], ra: [12, 15], td: -3 },
        { ll: [10, 19], rl: [3, 18], dy: -1, la: [4, 14], ra: [12, 13], td: -2 },
        { ll: [8, 19], rl: [6, 18], dy: 0, la: [4, 15], ra: [11, 14], td: -3 },
        { ll: [4, 19], rl: [9, 18], dy: -1, la: [3, 14], ra: [12, 14], td: -3 },
      ][frame % 6];
      return {
        headDx: 1,
        headDy: cycle.dy,
        fezLift: frame % 2 === 0 ? 1 : 0,
        tasselDx: cycle.td,
        leftLeg: cycle.ll as [number, number],
        rightLeg: cycle.rl as [number, number],
        leftArm: cycle.la as [number, number],
        rightArm: cycle.ra as [number, number],
      };
    }
    case 'Turn':
      return {
        headDx: frame === 0 ? -1 : 1,
        tasselDx: frame === 0 ? 1 : -2,
        leftArm: [4, 15],
        rightArm: [10, 15],
      };
    case 'Jump':
      return {
        headDy: -1,
        fezLift: frame === 0 ? 1 : 0,
        tasselDx: -2,
        tasselDy: 1,
        leftArm: [3, 11],
        rightArm: [11, 11],
        leftLeg: [5, 18],
        rightLeg: [9, 19],
      };
    case 'Fall':
      return {
        headDy: 0,
        fezLift: 1,
        tasselDx: -2,
        tasselDy: -1,
        leftArm: [2, 12 + frame],
        rightArm: [12, 12 + (1 - frame)],
        leftLeg: [5, 19],
        rightLeg: [9, 18],
      };
    case 'FreeFall':
      return {
        eyeMode: 'panic',
        headDy: frame % 2 === 0 ? -1 : 0,
        fezLift: 2,
        tasselDx: frame % 2 === 0 ? -3 : 2,
        tasselDy: -1,
        leftArm: [2, 10 + (frame % 2) * 3],
        rightArm: [12, 13 - (frame % 2) * 3],
        leftLeg: [4 + (frame % 2), 18],
        rightLeg: [10 - (frame % 2), 19],
      };
    case 'Land':
      return {
        bodySquash: frame === 0 ? 2 : 1,
        leftArm: [3, 16],
        rightArm: [11, 16],
        leftLeg: [5, 20],
        rightLeg: [9, 20],
      };
    case 'Teeter': {
      const sway = frame === 1 ? 1 : frame === 3 ? -1 : 0;
      return {
        eyeMode: 'panic',
        headDx: sway,
        tasselDx: -2 + sway,
        leftArm: [2, 12 + (frame % 2) * 2],
        rightArm: [12, 14 - (frame % 2) * 2],
        leftLeg: [6, 19],
        rightLeg: [8, 19],
      };
    }
    case 'ClimbLadder':
    case 'ClimbVine':
      return {
        backFacing: true,
        headDy: frame % 2 === 0 ? 0 : -1,
        leftArm: [3, frame % 2 === 0 ? 11 : 15],
        rightArm: [11, frame % 2 === 0 ? 15 : 11],
        leftLeg: [5, frame % 2 === 0 ? 19 : 17],
        rightLeg: [9, frame % 2 === 0 ? 17 : 19],
      };
    case 'GrabCornerLedge':
    case 'GrabStraightLedge':
      return {
        backFacing: anim === 'GrabStraightLedge',
        headDy: 1,
        leftArm: [3, 10],
        rightArm: [11, 10],
        leftLeg: [6, 19 + (frame % 2)],
        rightLeg: [8, 20 - (frame % 2)],
      };
    case 'PullUpCornerLedge':
      return {
        headDy: -frame,
        leftArm: [3, 13 - frame],
        rightArm: [11, 13 - frame],
        leftLeg: [5, 19 - frame],
        rightLeg: [9, 18 - frame],
      };
    case 'Shimmy':
      return {
        backFacing: true,
        headDx: frame % 2 === 0 ? -1 : 1,
        leftArm: [2 + (frame % 2), 10],
        rightArm: [11 + (frame % 2), 10],
        leftLeg: [6, 19],
        rightLeg: [9, 19],
      };
    case 'CarryIdle':
      return {
        headDy: frame === 1 ? 1 : 0,
        leftArm: [3, 9],
        rightArm: [11, 9],
      };
    case 'CarryWalk': {
      const step = frame % 2;
      return {
        headDy: step === 0 ? 0 : -1,
        leftArm: [3, 9 - step],
        rightArm: [11, 9 - step],
        leftLeg: [step === 0 ? 4 : 7, 19],
        rightLeg: [step === 0 ? 9 : 6, 19],
      };
    }
    case 'Swim':
      return {
        swimRipple: true,
        headDy: frame % 2 === 0 ? 1 : 2,
        leftArm: [2, 15 + (frame % 2)],
        rightArm: [12, 16 - (frame % 2)],
      };
    case 'CollectCube':
      return {
        eyeMode: 'happy',
        headDy: frame % 2 === 0 ? -1 : 0,
        leftArm: [3, 10],
        rightArm: [11, 10],
        sparkle: true,
      };
    case 'HitBell':
      return {
        headDx: frame === 1 ? 2 : 0,
        leftArm: [4, 15],
        rightArm: [frame === 1 ? 13 : 11, 13],
      };
    case 'AwakenFez':
      return {
        eyeMode: 'happy',
        headDy: -2 + (frame % 2),
        fezLift: 1,
        leftArm: [2, 12],
        rightArm: [12, 12],
        sparkle: true,
      };
    case 'Suffer':
      return {
        eyeMode: 'hurt',
        headDx: frame === 0 ? -1 : 1,
        fezLift: 1,
        leftArm: [2, 13],
        rightArm: [12, 13],
      };
    case 'Die':
      return {
        collapsed: frame >= 1,
        eyeMode: 'dizzy',
        fezLift: 2,
      };
  }
}

// ============================================================================
// ENTITY & COLLECTIBLE 24x24 PIXEL SPRITE PAINTERS
// ============================================================================

function paintEntitySprite(key: EntitySpriteKey): SpriteBuffer {
  const b = new SpriteBuffer(ENTITY_SIZE, ENTITY_SIZE);
  const out = COL_OUTLINE;

  switch (key) {
    case 'villager_0':
    case 'villager_1': {
      const bob = key === 'villager_1' ? 1 : 0;
      const cap = rgba('#3e7cb1');
      const capHi = rgba('#6da9db');
      const robe = rgba('#2c8c7b');
      const robeLo = rgba('#1c5e54');
      // Friendly cap
      b.rect(7, 3 + bob, 10, 4, cap);
      b.rect(8, 3 + bob, 6, 2, capHi);
      // Cream blocky head
      b.rect(7, 7 + bob, 10, 7, COL_BODY_HI);
      b.rect(14, 8 + bob, 3, 6, COL_BODY_LO);
      b.px(10, 10 + bob, COL_EYE);
      b.px(13, 10 + bob, COL_EYE);
      b.px(9, 12 + bob, COL_BLUSH);
      // Warm emerald tunic
      b.rect(6, 14 + bob, 12, 7 - bob, robe);
      b.rect(14, 14 + bob, 4, 7 - bob, robeLo);
      b.rect(8, 21, 3, 2, COL_BODY_LO);
      b.rect(13, 21, 3, 2, COL_BODY_LO);
      b.addOutline(out);
      return b;
    }

    case 'chest_closed':
    case 'chest_open': {
      const wood = rgba('#a66332');
      const woodHi = rgba('#cf844a');
      const woodLo = rgba('#6e3d1c');
      const gold = rgba('#ffbe24');
      const goldHi = rgba('#fff099');
      // Base box
      b.rect(4, 12, 16, 10, wood);
      b.rect(4, 18, 16, 4, woodLo);
      if (key === 'chest_closed') {
        b.rect(4, 7, 16, 6, woodHi);
        b.rect(4, 11, 16, 2, gold);
        b.rect(10, 10, 4, 4, goldHi);
        b.rect(11, 11, 2, 2, out);
      } else {
        // Open lid tilted up + glowing golden interior
        b.rect(4, 4, 16, 5, woodLo);
        b.rect(5, 5, 14, 3, woodHi);
        b.rect(6, 9, 12, 4, goldHi);
        b.rect(8, 10, 8, 2, rgba('#ffffff'));
      }
      // Gold corner brackets
      b.rect(4, 12, 2, 10, gold);
      b.rect(18, 12, 2, 10, gold);
      b.addOutline(out);
      return b;
    }

    case 'crate_light': {
      const wood = rgba('#c7884a');
      const hi = rgba('#e8ad6b');
      const lo = rgba('#825024');
      b.rect(4, 4, 16, 16, wood);
      b.rect(4, 4, 16, 2, hi);
      b.rect(4, 4, 2, 16, hi);
      b.rect(4, 18, 16, 2, lo);
      b.rect(18, 4, 2, 16, lo);
      for (let i = 6; i < 18; i++) {
        b.px(i, i, lo);
        b.px(i - 1, i, hi);
      }
      b.addOutline(out);
      return b;
    }

    case 'crate_heavy': {
      const steel = rgba('#5f6b7d');
      const hi = rgba('#91a0b5');
      const lo = rgba('#373f4d');
      const gold = rgba('#ffbe24');
      b.rect(3, 3, 18, 18, steel);
      b.rect(3, 3, 18, 2, hi);
      b.rect(3, 19, 18, 2, lo);
      b.rect(6, 6, 12, 12, lo);
      b.rect(8, 8, 8, 8, steel);
      // Heavy iron rivets & warning center
      b.px(5, 5, gold);
      b.px(18, 5, gold);
      b.px(5, 18, gold);
      b.px(18, 18, gold);
      b.rect(10, 10, 4, 4, gold);
      b.addOutline(out);
      return b;
    }

    case 'bomb': {
      const body = rgba('#2c2e3d');
      const hi = rgba('#575b75');
      const spark1 = rgba('#ff5c1f');
      const spark2 = rgba('#ffe85e');
      // Round pixel bomb body
      b.rect(6, 8, 12, 12, body);
      b.rect(5, 10, 14, 8, body);
      b.rect(8, 7, 8, 14, body);
      b.rect(8, 10, 3, 3, hi);
      b.px(9, 10, rgba('#ffffff'));
      // Fuse cap & glowing spark
      b.rect(10, 5, 4, 2, rgba('#7a6c5d'));
      b.px(12, 4, rgba('#c7a77b'));
      b.px(14, 3, spark1);
      b.rect(14, 2, 2, 2, spark2);
      b.px(16, 2, rgba('#ffffff'));
      b.addOutline(out);
      return b;
    }

    case 'owl_0':
    case 'owl_1': {
      const feather = rgba('#8c6649');
      const belly = rgba('#e3cfa8');
      const wing = rgba('#5e412e');
      const eyeGold = rgba('#ffde4a');
      // Ear tufts
      b.rect(6, 4, 2, 3, wing);
      b.rect(16, 4, 2, 3, wing);
      // Plump wise owl silhouette
      b.rect(6, 6, 12, 14, feather);
      b.rect(5, 9, 14, 9, wing);
      b.rect(8, 12, 8, 7, belly);
      // Eyes (blinking on frame 1)
      if (key === 'owl_0') {
        b.rect(7, 8, 4, 3, eyeGold);
        b.rect(13, 8, 4, 3, eyeGold);
        b.px(9, 9, out);
        b.px(14, 9, out);
      } else {
        b.rect(7, 9, 4, 1, out);
        b.rect(13, 9, 4, 1, out);
      }
      // Little golden beak
      b.rect(11, 10, 2, 2, rgba('#ff9f1c'));
      b.addOutline(out);
      return b;
    }

    case 'bell': {
      const hi = rgba('#ffe480');
      const mid = rgba('#d99b38');
      const lo = rgba('#8c5718');
      b.rect(9, 3, 6, 3, lo);
      b.rect(7, 6, 10, 6, mid);
      b.rect(5, 12, 14, 6, mid);
      b.rect(4, 17, 16, 2, hi);
      b.rect(8, 6, 3, 11, hi);
      b.rect(14, 8, 3, 9, lo);
      b.rect(10, 19, 4, 3, lo);
      b.addOutline(out);
      return b;
    }

    case 'golden_cube': {
      const bright = rgba('#fff8b5');
      const hi = rgba('#ffde4a');
      const mid = rgba('#ffae19');
      const lo = rgba('#c7740c');
      b.rect(5, 5, 14, 14, mid);
      b.rect(5, 5, 14, 4, hi);
      b.rect(5, 5, 4, 14, hi);
      b.rect(15, 5, 4, 14, lo);
      b.rect(5, 15, 14, 4, lo);
      // Carved golden inlay grid
      b.rect(8, 8, 8, 8, bright);
      b.rect(10, 10, 4, 4, mid);
      b.px(11, 11, rgba('#ffffff'));
      b.addOutline(out);
      return b;
    }

    case 'anti_cube': {
      const glow = rgba('#c2ffff');
      const cy = rgba('#38f2ff');
      const indigo = rgba('#3b4ce0');
      const deep = rgba('#181f66');
      b.rect(5, 5, 14, 14, indigo);
      b.rect(5, 5, 14, 3, cy);
      b.rect(5, 5, 3, 14, cy);
      b.rect(16, 5, 3, 14, deep);
      b.rect(5, 16, 14, 3, deep);
      b.rect(8, 8, 8, 8, deep);
      b.rect(9, 9, 6, 6, cy);
      b.rect(11, 11, 2, 2, glow);
      b.addOutline(out);
      return b;
    }

    case 'cube_shard': {
      const bright = rgba('#fffab8');
      const hi = rgba('#ffde4a');
      const mid = rgba('#f7a219');
      b.rect(8, 8, 8, 8, mid);
      b.rect(8, 8, 6, 3, hi);
      b.rect(8, 8, 3, 6, hi);
      b.rect(10, 10, 3, 3, bright);
      b.px(11, 11, rgba('#ffffff'));
      b.addOutline(out);
      return b;
    }

    case 'skeleton_key': {
      const hi = rgba('#fff3a1');
      const gold = rgba('#ffbe24');
      const lo = rgba('#b87814');
      // Ornate bow ring
      b.rect(8, 4, 8, 7, gold);
      b.rect(10, 6, 4, 3, rgba('#000000', 0));
      b.rect(9, 4, 6, 2, hi);
      // Shaft & teeth
      b.rect(11, 11, 2, 10, gold);
      b.rect(11, 11, 1, 10, hi);
      b.rect(13, 15, 4, 2, gold);
      b.rect(13, 19, 3, 2, lo);
      b.addOutline(out);
      return b;
    }

    case 'heart_cube': {
      const hi = rgba('#ff8fa3');
      const mid = rgba('#ff2a5f');
      const lo = rgba('#a8103b');
      b.rect(5, 7, 6, 5, mid);
      b.rect(13, 7, 6, 5, mid);
      b.rect(6, 11, 12, 4, mid);
      b.rect(8, 15, 8, 3, lo);
      b.rect(10, 18, 4, 2, lo);
      b.rect(7, 8, 3, 2, hi);
      b.px(8, 8, rgba('#ffffff'));
      b.addOutline(out);
      return b;
    }

    case 'artifact_tome': {
      b.rect(6, 4, 12, 16, rgba('#b82538'));
      b.rect(6, 4, 3, 16, rgba('#7d1424'));
      b.rect(10, 7, 6, 8, rgba('#ffbe24'));
      b.rect(11, 8, 4, 6, rgba('#b82538'));
      b.rect(17, 6, 2, 12, rgba('#f5ecd6'));
      b.addOutline(out);
      return b;
    }

    case 'artifact_writing_cube': {
      b.rect(5, 5, 14, 14, rgba('#2a3763'));
      b.rect(5, 5, 14, 2, rgba('#4e64a8'));
      b.rect(8, 8, 8, 8, rgba('#ffbe24'));
      b.rect(10, 10, 4, 4, rgba('#2a3763'));
      b.px(12, 8, rgba('#2a3763'));
      b.addOutline(out);
      return b;
    }

    case 'artifact_counting_cube': {
      b.rect(5, 5, 14, 14, rgba('#e6d2a2'));
      b.rect(5, 5, 14, 2, rgba('#fff4d6'));
      b.rect(8, 8, 2, 2, rgba('#262338'));
      b.rect(14, 8, 2, 2, rgba('#262338'));
      b.rect(11, 11, 2, 2, rgba('#262338'));
      b.rect(8, 14, 2, 2, rgba('#262338'));
      b.rect(14, 14, 2, 2, rgba('#262338'));
      b.addOutline(out);
      return b;
    }

    case 'artifact_skull': {
      b.rect(6, 5, 12, 10, rgba('#f7f2e4'));
      b.rect(8, 15, 8, 5, rgba('#dcd3be'));
      b.rect(8, 9, 3, 3, out);
      b.rect(13, 9, 3, 3, out);
      b.px(11, 13, out);
      b.px(12, 13, out);
      b.px(9, 17, out);
      b.px(12, 17, out);
      b.px(14, 17, out);
      b.addOutline(out);
      return b;
    }

    case 'signpost': {
      b.rect(10, 12, 4, 10, rgba('#7d4f2a'));
      b.rect(4, 5, 16, 8, rgba('#c7884a'));
      b.rect(5, 6, 14, 2, rgba('#e8ad6b'));
      b.rect(6, 9, 12, 1, rgba('#5c361a'));
      b.rect(6, 11, 9, 1, rgba('#5c361a'));
      b.addOutline(out);
      return b;
    }

    case 'fez_pedestal': {
      // Glowing crimson Fez floating over ancient stone plinth
      b.rect(6, 14, 12, 8, rgba('#c9ba9b'));
      b.rect(8, 13, 8, 2, rgba('#ffbe24'));
      b.rect(8, 5, 8, 6, COL_FEZ_MID);
      b.rect(9, 4, 6, 2, COL_FEZ_HI);
      b.rect(6, 6, 2, 4, COL_TASSEL_HI);
      b.px(5, 4, COL_GOLD_AURA);
      b.px(18, 5, COL_GOLD_AURA);
      b.addOutline(out);
      return b;
    }

    case 'tuning_fork': {
      const cy = rgba('#7ef2ff');
      const metal = rgba('#c7d9e8');
      b.rect(11, 12, 2, 10, metal);
      b.rect(7, 11, 10, 2, metal);
      b.rect(7, 4, 2, 8, cy);
      b.rect(15, 4, 2, 8, cy);
      b.addOutline(out);
      return b;
    }

    case 'lantern': {
      const iron = rgba('#383c4f');
      const warm = rgba('#ffbe24');
      const hot = rgba('#fff6bd');
      b.rect(9, 4, 6, 2, iron);
      b.rect(7, 6, 10, 12, iron);
      b.rect(9, 8, 6, 8, warm);
      b.rect(10, 9, 4, 5, hot);
      b.rect(8, 18, 8, 2, iron);
      b.addOutline(out);
      return b;
    }
  }
}

export function mapActionToAnimKey(action: ActionType): PlayerAnimKey {
  switch (action) {
    case 'Idle':
    case 'Telescope':
      return 'Idle';
    case 'IdleWink':
      return 'IdleWink';
    case 'Walk':
      return 'Walk';
    case 'Run':
      return 'Run';
    case 'Turn':
      return 'Turn';
    case 'Jump':
    case 'Jetpack':
      return 'Jump';
    case 'Fall':
    case 'DropDown':
      return 'Fall';
    case 'FreeFall':
      return 'FreeFall';
    case 'Land':
      return 'Land';
    case 'Teeter':
      return 'Teeter';
    case 'ClimbLadder':
    case 'EnterDoor':
      return 'ClimbLadder';
    case 'ClimbVine':
      return 'ClimbVine';
    case 'GrabCornerLedge':
      return 'GrabCornerLedge';
    case 'PullUpCornerLedge':
    case 'PullUpStraightLedge':
      return 'PullUpCornerLedge';
    case 'GrabStraightLedge':
      return 'GrabStraightLedge';
    case 'Shimmy':
      return 'Shimmy';
    case 'Lift':
    case 'CarryIdle':
    case 'CarryJump':
      return 'CarryIdle';
    case 'CarryWalk':
      return 'CarryWalk';
    case 'Throw':
    case 'HitBell':
    case 'TurnValve':
    case 'PushPivot':
      return 'HitBell';
    case 'Swim':
    case 'TreadWater':
      return 'Swim';
    case 'CollectCube':
    case 'CollectAntiCube':
    case 'OpenChest':
    case 'Victory':
      return 'CollectCube';
    case 'AwakenFez':
    case 'Respawn':
      return 'AwakenFez';
    case 'Suffer':
      return 'Suffer';
    case 'Die':
      return 'Die';
  }
}

export function artifactIdToSpriteKey(id: ArtifactId): EntitySpriteKey {
  switch (id) {
    case 'tome':
      return 'artifact_tome';
    case 'writing_cube':
      return 'artifact_writing_cube';
    case 'counting_cube':
      return 'artifact_counting_cube';
    case 'skull':
      return 'artifact_skull';
  }
}

function bufferToCanvas(buf: SpriteBuffer): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = buf.width;
  c.height = buf.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(buf.width, buf.height);
    img.data.set(buf.data);
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

function makeSpriteTexture(canvas: HTMLCanvasElement | null): THREE.CanvasTexture | null {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getSpritePackDescriptor(): SpritePackDescriptor {
  return {
    playerSheetWidth: PLAYER_SHEET_W,
    playerSheetHeight: PLAYER_SHEET_H,
    playerFrameWidth: PLAYER_W,
    playerFrameHeight: PLAYER_H,
    entitySheetWidth: ENTITY_SHEET_W,
    entitySheetHeight: ENTITY_SHEET_H,
    entityFrameSize: ENTITY_SIZE,
    filterMode: 'NearestFilter',
    generateMipmaps: false,
    playerFrameCounts: PLAYER_ANIM_FRAME_COUNTS,
    entityKeys: ALL_ENTITY_SPRITE_KEYS,
  };
}

export function createProceduralSpritePack(): SpritePackBundle {
  const descriptor = getSpritePackDescriptor();

  // Pack all protagonist frames
  const playerSheet = new SpriteBuffer(PLAYER_SHEET_W, PLAYER_SHEET_H);
  const playerUvs: Record<string, SpriteUvRect> = {};
  let pSlot = 0;

  for (const animKey of Object.keys(PLAYER_ANIM_FRAME_COUNTS) as PlayerAnimKey[]) {
    const count = PLAYER_ANIM_FRAME_COUNTS[animKey];
    for (let f = 0; f < count; f++) {
      const col = pSlot % PLAYER_COLS;
      const row = Math.floor(pSlot / PLAYER_COLS);
      const px = col * PLAYER_CELL_W + 1;
      const py = row * PLAYER_CELL_H + 1;
      const frameBuf = paintHeroFrame(buildPlayerPose(animKey, f));
      frameBuf.blitTo(playerSheet, px, py);

      playerUvs[`${animKey}:${f}`] = {
        u0: px / PLAYER_SHEET_W,
        u1: (px + PLAYER_W) / PLAYER_SHEET_W,
        v1: 1.0 - py / PLAYER_SHEET_H,
        v0: 1.0 - (py + PLAYER_H) / PLAYER_SHEET_H,
      };
      pSlot++;
    }
  }

  // Pack all entity sprites
  const entitySheet = new SpriteBuffer(ENTITY_SHEET_W, ENTITY_SHEET_H);
  const entityUvs: Record<EntitySpriteKey, SpriteUvRect> = {} as Record<EntitySpriteKey, SpriteUvRect>;

  ALL_ENTITY_SPRITE_KEYS.forEach((key, idx) => {
    const col = idx % ENTITY_COLS;
    const row = Math.floor(idx / ENTITY_COLS);
    const px = col * ENTITY_CELL + 1;
    const py = row * ENTITY_CELL + 1;
    const spr = paintEntitySprite(key);
    spr.blitTo(entitySheet, px, py);
    entityUvs[key] = {
      u0: px / ENTITY_SHEET_W,
      u1: (px + ENTITY_SIZE) / ENTITY_SHEET_W,
      v1: 1.0 - py / ENTITY_SHEET_H,
      v0: 1.0 - (py + ENTITY_SIZE) / ENTITY_SHEET_H,
    };
  });

  const builtinPlayerCanvas = bufferToCanvas(playerSheet);
  const builtinEntityCanvas = bufferToCanvas(entitySheet);
  const playerTexture = makeSpriteTexture(builtinPlayerCanvas);
  const entityTexture = makeSpriteTexture(builtinEntityCanvas);

  const fallbackPlayerUv = playerUvs['Idle:0'];

  return {
    descriptor,
    playerCanvas: builtinPlayerCanvas,
    playerTexture,
    entityCanvas: builtinEntityCanvas,
    entityTexture,
    getPlayerUV(action: ActionType, animFrame: number): SpriteUvRect {
      const key = mapActionToAnimKey(action);
      const count = PLAYER_ANIM_FRAME_COUNTS[key];
      const idx = ((Math.floor(animFrame) % count) + count) % count;
      return playerUvs[`${key}:${idx}`] ?? fallbackPlayerUv;
    },
    getEntityUV(key: EntitySpriteKey): SpriteUvRect {
      return entityUvs[key];
    },
    applyCustomPlayerSheet(canvas: HTMLCanvasElement | null): void {
      if (!playerTexture) return;
      playerTexture.image = canvas ?? builtinPlayerCanvas;
      playerTexture.magFilter = THREE.NearestFilter;
      playerTexture.minFilter = THREE.NearestFilter;
      playerTexture.generateMipmaps = false;
      playerTexture.needsUpdate = true;
    },
    applyCustomEntitySheet(canvas: HTMLCanvasElement | null): void {
      if (!entityTexture) return;
      entityTexture.image = canvas ?? builtinEntityCanvas;
      entityTexture.magFilter = THREE.NearestFilter;
      entityTexture.minFilter = THREE.NearestFilter;
      entityTexture.generateMipmaps = false;
      entityTexture.needsUpdate = true;
    },
    dispose(): void {
      playerTexture?.dispose();
      entityTexture?.dispose();
    },
  };
}
