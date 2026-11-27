// ============================================================================
// krunked FEZ — WebGL2 / Three.js Living Diorama Renderer
// Implements RendererController cleanly with:
// - Pixel-crisp NearestFilter 16x16x16-trixel terrain & stylized voxel ArtObjects
// - Smooth 5-phase Dawn/Day/Dusk/Night sky dome & drifting cloud shadows
// - Behind-wall protagonist silhouette cutout (THREE.GreaterDepth, gated on inBackground)
// - Floating iridescent rotating 3D Dot tesseract companion
// - Full Wave 2 dynamic puzzle 3D actors (SpinBlock, CrumbleBlock, GeyserPlatform,
//   PivotPillar, ValveWheel, Tombstone, ClockHand, DestructibleWall, HeartAltar,
//   BlackHole, CodeMachine/TetrominoObelisk, Telescope) — zero per-frame allocations!
// - Atmospheric biome weather (diagonal rain streaks, lava embers, memory void motes)
// - ColorSwap post-processing (None | VirtualBoy | Gameboy | Cmyk) & First-Person 75° FOV
// - Pixel-Perfect integer scaling vs Full Aspect + Classic 60Hz Snap toggle
// - Live Built-In <-> Custom Asset Pack texture switching
// ============================================================================

import * as THREE from 'three';
import {
  FEZ_CONSTANTS,
  type AssetPackProvider,
  type ColorSwapMode,
  type DayPhase,
  type LevelDef,
  type LiquidType,
  type OrthoViewpoint,
  type RenderSettings,
  type RendererController,
  type RuntimeEntity,
  type SimEvent,
  type SimState,
  type TrileDef,
} from '../contracts/index.ts';
import { createProceduralTrixelAtlas, type TrixelAtlasBundle } from '../assets/ProceduralTrixelAtlas.ts';
import {
  artifactIdToSpriteKey,
  createProceduralSpritePack,
  type EntitySpriteKey,
  type SpritePackBundle,
} from '../assets/ProceduralSprites.ts';
import {
  createPixelSpriteMaterial,
  createPostProcessMaterial,
  createSilhouetteMaterial,
  createSkyDomeMaterial,
  createTrixelDioramaMaterial,
  createWaterfallMaterial,
  createWaterSurfaceMaterial,
} from './shaders.ts';
import { buildLevelVisuals, type BuiltLevelVisuals } from './TrixelMeshBuilder.ts';
import { ParticlePool } from './ParticlePool.ts';

// ============================================================================
// SKY VISUAL PALETTE (Compatible with @worldsim getSkyPalette + built-in fallback)
// ============================================================================

export interface SkyPhaseColors {
  zenith: string;
  horizon: string;
  ambient: string;
  sun: string;
  shadow: string;
  fog?: string;
  water?: string;
  waterFoam?: string;
  cloudShadow?: string;
  cloudShadowOpacity?: number;
  starOpacity?: number;
  emissiveBoost?: number;
}

export interface SkyVisualPalette {
  id?: string;
  name?: string;
  biome?: string;
  Dawn?: SkyPhaseColors;
  Day?: SkyPhaseColors;
  Dusk?: SkyPhaseColors;
  Night?: SkyPhaseColors;
  phases?: Partial<Record<DayPhase, SkyPhaseColors>>;
}

interface ResolvedPhasePalette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  ambient: THREE.Color;
  sun: THREE.Color;
  shadow: THREE.Color;
  fog: THREE.Color;
  water: THREE.Color;
  waterFoam: THREE.Color;
  cloudShadowOpacity: number;
  starOpacity: number;
}

const DEFAULT_SKY_PHASES: Record<DayPhase, SkyPhaseColors> = {
  Dawn: {
    zenith: '#4c65b8',
    horizon: '#ffb899',
    ambient: '#d4a6c2',
    sun: '#ffd89e',
    shadow: '#565d91',
    fog: '#f5b8a4',
    water: '#3d99c7',
    waterFoam: '#ffebd9',
    cloudShadowOpacity: 0.45,
    starOpacity: 0.25,
  },
  Day: {
    zenith: '#2c8ae6',
    horizon: '#b8eeff',
    ambient: '#9dd6fa',
    sun: '#fff8e3',
    shadow: '#5275a8',
    fog: '#a8e2fc',
    water: '#249ad1',
    waterFoam: '#ebfcff',
    cloudShadowOpacity: 0.72,
    starOpacity: 0.0,
  },
  Dusk: {
    zenith: '#312b73',
    horizon: '#ff7a59',
    ambient: '#b0789e',
    sun: '#ffad5c',
    shadow: '#43386b',
    fog: '#e68875',
    water: '#2b5f8f',
    waterFoam: '#ffd6ba',
    cloudShadowOpacity: 0.4,
    starOpacity: 0.48,
  },
  Night: {
    zenith: '#0a1026',
    horizon: '#1e305e',
    ambient: '#415a94',
    sun: '#8cb4ff',
    shadow: '#1b2647',
    fog: '#17254a',
    water: '#122f59',
    waterFoam: '#8ec4ff',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
  },
};

function resolvePhase(palette: SkyVisualPalette | undefined, phase: DayPhase): SkyPhaseColors {
  return palette?.[phase] ?? palette?.phases?.[phase] ?? DEFAULT_SKY_PHASES[phase];
}

function toResolvedColors(raw: SkyPhaseColors, fallback: SkyPhaseColors): ResolvedPhasePalette {
  return {
    zenith: new THREE.Color(raw.zenith ?? fallback.zenith),
    horizon: new THREE.Color(raw.horizon ?? fallback.horizon),
    ambient: new THREE.Color(raw.ambient ?? fallback.ambient),
    sun: new THREE.Color(raw.sun ?? fallback.sun),
    shadow: new THREE.Color(raw.shadow ?? fallback.shadow),
    fog: new THREE.Color(raw.fog ?? raw.horizon ?? fallback.fog ?? fallback.horizon),
    water: new THREE.Color(raw.water ?? fallback.water ?? '#249ad1'),
    waterFoam: new THREE.Color(raw.waterFoam ?? fallback.waterFoam ?? '#ebfcff'),
    cloudShadowOpacity: raw.cloudShadowOpacity ?? fallback.cloudShadowOpacity ?? 0.65,
    starOpacity: raw.starOpacity ?? fallback.starOpacity ?? 0,
  };
}

function colorSwapToInt(mode: ColorSwapMode): number {
  switch (mode) {
    case 'VirtualBoy':
      return 1;
    case 'Gameboy':
      return 2;
    case 'Cmyk':
      return 3;
    default:
      return 0;
  }
}

function faceToYaw(face: OrthoViewpoint): number {
  switch (face) {
    case 'Front':
      return 0;
    case 'Right':
      return Math.PI * 0.5;
    case 'Back':
      return Math.PI;
    case 'Left':
      return -Math.PI * 0.5;
  }
}

function shortestAngleLerp(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

// ============================================================================
// FLOATING IRIDESCENT 3D DOT TESSERACT COMPANION
// ============================================================================

interface DotVisual {
  group: THREE.Group;
  outerCube: THREE.Mesh;
  outerWire: THREE.LineSegments;
  innerCube: THREE.Mesh;
  innerWire: THREE.LineSegments;
  outerMat: THREE.MeshBasicMaterial;
  outerWireMat: THREE.LineBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  innerWireMat: THREE.LineBasicMaterial;
  dispose(): void;
}

function createDotVisual(): DotVisual {
  const group = new THREE.Group();

  const outerGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
  const outerEdges = new THREE.EdgesGeometry(outerGeo);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x5ef2ff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const outerWireMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
  });
  const outerCube = new THREE.Mesh(outerGeo, outerMat);
  const outerWire = new THREE.LineSegments(outerEdges, outerWireMat);
  outerCube.add(outerWire);

  const innerGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const innerEdges = new THREE.EdgesGeometry(innerGeo);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xfff8b5,
    transparent: true,
    opacity: 0.85,
  });
  const innerWireMat = new THREE.LineBasicMaterial({
    color: 0xff7be9,
    transparent: true,
    opacity: 0.95,
  });
  const innerCube = new THREE.Mesh(innerGeo, innerMat);
  const innerWire = new THREE.LineSegments(innerEdges, innerWireMat);
  innerCube.add(innerWire);

  group.add(outerCube, innerCube);
  group.renderOrder = 14;

  return {
    group,
    outerCube,
    outerWire,
    innerCube,
    innerWire,
    outerMat,
    outerWireMat,
    innerMat,
    innerWireMat,
    dispose(): void {
      outerGeo.dispose();
      outerEdges.dispose();
      outerMat.dispose();
      outerWireMat.dispose();
      innerGeo.dispose();
      innerEdges.dispose();
      innerMat.dispose();
      innerWireMat.dispose();
    },
  };
}

// ============================================================================
// ATMOSPHERIC BIOME WEATHER POOL (Zero Per-Frame GC InstancedMesh)
// Diagonal rain streaks (hasRain), floating glowing embers (Lava),
// and iridescent void shimmer motes (memory biome).
// ============================================================================

type WeatherKind = 'diagonal_rain' | 'lava_ember' | 'void_mote';

interface WeatherParticle {
  active: boolean;
  kind: WeatherKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  sx: number;
  sy: number;
  sz: number;
  phase: number;
  rotZ: number;
}

const MAX_WEATHER = 180;

class BiomeWeatherPool {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly slots: WeatherParticle[];
  private readonly dummyMatrix = new THREE.Matrix4();
  private readonly dummyPos = new THREE.Vector3();
  private readonly dummyQuat = new THREE.Quaternion();
  private readonly dummyEuler = new THREE.Euler();
  private readonly dummyScale = new THREE.Vector3();
  private readonly tempColor = new THREE.Color();
  private cursor = 0;
  private rngState = 0x72a39e1b;
  private spawnAccum = 0;

  constructor() {
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_WEATHER);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;

