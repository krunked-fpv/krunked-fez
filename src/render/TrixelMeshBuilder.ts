// ============================================================================
// krunked FEZ — Merged Per-Room Trixel & Stylized Voxel ArtObject Mesh Builder
// Runs ONLY on loadLevel() — culls interior shared solid faces, computes
// 4-neighbor vertex AO, maps exact tile UVs into ProceduralTrixelAtlas,
// supports Wave 2 PivotPillar groups & DestructibleWall shattering, and builds
// rich stylized voxel architecture, doorways, and background planes.
// Zero per-frame geometry/material/texture allocations!
// ============================================================================

import * as THREE from 'three';
import type {
  ArtObjectDef,
  BackgroundPlaneDef,
  DoorLink,
  LevelDef,
  OrthoViewpoint,
  RuntimeEntity,
  TrileDef,
  TrileInstance,
} from '../contracts/index.ts';
import type { ArtTileStyle, TileUvRect, TrixelAtlasBundle } from '../assets/ProceduralTrixelAtlas.ts';

export interface LanternGlowPoint {
  x: number;
  y: number;
  z: number;
  color: string;
  radius: number;
}

export interface AnimatedArtPart {
  mesh: THREE.Object3D;
  kind:
    | 'windmill_blades'
    | 'windmill_gear'
    | 'warp_ring'
    | 'stargate_ring'
    | 'orrery_ring'
    | 'clock_hand'
    | 'bell_swing'
    | 'pivot_art';
  speed: number;
  pivotGroupId?: string;
  baseYaw?: number;
  clockHandKind?: 'second' | 'minute' | 'hour' | 'day';
}

export interface BuiltLevelVisuals {
  root: THREE.Group;
  trileMesh: THREE.Mesh;
  artMesh: THREE.Mesh | null;
  animatedParts: AnimatedArtPart[];
  lanternGlows: LanternGlowPoint[];
  waterfallMeshes: THREE.Mesh[];
  disposables: Array<{ dispose(): void }>;
}

// ============================================================================
// GEOMETRY ACCUMULATOR (Single Merged BufferGeometry with aAo & aEmissive)
// ============================================================================

class MeshAccumulator {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly aos: number[] = [];
  readonly emissives: number[] = [];
  readonly indices: number[] = [];
  private vertexCount = 0;

  pushQuad(
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    normal: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    uv3: [number, number],
    ao: [number, number, number, number],
    emissive: number,
  ): void {
    const base = this.vertexCount;
    this.positions.push(...p0, ...p1, ...p2, ...p3);
    this.normals.push(...normal, ...normal, ...normal, ...normal);
    this.uvs.push(...uv0, ...uv1, ...uv2, ...uv3);
    this.aos.push(ao[0], ao[1], ao[2], ao[3]);
    this.emissives.push(emissive, emissive, emissive, emissive);

    // Flip quad diagonal when opposing AO corners differ to prevent interpolation anisotropy
    if (ao[0] + ao[2] > ao[1] + ao[3]) {
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      this.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
    this.vertexCount += 4;
  }

  pushBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    topUv: TileUvRect,
    sideUv: TileUvRect,
    bottomUv: TileUvRect,
    emissive = 0,
    yawRad = 0,
    pivotX = (x0 + x1) * 0.5,
    pivotZ = (z0 + z1) * 0.5,
  ): void {
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const xf = (x: number, y: number, z: number): [number, number, number] => {
      if (yawRad === 0) return [x, y, z];
      const dx = x - pivotX;
      const dz = z - pivotZ;
      return [pivotX + dx * cosY + dz * sinY, y, pivotZ - dx * sinY + dz * cosY];
    };
    const nf = (nx: number, ny: number, nz: number): [number, number, number] => {
      if (yawRad === 0) return [nx, ny, nz];
      return [nx * cosY + nz * sinY, ny, -nx * sinY + nz * cosY];
    };

    const fullAo: [number, number, number, number] = [1, 1, 1, 1];
    const botAo: [number, number, number, number] = [0.85, 0.85, 0.85, 0.85];

    // +Z (Front)
    this.pushQuad(
      xf(x0, y0, z1),
      xf(x1, y0, z1),
      xf(x1, y1, z1),
      xf(x0, y1, z1),
      nf(0, 0, 1),
      [sideUv.u0, sideUv.v0],
      [sideUv.u1, sideUv.v0],
      [sideUv.u1, sideUv.v1],
      [sideUv.u0, sideUv.v1],
      fullAo,
      emissive,
    );
    // -Z (Back)
    this.pushQuad(
      xf(x1, y0, z0),
      xf(x0, y0, z0),
      xf(x0, y1, z0),
      xf(x1, y1, z0),
      nf(0, 0, -1),
      [sideUv.u0, sideUv.v0],
      [sideUv.u1, sideUv.v0],
      [sideUv.u1, sideUv.v1],
      [sideUv.u0, sideUv.v1],
      fullAo,
      emissive,
    );
    // +X (Right)
    this.pushQuad(
      xf(x1, y0, z1),
      xf(x1, y0, z0),
      xf(x1, y1, z0),
      xf(x1, y1, z1),
      nf(1, 0, 0),
      [sideUv.u0, sideUv.v0],
      [sideUv.u1, sideUv.v0],
      [sideUv.u1, sideUv.v1],
      [sideUv.u0, sideUv.v1],
      fullAo,
      emissive,
    );
    // -X (Left)
    this.pushQuad(
      xf(x0, y0, z0),
      xf(x0, y0, z1),
      xf(x0, y1, z1),
      xf(x0, y1, z0),
      nf(-1, 0, 0),
      [sideUv.u0, sideUv.v0],
      [sideUv.u1, sideUv.v0],
      [sideUv.u1, sideUv.v1],
      [sideUv.u0, sideUv.v1],
      fullAo,
      emissive,
    );
    // +Y (Top)
    this.pushQuad(
      xf(x0, y1, z1),
      xf(x1, y1, z1),
      xf(x1, y1, z0),
      xf(x0, y1, z0),
      nf(0, 1, 0),
      [topUv.u0, topUv.v0],
      [topUv.u1, topUv.v0],
      [topUv.u1, topUv.v1],
      [topUv.u0, topUv.v1],
      fullAo,
      emissive,
    );
    // -Y (Bottom)
    this.pushQuad(
      xf(x0, y0, z0),
      xf(x1, y0, z0),
      xf(x1, y0, z1),
      xf(x0, y0, z1),
      nf(0, -1, 0),
      [bottomUv.u0, bottomUv.v0],
      [bottomUv.u1, bottomUv.v0],
      [bottomUv.u1, bottomUv.v1],
      [bottomUv.u0, bottomUv.v1],
      botAo,
      emissive,
    );
  }

  toBufferGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geom.setAttribute('aAo', new THREE.Float32BufferAttribute(this.aos, 1));
    geom.setAttribute('aEmissive', new THREE.Float32BufferAttribute(this.emissives, 1));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }

  get isEmpty(): boolean {
    return this.vertexCount === 0;
  }
}

// ============================================================================
// TRILE ROOM GEOMETRY BUILDER (Face Culling + 4-Neighbor Vertex AO)
// Convention (#6/#7): Trile (x, y, z) occupies [x-0.5, x+0.5] x [y, y+1] x [z-0.5, z+0.5]
// ============================================================================

function normZero(n: number): number {
  return n === 0 ? 0 : n;
}

function trileKey(x: number, y: number, z: number): string {
  return `${normZero(x)},${normZero(y)},${normZero(z)}`;
}

function isFullOccluder(def: TrileDef): boolean {
  if (def.collision === 'None' || def.collision === 'Immaterial') return false;
  if (def.visualStyle === 'bridge_top' || def.visualStyle === 'bouncer_pad') return false;
  return true;
}

function calcVertexAo(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return 0.44;
  const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
  return 1.0 - occ * 0.18;
}

