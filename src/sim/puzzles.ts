// ============================================================================
// krunked FEZ — Puzzle Systems (Wave 1 + Full Wave 2 FEZ Archetypes)
// Pure deterministic puzzle evaluators & runtime handlers:
// - 4-Face Bell Tower resonance (1-3-6-10)
// - Tetromino Obelisks, CodeMachine, TuningFork, Telescope & Global Codes
// - WeightSwitch crate pressure puzzles
// - ValveWheel global sewer water level control
// - PivotPillar 90-deg rotating architectural geometry
// - SpinBlock timed solid/ghost platforms & CrumbleBlock timed floors
// - GeyserPlatform buoyant water columns
// - Bomb detonation & DestructibleWall shattering
// - Mausoleum Tombstone alignment, Crypt 4-lantern sequence, Owl Sanctuary
// - Clock Tower 4-hand chronometer & Temple of Love HeartAltar
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import {
  FEZ_CONSTANTS,
  VIEWPOINT_ORDER,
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
 * Decodes FEZ's Observatory Telescope blinking star code (`RTLTLTRTRTLT`)
 * into its 6 trigger rotations: RT, LT, LT, RT, RT, LT.
 */
export const TELESCOPE_CODE_SEQUENCE: readonly CodeInput[] = [
  'SpinRight',
  'SpinLeft',
  'SpinLeft',
  'SpinRight',
  'SpinRight',
  'SpinLeft',
];

export const SEWER_VALVE_CYCLE: readonly number[] = [0, -2.5, -5.0];
export const SPIN_BLOCK_PERIOD_TICKS = 180;
export const CRUMBLE_TRIGGER_TICKS = 45;
export const CRUMBLE_RESPAWN_TICKS = 180;
export const LIGHTNING_PERIOD_TICKS = 300;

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

export function isSpinBlockSolidAtTick(tick: number, phaseOffset: number): boolean {
  const phaseTick = Math.floor(tick + phaseOffset);
  return Math.floor(phaseTick / SPIN_BLOCK_PERIOD_TICKS) % 2 === 0;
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

export function turnValveWheel(
  state: SimState,
  valveEntity: RuntimeEntity,
): { newWaterOffset: number; solved: boolean } {
  const cur = state.puzzleState.sewerWaterOffset;
  let nextOffset: number;
  if (cur > -1.0) {
    nextOffset = -2.5;
  } else if (cur > -4.0) {
    nextOffset = -5.0;
  } else {
    nextOffset = 0;
  }

  state.puzzleState.sewerWaterOffset = nextOffset;
  valveEntity.timer = 0.5;
  valveEntity.stateValue = nextOffset === 0 ? 0 : nextOffset === -2.5 ? 1 : 2;

  state.events.push({
    type: 'valve_turn',
    pos: { x: valveEntity.pos.x, y: valveEntity.pos.y, z: valveEntity.pos.z },
    newWaterOffset: nextOffset,
  });

  const puzzleId = valveEntity.puzzleId ?? 'sewer_valve_drain';
  let solved = state.puzzleState.solvedPuzzles.includes(puzzleId);

  if (!solved && nextOffset <= -4.9) {
    solved = true;
    state.puzzleState.solvedPuzzles.push(puzzleId);
    valveEntity.opened = true;

    if (valveEntity.rewardId && valveEntity.rewardKind) {
      const rewardPos: Vec3 = {
        x: valveEntity.pos.x,
        y: valveEntity.pos.y + 0.6,
        z: valveEntity.pos.z,
      };
      spawnRewardEntity(state, valveEntity.rewardId, valveEntity.rewardKind, rewardPos, {
        puzzleId,
      });
      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label: 'CISTERN DRAINED!',
      });
      markHudCollect(state, 'ANTI-CUBE SUMMONED!');
      setDotMessage(state, 'Sewer water drained to -5.0! An Anti-Cube materialized!', 4.5);
    }
  } else if (nextOffset === -2.5) {
    setDotMessage(state, 'Cistern tide lowered (-2.5). Turn again to fully drain!', 3.2);
  } else if (nextOffset === 0) {
    setDotMessage(state, 'Cistern water restored to high tide (0.0).', 3.0);
  }

  return { newWaterOffset: nextOffset, solved };
}

