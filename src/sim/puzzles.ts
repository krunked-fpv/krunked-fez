// ============================================================================
// krunked FEZ — Puzzle Systems
// Pure deterministic puzzle evaluators & runtime handlers:
// - 4-Face Bell Tower resonance (1-3-6-10)
// - Tetromino Obelisks & Global Codes (Achievement, Jetpack, Map)
// - WeightSwitch crate pressure puzzles
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type CodeInput,
  type LevelDef,
  type OrthoViewpoint,
  type RuntimeEntity,
  type SimState,
  type Vec3,
} from '../contracts/index.ts';
import { collectItem, markHudCollect, type CollectibleKind } from './progression.ts';

const MAX_CODE_BUFFER_LEN = 16;

export const ALT_BELL_OBELISK_CODE: readonly CodeInput[] = [
  'SpinRight',
  'SpinLeft',
  'SpinRight',
  'SpinLeft',
];

/**
 * Verifies the iconic FEZ Bell Tower 4-face hit tally:
 * Front = 1, Right = 3, Back = 6, Left = 10.
 */
export function checkBellPuzzle(
  bellHits: Readonly<Record<OrthoViewpoint, number>>,
): boolean {
  const target = FEZ_CONSTANTS.BELL_TOWER_HITS;
  return (
    bellHits.Front === target.Front &&
    bellHits.Right === target.Right &&
    bellHits.Back === target.Back &&
    bellHits.Left === target.Left
  );
}

/**
 * Pure suffix matcher for Tetromino / secret input sequences.
 */
export function checkCodeBuffer(
  buffer: readonly CodeInput[],
  target: readonly CodeInput[],
): boolean {
  if (target.length === 0 || buffer.length < target.length) {
    return false;
  }
  const offset = buffer.length - target.length;
  for (let i = 0; i < target.length; i += 1) {
    if (buffer[offset + i] !== target[i]) {
      return false;
    }
  }
  return true;
}

export function spawnRewardEntity(
  state: SimState,
  rewardId: string,
  rewardKind: CollectibleKind,
  pos: Vec3,
  extra?: { puzzleId?: string; artifactId?: RuntimeEntity['artifactId'] },
): RuntimeEntity | null {
  if (state.inventory.collectedIds.includes(rewardId)) {
    return null;
  }
  const existing = state.entities.find((e) => e.id === rewardId);
  if (existing) {
    existing.active = true;
    return existing;
  }

  const spawned: RuntimeEntity = {
    id: rewardId,
    type: rewardKind,
    pos: { x: pos.x, y: pos.y, z: pos.z },
    prevPos: { x: pos.x, y: pos.y, z: pos.z },
    vel: { x: 0, y: 0, z: 0 },
    homePos: { x: pos.x, y: pos.y, z: pos.z },
    face: state.viewpoint,
    active: true,
    collected: false,
    opened: false,
    carried: false,
    grounded: true,
    timer: 0,
    stateValue: 0,
    puzzleId: extra?.puzzleId,
    artifactId: extra?.artifactId,
    phaseOffset: 0,
  };
  state.entities.push(spawned);
  return spawned;
}

export function setDotMessage(state: SimState, message: string, duration = 4.0): void {
  state.dot.speaking = true;
  state.dot.message = message;
  state.dot.messageTimer = duration;
  state.events.push({
    type: 'dot_speak',
    speaker: 'DOT',
    text: message,
  });
}

