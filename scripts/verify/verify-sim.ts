// ============================================================================
// krunked FEZ — Gate B: Headless Deterministic Soak & Campaign Integrity Check
// Verifies MapTree reachability, zero NaN/OOB, puzzle resolution, and
// bit-for-bit identical FNV-1a replay hashes across independent runs.
// ============================================================================

import {
  FEZ_CONSTANTS,
  createEmptyInputFrame,
  type CodeInput,
  type InputFrame,
  type OrthoViewpoint,
} from '../../src/contracts/index.ts';
import { createWorldProvider } from '../../src/sim/world.ts';
import { createInitialSimState, stepSim } from '../../src/sim/step.ts';
import { formatHashHex, hashSimState } from '../../src/sim/hash.ts';
import { findShortestRoomPath } from '../../src/sim/mapTree.ts';

const world = createWorldProvider();
const levels = world.getAllLevels();

let failures = 0;
let checks = 0;

function check(label: string, ok: boolean, detail = ''): void {
  checks++;
  if (ok) {
    console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log(`=== krunked FEZ — Gate B Headless Sim Soak (${levels.length} rooms) ===`);

// 1. MapTree Connectivity Check
const startId = levels[0]?.id ?? 'villageville_3d';
const unreachable = levels.filter((lvl) => findShortestRoomPath(levels, startId, lvl.id) === null);
check(
  'All rooms reachable in MapTree graph',
  unreachable.length === 0 && levels.length > 0,
  `${levels.length - unreachable.length}/${levels.length} reachable`,
);

// 2. Deterministic Tape Replay Helper
function runReplayTape(seed: number, totalTicks: number): { finalHash: string; nanCount: number; roomsVisited: number } {
  const state = createInitialSimState(world, levels[0]?.id ?? 'villageville_3d', seed);
  state.screen = 'playing';
  state.player.fezAwakened = true;

  let nanCount = 0;
  for (let t = 0; t < totalTicks; t++) {
    const input: InputFrame = createEmptyInputFrame('keyboard');
    const phase = t % 240;
    if (phase < 70) {
      input.moveX = 1;
      if (phase === 10 || phase === 45) {
        input.jumpPressed = true;
        input.jumpHeld = true;
      } else if ((phase > 10 && phase < 26) || (phase > 45 && phase < 58)) {
        input.jumpHeld = true;
      }
    } else if (phase === 70) {
      input.rotateRightPressed = true;
    } else if (phase > 100 && phase < 170) {
      input.moveX = -1;
      if (phase === 120) {
        input.jumpPressed = true;
        input.jumpHeld = true;
      } else if (phase > 120 && phase < 134) {
        input.jumpHeld = true;
      }
    } else if (phase === 170) {
      input.rotateLeftPressed = true;
    } else if (phase === 200) {
      input.actionPressed = true;
      input.actionHeld = true;
    }

    stepSim(state, input, world);

    const p = state.player.pos;
    const v = state.player.vel;
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.z) ||
      !Number.isFinite(v.x) ||
      !Number.isFinite(v.y) ||
      !Number.isFinite(v.z)
    ) {
      nanCount++;
    }
  }

  return {
    finalHash: formatHashHex(hashSimState(state)),
    nanCount,
    roomsVisited: state.inventory.visitedRooms.length,
  };
}

const replayA = runReplayTape(0x1337beef, 2400);
const replayB = runReplayTape(0x1337beef, 2400);
check(
  'Bit-for-bit identical FNV-1a replay determinism (2,400 ticks)',
  replayA.finalHash === replayB.finalHash && replayA.nanCount === 0,
  `hash=${replayA.finalHash}`,
);

// 3. Multi-Room Traversal & Physics Stability Soak across all loaded rooms
const soakState = createInitialSimState(world, levels[0]?.id ?? 'villageville_3d', 0x424242);
soakState.screen = 'playing';
soakState.player.fezAwakened = true;

let totalSoakTicks = 0;
let soakNans = 0;
const ticksPerRoom = Math.max(600, Math.ceil(6000 / Math.max(1, levels.length)));

for (const lvl of levels) {
  world.transitionToRoom(soakState, lvl.id);
  for (let i = 0; i < ticksPerRoom; i++) {
    const input = createEmptyInputFrame('keyboard');
    const mod = i % 150;
    if (mod < 50) input.moveX = 1;
    else if (mod === 50) input.rotateRightPressed = true;
    else if (mod > 80 && mod < 120) input.moveX = -1;
    else if (mod === 120) input.jumpPressed = true;
    if (mod >= 120 && mod < 135) input.jumpHeld = true;
    if (mod === 140) input.actionPressed = true;

    stepSim(soakState, input, world);
    totalSoakTicks++;
    const p = soakState.player.pos;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      soakNans++;
    }
  }
}

check(
  `Zero NaN/Infinity across ${totalSoakTicks} multi-room soak ticks`,
  soakNans === 0 && soakState.inventory.visitedRooms.length === levels.length,
  `visited ${soakState.inventory.visitedRooms.length}/${levels.length} rooms`,
);

// 4. Core Puzzle Mechanics Verification (Bell 1-3-6-10 + GameWide Codes)
if (world.hasLevel('bell_tower')) {
  const puzzleState = createInitialSimState(world, 'bell_tower', 0x9999);
  puzzleState.screen = 'playing';
  puzzleState.player.fezAwakened = true;
  const bellLevel = world.getLevel('bell_tower');
  const bellEntity = puzzleState.entities.find((e) => e.type === 'Bell');
  if (bellEntity) {
    const faces: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];
    for (const face of faces) {
      puzzleState.viewpoint = face;
      puzzleState.targetViewpoint = face;
      puzzleState.player.pos = { x: bellEntity.pos.x, y: bellEntity.pos.y, z: bellEntity.pos.z };
      const hits = FEZ_CONSTANTS.BELL_TOWER_HITS[face];
      for (let h = 0; h < hits; h++) {
        world.tryInteract(puzzleState, bellLevel, {
          ...createEmptyInputFrame('keyboard'),
          actionPressed: true,
          actionHeld: true,
        });
      }
    }
  }
  const bellSolved = puzzleState.puzzleState.solvedPuzzles.some((p) => p.includes('bell'));
  check('Bell Tower 1-3-6-10 puzzle solves cleanly', bellSolved);

  // Jetpack & Achievement GameWide codes
  for (const c of FEZ_CONSTANTS.JETPACK_CODE as readonly CodeInput[]) {
    world.recordCodeInput(puzzleState, bellLevel, c);
  }
  check('Jetpack secret code unlocks flight', puzzleState.player.jetpackUnlocked);
}

console.log(`\nGate B summary: ${checks - failures}/${checks} passed.`);
if (failures > 0) {
  process.exit(1);
}