export function rotatePivotPillar(
  state: SimState,
  pivotEntity: RuntimeEntity,
): { angleSteps: number; solved: boolean } {
  const groupId = pivotEntity.pivotGroupId ?? pivotEntity.id;
  const current = state.puzzleState.pivotAngles[groupId] ?? 0;
  const nextAngle = ((current + 1) % 4 + 4) % 4;
  state.puzzleState.pivotAngles[groupId] = nextAngle;

  pivotEntity.stateValue = nextAngle;
  pivotEntity.face = VIEWPOINT_ORDER[nextAngle] ?? 'Front';
  pivotEntity.timer = 0.45;

  state.events.push({
    type: 'pivot_turn',
    pivotGroupId: groupId,
    angleSteps: nextAngle,
    pos: { x: pivotEntity.pos.x, y: pivotEntity.pos.y, z: pivotEntity.pos.z },
  });

  const puzzleId = pivotEntity.puzzleId ?? `pivot_${groupId}`;
  const targetFace = pivotEntity.targetFace ?? 'Back';
  let solved = state.puzzleState.solvedPuzzles.includes(puzzleId);

  if (!solved && pivotEntity.face === targetFace) {
    solved = true;
    state.puzzleState.solvedPuzzles.push(puzzleId);
    pivotEntity.opened = true;

    if (pivotEntity.rewardId && pivotEntity.rewardKind) {
      const rewardPos: Vec3 = {
        x: pivotEntity.pos.x,
        y: pivotEntity.pos.y + 1.2,
        z: pivotEntity.pos.z,
      };
      spawnRewardEntity(state, pivotEntity.rewardId, pivotEntity.rewardKind, rewardPos, {
        puzzleId,
      });
      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label: 'PIVOT ALIGNED!',
      });
      markHudCollect(state, 'ANTI-CUBE SUMMONED!');
      setDotMessage(state, 'The stone pivot locked into alignment! Grab the Anti-Cube!', 4.2);
    }
  } else {
    setDotMessage(state, `Pivot rotated to ${pivotEntity.face} (${nextAngle * 90} deg).`, 2.5);
  }

  return { angleSteps: nextAngle, solved };
}

export function rotateTombstone(
  state: SimState,
  tombEntity: RuntimeEntity,
): { face: OrthoViewpoint; solved: boolean } {
  const curIdx = Math.max(0, VIEWPOINT_ORDER.indexOf(tombEntity.face));
  const nextIdx = (curIdx + 1) % 4;
  const nextFace = VIEWPOINT_ORDER[nextIdx] ?? 'Front';

  tombEntity.face = nextFace;
  tombEntity.stateValue = nextIdx;
  tombEntity.timer = 0.35;
  state.puzzleState.tombstoneFaces[tombEntity.id] = nextFace;

  state.events.push({
    type: 'pivot_turn',
    pivotGroupId: tombEntity.id,
    angleSteps: nextIdx,
    pos: { x: tombEntity.pos.x, y: tombEntity.pos.y, z: tombEntity.pos.z },
  });

  const puzzleId = tombEntity.puzzleId ?? 'mausoleum_tombstones';
  let solved = state.puzzleState.solvedPuzzles.includes(puzzleId);

  if (!solved) {
    const group = state.entities.filter(
      (e) =>
        e.active &&
        e.type === 'Tombstone' &&
        e.targetFace !== undefined &&
        (e.puzzleId ?? 'mausoleum_tombstones') === puzzleId,
    );
    if (group.length > 0 && group.every((t) => t.face === t.targetFace)) {
      solved = true;
      state.puzzleState.solvedPuzzles.push(puzzleId);
      for (const t of group) {
        t.opened = true;
      }

      const carrier = group.find((t) => t.rewardId && t.rewardKind) ?? tombEntity;
      const rewardId = carrier.rewardId ?? 'anticube_mausoleum_tombstones';
      const rewardKind = (carrier.rewardKind ?? 'AntiCube') as CollectibleKind;
      const rewardPos: Vec3 = {
        x: tombEntity.pos.x,
        y: tombEntity.pos.y + 0.8,
        z: tombEntity.pos.z,
      };
      spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label: 'MAUSOLEUM ALIGNED!',
      });
      markHudCollect(state, 'ANTI-CUBE SUMMONED!');
      setDotMessage(state, 'Every tombstone faces the moon! An Anti-Cube arose!', 4.5);
    }
  }

  return { face: nextFace, solved };
}