export function registerBellHit(
  state: SimState,
  bellEntity: RuntimeEntity,
  viewpoint: OrthoViewpoint,
): { solved: boolean; hitsOnFace: number; reset: boolean } {
  const puzzleId = bellEntity.puzzleId ?? 'bell_tower_1_3_6_10';
  const alreadySolved = state.puzzleState.solvedPuzzles.includes(puzzleId);

  const nextHits = state.puzzleState.bellHits[viewpoint] + 1;
  state.puzzleState.bellHits[viewpoint] = nextHits;

  bellEntity.timer = 0.6;
  bellEntity.stateValue = nextHits;

  state.events.push({
    type: 'bell_hit',
    face: viewpoint,
    hitsOnFace: nextHits,
    pos: { x: bellEntity.pos.x, y: bellEntity.pos.y, z: bellEntity.pos.z },
  });

  if (alreadySolved) {
    return { solved: true, hitsOnFace: nextHits, reset: false };
  }

  const faceTarget = FEZ_CONSTANTS.BELL_TOWER_HITS[viewpoint];
  if (nextHits > faceTarget) {
    // Prevent softlocks: exceeding a face's engraved tally resets resonance.
    state.puzzleState.bellHits = { Front: 0, Right: 0, Back: 0, Left: 0 };
    setDotMessage(
      state,
      'The resonance shattered! Match each face tally: 1, 3, 6, 10.',
      3.5,
    );
    return { solved: false, hitsOnFace: nextHits, reset: true };
  }

  if (checkBellPuzzle(state.puzzleState.bellHits)) {
    state.puzzleState.solvedPuzzles.push(puzzleId);
    bellEntity.opened = true;

    const rewardId = bellEntity.rewardId ?? 'anticube_bell_resonance';
    const rewardPos: Vec3 = {
      x: bellEntity.pos.x,
      y: bellEntity.pos.y + 0.5,
      z: bellEntity.pos.z,
    };
    spawnRewardEntity(state, rewardId, 'AntiCube', rewardPos, { puzzleId });

    state.events.push({
      type: 'puzzle_solved',
      puzzleId,
      pos: rewardPos,
      label: 'BELL RESONANCE SOLVED!',
    });
    markHudCollect(state, 'ANTI-CUBE SUMMONED!');
    setDotMessage(state, 'The ancient bell sings! An Anti-Cube has appeared!', 4.5);
    return { solved: true, hitsOnFace: nextHits, reset: false };
  }

  return { solved: false, hitsOnFace: nextHits, reset: false };
}

export function processCodeInput(
  state: SimState,
  _level: LevelDef,
  code: CodeInput,
): { triggered: string | null } {
  if (code === 'None') {
    return { triggered: null };
  }

  const buf = state.puzzleState.codeBuffer;
  buf.push(code);
  if (buf.length > MAX_CODE_BUFFER_LEN) {
    buf.splice(0, buf.length - MAX_CODE_BUFFER_LEN);
  }
  state.puzzleState.codeTimeout = FEZ_CONSTANTS.CODE_MACHINE_TIMINGS.timeout;

  state.events.push({
    type: 'code_input',
    input: code,
    bufferLength: buf.length,
  });

  // 1. Check room TetrominoObelisk / CodeMachine puzzles first
  for (const ent of state.entities) {
    if (!ent.active) continue;
    if (ent.type !== 'TetrominoObelisk' && ent.type !== 'CodeMachine') continue;

    const puzzleId = ent.puzzleId ?? `obelisk_${ent.id}`;
    if (state.puzzleState.solvedPuzzles.includes(puzzleId)) continue;

    const primaryMatch =
      ent.codeSequence !== undefined && checkCodeBuffer(buf, ent.codeSequence);
    const altMatch =
      puzzleId === 'bell_tower_obelisk' &&
      checkCodeBuffer(buf, ALT_BELL_OBELISK_CODE);

    if (primaryMatch || altMatch) {
      state.puzzleState.solvedPuzzles.push(puzzleId);
      ent.opened = true;
      ent.stateValue = 1;
      state.puzzleState.codeBuffer = [];
      state.puzzleState.codeTimeout = 0;

      const rewardId = ent.rewardId ?? `anticube_${puzzleId}`;
      const rewardKind = (ent.rewardKind ?? 'AntiCube') as CollectibleKind;
      const rewardPos: Vec3 = {
        x: ent.pos.x,
        y: ent.pos.y + 0.5,
        z: ent.pos.z,
      };
      spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label: 'OBELISK CODE ACCEPTED!',
      });
      markHudCollect(state, 'ANTI-CUBE SUMMONED!');
      setDotMessage(state, 'The monolith decoded your sequence! Grab the Anti-Cube!', 4.5);
      return { triggered: puzzleId };
    }
  }

  // 2. Global JETPACK_CODE (Up, Up, Up, Up, Jump)
  if (checkCodeBuffer(buf, FEZ_CONSTANTS.JETPACK_CODE)) {
    state.player.jetpackUnlocked = true;
    if (!state.puzzleState.gameWideCodesSolved.includes('jetpack_code')) {
      state.puzzleState.gameWideCodesSolved.push('jetpack_code');
    }
    state.puzzleState.codeBuffer = [];
    state.puzzleState.codeTimeout = 0;

    const pos: Vec3 = { ...state.player.pos };
    state.events.push({ type: 'jetpack_unlock', pos });
    state.events.push({
      type: 'puzzle_solved',
      puzzleId: 'jetpack_code',
      pos,
      label: 'JETPACK UNLOCKED!',
    });
    markHudCollect(state, 'JETPACK UNLOCKED!');
    setDotMessage(state, 'Hold Jump in mid-air to soar with the Jetpack!', 4.5);
    return { triggered: 'jetpack_code' };
  }

  // 3. Global ACHIEVEMENT_CODE (RT RT LT RT RT LT LT LT)
  if (
    !state.puzzleState.gameWideCodesSolved.includes('achievement_code') &&
    checkCodeBuffer(buf, FEZ_CONSTANTS.ACHIEVEMENT_CODE)
  ) {
    state.puzzleState.gameWideCodesSolved.push('achievement_code');
    state.puzzleState.codeBuffer = [];
    state.puzzleState.codeTimeout = 0;

    const pos: Vec3 = { ...state.player.pos };
    collectItem(state, 'anticube_achievement_code', 'AntiCube', pos, {
      puzzleId: 'achievement_code',
    });
    state.events.push({
      type: 'puzzle_solved',
      puzzleId: 'achievement_code',
      pos,
      label: 'ACHIEVEMENT CODE SOLVED!',
    });
    setDotMessage(state, 'Ancient rotation cipher accepted! Anti-Cube awarded!', 4.5);
    return { triggered: 'achievement_code' };
  }

  // 4. Global MAP_CODE (RT RT RT LT RT RT RT LT)
  if (
    !state.puzzleState.gameWideCodesSolved.includes('map_code') &&
    checkCodeBuffer(buf, FEZ_CONSTANTS.MAP_CODE)
  ) {
    state.puzzleState.gameWideCodesSolved.push('map_code');
    state.puzzleState.codeBuffer = [];
    state.puzzleState.codeTimeout = 0;

    const pos: Vec3 = { ...state.player.pos };
    collectItem(state, 'anticube_map_code', 'AntiCube', pos, {
      puzzleId: 'map_code',
    });
    state.events.push({
      type: 'puzzle_solved',
      puzzleId: 'map_code',
      pos,
      label: 'MAP CIPHER SOLVED!',
    });
    setDotMessage(state, 'The cartographer cipher resonates! Anti-Cube awarded!', 4.5);
    return { triggered: 'map_code' };
  }

  return { triggered: null };
}

