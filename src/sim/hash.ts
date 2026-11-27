// ============================================================================
// krunked FEZ — Deterministic 32-bit FNV-1a SimState Hasher
// Pure TypeScript, zero host APIs.
// ============================================================================

import type { SimState, Vec2, Vec3 } from '../contracts/index.ts';

const FNV1A_OFFSET = 0x811c9dc5;
const FNV1A_PRIME = 0x01000193;

function fnvByte(h: number, b: number): number {
  return Math.imul(h ^ (b & 0xff), FNV1A_PRIME) >>> 0;
}

export function fnvUint32(h: number, value: number): number {
  const v = value >>> 0;
  let out = fnvByte(h, v & 0xff);
  out = fnvByte(out, (v >>> 8) & 0xff);
  out = fnvByte(out, (v >>> 16) & 0xff);
  out = fnvByte(out, (v >>> 24) & 0xff);
  return out;
}

export function fnvInt(h: number, value: number): number {
  return fnvUint32(h, (value | 0) >>> 0);
}

export function fnvFloat(h: number, value: number, scale = 10000): number {
  if (!Number.isFinite(value)) {
    return fnvUint32(h, 0x7fffffff);
  }
  const quantized = Math.round(value * scale);
  const normalized = quantized === 0 ? 0 : quantized;
  return fnvInt(h, normalized);
}

export function fnvBool(h: number, value: boolean): number {
  return fnvByte(h, value ? 1 : 0);
}

export function fnvString(h: number, value: string | null | undefined): number {
  if (value == null) {
    return fnvByte(h, 0xff);
  }
  let out = fnvUint32(h, value.length);
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    out = fnvByte(out, code & 0xff);
    if (code > 0xff) {
      out = fnvByte(out, (code >>> 8) & 0xff);
    }
  }
  return out;
}

function fnvVec3(h: number, v: Readonly<Vec3>): number {
  let out = fnvFloat(h, v.x);
  out = fnvFloat(out, v.y);
  out = fnvFloat(out, v.z);
  return out;
}

function fnvVec2(h: number, v: Readonly<Vec2>): number {
  let out = fnvFloat(h, v.x);
  out = fnvFloat(out, v.y);
  return out;
}

function fnvStringArray(h: number, arr: readonly string[]): number {
  let out = fnvUint32(h, arr.length);
  for (let i = 0; i < arr.length; i++) {
    out = fnvString(out, arr[i]);
  }
  return out;
}