function getEmissiveStrength(def: TrileDef): number {
  if (def.emissive) return 1.0;
  if (
    def.visualStyle === 'gold_rune' ||
    def.visualStyle === 'cyan_rune' ||
    def.visualStyle === 'lava_basalt' ||
    def.visualStyle === 'void_crystal'
  ) {
    return 0.65;
  }
  return 0.0;
}

function rotateTopUvs(
  uv: TileUvRect,
  phi: 0 | 1 | 2 | 3,
): [[number, number], [number, number], [number, number], [number, number]] {
  const corners: Array<[number, number]> = [
    [uv.u0, uv.v0],
    [uv.u1, uv.v0],
    [uv.u1, uv.v1],
    [uv.u0, uv.v1],
  ];
  return [
    corners[phi % 4],
    corners[(phi + 1) % 4],
    corners[(phi + 2) % 4],
    corners[(phi + 3) % 4],
  ];
}

export function buildTrileRoomGeometry(
  triles: readonly TrileInstance[],
  getTrileDef: (id: number) => TrileDef,
  atlas: TrixelAtlasBundle,
  entities?: readonly RuntimeEntity[],
): THREE.BufferGeometry {
  const shatteredKeys = new Set<string>();
  const intactDestructibleKeys = new Set<string>();
  const dynamicBlockKeys = new Set<string>();

  if (entities) {
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const ex = Math.round(e.pos.x);
      const ey = Math.floor(e.pos.y);
      const ez = Math.round(e.pos.z);
      const key = trileKey(ex, ey, ez);

      if (e.type === 'DestructibleWall') {
        if (!e.active || e.stateValue > 0) {
          shatteredKeys.add(key);
          const hx = Math.round(e.homePos.x);
          const hy = Math.floor(e.homePos.y);
          const hz = Math.round(e.homePos.z);
          shatteredKeys.add(trileKey(hx, hy, hz));
        } else {
          intactDestructibleKeys.add(key);
        }
      } else if (e.type === 'SpinBlock' || e.type === 'CrumbleBlock') {
        // Dynamic entity renderer handles SpinBlock solid/ghost & CrumbleBlock shake/vanish
        dynamicBlockKeys.add(key);
        const hx = Math.round(e.homePos.x);
        const hy = Math.floor(e.homePos.y);
        const hz = Math.round(e.homePos.z);
        dynamicBlockKeys.add(trileKey(hx, hy, hz));
      }
    }
  }

  const occSet = new Set<string>();
  const resolved: Array<{ inst: TrileInstance; def: TrileDef; full: boolean }> = [];

  for (let i = 0; i < triles.length; i++) {
    const inst = triles[i];
    const def = getTrileDef(inst.trileId);
    const key = trileKey(inst.x, inst.y, inst.z);

    // Vanish DestructibleWall triles cleanly when shattered (stateValue > 0 or !active)
    if (shatteredKeys.has(key)) {
      continue;
    }
    if (
      def.actorType === 'DestructibleWall' &&
      !intactDestructibleKeys.has(key) &&
      shatteredKeys.has(trileKey(inst.x, inst.y - 1, inst.z))
    ) {
      continue;
    }
    // Let dynamic SpinBlock / CrumbleBlock 3D actors replace matching static triles without z-fighting
    if (
      (def.actorType === 'SpinBlock' || def.actorType === 'CrumbleBlock') &&
      dynamicBlockKeys.has(key)
    ) {
      continue;
    }

    const full = isFullOccluder(def);
    resolved.push({ inst, def, full });
    if (full) {
      occSet.add(key);
    }
  }

  const hasOcc = (x: number, y: number, z: number): boolean => occSet.has(trileKey(x, y, z));
  const acc = new MeshAccumulator();

  for (let i = 0; i < resolved.length; i++) {
    const { inst, def, full } = resolved[i];
    const { x, y, z, phi } = inst;
    const x0 = x - 0.5;
    const x1 = x + 0.5;
    const z0 = z - 0.5;
    const z1 = z + 0.5;
    let y0 = y;
    let y1 = y + 1.0;

    if (def.visualStyle === 'bridge_top') {
      y0 = y + 0.68;
      y1 = y + 1.0;
    } else if (def.visualStyle === 'bouncer_pad') {
      y0 = y;
      y1 = y + 0.56;
    }

    const topUv = atlas.getFaceUV(def.visualStyle, 'top');
    const sideUv = atlas.getFaceUV(def.visualStyle, 'side');
    const botUv = atlas.getFaceUV(def.visualStyle, 'bottom');
    const em = getEmissiveStrength(def);

    // +Y (Top)
    if (!full || !hasOcc(x, y + 1, z)) {
      const a0 = calcVertexAo(hasOcc(x - 1, y + 1, z), hasOcc(x, y + 1, z + 1), hasOcc(x - 1, y + 1, z + 1));
      const a1 = calcVertexAo(hasOcc(x + 1, y + 1, z), hasOcc(x, y + 1, z + 1), hasOcc(x + 1, y + 1, z + 1));
      const a2 = calcVertexAo(hasOcc(x + 1, y + 1, z), hasOcc(x, y + 1, z - 1), hasOcc(x + 1, y + 1, z - 1));
      const a3 = calcVertexAo(hasOcc(x - 1, y + 1, z), hasOcc(x, y + 1, z - 1), hasOcc(x - 1, y + 1, z - 1));
      const [u0, u1, u2, u3] = rotateTopUvs(topUv, phi);
      acc.pushQuad(
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
        [0, 1, 0],
        u0,
        u1,
        u2,
        u3,
        [a0, a1, a2, a3],
        em,
      );
    }

    // -Y (Bottom)
    if (!full || !hasOcc(x, y - 1, z)) {
      const a0 = calcVertexAo(hasOcc(x - 1, y - 1, z), hasOcc(x, y - 1, z - 1), hasOcc(x - 1, y - 1, z - 1));
      const a1 = calcVertexAo(hasOcc(x + 1, y - 1, z), hasOcc(x, y - 1, z - 1), hasOcc(x + 1, y - 1, z - 1));
      const a2 = calcVertexAo(hasOcc(x + 1, y - 1, z), hasOcc(x, y - 1, z + 1), hasOcc(x + 1, y - 1, z + 1));
      const a3 = calcVertexAo(hasOcc(x - 1, y - 1, z), hasOcc(x, y - 1, z + 1), hasOcc(x - 1, y - 1, z + 1));
      acc.pushQuad(
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
        [0, -1, 0],
        [botUv.u0, botUv.v0],
        [botUv.u1, botUv.v0],
        [botUv.u1, botUv.v1],
        [botUv.u0, botUv.v1],
        [a0, a1, a2, a3],
        em,
      );
    }

    // +Z (Front)
    if (!full || !hasOcc(x, y, z + 1)) {
      const a0 = calcVertexAo(hasOcc(x - 1, y, z + 1), hasOcc(x, y - 1, z + 1), hasOcc(x - 1, y - 1, z + 1));
      const a1 = calcVertexAo(hasOcc(x + 1, y, z + 1), hasOcc(x, y - 1, z + 1), hasOcc(x + 1, y - 1, z + 1));
      const a2 = calcVertexAo(hasOcc(x + 1, y, z + 1), hasOcc(x, y + 1, z + 1), hasOcc(x + 1, y + 1, z + 1));
      const a3 = calcVertexAo(hasOcc(x - 1, y, z + 1), hasOcc(x, y + 1, z + 1), hasOcc(x - 1, y + 1, z + 1));
      acc.pushQuad(
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
        [0, 0, 1],
        [sideUv.u0, sideUv.v0],
        [sideUv.u1, sideUv.v0],
        [sideUv.u1, sideUv.v1],
        [sideUv.u0, sideUv.v1],
        [a0, a1, a2, a3],
        em,
      );
    }

    // -Z (Back)
    if (!full || !hasOcc(x, y, z - 1)) {
      const a0 = calcVertexAo(hasOcc(x + 1, y, z - 1), hasOcc(x, y - 1, z - 1), hasOcc(x + 1, y - 1, z - 1));
      const a1 = calcVertexAo(hasOcc(x - 1, y, z - 1), hasOcc(x, y - 1, z - 1), hasOcc(x - 1, y - 1, z - 1));
      const a2 = calcVertexAo(hasOcc(x - 1, y, z - 1), hasOcc(x, y + 1, z - 1), hasOcc(x - 1, y + 1, z - 1));
      const a3 = calcVertexAo(hasOcc(x + 1, y, z - 1), hasOcc(x, y + 1, z - 1), hasOcc(x + 1, y + 1, z - 1));
      acc.pushQuad(
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
        [0, 0, -1],
        [sideUv.u0, sideUv.v0],
        [sideUv.u1, sideUv.v0],
        [sideUv.u1, sideUv.v1],
        [sideUv.u0, sideUv.v1],
        [a0, a1, a2, a3],
        em,
      );
    }

    // +X (Right)
    if (!full || !hasOcc(x + 1, y, z)) {
      const a0 = calcVertexAo(hasOcc(x + 1, y, z + 1), hasOcc(x + 1, y - 1, z), hasOcc(x + 1, y - 1, z + 1));
      const a1 = calcVertexAo(hasOcc(x + 1, y, z - 1), hasOcc(x + 1, y - 1, z), hasOcc(x + 1, y - 1, z - 1));
      const a2 = calcVertexAo(hasOcc(x + 1, y, z - 1), hasOcc(x + 1, y + 1, z), hasOcc(x + 1, y + 1, z - 1));
      const a3 = calcVertexAo(hasOcc(x + 1, y, z + 1), hasOcc(x + 1, y + 1, z), hasOcc(x + 1, y + 1, z + 1));
      acc.pushQuad(
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [1, 0, 0],
        [sideUv.u0, sideUv.v0],
        [sideUv.u1, sideUv.v0],
        [sideUv.u1, sideUv.v1],
        [sideUv.u0, sideUv.v1],
        [a0, a1, a2, a3],
        em,
      );
    }

    // -X (Left)
    if (!full || !hasOcc(x - 1, y, z)) {
      const a0 = calcVertexAo(hasOcc(x - 1, y, z - 1), hasOcc(x - 1, y - 1, z), hasOcc(x - 1, y - 1, z - 1));
      const a1 = calcVertexAo(hasOcc(x - 1, y, z + 1), hasOcc(x - 1, y - 1, z), hasOcc(x - 1, y - 1, z + 1));
      const a2 = calcVertexAo(hasOcc(x - 1, y, z + 1), hasOcc(x - 1, y + 1, z), hasOcc(x - 1, y + 1, z + 1));
      const a3 = calcVertexAo(hasOcc(x - 1, y, z - 1), hasOcc(x - 1, y + 1, z), hasOcc(x - 1, y + 1, z - 1));
      acc.pushQuad(
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
        [-1, 0, 0],
        [sideUv.u0, sideUv.v0],
        [sideUv.u1, sideUv.v0],
        [sideUv.u1, sideUv.v1],
        [sideUv.u0, sideUv.v1],
        [a0, a1, a2, a3],
        em,
      );
    }
  }

  return acc.toBufferGeometry();
}

