// ============================================================================
// krunked FEZ — WebGL2 / Three.js Living Diorama Renderer
// Implements RendererController cleanly with:
// - Pixel-crisp NearestFilter 16x16x16-trixel terrain & stylized voxel ArtObjects
// - Smooth 5-phase Dawn/Day/Dusk/Night sky dome & drifting cloud shadows
// - Behind-wall protagonist silhouette cutout (THREE.GreaterDepth)
// - Floating iridescent rotating 3D Dot tesseract companion
// - Animated water caustics, waterfalls, fireflies, sparkles, rain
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
// RUNTIME ENTITY VISUALS (Reusable per-room meshes, zero per-frame allocations)
// ============================================================================

interface EntityVisualSlot {
  id: string;
  object: THREE.Object3D;
  kind: 'cube3d' | 'crate3d' | 'sprite' | 'blackhole' | 'switch';
  spriteMat?: THREE.ShaderMaterial;
  coreMesh?: THREE.Mesh;
  wireMesh?: THREE.LineSegments;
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

  private readonly sharedQuadGeo: THREE.PlaneGeometry;
  private readonly skyQuadGeo: THREE.PlaneGeometry;
  private readonly postQuadGeo: THREE.PlaneGeometry;
  private readonly sharedCubeGeo: THREE.BoxGeometry;
  private readonly sharedCubeEdges: THREE.EdgesGeometry;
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

  private currentLevelId: string | null = null;
  private currentSkyCache: Record<DayPhase, ResolvedPhasePalette> | null = null;

  private assetPackProvider: AssetPackProvider | null = null;
  private unsubscribePack: (() => void) | null = null;

  private viewportW = 1280;
  private viewportH = 720;
  private elapsedTime = 0;
  private bellSwingAmplitude = 0;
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

    // Shared reusable geometries
    this.sharedQuadGeo = new THREE.PlaneGeometry(1, 1);
    this.sharedCubeGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sharedCubeEdges = new THREE.EdgesGeometry(this.sharedCubeGeo);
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

    // Pre-allocated instanced pixel particle pool
    this.particles = new ParticlePool();

    this.scene.add(
      this.playerMesh,
      this.silhouetteMesh,
      this.dotVisual.group,
      this.entityGroup,
      this.glowGroup,
      this.particles.mesh,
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
    this.clearCurrentLevel();
    this.currentLevelId = level.id;
    this.currentLiquidType = level.liquidType;
    this.currentTrileSet = level.trileSet;
    this.syncAssetPackTextures();
    this.particles.clear();

    // Cache resolved SkyVisualPalette for this level
    const rawPalette = this.getSkyPalette?.(level.skyId);
    this.currentSkyCache = {
      Dawn: toResolvedColors(resolvePhase(rawPalette, 'Dawn'), DEFAULT_SKY_PHASES.Dawn),
      Day: toResolvedColors(resolvePhase(rawPalette, 'Day'), DEFAULT_SKY_PHASES.Day),
      Dusk: toResolvedColors(resolvePhase(rawPalette, 'Dusk'), DEFAULT_SKY_PHASES.Dusk),
      Night: toResolvedColors(resolvePhase(rawPalette, 'Night'), DEFAULT_SKY_PHASES.Night),
    };

    // Build merged trile & ArtObject geometry ONCE
    const built = buildLevelVisuals(
      level,
      this.getTrileDef,
      this.atlas,
      this.trixelMaterial,
      this.waterfallMaterial,
    );
    this.levelVisuals = built;
    this.scene.add(built.root);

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
      return { id: e.id, object: group, kind: 'cube3d', coreMesh, wireMesh };
    }