export function activateCryptLantern(
  state: SimState,
  lanternEntity: RuntimeEntity,
): { progress: number; solved: boolean; reset: boolean } {
  const puzzleId = lanternEntity.puzzleId ?? 'crypt_lantern_maze';
  if (state.puzzleState.solvedPuzzles.includes(puzzleId)) {
    return { progress: state.puzzleState.cryptProgress, solved: true, reset: false };
  }

  const expectedStep = Math.round(lanternEntity.phaseOffset);
  if (lanternEntity.opened) {
    setDotMessage(state, `Crypt lantern ${expectedStep}/4 is already burning brightly.`, 2.5);
    return { progress: state.puzzleState.cryptProgress, solved: false, reset: false };
  }

  const nextExpected = state.puzzleState.cryptProgress + 1;
  if (expectedStep > 0 && expectedStep !== nextExpected) {
    state.puzzleState.cryptProgress = 0;
    for (const ent of state.entities) {
      if (ent.type === 'Lantern' && (ent.puzzleId ?? 'crypt_lantern_maze') === puzzleId) {
        ent.opened = false;
        ent.stateValue = 0;
      }
    }
    setDotMessage(
      state,
      'The lanterns flickered out! Light them in compass order: Front (1) -> Right (2) -> Back (3) -> Left (4).',
      4.0,
    );
    return { progress: 0, solved: false, reset: true };
  }

  state.puzzleState.cryptProgress = nextExpected;
  lanternEntity.opened = true;
  lanternEntity.stateValue = 1;
  lanternEntity.timer = 0.4;

  if (state.puzzleState.cryptProgress >= 4) {
    state.puzzleState.solvedPuzzles.push(puzzleId);
    const rewardId = lanternEntity.rewardId ?? 'anticube_crypt_maze';
    const rewardKind = (lanternEntity.rewardKind ?? 'AntiCube') as CollectibleKind;
    const rewardPos: Vec3 = {
      x: lanternEntity.pos.x,
      y: lanternEntity.pos.y + 0.6,
      z: lanternEntity.pos.z,
    };
    spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

    state.events.push({
      type: 'puzzle_solved',
      puzzleId,
      pos: rewardPos,
      label: 'CRYPT MAZE SOLVED!',
    });
    markHudCollect(state, 'ANTI-CUBE SUMMONED!');
    setDotMessage(state, 'All four crypt lanterns blaze! An Anti-Cube appeared!', 4.5);
    return { progress: 4, solved: true, reset: false };
  }

  setDotMessage(
    state,
    `Crypt lantern ${state.puzzleState.cryptProgress}/4 ignited!`,
    2.8,
  );
  return { progress: state.puzzleState.cryptProgress, solved: false, reset: false };
}

export function alignClockHand(
  state: SimState,
  handEntity: RuntimeEntity,
): { kind: 'second' | 'minute' | 'hour' | 'day'; solved: boolean } {
  const kind = handEntity.clockHandKind ?? 'second';
  const puzzleId = handEntity.puzzleId ?? `clock_hand_${kind}`;

  if (state.puzzleState.clockHandsSolved[kind]) {
    setDotMessage(state, `The ${kind} hand is already aligned at zenith.`, 2.8);
    return { kind, solved: true };
  }

  state.puzzleState.clockHandsSolved[kind] = true;
  if (!state.puzzleState.solvedPuzzles.includes(puzzleId)) {
    state.puzzleState.solvedPuzzles.push(puzzleId);
  }
  handEntity.opened = true;
  handEntity.stateValue = 1;
  handEntity.timer = 0.5;

  const rewardId = handEntity.rewardId ?? `anticube_clock_${kind}`;
  const rewardKind = (handEntity.rewardKind ?? 'AntiCube') as CollectibleKind;
  const rewardPos: Vec3 = {
    x: handEntity.pos.x,
    y: handEntity.pos.y + 0.6,
    z: handEntity.pos.z,
  };
  spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

  state.events.push({
    type: 'bell_hit',
    face: state.viewpoint,
    hitsOnFace: 1,
    pos: { x: handEntity.pos.x, y: handEntity.pos.y, z: handEntity.pos.z },
  });
  state.events.push({
    type: 'puzzle_solved',
    puzzleId,
    pos: rewardPos,
    label: `${kind.toUpperCase()} HAND ALIGNED!`,
  });
  markHudCollect(state, 'CLOCK ANTI-CUBE SUMMONED!');
  setDotMessage(
    state,
    `The ${kind} clock hand chimed at 12:00! An Anti-Cube materialized!`,
    4.2,
  );
  return { kind, solved: true };
}