// ============================================================================
// STYLIZED VOXEL ART OBJECTS & DOOR FRAMES BUILDER (Single Merged Mesh)
// ============================================================================

function buildToothedGearGroup(
  radius: number,
  thickness: number,
  teethCount: number,
  bodyColor: number,
  rimColor: number,
  disposables: Array<{ dispose(): void }>,
): THREE.Group {
  const gear = new THREE.Group();
  const bodyMat = new THREE.MeshBasicMaterial({ color: bodyColor });
  const rimMat = new THREE.MeshBasicMaterial({ color: rimColor });

  const discGeo = new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, thickness, 12);
  discGeo.rotateX(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, thickness * 1.35, 8);
  hubGeo.rotateX(Math.PI * 0.5);
  const toothGeo = new THREE.BoxGeometry(radius * 0.24, radius * 0.34, thickness * 0.92);

  gear.add(new THREE.Mesh(discGeo, bodyMat), new THREE.Mesh(hubGeo, rimMat));

  for (let t = 0; t < teethCount; t++) {
    const a = (t / teethCount) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeo, rimMat);
    tooth.position.set(Math.cos(a) * radius * 0.88, Math.sin(a) * radius * 0.88, 0);
    tooth.rotation.z = a - Math.PI * 0.5;
    gear.add(tooth);
  }

  disposables.push(bodyMat, rimMat, discGeo, hubGeo, toothGeo);
  return gear;
}

