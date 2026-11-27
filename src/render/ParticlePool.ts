// ============================================================================
// krunked FEZ — Pre-Allocated Instanced Pixel Particle Pool (Zero Per-Frame GC)
// Dust puffs, golden cube sparkles, anti-cube cyan motes, water splashes,
// waterfall mist, Dusk/Night fireflies, rain streaks, and bomb bursts.
// ============================================================================

import * as THREE from 'three';
import type { LevelDef, SimState, Vec3 } from '../contracts/index.ts';

export type ParticleKind =
  | 'dust'
  | 'sparkle'
  | 'anticube'
  | 'splash'
  | 'mist'
  | 'firefly'
  | 'rain'
  | 'explosion';

interface ParticleSlot {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  baseScaleX: number;
  baseScaleY: number;
  baseScaleZ: number;
  phase: number;
}

const MAX_PARTICLES = 384;

export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly slots: ParticleSlot[];
  private readonly dummyMatrix = new THREE.Matrix4();
  private readonly dummyPos = new THREE.Vector3();
  private readonly dummyQuat = new THREE.Quaternion();
  private readonly dummyScale = new THREE.Vector3();
  private readonly tempColor = new THREE.Color();
  private cursor = 0;
  private rngState = 0x51a7b3c9;
  private ambientAccum = 0;
  private rainAccum = 0;

  constructor() {
    this.geometry = new THREE.BoxGeometry(1, 1, 1);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;

    this.slots = new Array<ParticleSlot>(MAX_PARTICLES);
    this.dummyScale.set(0, 0, 0);
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots[i] = {
        active: false,
        kind: 'dust',
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        age: 0,
        life: 1,
        baseScaleX: 0.1,
        baseScaleY: 0.1,
        baseScaleZ: 0.1,
        phase: 0,
      };
      this.mesh.setMatrixAt(i, this.dummyMatrix);
      this.mesh.setColorAt(i, this.tempColor.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private nextRand(): number {
    let t = (this.rngState = (this.rngState + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private allocateIndex(): number {
    for (let n = 0; n < MAX_PARTICLES; n++) {
      const idx = (this.cursor + n) % MAX_PARTICLES;
      if (!this.slots[idx].active) {
        this.cursor = (idx + 1) % MAX_PARTICLES;
        return idx;
      }
    }
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    return idx;
  }

  spawnBurst(kind: ParticleKind, pos: Vec3, count: number, spread = 1.0): void {
    for (let i = 0; i < count; i++) {
      const idx = this.allocateIndex();
      const s = this.slots[idx];
      s.active = true;
      s.kind = kind;
      s.age = 0;
      s.phase = this.nextRand() * Math.PI * 2;

      const rx = (this.nextRand() - 0.5) * 2;
      const ry = this.nextRand();
      const rz = (this.nextRand() - 0.5) * 2;

      s.x = pos.x + rx * 0.28 * spread;
      s.y = pos.y + ry * 0.22 * spread;
      s.z = pos.z + rz * 0.28 * spread;

      switch (kind) {
        case 'dust':
          s.vx = rx * 1.4 * spread;
          s.vy = (0.4 + ry * 1.1) * spread;
          s.vz = rz * 1.4 * spread;
          s.gravity = -1.8;
          s.life = 0.35 + this.nextRand() * 0.25;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.09 + this.nextRand() * 0.06;
          this.tempColor.setHex(this.nextRand() > 0.5 ? 0xf2dfc2 : 0xd4ba96);
          break;

        case 'sparkle':
          s.vx = rx * 2.2 * spread;
          s.vy = (1.2 + ry * 2.4) * spread;
          s.vz = rz * 2.2 * spread;
          s.gravity = -1.2;
          s.life = 0.65 + this.nextRand() * 0.55;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.11 + this.nextRand() * 0.08;
          this.tempColor.setHex(this.nextRand() > 0.35 ? 0xffdf4f : 0xfff8c4);
          break;

        case 'anticube':
          s.vx = rx * 2.4 * spread;
          s.vy = (1.0 + ry * 2.6) * spread;
          s.vz = rz * 2.4 * spread;
          s.gravity = -0.6;
          s.life = 0.75 + this.nextRand() * 0.6;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.12 + this.nextRand() * 0.07;
          this.tempColor.setHex(this.nextRand() > 0.4 ? 0x3cf2ff : 0x6b7cff);
          break;

        case 'splash':
          s.vx = rx * 2.1 * spread;
          s.vy = (1.8 + ry * 2.3) * spread;
          s.vz = rz * 2.1 * spread;
          s.gravity = -7.5;
          s.life = 0.45 + this.nextRand() * 0.3;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.1 + this.nextRand() * 0.06;
          this.tempColor.setHex(this.nextRand() > 0.45 ? 0xe0fbff : 0x57d4f5);
          break;

        case 'mist':
          s.vx = rx * 0.6 * spread;
          s.vy = 0.55 + ry * 0.85;
          s.vz = rz * 0.6 * spread;
          s.gravity = 0.15;
          s.life = 0.8 + this.nextRand() * 0.6;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.14 + this.nextRand() * 0.09;
          this.tempColor.setHex(this.nextRand() > 0.5 ? 0xd9faff : 0x9cecff);
          break;

        case 'firefly':
          s.vx = rx * 0.45;
          s.vy = (ry - 0.35) * 0.4;
          s.vz = rz * 0.45;
          s.gravity = 0;
          s.life = 2.4 + this.nextRand() * 2.2;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.09 + this.nextRand() * 0.05;
          this.tempColor.setHex(this.nextRand() > 0.3 ? 0xffe46b : 0xb5ff6b);
          break;

        case 'rain':
          s.vx = -0.7;
          s.vy = -17.5 - this.nextRand() * 4.5;
          s.vz = 0;
          s.gravity = 0;
          s.life = 0.9 + this.nextRand() * 0.5;
          s.baseScaleX = 0.035;
          s.baseScaleY = 0.62;
          s.baseScaleZ = 0.035;
          this.tempColor.setHex(0xa8d8ff);
          break;

        case 'explosion':
          s.vx = rx * 4.5 * spread;
          s.vy = (1.2 + ry * 4.2) * spread;
          s.vz = rz * 4.5 * spread;
          s.gravity = -6.0;
          s.life = 0.5 + this.nextRand() * 0.4;
          s.baseScaleX = s.baseScaleY = s.baseScaleZ = 0.16 + this.nextRand() * 0.1;
          this.tempColor.setHex(this.nextRand() > 0.4 ? 0xff7024 : 0xffe259);
          break;
      }

      this.mesh.setColorAt(idx, this.tempColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawnAmbient(level: LevelDef, state: SimState, dtSec: number): void {
    // 1) Waterfall mist droplets at the base of waterfall planes
    this.ambientAccum += dtSec;
    if (this.ambientAccum >= 0.12) {
      this.ambientAccum -= 0.12;
      for (let i = 0; i < level.bgPlanes.length; i++) {
        const bp = level.bgPlanes[i];
        if (bp.kind === 'waterfall') {
          this.spawnBurst(
            'mist',
            {
              x: bp.x + (this.nextRand() - 0.5) * bp.w,
              y: bp.y - bp.h * 0.45,
              z: bp.z + (this.nextRand() - 0.5) * 0.4,
            },
            2,
            0.8,
          );
        }
      }

      // 2) Fireflies at Dusk and Night around camera center
      const phase = state.timeOfDay.phase;
      if (phase === 'Dusk' || phase === 'Night') {
        const c = state.camera.center;
        this.spawnBurst(
          'firefly',
          {
            x: c.x + (this.nextRand() - 0.5) * 20,
            y: c.y + (this.nextRand() - 0.5) * 11,
            z: c.z + (this.nextRand() - 0.5) * 20,
          },
          phase === 'Night' ? 2 : 1,
          0.4,
        );
      }
    }

    // 3) Crisp pixel rain streaks when level has rain
    if (level.hasRain) {
      this.rainAccum += dtSec;
      while (this.rainAccum >= 0.025) {
        this.rainAccum -= 0.025;
        const c = state.camera.center;
        this.spawnBurst(
          'rain',
          {
            x: c.x + (this.nextRand() - 0.5) * 26,
            y: c.y + 11 + this.nextRand() * 4,
            z: c.z + (this.nextRand() - 0.5) * 26,
          },
          2,
          0.2,
        );
      }
    }
  }

  update(dtSec: number): void {
    const dt = Math.min(0.05, Math.max(0, dtSec));
    let dirty = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.dummyPos.set(0, -999, 0);
        this.dummyScale.set(0, 0, 0);
        this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
        this.mesh.setMatrixAt(i, this.dummyMatrix);
        continue;
      }

      s.vy += s.gravity * dt;
      if (s.kind === 'firefly') {
        s.x += (s.vx + Math.sin(s.age * 2.4 + s.phase) * 0.45) * dt;
        s.y += (s.vy + Math.cos(s.age * 1.9 + s.phase) * 0.35) * dt;
        s.z += (s.vz + Math.cos(s.age * 2.1 + s.phase) * 0.45) * dt;
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }

      const t = s.age / s.life;
      let scaleMod = 1.0 - t * t;
      if (s.kind === 'firefly') {
        const pulse = 0.55 + 0.45 * Math.sin(s.age * 7.0 + s.phase);
        scaleMod = Math.sin(t * Math.PI) * pulse;
      } else if (s.kind === 'rain') {
        scaleMod = 1.0;
      }

      this.dummyPos.set(s.x, s.y, s.z);
      this.dummyScale.set(
        s.baseScaleX * scaleMod,
        s.baseScaleY * scaleMod,
        s.baseScaleZ * scaleMod,
      );
      this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
      this.mesh.setMatrixAt(i, this.dummyMatrix);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    this.dummyPos.set(0, -999, 0);
    this.dummyScale.set(0, 0, 0);
    this.dummyMatrix.compose(this.dummyPos, this.dummyQuat, this.dummyScale);
    for (let i = 0; i < MAX_PARTICLES; i++) {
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