/**
 * Checks WeightSwitch entities against placed crates (PickupCrate / HeavyCrate)
 * and player weight. Placing a crate onto a WeightSwitch permanently solves it
 * and spawns its reward (e.g., Golden Cube).
 */
export function updateWeightSwitches(state: SimState): void {
  const crates = state.entities.filter(
    (e) =>
      e.active &&
      !e.carried &&
      (e.type === 'PickupCrate' || e.type === 'HeavyCrate'),
  );

  for (const sw of state.entities) {
    if (!sw.active || sw.type !== 'WeightSwitch') continue;

    let crateOnSwitch = false;
    for (const crate of crates) {
      const dx = Math.abs(crate.pos.x - sw.pos.x);
      const dz = Math.abs(crate.pos.z - sw.pos.z);
      const dy = Math.abs(crate.pos.y - sw.pos.y);
      if (dx <= 0.95 && dz <= 0.95 && dy <= 0.85) {
        crateOnSwitch = true;
        break;
      }
    }

    const playerOnSwitch =
      Math.abs(state.player.pos.x - sw.pos.x) <= 0.75 &&
      Math.abs(state.player.pos.z - sw.pos.z) <= 0.75 &&
      Math.abs(state.player.pos.y - sw.pos.y) <= 0.75;

    sw.stateValue = crateOnSwitch || playerOnSwitch || sw.opened ? 1 : 0;

    const puzzleId = sw.puzzleId ?? `switch_${sw.id}`;
    if (crateOnSwitch && !state.puzzleState.solvedPuzzles.includes(puzzleId)) {
      state.puzzleState.solvedPuzzles.push(puzzleId);
      sw.opened = true;
      sw.stateValue = 1;

      const rewardId = sw.rewardId ?? `cube_${puzzleId}`;
      const rewardKind = (sw.rewardKind ?? 'GoldenCube') as CollectibleKind;
      const rewardPos: Vec3 = {
        x: sw.pos.x,
        y: sw.pos.y + 1.5,
        z: sw.pos.z,
      };
      spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label: 'WEIGHT SWITCH ACTIVATED!',
      });
      markHudCollect(state, 'GOLDEN CUBE SUMMONED!');
      setDotMessage(state, 'Click! That heavy switch unlocked a Golden Cube!', 4.0);
    }
  }
}