function appendArtObject(
  acc: MeshAccumulator,
  obj: ArtObjectDef,
  atlas: TrixelAtlasBundle,
  glows: LanternGlowPoint[],
  animatedParts: AnimatedArtPart[],
  parentGroup: THREE.Group,
  disposables: Array<{ dispose(): void }>,
  worldOffsetX = 0,
  worldOffsetY = 0,
  worldOffsetZ = 0,
): void {
  const { x, y, z, sx, sy, sz } = obj;
  const yaw = obj.yaw ?? 0;
  const hx = sx * 0.5;
  const hz = sz * 0.5;

  const art = (s: ArtTileStyle): TileUvRect => atlas.getArtUV(s);
  const face = (s: Parameters<TrixelAtlasBundle['getFaceUV']>[0], f: 'top' | 'side' | 'bottom' = 'side'): TileUvRect =>
    atlas.getFaceUV(s, f);

  const box = (
    dx0: number,
    dy0: number,
    dz0: number,
    dx1: number,
    dy1: number,
    dz1: number,
    top: TileUvRect,
    side: TileUvRect,
    bot: TileUvRect,
    em = 0,
  ): void => {
    acc.pushBox(x + dx0, y + dy0, z + dz0, x + dx1, y + dy1, z + dz1, top, side, bot, em, yaw, x, z);
  };

  const pushGlow = (lx: number, ly: number, lz: number, color: string, radius: number): void => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const gx = x + worldOffsetX + lx * cosY + lz * sinY;
    const gy = y + worldOffsetY + ly;
    const gz = z + worldOffsetZ - lx * sinY + lz * cosY;
    glows.push({ x: gx, y: gy, z: gz, color, radius });
  };

  switch (obj.kind) {
    case 'house': {
      const stone = face('stone_block', 'side');
      const timber = face('village_timber', 'side');
      const roof = obj.accent === 'blue' ? art('art_shingle_blue') : face('roof_shingle', 'top');
      const winLit = art('art_window_lit');
      const wood = face('wood_plank', 'side');
      const wallTop = y + sy * 0.66;
      // Stone foundation plinth
      box(-hx, 0, -hz, hx, 0.35, hz, stone, stone, stone);
      // Warm Tudor half-timber body
      box(-hx * 0.96, 0.35, -hz * 0.96, hx * 0.96, sy * 0.66, hz * 0.96, art('art_stucco'), timber, stone);
      // Stepped overhanging cottage roof tiers
      box(-hx * 1.12, sy * 0.65, -hz * 1.12, hx * 1.12, sy * 0.8, hz * 1.12, roof, roof, wood);
      box(-hx * 0.82, sy * 0.8, -hz * 0.82, hx * 0.82, sy * 0.94, hz * 0.82, roof, roof, wood);
      box(-hx * 0.45, sy * 0.94, -hz * 0.45, hx * 0.45, sy * 1.04, hz * 0.45, roof, roof, wood);
      // Little brick chimney
      box(hx * 0.25, sy * 0.78, -hz * 0.55, hx * 0.58, sy * 1.18, -hz * 0.22, face('village_brick'), face('village_brick'), stone);
      // Cozy glowing windows on Front, Back, Left, Right faces (shine warmly at Dusk/Night!)
      const wy0 = sy * 0.28;
      const wy1 = Math.min(wallTop - y - 0.15, wy0 + Math.max(0.55, sy * 0.22));
      const ww = Math.min(0.45, hx * 0.32);
      // Front/Back glowing windows
      box(-ww, wy0, hz * 0.94, ww, wy1, hz * 0.99, winLit, winLit, winLit, 0.92);
      box(-ww, wy0, -hz * 0.99, ww, wy1, -hz * 0.94, winLit, winLit, winLit, 0.92);
      // Side glowing windows
      box(hx * 0.94, wy0, -ww, hx * 0.99, wy1, ww, winLit, winLit, winLit, 0.92);
      box(-hx * 0.99, wy0, -ww, -hx * 0.94, wy1, ww, winLit, winLit, winLit, 0.92);
      pushGlow(0, (wy0 + wy1) * 0.5, hz + 0.12, '#ffcb66', 1.6);
      break;
    }

    case 'tree': {
      const bark = art('art_bark');
      const leafL = art('art_leaf_light');
      const leafD = art('art_leaf_dark');
      const tw = Math.max(0.28, Math.min(0.55, hx * 0.34));
      // Sturdy bark trunk with flared roots
      box(-tw * 1.35, 0, -tw * 1.35, tw * 1.35, sy * 0.12, tw * 1.35, bark, bark, bark);
      box(-tw, sy * 0.12, -tw, tw, sy * 0.55, tw, bark, bark, bark);
      // Layered FEZ voxel pixel canopy clusters
      box(-hx, sy * 0.44, -hz, hx, sy * 0.74, hz, leafL, leafD, leafD);
      box(-hx * 0.78, sy * 0.72, -hz * 0.78, hx * 0.78, sy * 0.92, hz * 0.78, leafL, leafL, leafD);
      box(-hx * 0.44, sy * 0.9, -hz * 0.44, hx * 0.44, sy * 1.05, hz * 0.44, leafL, leafL, leafL);
      // Charming asymmetric side leaf bough
      box(hx * 0.35, sy * 0.54, -hz * 0.45, hx * 1.15, sy * 0.78, hz * 0.38, leafL, leafD, leafD);
      break;
    }

    case 'warp_gate': {
      const mono = face('zu_monolith', 'side');
      const obs = art('art_obsidian');
      const cy = face('cyan_rune', 'side');
      const gold = art('art_gold_metal');
      const pillarW = Math.max(0.45, hx * 0.34);
      // Stepped ancient dais
      box(-hx * 1.1, 0, -hz * 1.1, hx * 1.1, 0.35, hz * 1.1, mono, mono, mono);
      // Twin carved Zu monolith pillars
      box(-hx, 0.35, -hz * 0.55, -hx + pillarW, sy, hz * 0.55, gold, mono, mono, 0.3);
      box(hx - pillarW, 0.35, -hz * 0.55, hx, sy, hz * 0.55, gold, mono, mono, 0.3);
      // Crown lintel with glowing cyan rune inlays
      box(-hx * 1.08, sy - 0.65, -hz * 0.62, hx * 1.08, sy + 0.1, hz * 0.62, gold, cy, obs, 0.85);

      // Animated rotating holographic portal ring inside gate
      const ringGeo = new THREE.TorusGeometry(Math.min(hx, sy * 0.35) * 0.72, 0.08, 6, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, y + sy * 0.52, z);
      ring.rotation.y = yaw;
      parentGroup.add(ring);
      disposables.push(ringGeo, ringMat);
      animatedParts.push({ mesh: ring, kind: 'warp_ring', speed: 1.4 });
      pushGlow(0, sy * 0.52, 0, '#38f2ff', 2.6);
      break;
    }

    case 'stargate': {
      const mono = face('zu_monolith', 'side');
      const obs = art('art_obsidian');
      const cy = face('cyan_rune', 'side');
      const gold = art('art_gold_metal');
      const gRune = face('gold_rune', 'side');
      const pillarW = Math.max(0.48, hx * 0.32);
      // Grand stepped obsidian & gold ceremonial dais
      box(-hx * 1.2, 0, -hz * 1.2, hx * 1.2, 0.32, hz * 1.2, gold, obs, obs, 0.25);
      box(-hx * 1.04, 0.32, -hz * 1.04, hx * 1.04, 0.56, hz * 1.04, mono, mono, obs, 0.2);
      // Twin monumental Zu pillars with glowing gold & cyan rune channels
      box(-hx, 0.56, -hz * 0.58, -hx + pillarW, sy, hz * 0.58, gold, mono, mono, 0.35);
      box(hx - pillarW, 0.56, -hz * 0.58, hx, sy, hz * 0.58, gold, mono, mono, 0.35);
      box(-hx + pillarW * 0.3, 0.7, -hz * 0.62, -hx + pillarW * 0.72, sy - 0.6, hz * 0.62, cy, cy, cy, 0.92);
      box(hx - pillarW * 0.72, 0.7, -hz * 0.62, hx - pillarW * 0.3, sy - 0.6, hz * 0.62, cy, cy, cy, 0.92);
      // Stepped golden crown lintel & apex crest
      box(-hx * 1.12, sy - 0.62, -hz * 0.65, hx * 1.12, sy + 0.08, hz * 0.65, gold, gRune, obs, 0.88);
      box(-hx * 0.58, sy + 0.08, -hz * 0.42, hx * 0.58, sy + 0.42, hz * 0.42, gold, cy, gold, 0.92);

      // Twin counter-rotating luminous golden (outer) and cyan (inner) rings!
      const baseR = Math.max(0.7, Math.min(hx * 0.78, sy * 0.34));
      const portalHolder = new THREE.Group();
      portalHolder.position.set(x, y + sy * 0.52, z);
      portalHolder.rotation.y = yaw;

      // Outer luminous golden ring + 4 cardinal chevron nodes
      const outerGroup = new THREE.Group();
      const outerGeo = new THREE.TorusGeometry(baseR, 0.095, 6, 20);
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xffbe24,
        transparent: true,
        opacity: 0.92,
      });
      outerGroup.add(new THREE.Mesh(outerGeo, outerMat));
      const chevGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
      const chevMat = new THREE.MeshBasicMaterial({ color: 0xfff3a8 });
      for (let c = 0; c < 4; c++) {
        const a = (c * Math.PI) / 2;
        const chev = new THREE.Mesh(chevGeo, chevMat);
        chev.position.set(Math.cos(a) * baseR, Math.sin(a) * baseR, 0);
        outerGroup.add(chev);
      }

      // Inner counter-rotating luminous cyan ring
      const innerGroup = new THREE.Group();
      const innerGeo = new THREE.TorusGeometry(baseR * 0.72, 0.072, 6, 18);
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x38f2ff,
        transparent: true,
        opacity: 0.9,
      });
      innerGroup.add(new THREE.Mesh(innerGeo, innerMat));
      const coreGeo = new THREE.CircleGeometry(baseR * 0.56, 16);
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0x1a4ea8,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      innerGroup.add(new THREE.Mesh(coreGeo, coreMat));

      portalHolder.add(outerGroup, innerGroup);
      parentGroup.add(portalHolder);
      disposables.push(outerGeo, outerMat, chevGeo, chevMat, innerGeo, innerMat, coreGeo, coreMat);
      animatedParts.push({ mesh: outerGroup, kind: 'stargate_ring', speed: 1.15 });
      animatedParts.push({ mesh: innerGroup, kind: 'stargate_ring', speed: -1.75 });
      pushGlow(0, sy * 0.52, 0, '#ffbe24', 3.0);
      pushGlow(0, sy * 0.52, 0.25, '#38f2ff', 2.2);
      break;
    }

    case 'bell_frame': {
      const wood = face('wood_plank', 'side');
      const stone = face('stone_block', 'side');
      const pw = 0.32;
      // Stone footings + tall timber gantry posts
      box(-hx, 0, -hz, -hx + pw, 0.4, -hz + pw, stone, stone, stone);
      box(hx - pw, 0, -hz, hx, 0.4, -hz + pw, stone, stone, stone);
      box(-hx, 0, hz - pw, -hx + pw, 0.4, hz, stone, stone, stone);
      box(hx - pw, 0, hz - pw, hx, 0.4, hz, stone, stone, stone);
      box(-hx + 0.04, 0.4, -hz + 0.04, -hx + pw - 0.04, sy, -hz + pw - 0.04, wood, wood, wood);
      box(hx - pw + 0.04, 0.4, -hz + 0.04, hx - 0.04, sy, -hz + pw - 0.04, wood, wood, wood);
      box(-hx + 0.04, 0.4, hz - pw + 0.04, -hx + pw - 0.04, sy, hz - 0.04, wood, wood, wood);
      box(hx - pw + 0.04, 0.4, hz - pw + 0.04, hx - 0.04, sy, hz - 0.04, wood, wood, wood);
      // Top crossbeam & pagoda roof cap
      box(-hx * 1.08, sy - 0.38, -hz * 1.08, hx * 1.08, sy, hz * 1.08, face('roof_shingle'), wood, wood);
      // Iconic sculpted bronze bell hanging at center in its own swing pivot group!
      const bw = Math.min(hx, hz) * 0.56;
      const bellPivot = new THREE.Group();
      bellPivot.position.set(x, y + sy - 0.38, z);
      const bellBronzeMat = new THREE.MeshBasicMaterial({ color: 0xdfa028 });
      const bellGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd24c });
      const bellDarkMat = new THREE.MeshBasicMaterial({ color: 0x8f5d14 });
      const crownGeo = new THREE.BoxGeometry(bw * 0.7, sy * 0.24, bw * 0.7);
      const bodyGeo = new THREE.BoxGeometry(bw * 1.3, sy * 0.32, bw * 1.3);
      const lipGeo = new THREE.BoxGeometry(bw * 1.75, sy * 0.18, bw * 1.75);
      const clapperGeo = new THREE.BoxGeometry(bw * 0.42, sy * 0.14, bw * 0.42);
      const crown = new THREE.Mesh(crownGeo, bellDarkMat);
      crown.position.y = -sy * 0.14;
      const body = new THREE.Mesh(bodyGeo, bellBronzeMat);
      body.position.y = -sy * 0.36;
      const lip = new THREE.Mesh(lipGeo, bellGoldMat);
      lip.position.y = -sy * 0.56;
      const clapper = new THREE.Mesh(clapperGeo, bellDarkMat);
      clapper.position.y = -sy * 0.67;
      bellPivot.add(crown, body, lip, clapper);
      parentGroup.add(bellPivot);
      disposables.push(crownGeo, bodyGeo, lipGeo, clapperGeo, bellBronzeMat, bellGoldMat, bellDarkMat);
      animatedParts.push({ mesh: bellPivot, kind: 'bell_swing', speed: 1 });
      break;
    }

    case 'lantern_post': {
      const iron = face('industrial_steel', 'side');
      const lamp = art('art_window_lit');
      const gold = art('art_gold_metal');
      const pw = Math.min(0.16, hx * 0.4);
      box(-pw * 1.4, 0, -pw * 1.4, pw * 1.4, 0.22, pw * 1.4, iron, iron, iron);
      box(-pw, 0.22, -pw, pw, sy - 0.32, pw, iron, iron, iron);
      // Lantern head
      box(-0.24, sy - 0.45, -0.24, 0.24, sy - 0.06, 0.24, gold, lamp, gold, 1.0);
      box(-0.3, sy - 0.06, -0.3, 0.3, sy + 0.06, 0.3, iron, iron, iron);
      pushGlow(0, sy - 0.25, 0, '#ffcf5c', 1.85);
      break;
    }

    case 'obelisk':
    case 'ruin_monolith': {
      const mono = obj.kind === 'obelisk' ? face('zu_monolith') : face('mossy_ruin');
      const rune = obj.kind === 'obelisk' ? face('cyan_rune') : face('gold_rune');
      // Base pedestal
      box(-hx * 1.1, 0, -hz * 1.1, hx * 1.1, 0.4, hz * 1.1, mono, mono, mono);
      // Tapered shaft
      box(-hx * 0.85, 0.4, -hz * 0.85, hx * 0.85, sy * 0.82, hz * 0.85, mono, mono, mono);
      // Glowing carved glyph band
      box(-hx * 0.89, sy * 0.35, -hz * 0.32, hx * 0.89, sy * 0.72, hz * 0.32, rune, rune, rune, 0.9);
      box(-hx * 0.32, sy * 0.35, -hz * 0.89, hx * 0.32, sy * 0.72, hz * 0.89, rune, rune, rune, 0.9);
      // Pyramidion apex
      box(-hx * 0.55, sy * 0.82, -hz * 0.55, hx * 0.55, sy, hz * 0.55, art('art_gold_metal'), rune, mono, 0.75);
      pushGlow(0, sy * 0.55, 0, obj.kind === 'obelisk' ? '#3cf2ff' : '#ffbe24', 1.5);
      break;
    }

    case 'arch': {
      const st = art('art_arch_stone');
      const pw = Math.max(0.4, hx * 0.32);
      box(-hx, 0, -hz, -hx + pw, sy - 0.55, hz, st, st, st);
      box(hx - pw, 0, -hz, hx, sy - 0.55, hz, st, st, st);
      box(-hx * 1.06, sy - 0.55, -hz * 1.06, hx * 1.06, sy, hz * 1.06, face('mossy_ruin', 'top'), st, st);
      break;
    }

    case 'pillar':
    case 'bridge_post': {
      const mat = obj.kind === 'bridge_post' ? face('wood_plank') : art('art_marble');
      const cap = obj.kind === 'bridge_post' ? art('art_gold_metal') : art('art_arch_stone');
      box(-hx * 1.08, 0, -hz * 1.08, hx * 1.08, 0.3, hz * 1.08, cap, cap, cap);
      box(-hx * 0.84, 0.3, -hz * 0.84, hx * 0.84, sy - 0.3, hz * 0.84, mat, mat, mat);
      box(-hx * 1.08, sy - 0.3, -hz * 1.08, hx * 1.08, sy, hz * 1.08, cap, cap, cap);
      break;
    }

    case 'windmill': {
      const steel = face('industrial_steel');
      const st = face('village_timber');
      const rf = face('roof_shingle');
      const gold = art('art_gold_metal');
      // Industrial steel base + timber body + overhanging roof cap
      box(-hx * 1.06, 0, -hz * 1.06, hx * 1.06, sy * 0.22, hz * 1.06, steel, steel, steel);
      box(-hx, sy * 0.22, -hz, hx, sy * 0.78, hz, st, st, steel);
      box(-hx * 0.88, sy * 0.78, -hz * 0.88, hx * 0.88, sy, hz * 0.88, rf, rf, st);
      // Side mechanical drive housing
      box(hx * 0.85, sy * 0.32, -hz * 0.42, hx * 1.18, sy * 0.62, hz * 0.42, steel, gold, steel, 0.2);

      // Rotating windmill sails mounted cleanly on front face (respecting yaw)
      const windHolder = new THREE.Group();
      windHolder.position.set(x, y, z);
      windHolder.rotation.y = yaw;

      const bladesGroup = new THREE.Group();
      bladesGroup.position.set(0, sy * 0.7, hz + 0.2);
      const armGeo = new THREE.BoxGeometry(sx * 1.88, 0.14, 0.08);
      const armGeo2 = new THREE.BoxGeometry(0.14, sx * 1.88, 0.08);
      const sailGeo = new THREE.BoxGeometry(sx * 0.68, 0.28, 0.05);
      const sailGeo2 = new THREE.BoxGeometry(0.28, sx * 0.68, 0.05);
      const armMat = new THREE.MeshBasicMaterial({ color: 0x7c502b });
      const bladeMat = new THREE.MeshBasicMaterial({ color: 0xf4e6cc });
      const hubGeo = new THREE.BoxGeometry(0.32, 0.32, 0.2);
      const hubMat = new THREE.MeshBasicMaterial({ color: 0xd99b26 });
      bladesGroup.add(
        new THREE.Mesh(armGeo, armMat),
        new THREE.Mesh(armGeo2, armMat),
        new THREE.Mesh(hubGeo, hubMat),
      );
      const sL = new THREE.Mesh(sailGeo, bladeMat);
      sL.position.set(-sx * 0.55, 0.14, 0.02);
      const sR = new THREE.Mesh(sailGeo, bladeMat);
      sR.position.set(sx * 0.55, -0.14, 0.02);
      const sT = new THREE.Mesh(sailGeo2, bladeMat);
      sT.position.set(0.14, sx * 0.55, 0.02);
      const sB = new THREE.Mesh(sailGeo2, bladeMat);
      sB.position.set(-0.14, -sx * 0.55, 0.02);
      bladesGroup.add(sL, sR, sT, sB);
      windHolder.add(bladesGroup);
      disposables.push(armGeo, armGeo2, sailGeo, sailGeo2, armMat, bladeMat, hubGeo, hubMat);
      animatedParts.push({ mesh: bladesGroup, kind: 'windmill_blades', speed: 0.75 });

      // Twin interlocking industrial toothed gears (bronze primary + steel secondary)
      const gearRadius = Math.max(0.42, Math.min(0.85, hx * 0.52));
      const bigGear = buildToothedGearGroup(gearRadius, 0.16, 8, 0xb87a2a, 0xffc65c, disposables);
      bigGear.position.set(-hx * 0.36, sy * 0.36, hz + 0.16);
      const smallGear = buildToothedGearGroup(gearRadius * 0.68, 0.16, 6, 0x5c6d7d, 0x9eb2c4, disposables);
      smallGear.position.set(hx * 0.32, sy * 0.46, hz + 0.18);
      windHolder.add(bigGear, smallGear);
      animatedParts.push({ mesh: bigGear, kind: 'windmill_gear', speed: 1.15 });
      animatedParts.push({ mesh: smallGear, kind: 'windmill_gear', speed: -1.72 });

      parentGroup.add(windHolder);
      break;
    }

    case 'lighthouse': {
      const marble = art('art_marble');
      const brick = face('village_brick');
      const lamp = art('art_window_lit');
      box(-hx, 0, -hz, hx, sy * 0.35, hz, marble, marble, marble);
      box(-hx * 0.9, sy * 0.35, -hz * 0.9, hx * 0.9, sy * 0.62, hz * 0.9, brick, brick, brick);
      box(-hx * 0.82, sy * 0.62, -hz * 0.82, hx * 0.82, sy * 0.82, hz * 0.82, marble, marble, marble);
      box(-hx * 0.65, sy * 0.82, -hz * 0.65, hx * 0.65, sy * 0.95, hz * 0.65, lamp, lamp, lamp, 1.0);
      box(-hx * 0.78, sy * 0.95, -hz * 0.78, hx * 0.78, sy * 1.06, hz * 0.78, brick, brick, brick);
      pushGlow(0, sy * 0.88, 0, '#fff3a8', 3.2);
      break;
    }

    case 'clock_tower': {
      const st = face('stone_block');
      const gold = art('art_gold_metal');
      const obs = art('art_obsidian');
      const faceTile = face('zu_monolith');
      // Sculpted stone tower shaft + bronze cornice + belfry spire cap
      box(-hx * 1.06, 0, -hz * 1.06, hx * 1.06, 0.45, hz * 1.06, gold, st, st);
      box(-hx, 0.45, -hz, hx, sy * 0.84, hz, st, st, st);
      box(-hx * 1.08, sy * 0.84, -hz * 1.08, hx * 1.08, sy * 0.94, hz * 1.08, gold, gold, st, 0.4);
      box(-hx * 0.65, sy * 0.94, -hz * 0.65, hx * 0.65, sy * 1.06, hz * 0.65, gold, faceTile, gold, 0.55);

      // Ornate recessed clock dial bezel on front face
      const dialY = sy * 0.6;
      const dialR = Math.max(0.75, Math.min(hx * 0.72, sy * 0.22));
      box(-dialR * 1.12, dialY - dialR * 1.12, hz * 0.94, dialR * 1.12, dialY + dialR * 1.12, hz * 1.03, gold, gold, gold, 0.6);
      box(-dialR * 0.95, dialY - dialR * 0.95, hz * 1.01, dialR * 0.95, dialY + dialR * 0.95, hz * 1.06, obs, faceTile, obs, 0.45);

      // Mount dial hour markers & 4 distinct rotating golden/silver/red/blue clock_hand meshes!
      const clockHolder = new THREE.Group();
      clockHolder.position.set(x, y + dialY, z);
      clockHolder.rotation.y = yaw;

      const dialFrontZ = hz * 1.08;
      const tickGeo = new THREE.BoxGeometry(0.08, 0.16, 0.05);
      const tickMat = new THREE.MeshBasicMaterial({ color: 0xffd24c });
      for (let m = 0; m < 12; m++) {
        const a = (m / 12) * Math.PI * 2;
        const tick = new THREE.Mesh(tickGeo, tickMat);
        tick.position.set(Math.sin(a) * dialR * 0.8, Math.cos(a) * dialR * 0.8, dialFrontZ);
        tick.rotation.z = -a;
        clockHolder.add(tick);
      }

      const makeClockHand = (
        kind: 'second' | 'minute' | 'hour' | 'day',
        len: number,
        width: number,
        color: number,
        zOffset: number,
        speed: number,
      ): void => {
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, dialFrontZ + zOffset);
        const geo = new THREE.BoxGeometry(width, len, 0.05);
        const mat = new THREE.MeshBasicMaterial({ color });
        const blade = new THREE.Mesh(geo, mat);
        blade.position.y = len * 0.44;
        pivot.add(blade);
        clockHolder.add(pivot);
        disposables.push(geo, mat);
        animatedParts.push({ mesh: pivot, kind: 'clock_hand', speed, clockHandKind: kind });
      };

      // Golden day hand, silver hour hand, blue minute hand, red second hand
      makeClockHand('day', dialR * 0.56, 0.11, 0xffbe24, 0.03, 0.035);
      makeClockHand('hour', dialR * 0.64, 0.1, 0xdce8f5, 0.07, 0.11);
      makeClockHand('minute', dialR * 0.78, 0.08, 0x38a8ff, 0.11, 0.34);
      makeClockHand('second', dialR * 0.88, 0.055, 0xff3b4e, 0.15, 1.15);

      const bossGeo = new THREE.BoxGeometry(0.18, 0.18, 0.22);
      const bossMat = new THREE.MeshBasicMaterial({ color: 0xffe680 });
      const boss = new THREE.Mesh(bossGeo, bossMat);
      boss.position.set(0, 0, dialFrontZ + 0.1);
      clockHolder.add(boss);

      parentGroup.add(clockHolder);
      disposables.push(tickGeo, tickMat, bossGeo, bossMat);
      pushGlow(0, dialY, hz + 0.25, '#ffd870', 2.4);
      break;
    }

    case 'orrery': {
      const gold = art('art_gold_metal');
      const cy = face('cyan_rune');
      box(-hx * 0.6, 0, -hz * 0.6, hx * 0.6, 0.45, hz * 0.6, gold, gold, gold);
      box(-0.18, 0.45, -0.18, 0.18, sy * 0.6, 0.18, gold, cy, gold, 0.6);
      const ringGeo = new THREE.TorusGeometry(Math.max(0.7, hx * 0.85), 0.06, 6, 18);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd24c });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, y + sy * 0.72, z);
      parentGroup.add(ring);
      disposables.push(ringGeo, ringMat);
      animatedParts.push({ mesh: ring, kind: 'orrery_ring', speed: 0.9 });
      break;
    }

    case 'heart_altar': {
      const obs = art('art_obsidian');
      const gold = art('art_gold_metal');
      const vc = face('void_crystal');
      // Ceremonial stepped obsidian & gold dais
      box(-hx * 1.15, 0, -hz * 1.15, hx * 1.15, 0.34, hz * 1.15, gold, obs, obs, 0.35);
      box(-hx * 0.96, 0.34, -hz * 0.9, hx * 0.96, 0.62, hz * 0.9, gold, vc, obs, 0.65);

      // 3 sculpted Heart Crystal pedestals arranged across the altar!
      const pedSpread = Math.max(0.68, hx * 0.64);
      const pedW = Math.min(0.32, hx * 0.24);
      const pedOffsets = [-pedSpread, 0, pedSpread];
      for (let p = 0; p < pedOffsets.length; p++) {
        const px = pedOffsets[p];
        const ph = p === 1 ? sy * 1.06 : sy * 0.9;
        // Obsidian plinth shaft
        box(px - pedW, 0.62, -pedW, px + pedW, ph - 0.18, pedW, gold, obs, obs, 0.4);
        // Gold socket collar + glowing crimson/violet crystal cradle
        box(px - pedW * 1.18, ph - 0.18, -pedW * 1.18, px + pedW * 1.18, ph, pedW * 1.18, gold, gold, obs, 0.85);
        box(px - pedW * 0.62, ph, -pedW * 0.62, px + pedW * 0.62, ph + 0.14, pedW * 0.62, vc, vc, vc, 1.0);
        pushGlow(px, ph + 0.3, 0, '#ff3d74', 1.45);
      }
      pushGlow(0, sy + 0.45, 0, '#ff2b63', 2.4);
      break;
    }

    case 'tombstone': {
      const sl = face('grave_slate');
      const rune = face('cyan_rune');
      // Weathered stepped plinth + chamfered slate monolith slab
      box(-hx * 1.12, 0, -hz * 0.88, hx * 1.12, 0.24, hz * 0.88, sl, sl, sl);
      box(-hx, 0.24, -hz * 0.68, hx, sy * 0.82, hz * 0.68, sl, sl, sl);
      box(-hx * 0.72, sy * 0.82, -hz * 0.68, hx * 0.72, sy, hz * 0.68, sl, sl, sl);
      // Etched glowing rune cross on the front face!
      const crossW = Math.max(0.08, hx * 0.18);
      const crossArm = Math.max(0.24, hx * 0.54);
      const frontZ0 = hz * 0.64;
      const frontZ1 = hz * 0.74;
      box(-crossW, sy * 0.32, frontZ0, crossW, sy * 0.82, frontZ1, rune, rune, rune, 0.96);
      box(-crossArm, sy * 0.56, frontZ0, crossArm, sy * 0.56 + crossW * 1.9, frontZ1, rune, rune, rune, 0.96);
      pushGlow(0, sy * 0.58, hz * 0.82, '#4ef7ff', 1.35);
      break;
    }

    case 'pipe': {
      const st = face('industrial_steel');
      box(-hx, 0, -hz, hx, sy, hz, st, st, st);
      box(-hx * 1.15, sy - 0.25, -hz * 1.15, hx * 1.15, sy, hz * 1.15, st, st, st);
      break;
    }

    case 'valve_stand': {
      const brass = art('art_gold_metal');
      const steel = face('industrial_steel');
      // Industrial pipe base + mounting bonnet
      box(-0.32, 0, -0.32, 0.32, 0.22, 0.32, steel, steel, steel);
      box(-0.18, 0.22, -0.18, 0.18, sy * 0.78, 0.18, steel, steel, steel);
      box(-0.26, sy * 0.64, -0.26, 0.26, sy * 0.84, 0.26, brass, brass, brass, 0.35);

      // Sculpted crimson spoked valve wheel mounted on front of stand!
      const wheelHolder = new THREE.Group();
      wheelHolder.position.set(x, y + sy * 0.74, z);
      wheelHolder.rotation.y = yaw;

      const rimR = Math.max(0.38, Math.min(0.65, hx * 0.85));
      const rimGeo = new THREE.TorusGeometry(rimR, 0.065, 6, 16);
      const spokeGeo1 = new THREE.BoxGeometry(rimR * 1.9, 0.08, 0.06);
      const spokeGeo2 = new THREE.BoxGeometry(0.08, rimR * 1.9, 0.06);
      const nutGeo = new THREE.BoxGeometry(0.18, 0.18, 0.14);
      const wheelMat = new THREE.MeshBasicMaterial({ color: 0xd92b3a });
      const nutMat = new THREE.MeshBasicMaterial({ color: 0xffbe24 });

      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(0, 0, 0.24);
      wheelGroup.add(
        new THREE.Mesh(rimGeo, wheelMat),
        new THREE.Mesh(spokeGeo1, wheelMat),
        new THREE.Mesh(spokeGeo2, wheelMat),
        new THREE.Mesh(nutGeo, nutMat),
      );
      wheelHolder.add(wheelGroup);
      parentGroup.add(wheelHolder);
      disposables.push(rimGeo, spokeGeo1, spokeGeo2, nutGeo, wheelMat, nutMat);
      break;
    }

    case 'telescope_stand': {
      const brass = art('art_gold_metal');
      const steel = face('industrial_steel');
      const cy = face('cyan_rune');
      // Brass observatory tripod pedestal + optical telescope tube
      box(-0.34, 0, -0.34, 0.34, 0.2, 0.34, steel, steel, steel);
      box(-0.16, 0.2, -0.16, 0.16, sy * 0.72, 0.16, steel, steel, steel);
      box(-hx * 0.78, sy * 0.72, -0.2, hx * 0.78, sy * 0.98, 0.2, brass, brass, brass, 0.4);
      box(hx * 0.72, sy * 0.7, -0.24, hx * 0.86, sy, 0.24, cy, cy, cy, 0.9);
      pushGlow(hx * 0.8, sy * 0.85, 0, '#75e8ff', 1.3);
      break;
    }

    case 'crate_stack': {
      const w = face('wood_plank');
      box(-hx, 0, -hz, hx, sy * 0.55, hz, w, w, w);
      box(-hx * 0.68, sy * 0.55, -hz * 0.68, hx * 0.68, sy, hz * 0.68, w, w, w);
      break;
    }

    case 'blackboard': {
      const frame = face('wood_plank');
      const slate = art('art_obsidian');
      box(-hx, 0, -hz * 0.5, hx, sy, hz * 0.5, frame, frame, frame);
      box(-hx * 0.88, sy * 0.14, hz * 0.45, hx * 0.88, sy * 0.88, hz * 0.56, slate, slate, slate, 0.3);
      break;
    }

    case 'bed': {
      const wood = face('wood_plank');
      const quilt = face('roof_shingle');
      const pillow = art('art_stucco');
      box(-hx, 0, -hz, hx, sy * 0.48, hz, wood, wood, wood);
      box(-hx * 0.92, sy * 0.48, -hz * 0.92, hx * 0.92, sy * 0.78, hz * 0.92, quilt, quilt, wood);
      box(-hx * 0.85, sy * 0.78, -hz * 0.85, hx * 0.85, sy, -hz * 0.35, pillow, pillow, pillow);
      break;
    }

    case 'waterfall_column': {
      const wt = face('water_trim');
      box(-hx, 0, -hz, hx, sy, hz, wt, wt, wt);
      break;
    }
  }
}