    this.slots = new Array<WeatherParticle>(MAX_WEATHER);
    this.dummyScale.set(0, 0, 0);
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
    for (let i = 0; i < MAX_WEATHER; i++) {
      this.slots[i] = {
        active: false,
        kind: 'diagonal_rain',
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1,
        sx: 0.05,
        sy: 0.05,
        sz: 0.05,
        phase: 0,
        rotZ: 0,
      };
      this.mesh.setMatrixAt(i, this.dummyMatrix);
      this.mesh.setColorAt(i, this.tempColor.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private rand(): number {
    let t = (this.rngState = (this.rngState + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private alloc(): number {
    for (let n = 0; n < MAX_WEATHER; n++) {
      const idx = (this.cursor + n) % MAX_WEATHER;
      if (!this.slots[idx].active) {
        this.cursor = (idx + 1) % MAX_WEATHER;
        return idx;
      }
    }
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_WEATHER;
    return idx;
  }

  update(level: LevelDef, state: SimState, dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0, dtSec));
    const hasRain = Boolean(level.hasRain);
    const hasLava = level.liquidType === 'Lava' || level.biome === 'lava';
    const hasVoid = level.biome === 'memory';
    const c = state.camera.center;

    let colorDirty = false;

    if (hasRain || hasLava || hasVoid) {
      this.spawnAccum += dt;
      const interval = hasRain ? 0.018 : hasLava ? 0.045 : 0.055;
      let spawned = 0;
      while (this.spawnAccum >= interval && spawned < 8) {
        this.spawnAccum -= interval;
        spawned++;

        if (hasRain) {
          const idx = this.alloc();
          const s = this.slots[idx];
          s.active = true;
          s.kind = 'diagonal_rain';
          s.age = 0;
          s.life = 0.85 + this.rand() * 0.45;
          s.x = c.x + (this.rand() - 0.5) * 32 + 4;
          s.y = c.y + 11 + this.rand() * 5;
          s.z = c.z + (this.rand() - 0.5) * 32;
          s.vx = -4.2 - this.rand() * 1.4;
          s.vy = -18.0 - this.rand() * 4.5;
          s.vz = -1.2;
          s.sx = 0.032;
          s.sy = 0.88 + this.rand() * 0.32;
          s.sz = 0.032;
          s.rotZ = -0.24;
          s.phase = this.rand() * Math.PI * 2;
          this.tempColor.setHex(this.rand() > 0.35 ? 0xb8e6ff : 0xe0f5ff);
          this.mesh.setColorAt(idx, this.tempColor);
          colorDirty = true;
        } else if (hasLava) {
          const idx = this.alloc();
          const s = this.slots[idx];
          s.active = true;
          s.kind = 'lava_ember';
          s.age = 0;
          s.life = 2.2 + this.rand() * 2.0;
          s.x = c.x + (this.rand() - 0.5) * 26;
          s.y = Math.max(level.liquidHeight - 0.3, c.y - 7) + this.rand() * 3.5;
          s.z = c.z + (this.rand() - 0.5) * 26;
          s.vx = (this.rand() - 0.5) * 0.85;
          s.vy = 1.45 + this.rand() * 1.95;
          s.vz = (this.rand() - 0.5) * 0.85;
          const sz = 0.08 + this.rand() * 0.08;
          s.sx = sz;
          s.sy = sz;
          s.sz = sz;
          s.rotZ = 0;
          s.phase = this.rand() * Math.PI * 2;
          const roll = this.rand();
          this.tempColor.setHex(roll > 0.65 ? 0xfff08a : roll > 0.3 ? 0xff9b26 : 0xff461f);
          this.mesh.setColorAt(idx, this.tempColor);
          colorDirty = true;
        } else if (hasVoid) {
          const idx = this.alloc();
          const s = this.slots[idx];
          s.active = true;
          s.kind = 'void_mote';
          s.age = 0;
          s.life = 2.8 + this.rand() * 2.4;
          s.x = c.x + (this.rand() - 0.5) * 28;
          s.y = c.y + (this.rand() - 0.5) * 16;
          s.z = c.z + (this.rand() - 0.5) * 28;
          s.vx = (this.rand() - 0.5) * 0.45;
          s.vy = (this.rand() - 0.4) * 0.55;
          s.vz = (this.rand() - 0.5) * 0.45;
          const sz = 0.09 + this.rand() * 0.09;
          s.sx = sz;
          s.sy = sz * (this.rand() > 0.5 ? 1.8 : 1.0);
          s.sz = sz;
          s.rotZ = this.rand() * Math.PI;
          s.phase = this.rand() * Math.PI * 2;
          const roll = this.rand();
          this.tempColor.setHex(
            roll > 0.72 ? 0x38f2ff : roll > 0.44 ? 0xff4fd8 : roll > 0.2 ? 0xffe066 : 0x9b6bff,
          );
          this.mesh.setColorAt(idx, this.tempColor);
          colorDirty = true;
        }
      }
      if (this.spawnAccum > 0.2) this.spawnAccum = 0;
    }

    let matrixDirty = false;
    for (let i = 0; i < MAX_WEATHER; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      matrixDirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummyPos.set(0, -999, 0);
        this.dummyScale.set(0, 0, 0);
        this.dummyQuat.identity();
        this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.mesh.setMatrixAt(i, this.dummyMatrix);
        continue;
      }

      const t = s.age / s.life;
      let sc = 1.0;

      if (s.kind === 'diagonal_rain') {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        this.dummyEuler.set(0, state.viewRotation.currentYaw, s.rotZ);
        this.dummyQuat.setFromEuler(this.dummyEuler);
      } else if (s.kind === 'lava_ember') {
        s.x += (s.vx + Math.sin(s.age * 3.2 + s.phase) * 0.55) * dt;
        s.y += s.vy * dt;
        s.z += (s.vz + Math.cos(s.age * 2.8 + s.phase) * 0.55) * dt;
        sc = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(s.age * 11.0 + s.phase));
        this.dummyEuler.set(s.age * 1.6, s.age * 2.1, s.phase);
        this.dummyQuat.setFromEuler(this.dummyEuler);
      } else {
        s.x += (s.vx + Math.sin(s.age * 1.5 + s.phase) * 0.35) * dt;
        s.y += (s.vy + Math.cos(s.age * 1.3 + s.phase) * 0.3) * dt;
        s.z += (s.vz + Math.cos(s.age * 1.7 + s.phase) * 0.35) * dt;
        sc = Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.sin(s.age * 5.2 + s.phase));
        this.dummyEuler.set(s.age * 0.9 + s.phase, s.age * 1.4, s.rotZ + s.age * 0.7);
        this.dummyQuat.setFromEuler(this.dummyEuler);
      }

      this.dummyPos.set(s.x, s.y, s.z);
      this.dummyScale.set(s.sx * sc, s.sy * sc, s.sz * sc);
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.mesh.setMatrixAt(i, this.dummyMatrix);
    }

    if (matrixDirty) this.mesh.instanceMatrix.needsUpdate = true;
    if (colorDirty && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.spawnAccum = 0;
    this.dummyPos.set(0, -999, 0);
    this.dummyScale.set(0, 0, 0);
    this.dummyQuat.identity();
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
    for (let i = 0; i < MAX_WEATHER; i++) {
      this.slots[i].active = false;
      this.mesh.setMatrixAt(i, this.dummyMatrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

// ============================================================================
// RUNTIME ENTITY VISUALS (Reusable per-room meshes, zero per-frame allocations)
// ============================================================================

type EntityVisualKind =
  | 'cube3d'
  | 'crate3d'
  | 'sprite'
  | 'blackhole'
  | 'switch'
  | 'spinblock'
  | 'crumbleblock'
  | 'geyser'
  | 'pivotpillar'
  | 'valvewheel'
  | 'tombstone'
  | 'clockhand'
  | 'destructiblewall'
  | 'heartaltar'
  | 'codemachine'
  | 'telescope';

interface EntityVisualSlot {
  id: string;
  object: THREE.Object3D;
  kind: EntityVisualKind;
  spriteMat?: THREE.ShaderMaterial;
  coreMesh?: THREE.Mesh;
  coreMat?: THREE.MeshBasicMaterial;
  accentMesh?: THREE.Mesh;
  accentMat?: THREE.MeshBasicMaterial;
  wireMesh?: THREE.LineSegments;
  wireMat?: THREE.LineBasicMaterial;
  wireMesh2?: THREE.LineSegments;
  wireMat2?: THREE.LineBasicMaterial;
  rotorGroup?: THREE.Group;
  extraMeshes?: THREE.Object3D[];
  extraMats?: THREE.MeshBasicMaterial[];
  animBlend: number;
  currentAngle: number;
  initializedAngle: boolean;
}

// ============================================================================
// FEZ RENDERER IMPLEMENTATION
// ============================================================================

export class FezRenderer implements RendererController {
  private readonly canvas: HTMLCanvasElement;
  private readonly getTrileDef: (id: number) => TrileDef;
  private readonly getSkyPalette?: (skyId: string) => SkyVisualPalette;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly skyScene: THREE.Scene;
  private readonly skyCamera: THREE.OrthographicCamera;
  private readonly orthoCamera: THREE.OrthographicCamera;
  private readonly firstPersonCamera: THREE.PerspectiveCamera;

  private readonly postScene: THREE.Scene;
  private readonly postCamera: THREE.OrthographicCamera;
  private readonly postMaterial: THREE.ShaderMaterial;
  private renderTarget: THREE.WebGLRenderTarget;

  private readonly atlas: TrixelAtlasBundle;
  private readonly sprites: SpritePackBundle;
  private readonly trixelMaterial: THREE.ShaderMaterial;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly waterMaterial: THREE.ShaderMaterial;
  private readonly waterfallMaterial: THREE.ShaderMaterial;

  private readonly playerMesh: THREE.Mesh;
  private readonly playerMat: THREE.ShaderMaterial;
  private readonly silhouetteMesh: THREE.Mesh;
  private readonly silhouetteMat: THREE.ShaderMaterial;
  private readonly dotVisual: DotVisual;
  private readonly particles: ParticlePool;
  private readonly biomeWeather: BiomeWeatherPool;

  private readonly sharedQuadGeo: THREE.PlaneGeometry;
  private readonly skyQuadGeo: THREE.PlaneGeometry;
  private readonly postQuadGeo: THREE.PlaneGeometry;
  private readonly sharedCubeGeo: THREE.BoxGeometry;
  private readonly sharedCubeEdges: THREE.EdgesGeometry;
  private readonly sharedCylinderGeo: THREE.CylinderGeometry;
  private readonly sharedTorusGeo: THREE.TorusGeometry;
  private readonly glowHaloTexture: THREE.CanvasTexture | null;

  private levelVisuals: BuiltLevelVisuals | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private currentLiquidType: LiquidType = 'None';
  private currentTrileSet: LevelDef['trileSet'] = 'standard';
  private readonly glowGroup = new THREE.Group();
  private readonly glowSprites: THREE.Sprite[] = [];
  private readonly entityGroup = new THREE.Group();
  private readonly entitySlots = new Map<string, EntityVisualSlot>();
  private readonly entityDisposables: Array<{ dispose(): void }> = [];
  private readonly pivotDisplayAngles = new Map<string, number>();

  private currentLevelId: string | null = null;
  private currentSkyCache: Record<DayPhase, ResolvedPhasePalette> | null = null;

  private assetPackProvider: AssetPackProvider | null = null;
  private unsubscribePack: (() => void) | null = null;

  private viewportW = 1280;
  private viewportH = 720;
  private elapsedTime = 0;
  private bellSwingAmplitude = 0;
  private valveSpinImpulse = 0;
  private lastDrawCalls = 0;
  private lastScaleMode: RenderSettings['scaleMode'] = 'full_aspect';

  // Reusable scratch colors/vectors (zero per-frame GC)
  private readonly tmpZenith = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpAmbient = new THREE.Color();
  private readonly tmpSun = new THREE.Color();
  private readonly tmpShadow = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpWater = new THREE.Color();
  private readonly tmpFoam = new THREE.Color();
  private readonly tmpCamTarget = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    getTrileDef: (id: number) => TrileDef,
    getSkyPalette?: (skyId: string) => SkyVisualPalette,
  ) {
    this.canvas = canvas;
    this.getTrileDef = getTrileDef;
    this.getSkyPalette = getSkyPalette;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.sortObjects = true;

    this.scene = new THREE.Scene();

    // Fullscreen sky quad scene (drawn first behind world)
    this.skyScene = new THREE.Scene();
    this.skyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    this.skyMaterial = createSkyDomeMaterial();
    this.skyQuadGeo = new THREE.PlaneGeometry(2, 2);
    const skyMesh = new THREE.Mesh(this.skyQuadGeo, this.skyMaterial);
    skyMesh.frustumCulled = false;
    this.skyScene.add(skyMesh);

    // World cameras
    this.orthoCamera = new THREE.OrthographicCamera(
      -13.333,
      13.333,
      7.5,
      -7.5,
      FEZ_CONSTANTS.CAMERA_NEAR,
      FEZ_CONSTANTS.CAMERA_FAR,
    );
    this.firstPersonCamera = new THREE.PerspectiveCamera(
      FEZ_CONSTANTS.FIRST_PERSON_FOV_DEG,
      16 / 9,
      0.1,
      250,
    );
    this.firstPersonCamera.rotation.order = 'YXZ';

    // Procedural pixel-crisp art packs
    this.atlas = createProceduralTrixelAtlas();
    this.sprites = createProceduralSpritePack();

    // Custom diorama, water & waterfall shaders
    this.trixelMaterial = createTrixelDioramaMaterial(
      this.atlas.texture,
      this.atlas.cloudShadowTexture,
    );
    this.waterMaterial = createWaterSurfaceMaterial(this.atlas.waterCausticTexture);
    this.waterfallMaterial = createWaterfallMaterial(this.atlas.waterfallTexture);

    // Shared reusable geometries (zero per-frame allocations)
    this.sharedQuadGeo = new THREE.PlaneGeometry(1, 1);
    this.sharedCubeGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sharedCubeEdges = new THREE.EdgesGeometry(this.sharedCubeGeo);
    this.sharedCylinderGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
    this.sharedTorusGeo = new THREE.TorusGeometry(0.45, 0.068, 6, 16);
    this.glowHaloTexture = this.createRadialGlowTexture();

    // Protagonist billboard + Behind-wall Silhouette Cutout clone (GreaterDepth)
    this.playerMat = createPixelSpriteMaterial(this.sprites.playerTexture);
    this.playerMesh = new THREE.Mesh(this.sharedQuadGeo, this.playerMat);
    this.playerMesh.scale.set(1.05, 1.575, 1); // exact 16:24 pixel aspect ratio!
    this.playerMesh.renderOrder = 10;

    this.silhouetteMat = createSilhouetteMaterial(this.sprites.playerTexture);
    this.silhouetteMesh = new THREE.Mesh(this.sharedQuadGeo, this.silhouetteMat);
    this.silhouetteMesh.scale.set(1.05, 1.575, 1);
    this.silhouetteMesh.renderOrder = 22;

    // Floating iridescent rotating 3D Dot tesseract
    this.dotVisual = createDotVisual();

    // Pre-allocated instanced pixel particle & atmospheric biome weather pools
    this.particles = new ParticlePool();
    this.biomeWeather = new BiomeWeatherPool();

    this.scene.add(
      this.playerMesh,
      this.silhouetteMesh,
      this.dotVisual.group,
      this.entityGroup,
      this.glowGroup,
      this.particles.mesh,
      this.biomeWeather.mesh,
    );

    // Post-process scene (ColorSwap + 75° First-Person subtle vignette)
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
    this.postMaterial = createPostProcessMaterial();
    this.postQuadGeo = new THREE.PlaneGeometry(2, 2);
    const postMesh = new THREE.Mesh(this.postQuadGeo, this.postMaterial);
    postMesh.frustumCulled = false;
    this.postScene.add(postMesh);

    this.renderTarget = new THREE.WebGLRenderTarget(1280, 720, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });

    const initW = canvas.clientWidth || window.innerWidth || 1280;
    const initH = canvas.clientHeight || window.innerHeight || 720;
    this.resize(initW, initH);
  }

  private createRadialGlowTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,0.92)');
      grad.addColorStop(0.35, 'rgba(255,240,180,0.45)');
      grad.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  // ==========================================================================
  // ASSET PACK PROVIDER INTEGRATION
  // ==========================================================================

  setAssetPackProvider(provider: AssetPackProvider | null): void {
    if (this.unsubscribePack) {
      this.unsubscribePack();
      this.unsubscribePack = null;
    }
    this.assetPackProvider = provider;
    this.syncAssetPackTextures();
    if (provider) {
      this.unsubscribePack = provider.onChange(() => {
        this.syncAssetPackTextures();
      });
    }
  }

  private syncAssetPackTextures(): void {
    const p = this.assetPackProvider;
    if (!p || p.getMode() !== 'custom' || !p.isCustomAvailable()) {
      this.atlas.applyCustomAtlas(null);
      this.sprites.applyCustomPlayerSheet(null);
      this.sprites.applyCustomEntitySheet(null);
      return;
    }
    const customAtlas =
      p.getCustomTextureCanvas('trixel_atlas') ??
      p.getTrileSetTexture?.(this.currentTrileSet) ??
      null;
    const customPlayer = p.getCustomTextureCanvas('player_sheet');
    const customEntity = p.getCustomTextureCanvas('entity_sheet');
    this.atlas.applyCustomAtlas(customAtlas);
    this.sprites.applyCustomPlayerSheet(customPlayer);
    this.sprites.applyCustomEntitySheet(customEntity);
  }

  // ==========================================================================
  // LEVEL LOADING (Builds Merged Geometry + Entity Visuals ONCE per room)
  // ==========================================================================

  loadLevel(level: LevelDef, state: SimState): void {
    const isSameRoom = this.currentLevelId === level.id;
    this.clearCurrentLevel();
    this.currentLevelId = level.id;
    this.currentLiquidType = level.liquidType;
    this.currentTrileSet = level.trileSet;
    this.syncAssetPackTextures();

    if (!isSameRoom) {
      this.particles.clear();
      this.biomeWeather.clear();
      this.pivotDisplayAngles.clear();
      for (const [groupId, steps] of Object.entries(state.puzzleState.pivotAngles)) {
        this.pivotDisplayAngles.set(groupId, steps * (Math.PI * 0.5));
      }
    }

    // Cache resolved SkyVisualPalette for this level
    const rawPalette = this.getSkyPalette?.(level.skyId);
    this.currentSkyCache = {
      Dawn: toResolvedColors(resolvePhase(rawPalette, 'Dawn'), DEFAULT_SKY_PHASES.Dawn),
      Day: toResolvedColors(resolvePhase(rawPalette, 'Day'), DEFAULT_SKY_PHASES.Day),
      Dusk: toResolvedColors(resolvePhase(rawPalette, 'Dusk'), DEFAULT_SKY_PHASES.Dusk),
      Night: toResolvedColors(resolvePhase(rawPalette, 'Night'), DEFAULT_SKY_PHASES.Night),
    };

    // Build merged trile & ArtObject geometry ONCE (respecting pivotAngles & shattered DestructibleWalls)
    const built = buildLevelVisuals(
      level,
      this.getTrileDef,
      this.atlas,
      this.trixelMaterial,
      this.waterfallMaterial,
      state.puzzleState.pivotAngles,
      state.entities,
    );
    this.levelVisuals = built;
    this.scene.add(built.root);

    // If same-room rebuild triggered by pivot_turn, restore current display angles so rotation glides smoothly!
    if (isSameRoom) {
      for (let i = 0; i < built.animatedParts.length; i++) {
        const part = built.animatedParts[i];
        if (part.kind === 'pivot_art' && part.pivotGroupId) {
          const prevAngle = this.pivotDisplayAngles.get(part.pivotGroupId);
          if (prevAngle !== undefined) {
            part.mesh.rotation.y = (part.baseYaw ?? 0) + prevAngle;
          }
        }
      }
    }

    // Lantern / cottage window warm point glow halos (intensity scales up at Dusk/Night)
    if (this.glowHaloTexture) {
      for (let i = 0; i < built.lanternGlows.length; i++) {
        const g = built.lanternGlows[i];
        const smat = new THREE.SpriteMaterial({
          map: this.glowHaloTexture,
          color: new THREE.Color(g.color),
          transparent: true,
          opacity: 0.3,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spr = new THREE.Sprite(smat);
        spr.position.set(g.x, g.y, g.z);
        spr.scale.set(g.radius, g.radius, 1);
        spr.renderOrder = 15;
        this.glowGroup.add(spr);
        this.glowSprites.push(spr);
        this.entityDisposables.push(smat);
      }
    }

    // Liquid basin plane (Water, Lava, Sewer, Blood, Purple, Green)
    if (level.liquidType !== 'None') {
      const spanX = Math.max(44, level.size.x + 28);
      const spanZ = Math.max(44, level.size.z + 28);
      const waterGeo = new THREE.PlaneGeometry(spanX, spanZ, 16, 16);
      waterGeo.rotateX(-Math.PI * 0.5);
      this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
      this.waterMesh.position.set(
        level.size.x * 0.5,
        level.liquidHeight + state.puzzleState.sewerWaterOffset,
        level.size.z * 0.5,
      );
      this.waterMesh.renderOrder = 8;
      this.applyLiquidPalette(level.liquidType);
      this.scene.add(this.waterMesh);
      this.entityDisposables.push(waterGeo);
    }

    // Create reusable entity visuals for all runtime entities in this room
    this.ensureEntityVisuals(state.entities);
  }

  private applyLiquidPalette(liquid: LiquidType): void {
    const deep = this.waterMaterial.uniforms.uDeepColor.value as THREE.Color;
    const shallow = this.waterMaterial.uniforms.uShallowColor.value as THREE.Color;
    const foam = this.waterMaterial.uniforms.uFoamColor.value as THREE.Color;
    switch (liquid) {
      case 'Lava':
        deep.set('#b8280b');
        shallow.set('#ff8c1a');
        foam.set('#fff29c');
        this.waterMaterial.uniforms.uOpacity.value = 0.94;
        break;
      case 'Sewer':
        deep.set('#1f5946');
        shallow.set('#47ad77');
        foam.set('#c4ffd9');
        this.waterMaterial.uniforms.uOpacity.value = 0.85;
        break;
      case 'Blood':
        deep.set('#690b1b');
        shallow.set('#ba2039');
        foam.set('#ff99ab');
        this.waterMaterial.uniforms.uOpacity.value = 0.86;
        break;
      case 'Purple':
        deep.set('#3d1b78');
        shallow.set('#8f45e6');
        foam.set('#efc2ff');
        this.waterMaterial.uniforms.uOpacity.value = 0.84;
        break;
      case 'Green':
        deep.set('#1a692b');
        shallow.set('#59d464');
        foam.set('#e0ffbd');
        this.waterMaterial.uniforms.uOpacity.value = 0.84;
        break;
      default:
        deep.set('#167db8');
        shallow.set('#4ad0f5');
        foam.set('#e8fcff');
        this.waterMaterial.uniforms.uOpacity.value = 0.78;
        break;
    }
  }

  private ensureEntityVisuals(entities: readonly RuntimeEntity[]): void {
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (this.entitySlots.has(e.id)) continue;
      const slot = this.createEntityVisualSlot(e);
      if (slot) {
        this.entitySlots.set(e.id, slot);
        this.entityGroup.add(slot.object);
      }
    }
  }

  private createEntityVisualSlot(e: RuntimeEntity): EntityVisualSlot | null {
    // 1. Iconic 3D Rotating Collectibles (GoldenCube, AntiCube, CubeShard, HeartCube)
    if (
      e.type === 'GoldenCube' ||
      e.type === 'AntiCube' ||
      e.type === 'CubeShard' ||
      e.type === 'HeartCube'
    ) {
      const group = new THREE.Group();
      const size = e.type === 'CubeShard' ? 0.34 : 0.62;
      const fillCol =
        e.type === 'GoldenCube'
          ? 0xffbe24
          : e.type === 'AntiCube'
            ? 0x2640c7
            : e.type === 'HeartCube'
              ? 0xff2b63
              : 0xffd84a;
      const wireCol =
        e.type === 'AntiCube' ? 0x4bf6ff : e.type === 'HeartCube' ? 0xffb3c6 : 0xfff8b8;

      const mat = new THREE.MeshBasicMaterial({ color: fillCol });
      const wireMat = new THREE.LineBasicMaterial({ color: wireCol });
      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, mat);
      coreMesh.scale.set(size, size, size);
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(size * 1.04, size * 1.04, size * 1.04);
      group.add(coreMesh, wireMesh);
      group.renderOrder = 11;
      this.entityDisposables.push(mat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'cube3d',
        coreMesh,
        coreMat: mat,
        wireMesh,
        wireMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 2. 3D Carryable Crates
    if (e.type === 'PickupCrate' || e.type === 'HeavyCrate') {
      const mat = new THREE.MeshBasicMaterial({
        color: e.type === 'HeavyCrate' ? 0x626f82 : 0xc98b4e,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: e.type === 'HeavyCrate' ? 0xffbe24 : 0x5c3718,
      });
      const group = new THREE.Group();
      const s = e.type === 'HeavyCrate' ? 0.92 : 0.78;
      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, mat);
      coreMesh.scale.set(s, s, s);
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(s * 1.01, s * 1.01, s * 1.01);
      group.add(coreMesh, wireMesh);
      this.entityDisposables.push(mat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'crate3d',
        coreMesh,
        coreMat: mat,
        wireMesh,
        wireMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 3. WeightSwitch
    if (e.type === 'WeightSwitch') {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffbe24 });
      const mesh = new THREE.Mesh(this.sharedCubeGeo, mat);
      mesh.scale.set(0.92, 0.22, 0.92);
      this.entityDisposables.push(mat);
      return {
        id: e.id,
        object: mesh,
        kind: 'switch',
        coreMesh: mesh,
        coreMat: mat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 4. SpinBlock: fades/rotates/pulses between solid glowing block (stateValue===1) and ghost wireframe (stateValue===0)
    if (e.type === 'SpinBlock') {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xe89c38,
        transparent: true,
        opacity: 0.95,
      });
      const accentMat = new THREE.MeshBasicMaterial({
        color: 0xffe478,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: 0xfff5b8,
        transparent: true,
        opacity: 0.95,
      });
      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, coreMat);
      coreMesh.scale.set(0.96, 0.96, 0.96);
      const accentMesh = new THREE.Mesh(this.sharedCubeGeo, accentMat);
      accentMesh.scale.set(0.56, 0.56, 0.56);
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(1.0, 1.0, 1.0);
      group.add(coreMesh, accentMesh, wireMesh);
      group.renderOrder = 9;
      this.entityDisposables.push(coreMat, accentMat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'spinblock',
        coreMesh,
        coreMat,
        accentMesh,
        accentMat,
        wireMesh,
        wireMat,
        animBlend: e.stateValue >= 1 ? 1 : 0,
        currentAngle: 0,
        initializedAngle: true,
      };
    }

    // 5. CrumbleBlock: fractured stone/basalt cube that shakes while crumbling & vanishes when !active
    if (e.type === 'CrumbleBlock') {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x8f5b42 });
      const accentMat = new THREE.MeshBasicMaterial({ color: 0x3b2116 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0xf0c082 });
      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, coreMat);
      coreMesh.scale.set(0.98, 0.98, 0.98);
      // Fracture crack seam bars across top & sides
      const crack1 = new THREE.Mesh(this.sharedCubeGeo, accentMat);
      crack1.scale.set(0.86, 0.08, 1.01);
      crack1.position.y = 0.14;
      const crack2 = new THREE.Mesh(this.sharedCubeGeo, accentMat);
      crack2.scale.set(1.01, 0.08, 0.72);
      crack2.position.y = -0.18;
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(1.005, 1.005, 1.005);
      group.add(coreMesh, crack1, crack2, wireMesh);
      this.entityDisposables.push(coreMat, accentMat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'crumbleblock',
        coreMesh,
        coreMat,
        accentMat,
        wireMesh,
        wireMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 6. GeyserPlatform: buoyant wood/stone platform riding a bubbling vertical water column
    if (e.type === 'GeyserPlatform') {
      const group = new THREE.Group();
      const deckMat = new THREE.MeshBasicMaterial({ color: 0xb88650 });
      const trimMat = new THREE.MeshBasicMaterial({ color: 0x6e4f32 });
      const colMat = new THREE.MeshBasicMaterial({
        color: this.currentLiquidType === 'Sewer' ? 0x52c788 : 0x45d6f5,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const foamMat = new THREE.MeshBasicMaterial({
        color: this.currentLiquidType === 'Sewer' ? 0xd2ffe2 : 0xe8fcff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });

      const deck = new THREE.Mesh(this.sharedCubeGeo, deckMat);
      deck.scale.set(1.18, 0.24, 1.18);
      deck.position.y = 0.84;
      const underside = new THREE.Mesh(this.sharedCubeGeo, trimMat);
      underside.scale.set(0.96, 0.16, 0.96);
      underside.position.y = 0.66;

      // Vertical bubbling water jet column (dynamically scaled each frame)
      const column = new THREE.Mesh(this.sharedCylinderGeo, colMat);
      column.scale.set(0.62, 2.0, 0.62);
      column.position.y = -0.4;

      const topFoam = new THREE.Mesh(this.sharedCylinderGeo, foamMat);
      topFoam.scale.set(0.92, 0.16, 0.92);
      topFoam.position.y = 0.56;

      const midBubble = new THREE.Mesh(this.sharedCylinderGeo, foamMat);
      midBubble.scale.set(0.76, 0.14, 0.76);
      midBubble.position.y = 0.0;

      group.add(column, topFoam, midBubble, underside, deck);
      group.renderOrder = 9;
      this.entityDisposables.push(deckMat, trimMat, colMat, foamMat);
      return {
        id: e.id,
        object: group,
        kind: 'geyser',
        coreMesh: deck,
        coreMat: deckMat,
        extraMeshes: [column, topFoam, midBubble],
        extraMats: [colMat, foamMat],
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 7. PivotPillar: sculpted rotary stone pillar with glowing cyan handles
    if (e.type === 'PivotPillar') {
      const group = new THREE.Group();
      const baseMat = new THREE.MeshBasicMaterial({ color: 0x5c6678 });
      const stoneMat = new THREE.MeshBasicMaterial({ color: 0x9aa6ba });
      const capMat = new THREE.MeshBasicMaterial({ color: 0xd99b26 });
      const handleMat = new THREE.MeshBasicMaterial({ color: 0x38f2ff });
      const wireMat = new THREE.LineBasicMaterial({ color: 0x26324a });

      const plinth = new THREE.Mesh(this.sharedCubeGeo, baseMat);
      plinth.scale.set(1.06, 0.26, 1.06);
      plinth.position.y = 0.13;
      group.add(plinth);

      const rotorGroup = new THREE.Group();
      const shaft = new THREE.Mesh(this.sharedCubeGeo, stoneMat);
      shaft.scale.set(0.68, 1.56, 0.68);
      shaft.position.y = 1.04;
      const shaftWire = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      shaftWire.scale.set(0.69, 1.57, 0.69);
      shaftWire.position.y = 1.04;

      const cap = new THREE.Mesh(this.sharedCubeGeo, capMat);
      cap.scale.set(0.84, 0.2, 0.84);
      cap.position.y = 1.92;

      // Crossed glowing cyan rotary push handles
      const barX = new THREE.Mesh(this.sharedCubeGeo, handleMat);
      barX.scale.set(1.56, 0.14, 0.16);
      barX.position.y = 0.92;
      const barZ = new THREE.Mesh(this.sharedCubeGeo, handleMat);
      barZ.scale.set(0.16, 0.14, 1.56);
      barZ.position.y = 0.92;

      rotorGroup.add(shaft, shaftWire, cap, barX, barZ);
      group.add(rotorGroup);
      this.entityDisposables.push(baseMat, stoneMat, capMat, handleMat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'pivotpillar',
        rotorGroup,
        accentMat: handleMat,
        animBlend: 0,
        currentAngle: e.stateValue * (Math.PI * 0.5),
        initializedAngle: true,
      };
    }

    // 8. ValveWheel: crimson spoked industrial valve wheel rotating when turned
    if (e.type === 'ValveWheel') {
      const group = new THREE.Group();
      const standMat = new THREE.MeshBasicMaterial({ color: 0x4b5763 });
      const brassMat = new THREE.MeshBasicMaterial({ color: 0xffbe24 });
      const wheelMat = new THREE.MeshBasicMaterial({ color: 0xe0283b });

      const post = new THREE.Mesh(this.sharedCubeGeo, standMat);
      post.scale.set(0.24, 0.85, 0.24);
      post.position.y = 0.42;
      const flange = new THREE.Mesh(this.sharedCubeGeo, brassMat);
      flange.scale.set(0.36, 0.16, 0.36);
      flange.position.y = 0.78;

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0, 0.82, 0.22);
      const rim = new THREE.Mesh(this.sharedTorusGeo, wheelMat);
      const sp1 = new THREE.Mesh(this.sharedCubeGeo, wheelMat);
      sp1.scale.set(0.86, 0.09, 0.06);
      const sp2 = new THREE.Mesh(this.sharedCubeGeo, wheelMat);
      sp2.scale.set(0.09, 0.86, 0.06);
      const nut = new THREE.Mesh(this.sharedCubeGeo, brassMat);
      nut.scale.set(0.18, 0.18, 0.14);
      rotorGroup.add(rim, sp1, sp2, nut);

      group.add(post, flange, rotorGroup);
      group.rotation.y = faceToYaw(e.face);
      this.entityDisposables.push(standMat, brassMat, wheelMat);
      return {
        id: e.id,
        object: group,
        kind: 'valvewheel',
        rotorGroup,
        accentMat: wheelMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: true,
      };
    }

    // 9. Tombstone: carved slate monolith visibly rotating to e.face with glowing etched rune
    if (e.type === 'Tombstone') {
      const group = new THREE.Group();
      const baseMat = new THREE.MeshBasicMaterial({ color: 0x363d52 });
      const slateMat = new THREE.MeshBasicMaterial({ color: 0x525c78 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0x20263b });
      const runeMat = new THREE.MeshBasicMaterial({ color: 0x4ef7ff });

      const plinth = new THREE.Mesh(this.sharedCubeGeo, baseMat);
      plinth.scale.set(1.04, 0.22, 0.78);
      plinth.position.y = 0.11;
      group.add(plinth);

      const rotorGroup = new THREE.Group();
      const slab = new THREE.Mesh(this.sharedCubeGeo, slateMat);
      slab.scale.set(0.86, 1.32, 0.42);
      slab.position.y = 0.88;
      const arch = new THREE.Mesh(this.sharedCubeGeo, slateMat);
      arch.scale.set(0.6, 0.26, 0.42);
      arch.position.y = 1.66;
      const slabWire = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      slabWire.scale.set(0.87, 1.33, 0.43);
      slabWire.position.y = 0.88;

      // Etched glowing rune cross strictly on the monolith's front (+Z) face!
      const runeV = new THREE.Mesh(this.sharedCubeGeo, runeMat);
      runeV.scale.set(0.11, 0.76, 0.06);
      runeV.position.set(0, 0.96, 0.22);
      const runeH = new THREE.Mesh(this.sharedCubeGeo, runeMat);
      runeH.scale.set(0.48, 0.11, 0.06);
      runeH.position.set(0, 1.12, 0.22);

      rotorGroup.add(slab, arch, slabWire, runeV, runeH);
      group.add(rotorGroup);
      this.entityDisposables.push(baseMat, slateMat, wireMat, runeMat);
      return {
        id: e.id,
        object: group,
        kind: 'tombstone',
        rotorGroup,
        accentMat: runeMat,
        animBlend: 0,
        currentAngle: faceToYaw(e.face),
        initializedAngle: true,
      };
    }

    // 10. ClockHand: 4 color-coded rotating clock hands mounted on a clock face
    if (e.type === 'ClockHand') {
      const group = new THREE.Group();
      const dialMat = new THREE.MeshBasicMaterial({ color: 0x1b2342 });
      const bezelMat = new THREE.MeshBasicMaterial({ color: 0xc99636 });
      const handKind = e.clockHandKind ?? 'second';
      const handCol =
        handKind === 'second'
          ? 0xff3b4e
          : handKind === 'minute'
            ? 0x38a8ff
            : handKind === 'hour'
              ? 0x3ce675
              : 0xd9c26c;
      const handLen =
        handKind === 'second'
          ? 0.66
          : handKind === 'minute'
            ? 0.56
            : handKind === 'hour'
              ? 0.44
              : 0.5;
      const handW = handKind === 'second' ? 0.06 : handKind === 'hour' ? 0.11 : 0.085;
      const handMat = new THREE.MeshBasicMaterial({ color: handCol });
      const tipMat = new THREE.MeshBasicMaterial({
        color: handKind === 'day' ? 0xaeb8c7 : 0xfff8cc,
      });

      const bezel = new THREE.Mesh(this.sharedCubeGeo, bezelMat);
      bezel.scale.set(1.56, 1.56, 0.12);
      const facePlate = new THREE.Mesh(this.sharedCubeGeo, dialMat);
      facePlate.scale.set(1.36, 1.36, 0.14);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(0, 0, 0.11);
      const handBlade = new THREE.Mesh(this.sharedCubeGeo, handMat);
      handBlade.scale.set(handW, handLen, 0.06);
      handBlade.position.y = handLen * 0.42;
      const handTip = new THREE.Mesh(this.sharedCubeGeo, tipMat);
      handTip.scale.set(handW * 1.55, 0.12, 0.07);
      handTip.position.y = handLen * 0.86;
      rotorGroup.add(handBlade, handTip);

      const pin = new THREE.Mesh(this.sharedCubeGeo, bezelMat);
      pin.scale.set(0.18, 0.18, 0.18);
      pin.position.z = 0.1;

      group.add(bezel, facePlate, rotorGroup, pin);
      group.rotation.y = faceToYaw(e.face);
      this.entityDisposables.push(dialMat, bezelMat, handMat, tipMat);
      return {
        id: e.id,
        object: group,
        kind: 'clockhand',
        rotorGroup,
        coreMat: bezelMat,
        accentMat: handMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: true,
      };
    }

    // 11. DestructibleWall: cracked brickwork cube that vanishes on explosion
    if (e.type === 'DestructibleWall') {
      const group = new THREE.Group();
      const brickMat = new THREE.MeshBasicMaterial({ color: 0xb85538 });
      const crackMat = new THREE.MeshBasicMaterial({ color: 0x2b120e });
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0xffd27a });

      const cube = new THREE.Mesh(this.sharedCubeGeo, brickMat);
      cube.scale.set(1.015, 1.015, 1.015);
      const fissureA = new THREE.Mesh(this.sharedCubeGeo, crackMat);
      fissureA.scale.set(1.03, 0.11, 0.24);
      fissureA.rotation.z = 0.42;
      const fissureB = new THREE.Mesh(this.sharedCubeGeo, crackMat);
      fissureB.scale.set(0.24, 0.11, 1.03);
      fissureB.rotation.x = -0.42;
      const coreGlow = new THREE.Mesh(this.sharedCubeGeo, emberMat);
      coreGlow.scale.set(0.18, 0.18, 1.035);
      const wire = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wire.scale.set(1.02, 1.02, 1.02);

      group.add(cube, fissureA, fissureB, coreGlow, wire);
      this.entityDisposables.push(brickMat, crackMat, emberMat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'destructiblewall',
        coreMesh: cube,
        coreMat: brickMat,
        wireMesh: wire,
        wireMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 12. HeartAltar: lights up 1..3 floating glowing ruby Heart Cubes above altar
    if (e.type === 'HeartAltar') {
      const group = new THREE.Group();
      const hearts: THREE.Object3D[] = [];
      const heartMats: THREE.MeshBasicMaterial[] = [];

      const rubyWireMat = new THREE.LineBasicMaterial({ color: 0xffc4d6 });
      this.entityDisposables.push(rubyWireMat);

      const offsets = [-0.85, 0, 0.85];
      for (let h = 0; h < 3; h++) {
        const hGroup = new THREE.Group();
        hGroup.position.set(offsets[h], 1.75, 0);
        const hMat = new THREE.MeshBasicMaterial({ color: 0xff245b });
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0xff85a8,
          transparent: true,
          opacity: 0.72,
        });
        const outer = new THREE.Mesh(this.sharedCubeGeo, hMat);
        outer.scale.set(0.46, 0.46, 0.46);
        const inner = new THREE.Mesh(this.sharedCubeGeo, innerMat);
        inner.scale.set(0.26, 0.26, 0.26);
        const wire = new THREE.LineSegments(this.sharedCubeEdges, rubyWireMat);
        wire.scale.set(0.52, 0.52, 0.52);
        hGroup.add(outer, inner, wire);
        hGroup.visible = false;
        hGroup.renderOrder = 12;
        group.add(hGroup);
        hearts.push(hGroup);
        heartMats.push(hMat);
        this.entityDisposables.push(hMat, innerMat);
      }

      return {
        id: e.id,
        object: group,
        kind: 'heartaltar',
        extraMeshes: hearts,
        extraMats: heartMats,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 13. BlackHole: glitchy pulsing dark-violet tear cube with magenta/cyan scanline jitter
    if (e.type === 'BlackHole') {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x100524 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0xff33cc });
      const wireMat2 = new THREE.LineBasicMaterial({ color: 0x38f2ff });
      const scanMat1 = new THREE.MeshBasicMaterial({ color: 0xff33cc, transparent: true, opacity: 0.85 });
      const scanMat2 = new THREE.MeshBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0.85 });

      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, coreMat);
      coreMesh.scale.set(0.92, 0.92, 0.92);
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(1.04, 1.04, 1.04);
      const wireMesh2 = new THREE.LineSegments(this.sharedCubeEdges, wireMat2);
      wireMesh2.scale.set(1.12, 0.96, 1.12);

      const scan1 = new THREE.Mesh(this.sharedCubeGeo, scanMat1);
      scan1.scale.set(1.22, 0.08, 1.02);
      const scan2 = new THREE.Mesh(this.sharedCubeGeo, scanMat2);
      scan2.scale.set(1.18, 0.06, 1.04);

      group.add(coreMesh, wireMesh, wireMesh2, scan1, scan2);
      group.renderOrder = 12;
      this.entityDisposables.push(coreMat, wireMat, wireMat2, scanMat1, scanMat2);
      return {
        id: e.id,
        object: group,
        kind: 'blackhole',
        coreMesh,
        coreMat,
        wireMesh,
        wireMat,
        wireMesh2,
        wireMat2,
        extraMeshes: [scan1, scan2],
        extraMats: [scanMat1, scanMat2],
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 14. CodeMachine / TetrominoObelisk: glowing pulsing tetromino monolith column
    if (e.type === 'CodeMachine' || e.type === 'TetrominoObelisk') {
      const group = new THREE.Group();
      const stoneMat = new THREE.MeshBasicMaterial({ color: 0x1e2847 });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xc99636 });
      const wireMat = new THREE.LineBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.72,
      });

      const base = new THREE.Mesh(this.sharedCubeGeo, goldMat);
      base.scale.set(0.98, 0.24, 0.98);
      base.position.y = 0.12;
      const shaft = new THREE.Mesh(this.sharedCubeGeo, stoneMat);
      shaft.scale.set(0.76, 2.24, 0.76);
      shaft.position.y = 1.36;
      const cap = new THREE.Mesh(this.sharedCubeGeo, goldMat);
      cap.scale.set(0.56, 0.26, 0.56);
      cap.position.y = 2.6;
      const wire = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wire.scale.set(0.84, 2.34, 0.84);
      wire.position.y = 1.36;

      group.add(base, shaft, cap, wire);

      const glyphMeshes: THREE.Object3D[] = [];
      const glyphMats: THREE.MeshBasicMaterial[] = [];
      for (let g = 0; g < 4; g++) {
        const gMat = new THREE.MeshBasicMaterial({ color: 0x38f2ff });
        const bar = new THREE.Mesh(this.sharedCubeGeo, gMat);
        bar.scale.set(g % 2 === 0 ? 0.44 : 0.32, 0.16, 0.82);
        bar.position.set(g % 2 === 0 ? -0.06 : 0.06, 0.65 + g * 0.44, 0);
        group.add(bar);
        glyphMeshes.push(bar);
        glyphMats.push(gMat);
        this.entityDisposables.push(gMat);
      }

      this.entityDisposables.push(stoneMat, goldMat, wireMat);
      return {
        id: e.id,
        object: group,
        kind: 'codemachine',
        wireMesh: wire,
        wireMat,
        extraMeshes: glyphMeshes,
        extraMats: glyphMats,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 15. Telescope entity: brass observatory telescope on tripod
    if (e.type === 'Telescope') {
      const group = new THREE.Group();
      const standMat = new THREE.MeshBasicMaterial({ color: 0x4b5763 });
      const brassMat = new THREE.MeshBasicMaterial({ color: 0xe6b43c });
      const lensMat = new THREE.MeshBasicMaterial({ color: 0x5ef2ff });

      const leg = new THREE.Mesh(this.sharedCubeGeo, standMat);
      leg.scale.set(0.2, 0.88, 0.2);
      leg.position.y = 0.44;
      const tube = new THREE.Mesh(this.sharedCylinderGeo, brassMat);
      tube.scale.set(0.24, 1.05, 0.24);
      tube.rotation.z = -Math.PI * 0.36;
      tube.position.set(0.08, 1.02, 0);
      const lens = new THREE.Mesh(this.sharedCubeGeo, lensMat);
      lens.scale.set(0.18, 0.18, 0.18);
      lens.position.set(0.55, 1.24, 0);
      group.add(leg, tube, lens);
      group.rotation.y = faceToYaw(e.face);
      this.entityDisposables.push(standMat, brassMat, lensMat);
      return {
        id: e.id,
        object: group,
        kind: 'telescope',
        accentMat: lensMat,
        animBlend: 0,
        currentAngle: 0,
        initializedAngle: false,
      };
    }

    // 16. Pixel-Art Billboard Entity Sprites
    const spriteKey = this.resolveEntitySpriteKey(e, 0);
    if (!spriteKey) return null;

    const sprMat = createPixelSpriteMaterial(this.sprites.entityTexture);
    const uv = this.sprites.getEntityUV(spriteKey);
    (sprMat.uniforms.uUvRect.value as THREE.Vector4).set(uv.u0, uv.v0, uv.u1, uv.v1);
    const mesh = new THREE.Mesh(this.sharedQuadGeo, sprMat);
    const scale = e.type === 'Bell' ? 1.65 : e.type === 'Villager' ? 1.25 : 1.05;
    mesh.scale.set(scale, scale, 1);
    mesh.renderOrder = 10;
    this.entityDisposables.push(sprMat);
    return {
      id: e.id,
      object: mesh,
      kind: 'sprite',
      spriteMat: sprMat,
      animBlend: 0,
      currentAngle: 0,
      initializedAngle: false,
    };
  }

  private resolveEntitySpriteKey(e: RuntimeEntity, time: number): EntitySpriteKey | null {
    switch (e.type) {
      case 'Villager':
        return Math.floor(time * 2.2 + e.phaseOffset) % 2 === 0 ? 'villager_0' : 'villager_1';
      case 'TreasureChest':
        return e.opened ? 'chest_open' : 'chest_closed';
      case 'Bomb':
        return 'bomb';
      case 'Owl':
        return Math.floor(time * 1.4 + e.phaseOffset) % 5 === 0 ? 'owl_1' : 'owl_0';
      case 'Bell':
        // Rendered by the sculpted 3D hanging bronze bell inside bell_frame ArtObject (avoid double sprite!)
        return null;
      case 'SkeletonKey':
        return 'skeleton_key';
      case 'Artifact':
        return artifactIdToSpriteKey(e.artifactId ?? 'tome');
      case 'Signpost':
        return 'signpost';
      case 'FezPedestal':
        return 'fez_pedestal';
      case 'TuningFork':
        return 'tuning_fork';
      case 'Lantern':
        return 'lantern';
      default:
        return null;
    }
  }

  private clearCurrentLevel(): void {
    if (this.levelVisuals) {
      this.scene.remove(this.levelVisuals.root);
      for (const d of this.levelVisuals.disposables) d.dispose();
      this.levelVisuals = null;
    }
    if (this.waterMesh) {
      this.scene.remove(this.waterMesh);
      this.waterMesh = null;
    }
    while (this.glowGroup.children.length > 0) {
      this.glowGroup.remove(this.glowGroup.children[0]);
    }
    this.glowSprites.length = 0;

    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    this.entitySlots.clear();
    for (const d of this.entityDisposables) d.dispose();
    this.entityDisposables.length = 0;
  }

  // ==========================================================================
  // DAY/NIGHT SMOOTH 5-PHASE LIGHTING BLEND
  // ==========================================================================

  private updateLighting(state: SimState, dtSec: number): void {
    this.elapsedTime += dtSec;
    const f = ((state.timeOfDay.dayFraction % 1) + 1) % 1;
    const cache = this.currentSkyCache;
    if (!cache) return;

    // 5 smooth anchor keyframes across 0..1 day cycle:
    // 0.00 Night -> 0.16 Dawn -> 0.42 Day -> 0.80 Dusk -> 0.94 Night -> 1.00 Night
    let a: ResolvedPhasePalette;
    let b: ResolvedPhasePalette;
    let t: number;

    if (f < 0.16) {
      a = cache.Night;
      b = cache.Dawn;
      t = THREE.MathUtils.smoothstep(f, 0.06, 0.16);
    } else if (f < 0.30) {
      a = cache.Dawn;
      b = cache.Day;
      t = THREE.MathUtils.smoothstep(f, 0.16, 0.30);
    } else if (f < 0.72) {
      a = cache.Day;
      b = cache.Day;
      t = 0;
    } else if (f < 0.85) {
      a = cache.Day;
      b = cache.Dusk;
      t = THREE.MathUtils.smoothstep(f, 0.72, 0.85);
    } else {
      a = cache.Dusk;
      b = cache.Night;
      t = THREE.MathUtils.smoothstep(f, 0.85, 0.96);
    }

    this.tmpZenith.copy(a.zenith).lerp(b.zenith, t);
    this.tmpHorizon.copy(a.horizon).lerp(b.horizon, t);
    this.tmpAmbient.copy(a.ambient).lerp(b.ambient, t);
    this.tmpSun.copy(a.sun).lerp(b.sun, t);
    this.tmpShadow.copy(a.shadow).lerp(b.shadow, t);
    this.tmpFog.copy(a.fog).lerp(b.fog, t);
    this.tmpWater.copy(a.water).lerp(b.water, t);
    this.tmpFoam.copy(a.waterFoam).lerp(b.waterFoam, t);

    const nightFactor = THREE.MathUtils.lerp(a.starOpacity, b.starOpacity, t);
    const cloudStrength = THREE.MathUtils.lerp(a.cloudShadowOpacity, b.cloudShadowOpacity, t);
    const lightning = state.puzzleState.lightningFlash ?? 0;

    // Sun sweeps cleanly across sky arc
    const sunAngle = (f - 0.25) * Math.PI * 2;
    const sunDir = this.trixelMaterial.uniforms.uSunDir.value as THREE.Vector3;
    sunDir
      .set(Math.cos(sunAngle) * 0.65 + 0.3, Math.max(0.35, Math.sin(sunAngle) * 0.85 + 0.35), 0.55)
      .normalize();

    // Apply to Trixel diorama shader
    (this.trixelMaterial.uniforms.uSunColor.value as THREE.Color).copy(this.tmpSun);
    (this.trixelMaterial.uniforms.uAmbientColor.value as THREE.Color).copy(this.tmpAmbient);
    (this.trixelMaterial.uniforms.uShadowColor.value as THREE.Color).copy(this.tmpShadow);
    (this.trixelMaterial.uniforms.uFogColor.value as THREE.Color).copy(this.tmpFog);
    this.trixelMaterial.uniforms.uTime.value = this.elapsedTime;
    this.trixelMaterial.uniforms.uNightFactor.value = nightFactor;
    this.trixelMaterial.uniforms.uCloudStrength.value = cloudStrength;
    this.trixelMaterial.uniforms.uLightningFlash.value = lightning;

    // Apply to Sky dome shader
    (this.skyMaterial.uniforms.uZenithColor.value as THREE.Color).copy(this.tmpZenith);
    (this.skyMaterial.uniforms.uHorizonColor.value as THREE.Color).copy(this.tmpHorizon);
    (this.skyMaterial.uniforms.uSunColor.value as THREE.Color).copy(this.tmpSun);
    this.skyMaterial.uniforms.uTime.value = this.elapsedTime;
    this.skyMaterial.uniforms.uDayFraction.value = f;
    this.skyMaterial.uniforms.uNightFactor.value = nightFactor;
    this.skyMaterial.uniforms.uCameraYaw.value = state.firstPerson.active
      ? state.firstPerson.yaw
      : state.viewRotation.currentYaw;
    this.skyMaterial.uniforms.uLightningFlash.value = lightning;
    this.skyMaterial.uniforms.uAspect.value = Math.max(0.35, this.viewportW / Math.max(1, this.viewportH));

    // Animated water & waterfall uniforms (Water adapts dynamically to Dawn/Day/Dusk/Night!)
    this.waterMaterial.uniforms.uTime.value = this.elapsedTime;
    this.waterfallMaterial.uniforms.uTime.value = this.elapsedTime;
    if (this.currentLiquidType === 'Water') {
      const deep = this.waterMaterial.uniforms.uDeepColor.value as THREE.Color;
      const shallow = this.waterMaterial.uniforms.uShallowColor.value as THREE.Color;
      const foam = this.waterMaterial.uniforms.uFoamColor.value as THREE.Color;
      deep.copy(this.tmpWater).multiplyScalar(0.68);
      shallow.copy(this.tmpWater).lerp(this.tmpFoam, 0.36);
      foam.copy(this.tmpFoam);
    }
    (this.waterfallMaterial.uniforms.uTint.value as THREE.Color)
      .copy(this.tmpWater)
      .lerp(this.tmpFoam, 0.58);

    // Subtle day/night tint on hero sprite while preserving bright crimson Fez readability
    const heroTint = this.playerMat.uniforms.uTint.value as THREE.Color;
    heroTint.setRGB(
      THREE.MathUtils.lerp(1.0, 0.86, nightFactor),
      THREE.MathUtils.lerp(1.0, 0.9, nightFactor),
      THREE.MathUtils.lerp(1.0, 1.04, nightFactor),
    );
    this.silhouetteMat.uniforms.uTime.value = this.elapsedTime;

    // Warm glowing lantern & cottage window halos intensify dramatically at Dusk/Night!
    const haloOpacity = THREE.MathUtils.lerp(0.18, 0.82, nightFactor);
    for (let i = 0; i < this.glowSprites.length; i++) {
      const spr = this.glowSprites[i];
      const pulse = 0.92 + 0.08 * Math.sin(this.elapsedTime * 3.1 + i * 1.7);
      (spr.material as THREE.SpriteMaterial).opacity = haloOpacity * pulse;
    }
  }

  // ==========================================================================
  // EVENTS -> PARTICLE BURSTS & MECHANICAL IMPULSES
  // ==========================================================================

  handleEvents(events: readonly SimEvent[], state: SimState): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.type) {
        case 'jump':
          this.particles.spawnBurst('dust', ev.pos, 5, 0.65);
          break;
        case 'land':
          this.particles.spawnBurst('dust', ev.pos, Math.min(10, Math.max(4, Math.round(ev.impactSpeed * 28))), 0.85);
          break;
        case 'footstep':
          if (ev.running) this.particles.spawnBurst('dust', ev.pos, 2, 0.45);
          break;
        case 'collect_bit':
          this.particles.spawnBurst('sparkle', ev.pos, ev.assembledCube ? 24 : 10, ev.assembledCube ? 1.5 : 0.9);
          break;
        case 'collect_cube':
        case 'open_chest':
        case 'fez_awaken':
        case 'collect_key':
        case 'collect_artifact':
        case 'collect_heart':
        case 'find_owl':
          this.particles.spawnBurst('sparkle', ev.pos, 22, 1.45);
          break;
        case 'bell_hit':
          this.bellSwingAmplitude = Math.min(0.45, this.bellSwingAmplitude + 0.34);
          this.particles.spawnBurst('anticube', ev.pos, 20, 1.4);
          break;
        case 'valve_turn':
          this.valveSpinImpulse = Math.min(8.0, this.valveSpinImpulse + 4.5);
          this.particles.spawnBurst('splash', ev.pos, 14, 1.15);
          break;
        case 'pivot_turn':
          this.particles.spawnBurst('dust', ev.pos, 10, 1.1);
          this.particles.spawnBurst('anticube', ev.pos, 12, 1.15);
          break;
        case 'collect_anticube':
        case 'puzzle_solved':
        case 'jetpack_unlock':
          this.particles.spawnBurst('anticube', ev.pos, 20, 1.4);
          break;
        case 'splash':
          this.particles.spawnBurst('splash', ev.pos, 12, 1.0);
          break;
        case 'bomb_explode':
          this.particles.spawnBurst('explosion', ev.pos, 28, 1.6);
          break;
        case 'bouncer_launch':
          this.particles.spawnBurst('sparkle', ev.pos, 8, 0.8);
          break;
        case 'ending_trigger':
          this.particles.spawnBurst('sparkle', state.player.pos, 28, 1.8);
          this.particles.spawnBurst('anticube', state.player.pos, 28, 1.8);
          break;
        default:
          break;
      }
    }
  }

  // ==========================================================================
  // FRAME RENDER LOOP
  // ==========================================================================

  render(
    state: SimState,
    level: LevelDef,
    interpAlpha: number,
    settings: RenderSettings,
    dtSec: number,
  ): void {
    if (this.currentLevelId !== level.id) {
      this.loadLevel(level, state);
    }
    if (this.lastScaleMode !== settings.scaleMode) {
      this.lastScaleMode = settings.scaleMode;
      this.applyResize(this.viewportW, this.viewportH);
    }

    const alpha = settings.classic60HzSnap ? 1.0 : Math.max(0, Math.min(1, interpAlpha));
    this.updateLighting(state, dtSec);

    const smoothK = 1 - Math.exp(-10 * Math.min(0.05, Math.max(0, dtSec)));

    // 1. Update animated ArtObject parts (windmill blades/gears, warp/stargate rings, orrery, clock hands, bell, pivots)
    if (this.levelVisuals) {
      const parts = this.levelVisuals.animatedParts;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.kind === 'windmill_blades') {
          p.mesh.rotation.z -= dtSec * p.speed;
        } else if (p.kind === 'windmill_gear') {
          p.mesh.rotation.z += dtSec * p.speed;
        } else if (p.kind === 'warp_ring') {
          p.mesh.rotation.z += dtSec * p.speed;
          const sc = 0.96 + 0.06 * Math.sin(this.elapsedTime * 3.0);
          p.mesh.scale.set(sc, sc, 1);
        } else if (p.kind === 'stargate_ring') {
          p.mesh.rotation.z += dtSec * p.speed;
          const sc = 0.97 + 0.045 * Math.sin(this.elapsedTime * 2.6 + (p.speed > 0 ? 0 : Math.PI));
          p.mesh.scale.set(sc, sc, 1);
        } else if (p.kind === 'orrery_ring') {
          p.mesh.rotation.x += dtSec * p.speed * 0.7;
          p.mesh.rotation.y += dtSec * p.speed;
        } else if (p.kind === 'clock_hand') {
          const solved = p.clockHandKind ? state.puzzleState.clockHandsSolved[p.clockHandKind] : false;
          if (solved) {
            p.mesh.rotation.z = shortestAngleLerp(p.mesh.rotation.z, 0, smoothK);
          } else {
            p.mesh.rotation.z -= dtSec * p.speed;
          }
        } else if (p.kind === 'bell_swing') {
          const swing = Math.sin(this.elapsedTime * 7.5) * this.bellSwingAmplitude;
          p.mesh.rotation.z = swing;
          p.mesh.rotation.x = swing * 0.35;
        } else if (p.kind === 'pivot_art' && p.pivotGroupId) {
          const targetSteps = state.puzzleState.pivotAngles[p.pivotGroupId] ?? 0;
          const targetAngle = targetSteps * (Math.PI * 0.5);
          const curAngle = this.pivotDisplayAngles.get(p.pivotGroupId) ?? targetAngle;
          const nextAngle = shortestAngleLerp(curAngle, targetAngle, smoothK);
          this.pivotDisplayAngles.set(p.pivotGroupId, nextAngle);
          p.mesh.rotation.y = (p.baseYaw ?? 0) + nextAngle;
        }
      }
    }
    if (this.bellSwingAmplitude > 0.001) {
      this.bellSwingAmplitude *= Math.exp(-2.2 * dtSec);
    } else {
      this.bellSwingAmplitude = 0;
    }
    if (this.valveSpinImpulse > 0.001) {
      this.valveSpinImpulse *= Math.exp(-3.4 * dtSec);
    } else {
      this.valveSpinImpulse = 0;
    }

    // 2. Sync water level (e.g. Sewer Valve raises/lowers water smoothly)
    const waterSurfaceY = level.liquidHeight + state.puzzleState.sewerWaterOffset;
    if (this.waterMesh && level.liquidType !== 'None') {
      this.waterMesh.position.y += (waterSurfaceY - this.waterMesh.position.y) * Math.min(1, dtSec * 6.5);
    }

    // 3. Interpolate Protagonist position & snap cleanly to trixel grid in steady ortho view
    const px = THREE.MathUtils.lerp(state.player.prevPos.x, state.player.pos.x, alpha);
    const py = THREE.MathUtils.lerp(state.player.prevPos.y, state.player.pos.y, alpha);
    const pz = THREE.MathUtils.lerp(state.player.prevPos.z, state.player.pos.z, alpha);

    const yaw = state.viewRotation.currentYaw;
    const snap = settings.scaleMode === 'pixel_perfect' ? FEZ_CONSTANTS.TRIXEL_SIZE : 0;
    const snapVal = (v: number): number => (snap > 0 ? Math.round(v / snap) * snap : v);

    // Bottom-center convention (#6/#7): player.pos.y is feet! Sprite height is 1.575 -> center at py + 0.74
    const heroX = snapVal(px);
    const heroY = snapVal(py) + 0.74;
    const heroZ = snapVal(pz);

    const pUv = this.sprites.getPlayerUV(state.player.action, state.player.animFrame);
    const flipX = state.player.facing < 0 ? 1.0 : 0.0;

    (this.playerMat.uniforms.uUvRect.value as THREE.Vector4).set(pUv.u0, pUv.v0, pUv.u1, pUv.v1);
    this.playerMat.uniforms.uFlipX.value = flipX;
    this.playerMat.uniforms.uGlowBoost.value =
      state.player.action === 'AwakenFez' || state.player.action === 'CollectCube' ? 0.35 : 0.0;

    this.playerMesh.position.set(heroX, heroY, heroZ);
    this.playerMesh.rotation.set(0, yaw, 0);
    this.playerMesh.visible = !state.firstPerson.active;

    // Behind-wall Silhouette Cutout clone (gated strictly on state.player.inBackground!)
    (this.silhouetteMat.uniforms.uUvRect.value as THREE.Vector4).set(pUv.u0, pUv.v0, pUv.u1, pUv.v1);
    this.silhouetteMat.uniforms.uFlipX.value = flipX;
    this.silhouetteMesh.position.set(heroX, heroY, heroZ);
    this.silhouetteMesh.rotation.set(0, yaw, 0);
    this.silhouetteMesh.visible = !state.firstPerson.active && state.player.inBackground;

    // 4. Floating Iridescent Rotating 3D Dot Tesseract Companion
    const dx = THREE.MathUtils.lerp(state.dot.prevPos.x, state.dot.pos.x, alpha);
    const dy = THREE.MathUtils.lerp(state.dot.prevPos.y, state.dot.pos.y, alpha);
    const dz = THREE.MathUtils.lerp(state.dot.prevPos.z, state.dot.pos.z, alpha);
    const dotBob = Math.sin(this.elapsedTime * 2.8) * 0.14;
    this.dotVisual.group.position.set(dx, dy + dotBob, dz);
    this.dotVisual.outerCube.rotation.set(
      this.elapsedTime * 0.72,
      this.elapsedTime * 1.08,
      this.elapsedTime * 0.41,
    );
    this.dotVisual.innerCube.rotation.set(
      -this.elapsedTime * 1.35,
      -this.elapsedTime * 0.92,
      this.elapsedTime * 0.85,
    );
    const hue = (0.52 + Math.sin(this.elapsedTime * 0.65) * 0.18 + 1.0) % 1.0;
    this.dotVisual.outerMat.color.setHSL(hue, 0.95, 0.68);
    this.dotVisual.innerWireMat.color.setHSL((hue + 0.33) % 1.0, 0.95, 0.72);
    this.dotVisual.group.visible = !state.firstPerson.active;

    // 5. Sync ALL Runtime Entities (Wave 1 + Wave 2 Dynamic Puzzle Actors, zero allocations!)
    this.ensureEntityVisuals(state.entities);
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      const slot = this.entitySlots.get(e.id);
      if (!slot) continue;

      // SpinBlock stays visible as ghost wireframe even if active toggles; DestructibleWall hides on stateValue > 0
      let visible: boolean;
      if (slot.kind === 'spinblock') {
        visible = !e.collected;
      } else if (slot.kind === 'destructiblewall') {
        visible = e.active && !e.collected && e.stateValue === 0;
      } else {
        visible = e.active && !e.collected;
      }
      slot.object.visible = visible;
      if (!visible) continue;

      const ex = THREE.MathUtils.lerp(e.prevPos.x, e.pos.x, alpha);
      const ey = THREE.MathUtils.lerp(e.prevPos.y, e.pos.y, alpha);
      const ez = THREE.MathUtils.lerp(e.prevPos.z, e.pos.z, alpha);

      switch (slot.kind) {
        case 'cube3d': {
          const hover = 0.58 + Math.sin(this.elapsedTime * 3.1 + e.phaseOffset) * 0.14;
          slot.object.position.set(ex, ey + hover, ez);
          slot.object.rotation.set(
            this.elapsedTime * 0.85 + e.phaseOffset,
            this.elapsedTime * 1.45 + e.phaseOffset,
            0,
          );
          break;
        }

        case 'crate3d': {
          slot.object.position.set(ex, ey + 0.42, ez);
          break;
        }

        case 'switch': {
          const depressed = e.stateValue > 0 ? 0.04 : 0.11;
          slot.object.position.set(ex, ey + depressed, ez);
          if (slot.coreMat) {
            slot.coreMat.color.setHex(e.stateValue > 0 ? 0x38f2ff : 0xffbe24);
          }
          break;
        }

        case 'spinblock': {
          const isSolid = e.active && e.stateValue >= 1;
          const target = isSolid ? 1 : 0;
          slot.animBlend += (target - slot.animBlend) * Math.min(1, dtSec * 10);
          const b = slot.animBlend;
          const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 5.2 + e.phaseOffset);

          slot.object.position.set(ex, ey + 0.5, ez);
          // Smooth 90° spin flip during solid <-> ghost phase transition
          slot.object.rotation.set(0, (1 - b) * Math.PI * 0.5, 0);

          if (slot.coreMat) {
            slot.coreMat.opacity = THREE.MathUtils.lerp(0.08 + 0.04 * pulse, 0.96, b);
            slot.coreMat.depthWrite = b > 0.55;
            slot.coreMat.color.setHex(b > 0.5 ? 0xe89c38 : 0x2a88c9);
          }
          if (slot.accentMat && slot.accentMesh) {
            slot.accentMat.opacity = THREE.MathUtils.lerp(0.14 + 0.14 * pulse, 0.85, b);
            const asc = THREE.MathUtils.lerp(0.45 + 0.08 * pulse, 0.62, b);
            slot.accentMesh.scale.set(asc, asc, asc);
            slot.accentMesh.rotation.y = this.elapsedTime * (isSolid ? 0.8 : 2.6);
          }
          if (slot.wireMat) {
            slot.wireMat.color.setHex(b > 0.5 ? 0xfff5b8 : 0x38f2ff);
            slot.wireMat.opacity = THREE.MathUtils.lerp(0.62 + 0.3 * pulse, 0.96, b);
          }
          break;
        }

        case 'crumbleblock': {
          const crumbling = e.timer > 0 || e.stateValue > 0;
          let jx = 0;
          let jy = 0;
          let jz = 0;
          let sc = 1.0;
          if (crumbling) {
            jx = Math.sin(this.elapsedTime * 68 + e.phaseOffset) * 0.085;
            jy = Math.sin(this.elapsedTime * 54 + e.phaseOffset) * 0.032;
            jz = Math.cos(this.elapsedTime * 77 + e.phaseOffset) * 0.085;
            sc = 0.96 + 0.04 * Math.sin(this.elapsedTime * 42);
            if (slot.coreMat) slot.coreMat.color.setHex(0xc96b40);
          } else {
            if (slot.coreMat) slot.coreMat.color.setHex(0x8f5b42);
          }
          slot.object.position.set(ex + jx, ey + 0.5 + jy, ez + jz);
          slot.object.scale.set(sc, sc, sc);
          break;
        }

        case 'geyser': {
          const bob = Math.sin(this.elapsedTime * 4.4 + e.phaseOffset) * 0.035;
          slot.object.position.set(ex, ey + bob, ez);
          if (slot.extraMeshes && slot.extraMeshes.length >= 3) {
            const baseY = Math.min(waterSurfaceY - 0.5, e.homePos.y - 1.2);
            const colH = Math.max(0.4, ey + 0.6 - baseY);
            const colMesh = slot.extraMeshes[0];
            const topFoam = slot.extraMeshes[1];
            const midBubble = slot.extraMeshes[2];
            const pulseW = 0.56 + 0.08 * Math.sin(this.elapsedTime * 8.5 + e.phaseOffset);
            colMesh.scale.set(pulseW, colH, pulseW);
            colMesh.position.y = 0.6 - colH * 0.5;
            const foamSc = 0.88 + 0.14 * Math.sin(this.elapsedTime * 11.0 + e.phaseOffset);
            topFoam.scale.set(foamSc, 0.16, foamSc);
            topFoam.position.y = 0.56;
            // Rising bubble ring cycling up the water column
            const bubbleFrac = ((this.elapsedTime * 1.2 + e.phaseOffset) % 1 + 1) % 1;
            midBubble.position.y = 0.56 - (1 - bubbleFrac) * colH;
            const bSc = 0.68 + 0.16 * Math.sin(bubbleFrac * Math.PI);
            midBubble.scale.set(bSc, 0.14, bSc);
          }
          break;
        }

        case 'pivotpillar': {
          slot.object.position.set(ex, ey, ez);
          const steps =
            e.pivotGroupId && state.puzzleState.pivotAngles[e.pivotGroupId] !== undefined
              ? state.puzzleState.pivotAngles[e.pivotGroupId]
              : e.stateValue;
          const targetAngle = steps * (Math.PI * 0.5);
          slot.currentAngle = shortestAngleLerp(slot.currentAngle, targetAngle, smoothK);
          if (slot.rotorGroup) {
            slot.rotorGroup.rotation.y = slot.currentAngle;
          }
          if (slot.accentMat) {
            const p = 0.5 + 0.5 * Math.sin(this.elapsedTime * 4.0 + e.phaseOffset);
            slot.accentMat.color.setRGB(0.22 + 0.18 * p, 0.92 + 0.08 * p, 1.0);
          }
          break;
        }

        case 'valvewheel': {
          slot.object.position.set(ex, ey, ez);
          const targetAngle =
            e.stateValue * Math.PI * 1.5 + state.puzzleState.sewerWaterOffset * 1.4;
          slot.currentAngle += (targetAngle - slot.currentAngle) * smoothK + this.valveSpinImpulse * dtSec;
          if (slot.rotorGroup) {
            slot.rotorGroup.rotation.z = -slot.currentAngle;
          }
          break;
        }

        case 'tombstone': {
          slot.object.position.set(ex, ey, ez);
          const activeFace = state.puzzleState.tombstoneFaces[e.id] ?? e.face;
          const targetYaw = faceToYaw(activeFace);
          slot.currentAngle = shortestAngleLerp(slot.currentAngle, targetYaw, smoothK);
          if (slot.rotorGroup) {
            slot.rotorGroup.rotation.y = slot.currentAngle;
          }
          if (slot.accentMat) {
            const aligned = e.opened || (e.targetFace !== undefined && activeFace === e.targetFace);
            const p = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.6 + e.phaseOffset);
            if (aligned) {
              slot.accentMat.color.setRGB(1.0, 0.74 + 0.18 * p, 0.16 + 0.18 * p);
            } else {
              slot.accentMat.color.setRGB(0.26 + 0.15 * p, 0.88 + 0.12 * p, 1.0);
            }
          }
          break;
        }

        case 'clockhand': {
          slot.object.position.set(ex, ey + 0.85, ez);
          slot.object.rotation.y = faceToYaw(e.face);
          const kind = e.clockHandKind ?? 'second';
          const solved = e.opened || e.stateValue > 0 || Boolean(state.puzzleState.clockHandsSolved[kind]);
          if (slot.rotorGroup) {
            if (solved) {
              slot.rotorGroup.rotation.z = shortestAngleLerp(slot.rotorGroup.rotation.z, 0, smoothK);
            } else {
              const rate =
                kind === 'second' ? 1.8 : kind === 'minute' ? 0.55 : kind === 'hour' ? 0.18 : 0.06;
              slot.rotorGroup.rotation.z = -(this.elapsedTime * rate + e.phaseOffset);
            }
          }
          if (slot.coreMat) {
            slot.coreMat.color.setHex(solved ? 0xffdf5e : 0xb88630);
          }
          break;
        }

        case 'destructiblewall': {
          slot.object.position.set(ex, ey + 0.5, ez);
          break;
        }

        case 'heartaltar': {
          slot.object.position.set(ex, ey, ez);
          const litCount = Math.max(
            0,
            Math.min(3, Math.max(state.puzzleState.heartAltarLit, e.stateValue)),
          );
          if (slot.extraMeshes) {
            for (let h = 0; h < slot.extraMeshes.length; h++) {
              const heart = slot.extraMeshes[h];
              const isLit = h < litCount;
              heart.visible = isLit;
              if (isLit) {
                heart.position.y = 1.75 + Math.sin(this.elapsedTime * 2.8 + h * 1.45) * 0.15;
                heart.rotation.set(
                  this.elapsedTime * 0.9 + h * 0.8,
                  this.elapsedTime * 1.65 + h * 1.1,
                  0,
                );
              }
            }
          }
          break;
        }

        case 'blackhole': {
          const glitchStep = Math.floor(this.elapsedTime * 18 + e.phaseOffset * 10);
          const gx = Math.sin(glitchStep * 12.9898) * 0.06;
          const gy = Math.cos(glitchStep * 78.233) * 0.05;
          const pulse = 0.94 + 0.1 * Math.sin(this.elapsedTime * 6.5 + e.phaseOffset);
          slot.object.position.set(ex + gx * 0.5, ey + 0.65 + gy * 0.5, ez);
          slot.object.rotation.set(this.elapsedTime * 1.1, this.elapsedTime * 1.7, 0);
          slot.object.scale.set(pulse, pulse, pulse);
          if (slot.wireMesh) {
            slot.wireMesh.position.set(gx, gy, 0);
          }
          if (slot.wireMesh2) {
            slot.wireMesh2.position.set(-gx * 1.2, -gy * 1.2, 0);
          }
          if (slot.extraMeshes && slot.extraMeshes.length >= 2) {
            const s1 = slot.extraMeshes[0];
            const s2 = slot.extraMeshes[1];
            s1.position.set(gx * 1.6, Math.sin(glitchStep * 3.7) * 0.42, 0);
            s2.position.set(-gx * 1.4, Math.cos(glitchStep * 5.3) * 0.42, 0);
            s1.visible = (glitchStep % 3) !== 0;
            s2.visible = (glitchStep % 4) !== 1;
          }
          break;
        }

        case 'codemachine': {
          slot.object.position.set(ex, ey, ez);
          const solved = e.opened || e.stateValue > 0;
          if (slot.wireMat) {
            slot.wireMat.color.setHex(solved ? 0xffbe24 : 0x38f2ff);
          }
          if (slot.extraMats) {
            for (let g = 0; g < slot.extraMats.length; g++) {
              const wave = 0.5 + 0.5 * Math.sin(this.elapsedTime * 4.2 - g * 0.85 + e.phaseOffset);
              if (solved) {
                slot.extraMats[g].color.setRGB(1.0, 0.72 + 0.24 * wave, 0.16 + 0.3 * wave);
              } else {
                slot.extraMats[g].color.setRGB(0.18 + 0.35 * wave, 0.78 + 0.22 * wave, 1.0);
              }
            }
          }
          break;
        }

        case 'telescope': {
          slot.object.position.set(ex, ey, ez);
          slot.object.rotation.y = faceToYaw(e.face);
          if (slot.accentMat) {
            const p = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.4);
            slot.accentMat.color.setRGB(0.3 + 0.45 * p, 0.9 + 0.1 * p, 1.0);
          }
          break;
        }

        case 'sprite': {
          if (slot.spriteMat) {
            const key = this.resolveEntitySpriteKey(e, this.elapsedTime);
            if (key) {
              const uv = this.sprites.getEntityUV(key);
              (slot.spriteMat.uniforms.uUvRect.value as THREE.Vector4).set(uv.u0, uv.v0, uv.u1, uv.v1);
            }
            const yOff = e.type === 'Bell' ? 0.85 : e.type === 'Villager' ? 0.62 : 0.52;
            slot.object.position.set(ex, ey + yOff, ez);
            slot.object.rotation.set(0, yaw, 0);
          }
          break;
        }
      }
    }

    // 6. Update Ambient Particles + Atmospheric Biome Weather (Rain / Lava Embers / Memory Void Motes)
    this.particles.spawnAmbient(level, state, dtSec);
    this.particles.update(dtSec);
    this.biomeWeather.update(level, state, dtSec);

    // 7. Update Active Camera (Orthographic Diorama OR 75° First-Person)
    const activeCamera = this.updateCamera(state, alpha, px, py, pz);

    // 8. Execute Render Pass (Direct OR Offscreen -> ColorSwap/FirstPerson Post-Process)
    const usePost = settings.colorSwap !== 'None' || state.firstPerson.active;
    this.renderer.info.reset();

    if (usePost) {
      this.renderer.setRenderTarget(this.renderTarget);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.skyScene, this.skyCamera);
      this.renderer.clearDepth();
      this.renderer.render(this.scene, activeCamera);

      this.postMaterial.uniforms.uScene.value = this.renderTarget.texture;
      this.postMaterial.uniforms.uColorSwap.value = colorSwapToInt(settings.colorSwap);
      this.postMaterial.uniforms.uFirstPerson.value = state.firstPerson.active ? 1.0 : 0.0;

      this.renderer.setRenderTarget(null);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.postScene, this.postCamera);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.skyScene, this.skyCamera);
      this.renderer.clearDepth();
      this.renderer.render(this.scene, activeCamera);
    }

    this.lastDrawCalls = this.renderer.info.render.calls;
  }

  private updateCamera(
    state: SimState,
    alpha: number,
    px: number,
    py: number,
    pz: number,
  ): THREE.Camera {
    if (state.firstPerson.active) {
      this.firstPersonCamera.position.set(px, py + 0.92, pz);
      this.firstPersonCamera.rotation.set(state.firstPerson.pitch, state.firstPerson.yaw, 0, 'YXZ');
      return this.firstPersonCamera;
    }

    const cx = THREE.MathUtils.lerp(state.camera.prevCenter.x, state.camera.center.x, alpha);
    const cy = THREE.MathUtils.lerp(state.camera.prevCenter.y, state.camera.center.y, alpha);
    const cz = THREE.MathUtils.lerp(state.camera.prevCenter.z, state.camera.center.z, alpha);

    let shakeX = 0;
    let shakeY = 0;
    if (state.camera.shakeTimer > 0) {
      shakeX = Math.sin(this.elapsedTime * 55) * state.camera.shakeIntensity;
      shakeY = Math.cos(this.elapsedTime * 67) * state.camera.shakeIntensity;
    }

    const yaw = state.viewRotation.currentYaw;
    const aspect = Math.max(0.4, this.viewportW / Math.max(1, this.viewportH));
    const zoom = Math.max(0.25, state.camera.zoom || 1);
    const viewW = (state.camera.viewableWidth || FEZ_CONSTANTS.DEFAULT_VIEWABLE_WIDTH) / zoom;
    const viewH = viewW / aspect;

    this.orthoCamera.left = -viewW * 0.5;
    this.orthoCamera.right = viewW * 0.5;
    this.orthoCamera.top = viewH * 0.5;
    this.orthoCamera.bottom = -viewH * 0.5;
    this.orthoCamera.updateProjectionMatrix();

    // Right vector in world for horizontal panOffset: (cos(yaw), 0, -sin(yaw))
    const panX = state.camera.panOffset.x + shakeX;
    const panY = state.camera.panOffset.y + shakeY;
    const tx = cx + Math.cos(yaw) * panX;
    const ty = cy + panY;
    const tz = cz - Math.sin(yaw) * panX;

    const camDist = 110;
    this.orthoCamera.position.set(tx + Math.sin(yaw) * camDist, ty, tz + Math.cos(yaw) * camDist);
    this.tmpCamTarget.set(tx, ty, tz);
    this.orthoCamera.lookAt(this.tmpCamTarget);

    return this.orthoCamera;
  }

  // ==========================================================================
  // RESIZE & PIXEL-PERFECT SCALING
  // ==========================================================================

  resize(width: number, height: number): void {
    this.viewportW = Math.max(1, Math.floor(width));
    this.viewportH = Math.max(1, Math.floor(height));
    this.applyResize(this.viewportW, this.viewportH);
  }

  private applyResize(width: number, height: number): void {
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

    if (this.lastScaleMode === 'pixel_perfect') {
      // Crisp integer pixel-art internal buffer snapped cleanly to retro resolution
      const scale = Math.max(1, Math.floor(height / 360));
      const bufW = Math.max(320, Math.floor(width / scale));
      const bufH = Math.max(180, Math.floor(height / scale));
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(bufW, bufH, false);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.renderTarget.setSize(bufW, bufH);
    } else {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.renderTarget.setSize(Math.floor(width * dpr), Math.floor(height * dpr));
    }

    this.firstPersonCamera.aspect = Math.max(0.4, width / Math.max(1, height));
    this.firstPersonCamera.updateProjectionMatrix();
  }

  getDrawCalls(): number {
    return this.lastDrawCalls;
  }

  dispose(): void {
    if (this.unsubscribePack) {
      this.unsubscribePack();
      this.unsubscribePack = null;
    }
    this.clearCurrentLevel();
    this.dotVisual.dispose();
    this.particles.dispose();
    this.biomeWeather.dispose();
    this.atlas.dispose();
    this.sprites.dispose();
    this.trixelMaterial.dispose();
    this.skyMaterial.dispose();
    this.waterMaterial.dispose();
    this.waterfallMaterial.dispose();
    this.playerMat.dispose();
    this.silhouetteMat.dispose();
    this.postMaterial.dispose();
    this.sharedQuadGeo.dispose();
    this.skyQuadGeo.dispose();
    this.postQuadGeo.dispose();
    this.sharedCubeGeo.dispose();
    this.sharedCubeEdges.dispose();
    this.sharedCylinderGeo.dispose();
    this.sharedTorusGeo.dispose();
    this.glowHaloTexture?.dispose();
    this.renderTarget.dispose();
    this.renderer.dispose();
  }
}