export function tryUnlockOwlSanctuary(state: SimState): boolean {
  const shrine = state.entities.find((e) => e.puzzleId === 'owl_sanctuary');
  if (!shrine) return false;
  if (state.puzzleState.solvedPuzzles.includes('owl_sanctuary')) return true;
  if (state.inventory.owls.length < FEZ_CONSTANTS.COLLECTIBLE_TARGETS.owls) {
    return false;
  }

  state.puzzleState.solvedPuzzles.push('owl_sanctuary');
  shrine.opened = true;
  shrine.stateValue = 1;

  const rewardId = shrine.rewardId ?? 'anticube_owl_sanctuary';
  const rewardKind = (shrine.rewardKind ?? 'AntiCube') as CollectibleKind;
  const rewardPos: Vec3 = {
    x: shrine.pos.x,
    y: shrine.pos.y + 0.8,
    z: shrine.pos.z,
  };
  spawnRewardEntity(state, rewardId, rewardKind, rewardPos, {
    puzzleId: 'owl_sanctuary',
  });
  state.events.push({
    type: 'puzzle_solved',
    puzzleId: 'owl_sanctuary',
    pos: rewardPos,
    label: 'OWL SANCTUARY AWAKENED!',
  });
  markHudCollect(state, 'OWL ANTI-CUBE SUMMONED!');
  setDotMessage(state, 'All four Ancient Owls have gathered! An Anti-Cube awaits!', 4.8);
  return true;
}