export function hashSimState(state: SimState): number {
  let h = FNV1A_OFFSET;

  // Core simulation metadata
  h = fnvUint32(h, state.tick);
  h = fnvUint32(h, state.rngState);
  h = fnvString(h, state.screen);
  h = fnvString(h, state.roomId);
  h = fnvString(h, state.viewpoint);
  h = fnvString(h, state.targetViewpoint);

  // View rotation state
  const vr = state.viewRotation;
  h = fnvBool(h, vr.active);
  h = fnvString(h, vr.fromViewpoint);
  h = fnvString(h, vr.toViewpoint);
  h = fnvFloat(h, vr.currentYaw);
  h = fnvFloat(h, vr.progress);
  h = fnvInt(h, vr.direction);
  h = fnvUint32(h, vr.queue.length);
  for (let i = 0; i < vr.queue.length; i++) {
    h = fnvInt(h, vr.queue[i]!);
  }

  // First-person state
  h = fnvBool(h, state.firstPerson.active);
  h = fnvFloat(h, state.firstPerson.yaw);
  h = fnvFloat(h, state.firstPerson.pitch);

  // Player state
  const p = state.player;
  h = fnvVec3(h, p.pos);
  h = fnvVec3(h, p.vel);
  h = fnvInt(h, p.facing);
  h = fnvString(h, p.action);
  h = fnvFloat(h, p.actionTimer);
  h = fnvBool(h, p.grounded);
  h = fnvString(h, p.groundSurface);
  h = fnvBool(h, p.inBackground);
  h = fnvBool(h, p.onWater);
  h = fnvFloat(h, p.submergedRatio);
  h = fnvFloat(h, p.coyoteTimer);
  h = fnvFloat(h, p.jumpBufferTimer);
  h = fnvFloat(h, p.jumpHoldTimer);
  h = fnvFloat(h, p.runTimer);
  h = fnvFloat(h, p.fallStartY);
  h = fnvVec3(h, p.lastSafePos);
  h = fnvString(h, p.lastSafeViewpoint);
  h = fnvString(h, p.carryingEntityId);
  h = fnvBool(h, p.carryingHeavy);
  h = fnvFloat(h, p.hurtTimer);
  h = fnvFloat(h, p.invulnerableTimer);
  h = fnvBool(h, p.jetpackUnlocked);
  h = fnvBool(h, p.jetpackActive);
  h = fnvBool(h, p.fezAwakened);
  h = fnvInt(h, p.teeterDir);

  // Camera state
  h = fnvVec3(h, state.camera.center);
  h = fnvFloat(h, state.camera.viewableWidth);
  h = fnvFloat(h, state.camera.zoom);
  h = fnvVec2(h, state.camera.panOffset);

  // Time of day
  h = fnvFloat(h, state.timeOfDay.hours);
  h = fnvFloat(h, state.timeOfDay.dayFraction);
  h = fnvString(h, state.timeOfDay.phase);
  h = fnvFloat(h, state.timeOfDay.timeFactor);
  h = fnvBool(h, state.timeOfDay.frozen);

  // Entities
  h = fnvUint32(h, state.entities.length);
  for (let i = 0; i < state.entities.length; i++) {
    const e = state.entities[i]!;
    h = fnvString(h, e.id);
    h = fnvString(h, e.type);
    h = fnvVec3(h, e.pos);
    h = fnvVec3(h, e.vel);
    h = fnvString(h, e.face);
    h = fnvBool(h, e.active);
    h = fnvBool(h, e.collected);
    h = fnvBool(h, e.opened);
    h = fnvBool(h, e.carried);
    h = fnvBool(h, e.grounded);
    h = fnvFloat(h, e.timer);
    h = fnvFloat(h, e.stateValue);
  }

  // Puzzle state
  const pz = state.puzzleState;
  h = fnvStringArray(h, pz.solvedPuzzles);
  h = fnvStringArray(h, pz.unlockedDoors);
  h = fnvInt(h, pz.bellHits.Front);
  h = fnvInt(h, pz.bellHits.Right);
  h = fnvInt(h, pz.bellHits.Back);
  h = fnvInt(h, pz.bellHits.Left);
  h = fnvStringArray(h, pz.codeBuffer);
  h = fnvFloat(h, pz.sewerWaterOffset);
  const pivotKeys = Object.keys(pz.pivotAngles).sort();
  h = fnvUint32(h, pivotKeys.length);
  for (let i = 0; i < pivotKeys.length; i++) {
    const k = pivotKeys[i]!;
    h = fnvString(h, k);
    h = fnvInt(h, pz.pivotAngles[k] ?? 0);
  }
  const tombKeys = Object.keys(pz.tombstoneFaces).sort();
  h = fnvUint32(h, tombKeys.length);
  for (let i = 0; i < tombKeys.length; i++) {
    const k = tombKeys[i]!;
    h = fnvString(h, k);
    h = fnvString(h, pz.tombstoneFaces[k]);
  }
  h = fnvInt(h, pz.cryptProgress);
  h = fnvBool(h, pz.clockHandsSolved.second);
  h = fnvBool(h, pz.clockHandsSolved.minute);
  h = fnvBool(h, pz.clockHandsSolved.hour);
  h = fnvBool(h, pz.clockHandsSolved.day);
  h = fnvInt(h, pz.telescopeProgress);
  h = fnvInt(h, pz.heartAltarLit);
  h = fnvStringArray(h, pz.gameWideCodesSolved);

  // Inventory
  const inv = state.inventory;
  h = fnvInt(h, inv.goldenCubes);
  h = fnvInt(h, inv.cubeBits);
  h = fnvInt(h, inv.antiCubes);
  h = fnvInt(h, inv.keys);
  h = fnvInt(h, inv.heartCubes);
  h = fnvStringArray(h, inv.artifacts);
  h = fnvStringArray(h, inv.owls);
  h = fnvStringArray(h, inv.collectedIds);
  h = fnvStringArray(h, inv.visitedRooms);
  h = fnvStringArray(h, inv.completedRooms);
  h = fnvBool(h, inv.ngPlusUnlocked);

  // Dot companion & HUD
  h = fnvVec3(h, state.dot.pos);
  h = fnvFloat(h, state.dot.orbitAngle);
  h = fnvBool(h, state.dot.speaking);
  h = fnvFloat(h, state.hud.visibilityTimer);
  h = fnvFloat(h, state.hud.alpha);

  return h >>> 0;
}

export function formatHashHex(hash: number): string {
  return (hash >>> 0).toString(16).padStart(8, '0');
}
