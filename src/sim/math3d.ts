// ============================================================================
// krunked FEZ — Pure 2.5D/3D Math & Orthographic Viewpoint Projection
// Conventions:
//   Front: lat = +x, depth = +z (yaw = 0)
//   Right: lat = -z, depth = +x (yaw = PI/2)
//   Back:  lat = -x, depth = -z (yaw = PI)
//   Left:  lat = +z, depth = -x (yaw = 3*PI/2)
// ============================================================================

import { VIEWPOINT_ORDER, type OrthoViewpoint, type Vec3 } from '../contracts/index.ts';

export const TWO_PI = Math.PI * 2;
export const HALF_PI = Math.PI * 0.5;
export const DEG_TO_RAD = Math.PI / 180;

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function cloneVec3(v: Readonly<Vec3>): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function copyVec3(dst: Vec3, src: Readonly<Vec3>): Vec3 {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  return dst;
}

export function addVec3(a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Readonly<Vec3>, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Readonly<Vec3>, b: Readonly<Vec3>, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

export function distSqVec3(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export function distVec3(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  return Math.sqrt(distSqVec3(a, b));
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function easeInOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) * 0.5;
}

export function wrapAngle(rad: number): number {
  const r = rad % TWO_PI;
  return r < 0 ? r + TWO_PI : r;
}

export function viewpointIndex(vp: OrthoViewpoint): number {
  switch (vp) {
    case 'Front':
      return 0;
    case 'Right':
      return 1;
    case 'Back':
      return 2;
    case 'Left':
      return 3;
  }
}

export function rotateViewpoint(vp: OrthoViewpoint, dir: -1 | 1): OrthoViewpoint {
  const idx = (viewpointIndex(vp) + dir + 4) % 4;
  return VIEWPOINT_ORDER[idx]!;
}

export function oppositeViewpoint(vp: OrthoViewpoint): OrthoViewpoint {
  const idx = (viewpointIndex(vp) + 2) % 4;
  return VIEWPOINT_ORDER[idx]!;
}

export function viewpointToYaw(vp: OrthoViewpoint): number {
  return viewpointIndex(vp) * HALF_PI;
}

const RIGHT_AXES: Readonly<Record<OrthoViewpoint, Readonly<Vec3>>> = {
  Front: { x: 1, y: 0, z: 0 },
  Right: { x: 0, y: 0, z: -1 },
  Back: { x: -1, y: 0, z: 0 },
  Left: { x: 0, y: 0, z: 1 },
};

const DEPTH_AXES: Readonly<Record<OrthoViewpoint, Readonly<Vec3>>> = {
  Front: { x: 0, y: 0, z: 1 },
  Right: { x: 1, y: 0, z: 0 },
  Back: { x: 0, y: 0, z: -1 },
  Left: { x: -1, y: 0, z: 0 },
};

export function viewpointRightAxis(vp: OrthoViewpoint): Readonly<Vec3> {
  return RIGHT_AXES[vp];
}

export function viewpointDepthAxis(vp: OrthoViewpoint): Readonly<Vec3> {
  return DEPTH_AXES[vp];
}

export function getLateral(v: Readonly<Vec3>, vp: OrthoViewpoint): number {
  switch (vp) {
    case 'Front':
      return v.x;
    case 'Right':
      return -v.z;
    case 'Back':
      return -v.x;
    case 'Left':
      return v.z;
  }
}

export function getDepth(v: Readonly<Vec3>, vp: OrthoViewpoint): number {
  switch (vp) {
    case 'Front':
      return v.z;
    case 'Right':
      return v.x;
    case 'Back':
      return -v.z;
    case 'Left':
      return -v.x;
  }
}

export function setLateral(v: Vec3, vp: OrthoViewpoint, lateral: number): void {
  switch (vp) {
    case 'Front':
      v.x = lateral;
      break;
    case 'Right':
      v.z = -lateral;
      break;
    case 'Back':
      v.x = -lateral;
      break;
    case 'Left':
      v.z = lateral;
      break;
  }
}

export function setDepth(v: Vec3, vp: OrthoViewpoint, depth: number): void {
  switch (vp) {
    case 'Front':
      v.z = depth;
      break;
    case 'Right':
      v.x = depth;
      break;
    case 'Back':
      v.z = -depth;
      break;
    case 'Left':
      v.x = -depth;
      break;
  }
}

export function addLateral(v: Vec3, vp: OrthoViewpoint, delta: number): void {
  setLateral(v, vp, getLateral(v, vp) + delta);
}

export function addDepth(v: Vec3, vp: OrthoViewpoint, delta: number): void {
  setDepth(v, vp, getDepth(v, vp) + delta);
}

export function fromOrthoCoords(
  lateral: number,
  y: number,
  depth: number,
  vp: OrthoViewpoint,
): Vec3 {
  switch (vp) {
    case 'Front':
      return { x: lateral, y, z: depth };
    case 'Right':
      return { x: depth, y, z: -lateral };
    case 'Back':
      return { x: -lateral, y, z: -depth };
    case 'Left':
      return { x: -depth, y, z: lateral };
  }
}

export function lateralToCell(lateral: number): number {
  const c = Math.round(lateral);
  return c === 0 ? 0 : c;
}

export function depthToCell(depth: number): number {
  const c = Math.round(depth);
  return c === 0 ? 0 : c;
}

export function worldYToCell(y: number): number {
  return Math.floor(y);
}