export function detonateBomb(state: SimState, bombEntity: RuntimeEntity): boolean {
  const blastPos: Vec3 = {
    x: bombEntity.pos.x,
    y: bombEntity.pos.y,
    z: bombEntity.pos.z,
  };

  state.events.push({
    type: 'bomb_explode',
    pos: blastPos,
  });
  state.camera.shakeTimer = 0.35;
  state.camera.shakeIntensity = 0.35;

  let destroyedAnyWall = false;
  let remainingWalls = 0;

  for (const wall of state.entities) {
    if (wall.type !== 'DestructibleWall' || !wall.active) continue;

    const dx = wall.pos.x - blastPos.x;
    const dz = wall.pos.z - blastPos.z;
    const dy = Math.abs(wall.pos.y - blastPos.y);
    if (dx * dx + dz * dz <= 3.5 * 3.5 && dy <= 2.5) {
      wall.stateValue = 1;
      wall.active = false;
      wall.opened = true;
      destroyedAnyWall = true;

      const puzzleId = wall.puzzleId ?? `destructible_${wall.id}`;
      if (!state.puzzleState.solvedPuzzles.includes(puzzleId)) {
        state.puzzleState.solvedPuzzles.push(puzzleId);
      }

      if (wall.rewardId && wall.rewardKind) {
        const rewardPos: Vec3 = {
          x: wall.pos.x,
          y: wall.pos.y + 0.5,
          z: wall.pos.z,
        };
        spawnRewardEntity(state, wall.rewardId, wall.rewardKind, rewardPos, { puzzleId });
        state.events.push({
          type: 'puzzle_solved',
          puzzleId,
          pos: rewardPos,
          label: 'WALL SHATTERED!',
        });
        markHudCollect(state, 'SECRET REVEALED!');
        setDotMessage(state, 'BOOM! The cracked wall crumbled, revealing a hidden Anti-Cube!', 4.2);
      }
    } else {
      remainingWalls += 1;
    }
  }

  // Respawn bomb at homePos if walls still remain so players can never softlock
  if (remainingWalls > 0 || !destroyedAnyWall) {
    bombEntity.pos = { ...bombEntity.homePos };
    bombEntity.prevPos = { ...bombEntity.homePos };
    bombEntity.vel = { x: 0, y: 0, z: 0 };
    bombEntity.grounded = true;
    bombEntity.carried = false;
    bombEntity.stateValue = 0;
    bombEntity.timer = 0;
  } else {
    bombEntity.active = false;
    bombEntity.stateValue = 2;
    bombEntity.timer = 0;
  }

  return destroyedAnyWall;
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

  // 1. Check room TetrominoObelisk / CodeMachine / TuningFork / Telescope puzzles first
  for (const ent of state.entities) {
    if (!ent.active) continue;
    if (
      ent.type !== 'TetrominoObelisk' &&
      ent.type !== 'CodeMachine' &&
      ent.type !== 'TuningFork' &&
      ent.type !== 'Telescope'
    ) {
      continue;
    }

    const puzzleId = ent.puzzleId ?? `obelisk_${ent.id}`;
    if (state.puzzleState.solvedPuzzles.includes(puzzleId)) continue;

    const targetSeq =
      ent.codeSequence ??
      (ent.type === 'Telescope' ? TELESCOPE_CODE_SEQUENCE : undefined);

    const primaryMatch = targetSeq !== undefined && checkCodeBuffer(buf, targetSeq);
    const altMatch =
      puzzleId === 'bell_tower_obelisk' &&
      checkCodeBuffer(buf, ALT_BELL_OBELISK_CODE);

    if (primaryMatch || altMatch) {
      state.puzzleState.solvedPuzzles.push(puzzleId);
      ent.opened = true;
      ent.stateValue = 1;
      state.puzzleState.codeBuffer = [];
      state.puzzleState.codeTimeout = 0;

      if (ent.type === 'Telescope') {
        state.puzzleState.telescopeProgress = TELESCOPE_CODE_SEQUENCE.length;
      }

      const rewardId = ent.rewardId ?? `anticube_${puzzleId}`;
      const rewardKind = (ent.rewardKind ?? 'AntiCube') as CollectibleKind;
      const rewardPos: Vec3 = {
        x: ent.pos.x,
        y: ent.pos.y + 0.5,
        z: ent.pos.z,
      };
      spawnRewardEntity(state, rewardId, rewardKind, rewardPos, { puzzleId });

      const label =
        ent.type === 'Telescope'
          ? 'STAR CIPHER DECODED!'
          : ent.type === 'TuningFork'
            ? 'TUNING FORK RESONANCE!'
            : 'OBELISK CODE ACCEPTED!';

      state.events.push({
        type: 'puzzle_solved',
        puzzleId,
        pos: rewardPos,
        label,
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
 * and spawns its reward (Golden Cube or Anti-Cube).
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
      const hudLabel =
        rewardKind === 'AntiCube' ? 'ANTI-CUBE SUMMONED!' : 'GOLDEN CUBE SUMMONED!';
      markHudCollect(state, hudLabel);
      setDotMessage(
        state,
        `Click! That heavy switch unlocked ${rewardKind === 'AntiCube' ? 'an Anti-Cube' : 'a Golden Cube'}!`,
        4.0,
      );
    }
  }
}

/**
 * Advances timed Wave 2 platform & environmental puzzle actors every 60 Hz tick:
 * - SpinBlock solid/ghost 180-tick cycle
 * - CrumbleBlock 45-tick crumble & 180-tick respawn
 * - GeyserPlatform buoyant vertical motion
 * - Armed Bomb detonation & DestructibleWall proximity check
 * - Owl Sanctuary check in owl_tree
 * - Deterministic lightning pulses in storm rooms
 */
export function updateDynamicPuzzles(state: SimState, level: LevelDef): void {
  const dt = FEZ_CONSTANTS.SIM_DT;
  const player = state.player;

  // 1. SpinBlock, CrumbleBlock, GeyserPlatform, Bomb fuse
  for (const ent of state.entities) {
    if (ent.type === 'SpinBlock') {
      const solid = isSpinBlockSolidAtTick(state.tick, ent.phaseOffset);
      ent.stateValue = solid ? 1 : 0;
      ent.active = true;
      continue;
    }

    if (ent.type === 'CrumbleBlock') {
      if (ent.active && ent.stateValue === 0) {
        const standingOn =
          player.grounded &&
          Math.abs(player.pos.x - ent.pos.x) <= 0.72 &&
          Math.abs(player.pos.z - ent.pos.z) <= 0.72 &&
          Math.abs(player.pos.y - (ent.pos.y + 1)) <= 0.2;
        if (standingOn) {
          ent.stateValue = 1; // crumbling
          ent.timer = CRUMBLE_TRIGGER_TICKS;
        }
      } else if (ent.active && ent.stateValue === 1) {
        ent.timer -= 1;
        if (ent.timer <= 0) {
          ent.active = false;
          ent.stateValue = 2; // waiting to respawn
          ent.timer = CRUMBLE_RESPAWN_TICKS;
        }
      } else if (!ent.active && ent.stateValue === 2) {
        ent.timer -= 1;
        if (ent.timer <= 0) {
          ent.active = true;
          ent.stateValue = 0;
          ent.timer = 0;
        }
      }
      continue;
    }

    if (ent.type === 'GeyserPlatform' && ent.active) {
      const cycle = 240;
      const phase = (((state.tick + ent.phaseOffset) % cycle) + cycle) % cycle;
      const lift = (0.5 - 0.5 * Math.cos((phase / cycle) * Math.PI * 2)) * 3.0;
      const prevY = ent.pos.y;
      ent.pos.y = ent.homePos.y + lift;
      ent.stateValue = lift > 0.25 ? 1 : 0;

      // Smoothly lift player riding on top of the buoyant geyser platform
      const dy = ent.pos.y - prevY;
      if (
        Math.abs(player.pos.x - ent.pos.x) <= 0.75 &&
        Math.abs(player.pos.z - ent.pos.z) <= 0.75 &&
        Math.abs(player.pos.y - (Math.round(prevY) + 1)) <= 0.45 &&
        player.grounded
      ) {
        player.pos.y += dy;
      }
      continue;
    }

    if (ent.type === 'Bomb' && ent.active && !ent.carried && ent.stateValue === 1) {
      // Check immediate proximity to an intact DestructibleWall or fuse expiry
      let nearWall = false;
      for (const wall of state.entities) {
        if (wall.type !== 'DestructibleWall' || !wall.active) continue;
        const dx = wall.pos.x - ent.pos.x;
        const dz = wall.pos.z - ent.pos.z;
        const dy = Math.abs(wall.pos.y - ent.pos.y);
        if (dx * dx + dz * dz <= 2.4 * 2.4 && dy <= 1.8) {
          nearWall = true;
          break;
        }
      }
      if (nearWall || ent.timer <= 0) {
        detonateBomb(state, ent);
      }
      continue;
    }

    if (ent.type === 'BlackHole' && ent.active) {
      const dx = player.pos.x - ent.pos.x;
      const dz = player.pos.z - ent.pos.z;
      const dy = Math.abs(player.pos.y + 0.45 - (ent.pos.y + 0.5));
      if (
        dx * dx + dz * dz <= 0.72 * 0.72 &&
        dy <= 0.72 &&
        player.invulnerableTimer <= 0 &&
        player.action !== 'Suffer'
      ) {
        player.action = 'Suffer';
        player.actionTimer = 0;
        player.hurtTimer = FEZ_CONSTANTS.SUFFER_PARAMS.hurtTime;
        player.invulnerableTimer = FEZ_CONSTANTS.SUFFER_PARAMS.hurtTime + 0.5;
        player.grounded = false;
        player.vel.y = 0.095;
        state.camera.shakeTimer = 0.25;
        state.camera.shakeIntensity = 0.28;
        state.events.push({
          type: 'suffer',
          pos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
          reason: 'black_hole',
        });
      }
      continue;
    }
  }

  // 2. Telescope blink index & Owl Sanctuary auto-unlock
  if (level.id === 'observatory') {
    state.puzzleState.telescopeBlinkIndex =
      Math.floor(state.tick / 30) % TELESCOPE_CODE_SEQUENCE.length;
  }
  if (level.id === 'owl_tree' && state.inventory.owls.length >= FEZ_CONSTANTS.COLLECTIBLE_TARGETS.owls) {
    tryUnlockOwlSanctuary(state);
  }

  // 3. Deterministic periodic lightning flash in storm rooms (graveyard_gate)
  if (level.hasLightning) {
    if (state.tick > 0 && state.tick % LIGHTNING_PERIOD_TICKS === 0) {
      state.puzzleState.lightningFlash = 1.0;
      state.events.push({ type: 'lightning_strike', intensity: 1.0 });
    } else if (state.puzzleState.lightningFlash > 0) {
      state.puzzleState.lightningFlash = Math.max(
        0,
        state.puzzleState.lightningFlash - dt * 2.5,
      );
    }
  } else if (state.puzzleState.lightningFlash > 0) {
    state.puzzleState.lightningFlash = 0;
  }
}