function appendDoorFrames(
  acc: MeshAccumulator,
  doors: readonly DoorLink[],
  atlas: TrixelAtlasBundle,
  glows: LanternGlowPoint[],
): void {
  const stone = atlas.getArtUV('art_arch_stone');
  const gold = atlas.getArtUV('art_gold_metal');
  const dark = atlas.getArtUV('art_obsidian');
  const cy = atlas.getFaceUV('cyan_rune', 'side');

  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (d.isInvisible) continue;
    const yaw =
      d.face === 'Front'
        ? 0
        : d.face === 'Right'
          ? Math.PI * 0.5
          : d.face === 'Back'
            ? Math.PI
            : -Math.PI * 0.5;
    const trim = d.isWarpGate || d.isStargate ? cy : d.locked || d.requiredCubes ? gold : stone;
    const em = d.isWarpGate || d.isStargate ? 0.9 : 0.18;
    // Recessed doorway jambs & lintel pushed cleanly behind threshold so player is never occluded at spawn!
    acc.pushBox(d.x - 0.62, d.y, d.z - 0.56, d.x - 0.42, d.y + 1.95, d.z - 0.22, trim, trim, trim, em, yaw, d.x, d.z);
    acc.pushBox(d.x + 0.42, d.y, d.z - 0.56, d.x + 0.62, d.y + 1.95, d.z - 0.22, trim, trim, trim, em, yaw, d.x, d.z);
    acc.pushBox(d.x - 0.68, d.y + 1.85, d.z - 0.60, d.x + 0.68, d.y + 2.15, d.z - 0.18, trim, trim, trim, em, yaw, d.x, d.z);
    // Dark recessed threshold interior
    acc.pushBox(d.x - 0.42, d.y + 0.02, d.z - 0.54, d.x + 0.42, d.y + 1.85, d.z - 0.36, dark, dark, dark, em * 0.5, yaw, d.x, d.z);

    if (d.isWarpGate || d.isStargate) {
      glows.push({ x: d.x, y: d.y + 1.0, z: d.z, color: '#38f2ff', radius: 1.9 });
    }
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

function buildBackgroundPlanes(
  planes: readonly BackgroundPlaneDef[],
  atlas: TrixelAtlasBundle,
  waterfallMat: THREE.ShaderMaterial,
  root: THREE.Group,
  waterfallMeshes: THREE.Mesh[],
  glows: LanternGlowPoint[],
  disposables: Array<{ dispose(): void }>,
): void {
  let foliageMat: THREE.MeshBasicMaterial | null = null;

  for (let i = 0; i < planes.length; i++) {
    const bp = planes[i];
    if (bp.kind === 'waterfall') {
      const geo = new THREE.PlaneGeometry(bp.w, bp.h);
      const mesh = new THREE.Mesh(geo, waterfallMat);
      mesh.position.set(bp.x, bp.y, bp.z);
      mesh.rotation.y = faceToYaw(bp.face);
      mesh.renderOrder = 6;
      root.add(mesh);
      waterfallMeshes.push(mesh);
      disposables.push(geo);
      continue;
    }

    if (bp.kind === 'foliage' || bp.kind === 'flower') {
      if (!foliageMat) {
        foliageMat = new THREE.MeshBasicMaterial({
          map: atlas.foliageTexture,
          alphaTest: 0.5,
          side: THREE.DoubleSide,
        });
        disposables.push(foliageMat);
      }
      const geo = new THREE.PlaneGeometry(bp.w, bp.h);
      // Select one of the 4 foliage tufts deterministically by plane index
      const tuft = i % 4;
      const uvAttr = geo.attributes.uv;
      const u0 = tuft * 0.25;
      const u1 = u0 + 0.25;
      uvAttr.setXY(0, u0, 1);
      uvAttr.setXY(1, u1, 1);
      uvAttr.setXY(2, u0, 0);
      uvAttr.setXY(3, u1, 0);
      uvAttr.needsUpdate = true;
      const mesh = new THREE.Mesh(geo, foliageMat);
      mesh.position.set(bp.x, bp.y, bp.z);
      mesh.rotation.y = faceToYaw(bp.face);
      root.add(mesh);
      disposables.push(geo);
      continue;
    }

    if (bp.kind === 'lantern_glow' || bp.kind === 'window_glow') {
      glows.push({
        x: bp.x,
        y: bp.y,
        z: bp.z,
        color: bp.color || '#ffcf5c',
        radius: Math.max(bp.w, bp.h) * 1.15,
      });
      continue;
    }

    // Runes, QR tablets, vine decals, blackboard glyphs, lightning platforms
    const geo = new THREE.PlaneGeometry(bp.w, bp.h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(bp.color || '#ffbe24'),
      transparent: true,
      opacity: bp.emissive ? 0.88 : 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(bp.x, bp.y, bp.z);
    mesh.rotation.y = faceToYaw(bp.face);
    root.add(mesh);
    disposables.push(geo, mat);
  }
}

export function buildLevelVisuals(
  level: LevelDef,
  getTrileDef: (id: number) => TrileDef,
  atlas: TrixelAtlasBundle,
  trixelMaterial: THREE.ShaderMaterial,
  waterfallMaterial: THREE.ShaderMaterial,
  pivotAngles?: Readonly<Record<string, number>>,
  entities?: readonly RuntimeEntity[],
): BuiltLevelVisuals {
  const root = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const animatedParts: AnimatedArtPart[] = [];
  const lanternGlows: LanternGlowPoint[] = [];
  const waterfallMeshes: THREE.Mesh[] = [];

  // 1. Single merged BufferGeometry for ALL room triles (respecting shattered DestructibleWalls)
  const trileGeo = buildTrileRoomGeometry(level.triles, getTrileDef, atlas, entities);
  const trileMesh = new THREE.Mesh(trileGeo, trixelMaterial);
  trileMesh.frustumCulled = false;
  root.add(trileMesh);
  disposables.push(trileGeo);

  // 2. Single merged BufferGeometry for static ArtObjects + Door Frames, plus smooth Pivot groups
  const artAcc = new MeshAccumulator();
  for (let i = 0; i < level.artObjects.length; i++) {
    const obj = level.artObjects[i];
    if (obj.pivotGroupId) {
      const pivotGroup = new THREE.Group();
      pivotGroup.position.set(obj.x, obj.y, obj.z);
      const baseYaw = obj.yaw ?? 0;
      const steps = pivotAngles?.[obj.pivotGroupId] ?? 0;
      pivotGroup.rotation.y = baseYaw + steps * (Math.PI * 0.5);

      const localAcc = new MeshAccumulator();
      const localObj: ArtObjectDef = { ...obj, x: 0, y: 0, z: 0, yaw: 0 };
      appendArtObject(
        localAcc,
        localObj,
        atlas,
        lanternGlows,
        animatedParts,
        pivotGroup,
        disposables,
        obj.x,
        obj.y,
        obj.z,
      );
      if (!localAcc.isEmpty) {
        const localGeo = localAcc.toBufferGeometry();
        const localMesh = new THREE.Mesh(localGeo, trixelMaterial);
        localMesh.frustumCulled = false;
        pivotGroup.add(localMesh);
        disposables.push(localGeo);
      }
      root.add(pivotGroup);
      animatedParts.push({
        mesh: pivotGroup,
        kind: 'pivot_art',
        speed: 0,
        pivotGroupId: obj.pivotGroupId,
        baseYaw,
      });
    } else {
      appendArtObject(artAcc, obj, atlas, lanternGlows, animatedParts, root, disposables);
    }
  }
  appendDoorFrames(artAcc, level.doors, atlas, lanternGlows);

  let artMesh: THREE.Mesh | null = null;
  if (!artAcc.isEmpty) {
    const artGeo = artAcc.toBufferGeometry();
    artMesh = new THREE.Mesh(artGeo, trixelMaterial);
    artMesh.frustumCulled = false;
    root.add(artMesh);
    disposables.push(artGeo);
  }

  // 3. Background planes (waterfalls, foliage tufts, runes, lantern glow points)
  buildBackgroundPlanes(
    level.bgPlanes,
    atlas,
    waterfallMaterial,
    root,
    waterfallMeshes,
    lanternGlows,
    disposables,
  );

  return {
    root,
    trileMesh,
    artMesh,
    animatedParts,
    lanternGlows,
    waterfallMeshes,
    disposables,
  };
}