    // 2. 3D Carryable Crates & Interactive Mechanical Blocks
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
      return { id: e.id, object: group, kind: 'crate3d', coreMesh, wireMesh };
    }

    if (e.type === 'WeightSwitch') {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffbe24 });
      const mesh = new THREE.Mesh(this.sharedCubeGeo, mat);
      mesh.scale.set(0.92, 0.22, 0.92);
      this.entityDisposables.push(mat);
      return { id: e.id, object: mesh, kind: 'switch', coreMesh: mesh };
    }

    if (e.type === 'BlackHole') {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0x090512 });
      const wireMat = new THREE.LineBasicMaterial({ color: 0xff4fd8 });
      const coreMesh = new THREE.Mesh(this.sharedCubeGeo, mat);
      coreMesh.scale.set(0.9, 0.9, 0.9);
      const wireMesh = new THREE.LineSegments(this.sharedCubeEdges, wireMat);
      wireMesh.scale.set(1.02, 1.02, 1.02);
      group.add(coreMesh, wireMesh);
      this.entityDisposables.push(mat, wireMat);
      return { id: e.id, object: group, kind: 'blackhole', coreMesh, wireMesh };
    }

    // 3. Pixel-Art Billboard Entity Sprites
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
    return { id: e.id, object: mesh, kind: 'sprite', spriteMat: sprMat };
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
  // EVENTS -> PARTICLE BURSTS
  // ==========================================================================

  handleEvents(events: readonly SimEvent[], _state: SimState): void {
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
          this.particles.spawnBurst('sparkle', ev.pos, 22, 1.45);
          break;
        case 'bell_hit':
          this.bellSwingAmplitude = Math.min(0.45, this.bellSwingAmplitude + 0.34);
          this.particles.spawnBurst('anticube', ev.pos, 20, 1.4);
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

    // 1. Update animated ArtObject parts (windmill blades, warp rings, orrery)
    if (this.levelVisuals) {
      const parts = this.levelVisuals.animatedParts;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.kind === 'windmill_blades') {
          p.mesh.rotation.z -= dtSec * p.speed;
        } else if (p.kind === 'warp_ring') {
          p.mesh.rotation.z += dtSec * p.speed;
          const sc = 0.96 + 0.06 * Math.sin(this.elapsedTime * 3.0);
          p.mesh.scale.set(sc, sc, 1);
        } else if (p.kind === 'orrery_ring') {
          p.mesh.rotation.x += dtSec * p.speed * 0.7;
          p.mesh.rotation.y += dtSec * p.speed;
        } else if (p.kind === 'bell_swing') {
          const swing = Math.sin(this.elapsedTime * 7.5) * this.bellSwingAmplitude;
          p.mesh.rotation.z = swing;
          p.mesh.rotation.x = swing * 0.35;
        }
      }
    }
    if (this.bellSwingAmplitude > 0.001) {
      this.bellSwingAmplitude *= Math.exp(-2.2 * dtSec);
    } else {
      this.bellSwingAmplitude = 0;
    }

    // 2. Sync water level (e.g. Sewer Valve raises/lowers water)
    if (this.waterMesh && level.liquidType !== 'None') {
      this.waterMesh.position.y = level.liquidHeight + state.puzzleState.sewerWaterOffset;
    }

    // 3. Interpolate Protagonist position & snap cleanly to trixel grid in steady ortho view
    const px = THREE.MathUtils.lerp(state.player.prevPos.x, state.player.pos.x, alpha);
    const py = THREE.MathUtils.lerp(state.player.prevPos.y, state.player.pos.y, alpha);
    const pz = THREE.MathUtils.lerp(state.player.prevPos.z, state.player.pos.z, alpha);

    const yaw = state.viewRotation.currentYaw;
    const snap = settings.scaleMode === 'pixel_perfect' ? FEZ_CONSTANTS.TRIXEL_SIZE : 0;
    const snapVal = (v: number): number => (snap > 0 ? Math.round(v / snap) * snap : v);

    // Bottom-center convention (#6/#7): player.pos.y is feet! Sprite height is 1.575 -> center at py + 0.76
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

    // Behind-wall Silhouette Cutout clone (active ONLY when truly behind a foreground block so doors/posts never darken hero!)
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
    // Iridescent color shimmer
    const hue = (0.52 + Math.sin(this.elapsedTime * 0.65) * 0.18 + 1.0) % 1.0;
    this.dotVisual.outerMat.color.setHSL(hue, 0.95, 0.68);
    this.dotVisual.innerWireMat.color.setHSL((hue + 0.33) % 1.0, 0.95, 0.72);
    this.dotVisual.group.visible = !state.firstPerson.active;

    // 5. Sync Runtime Entities
    this.ensureEntityVisuals(state.entities);
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i];
      const slot = this.entitySlots.get(e.id);
      if (!slot) continue;

      const visible = e.active && !e.collected;
      slot.object.visible = visible;
      if (!visible) continue;

      const ex = THREE.MathUtils.lerp(e.prevPos.x, e.pos.x, alpha);
      const ey = THREE.MathUtils.lerp(e.prevPos.y, e.pos.y, alpha);
      const ez = THREE.MathUtils.lerp(e.prevPos.z, e.pos.z, alpha);

      if (slot.kind === 'cube3d') {
        const hover = 0.58 + Math.sin(this.elapsedTime * 3.1 + e.phaseOffset) * 0.14;
        slot.object.position.set(ex, ey + hover, ez);
        slot.object.rotation.set(
          this.elapsedTime * 0.85 + e.phaseOffset,
          this.elapsedTime * 1.45 + e.phaseOffset,
          0,
        );
      } else if (slot.kind === 'crate3d') {
        slot.object.position.set(ex, ey + 0.42, ez);
      } else if (slot.kind === 'switch') {
        const depressed = e.stateValue > 0 ? 0.04 : 0.11;
        slot.object.position.set(ex, ey + depressed, ez);
      } else if (slot.kind === 'blackhole') {
        slot.object.position.set(ex, ey + 0.65, ez);
        slot.object.rotation.set(this.elapsedTime * 1.2, this.elapsedTime * 1.8, 0);
      } else if (slot.kind === 'sprite' && slot.spriteMat) {
        const key = this.resolveEntitySpriteKey(e, this.elapsedTime);
        if (key) {
          const uv = this.sprites.getEntityUV(key);
          (slot.spriteMat.uniforms.uUvRect.value as THREE.Vector4).set(uv.u0, uv.v0, uv.u1, uv.v1);
        }
        const yOff = e.type === 'Bell' ? 0.85 : e.type === 'Villager' ? 0.62 : 0.52;
        slot.object.position.set(ex, ey + yOff, ez);
        slot.object.rotation.set(0, yaw, 0);
      }
    }

    // 6. Update Ambient & Event Particles
    this.particles.spawnAmbient(level, state, dtSec);
    this.particles.update(dtSec);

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
    this.glowHaloTexture?.dispose();
    this.renderTarget.dispose();
    this.renderer.dispose();
  }
}
