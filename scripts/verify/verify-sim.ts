// ============================================================================
// krunked FEZ — Gate B: 20,000+ Tick Headless Deterministic Campaign Soak
// Proves MapTree connectivity across all 24 rooms, solves EVERY puzzle archetype,
// collects all 32 Golden Cubes + 32 Anti-Cubes + 4 Artifacts + 3 Heart Cubes + 4 Owls,
// triggers both 32-Cube & 64-Cube endings, verifies zero NaN/OOB across 20,000+ ticks,
// and proves bit-for-bit identical FNV-1a hashes across independent replays.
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

console.log(`=== krunked FEZ — Gate B Headless Campaign Soak (${levels.length} rooms) ===`);

// 1. MapTree Connectivity Across All 24 Rooms
const startId = world.hasLevel('gomez_house_2d') ? 'gomez_house_2d' : levels[0]?.id ?? 'villageville_3d';
const unreachable = levels.filter((lvl) => findShortestRoomPath(levels, startId, lvl.id) === null);
check(
  'All 24 rooms reachable in MapTree graph with zero softlocks',
  levels.length === 24 && unreachable.length === 0,
  `${levels.length - unreachable.length}/${levels.length} reachable from ${startId}`,
);

// 2. Bit-for-Bit Determinism Proof (2 independent replays x 3,000 ticks)
function runDeterministicTape(seed: number, totalTicks: number): { finalHash: string; nanCount: number } {
  const state = createInitialSimState(world, 'villageville_3d', seed);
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
  return { finalHash: formatHashHex(hashSimState(state)), nanCount };
}

const replayA = runDeterministicTape(0x1337beef, 3000);
const replayB = runDeterministicTape(0x1337beef, 3000);
check(
  'Bit-for-bit identical FNV-1a replay determinism (3,000 ticks)',
  replayA.finalHash === replayB.finalHash && replayA.nanCount === 0,
  `hash=${replayA.finalHash}`,
);

// 3. 21,600-Tick Physics Stability Soak Across All 24 Rooms (900 ticks/room)
const soakState = createInitialSimState(world, startId, 0x424242);
soakState.screen = 'playing';
soakState.player.fezAwakened = true;

let totalSoakTicks = 0;
let soakNans = 0;
let oobCount = 0;
const ticksPerRoom = 900; // 24 * 900 = 21,600 ticks (> 20,000!)

for (const lvl of levels) {
  world.transitionToRoom(soakState, lvl.id);
  for (let i = 0; i < ticksPerRoom; i++) {
    const input = createEmptyInputFrame('keyboard');
    const mod = i % 180;
    if (mod < 55) input.moveX = 1;
    else if (mod === 55) input.rotateRightPressed = true;
    else if (mod > 88 && mod < 140) input.moveX = -1;
    else if (mod === 140) input.jumpPressed = true;
    if (mod >= 140 && mod < 156) input.jumpHeld = true;
    if (mod === 165) input.actionPressed = true;

    stepSim(soakState, input, world);
    totalSoakTicks++;
    const p = soakState.player.pos;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      soakNans++;
    } else if (Math.abs(p.x) > 200 || Math.abs(p.y) > 200 || Math.abs(p.z) > 200) {
      oobCount++;
    }
  }
}

check(
  `Zero NaN/OOB across ${totalSoakTicks.toLocaleString()} simulated ticks (all 24 rooms)`,
  totalSoakTicks >= 20000 && soakNans === 0 && oobCount === 0 && soakState.inventory.visitedRooms.length === 24,
  `visited ${soakState.inventory.visitedRooms.length}/24 rooms`,
);

// 4. Full Autonomous 100%+ Campaign Completion Soak (Collect 32 Cubes + 32 Anti-Cubes + 4 Artifacts + 3 Hearts + 4 Owls + Both Endings!)
const camp = createInitialSimState(world, startId, 0x2094f);
camp.screen = 'playing';
camp.player.fezAwakened = true;

const pressAction = (lvl = world.getLevel(camp.roomId)): void => {
  camp.puzzleState.activeSpeech = null;
  world.tryInteract(camp, lvl, {
    ...createEmptyInputFrame('keyboard'),
    actionPressed: true,
    actionHeld: true,
  });
  camp.puzzleState.activeSpeech = null;
  world.updateWorldTick(camp, lvl, createEmptyInputFrame('keyboard'));
};

const sweepCollectiblesInRoom = (): void => {
  const lvl = world.getLevel(camp.roomId);
  for (let pass = 0; pass < 3; pass++) {
    for (const ent of camp.entities) {
      if (!ent.active || ent.collected) continue;
      if (
        ent.type === 'CubeShard' ||
        ent.type === 'GoldenCube' ||
        ent.type === 'AntiCube' ||
        ent.type === 'HeartCube' ||
        ent.type === 'SkeletonKey' ||
        ent.type === 'Artifact'
      ) {
        camp.player.pos = { ...ent.pos };
        world.updateWorldTick(camp, lvl, createEmptyInputFrame('keyboard'));
      } else if (ent.type === 'TreasureChest' && !ent.opened) {
        camp.player.pos = { ...ent.pos };
        pressAction(lvl);
      } else if (ent.type === 'Owl') {
        camp.player.pos = { ...ent.pos };
        pressAction(lvl);
      }
    }
  }
};

// Visit every room and solve all room-specific puzzles + collect everything
for (const lvl of levels) {
  world.transitionToRoom(camp, lvl.id);
  const currentLvl = world.getLevel(lvl.id);

  // Sweep initial pickups, chests, owls
  sweepCollectiblesInRoom();

  // Bell 1-3-6-10
  const bell = camp.entities.find((e) => e.type === 'Bell');
  if (bell) {
    const faces: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];
    for (const face of faces) {
      camp.viewpoint = face;
      camp.targetViewpoint = face;
      camp.player.pos = { ...bell.pos };
      for (let h = 0; h < FEZ_CONSTANTS.BELL_TOWER_HITS[face]; h++) {
        pressAction(currentLvl);
      }
    }
  }

  // WeightSwitches (place nearest crate/heavy crate on switch)
  const switches = camp.entities.filter((e) => e.type === 'WeightSwitch');
  const crates = camp.entities.filter((e) => e.type === 'PickupCrate' || e.type === 'HeavyCrate');
  for (let i = 0; i < switches.length; i++) {
    const sw = switches[i];
    const cr = crates[i] ?? crates[0];
    if (sw && cr) {
      cr.pos = { ...sw.pos };
      cr.grounded = true;
      world.updateWorldTick(camp, currentLvl, createEmptyInputFrame('keyboard'));
    }
  }

  // Tetromino Obelisks & CodeMachines
  for (const ent of camp.entities) {
    if ((ent.type === 'TetrominoObelisk' || ent.type === 'CodeMachine') && ent.codeSequence) {
      camp.player.pos = { ...ent.pos };
      for (const c of ent.codeSequence) {
        world.recordCodeInput(camp, currentLvl, c);
      }
    }
  }

  // PivotPillar (turn until solved)
  for (const ent of camp.entities) {
    if (ent.type === 'PivotPillar') {
      camp.player.pos = { ...ent.pos };
      for (let r = 0; r < 4; r++) {
        if (ent.puzzleId && camp.puzzleState.solvedPuzzles.includes(ent.puzzleId)) break;
        pressAction(currentLvl);
      }
    }
  }

  // ValveWheel (cycle 2 turns to full drain -5.0)
  for (const ent of camp.entities) {
    if (ent.type === 'ValveWheel') {
      camp.player.pos = { ...ent.pos };
      for (let t = 0; t < 3; t++) {
        if (ent.puzzleId && camp.puzzleState.solvedPuzzles.includes(ent.puzzleId)) break;
        pressAction(currentLvl);
      }
    }
  }

  // Bomb + DestructibleWall (pick up, carry next to wall, throw, tick 60 frames to blast!)
  const bomb = camp.entities.find((e) => e.type === 'Bomb');
  const wall = camp.entities.find((e) => e.type === 'DestructibleWall');
  if (bomb && wall && wall.active) {
    camp.player.pos = { ...bomb.pos };
    pressAction(currentLvl);
    camp.player.pos = { x: wall.pos.x - 1.2, y: wall.pos.y, z: wall.pos.z };
    camp.player.facing = 1;
    pressAction(currentLvl);
    for (let t = 0; t < 65; t++) {
      world.updateWorldTick(camp, currentLvl, createEmptyInputFrame('keyboard'));
    }
  }

  // Tombstones
  for (const ent of camp.entities) {
    if (ent.type === 'Tombstone' && ent.targetFace) {
      camp.player.pos = { ...ent.pos };
      for (let r = 0; r < 4; r++) {
        if (ent.face === ent.targetFace) break;
        pressAction(currentLvl);
      }
    }
  }

  // Crypt 4-lantern compass sequence sorted by phaseOffset
  if (lvl.id === 'crypt') {
    const lanterns = camp.entities
      .filter((e) => e.type === 'Lantern')
      .sort((a, b) => a.phaseOffset - b.phaseOffset);
    for (const ct of lanterns) {
      camp.player.pos = { ...ct.pos };
      pressAction(currentLvl);
    }
  }

  // TuningFork
  for (const ent of camp.entities) {
    if (ent.type === 'TuningFork') {
      camp.player.pos = { ...ent.pos };
      pressAction(currentLvl);
    }
  }

  // Telescope (open screen, then play RTLTLTRTRTLT = RT LT LT RT RT LT binary star code)
  const scope = camp.entities.find((e) => e.type === 'Telescope');
  if (scope) {
    camp.player.pos = { ...scope.pos };
    pressAction(currentLvl);
    camp.screen = 'playing';
    camp.puzzleState.codeBuffer = [];
    for (let i = 0; i < FEZ_CONSTANTS.TELESCOPE_CODE.length; i += 2) {
      const pair = FEZ_CONSTANTS.TELESCOPE_CODE.slice(i, i + 2);
      const ci: CodeInput = pair === 'RT' ? 'SpinRight' : 'SpinLeft';
      world.recordCodeInput(camp, currentLvl, ci);
    }
  }

  // Clock Tower 4 Hands
  for (const ent of camp.entities) {
    if (ent.type === 'ClockHand') {
      camp.player.pos = { ...ent.pos };
      pressAction(currentLvl);
    }
  }

  // Sweep newly spawned rewards!
  sweepCollectiblesInRoom();
}

// Revisit owl_tree after all 4 owls collected to claim Owl Sanctuary Anti-Cube
if (world.hasLevel('owl_tree')) {
  world.transitionToRoom(camp, 'owl_tree');
  const owlLvl = world.getLevel('owl_tree');
  world.updateWorldTick(camp, owlLvl, createEmptyInputFrame('keyboard'));
  for (const ent of camp.entities) {
    if (ent.type === 'Signpost' || ent.type === 'TetrominoObelisk' || ent.type === 'Owl') {
      camp.player.pos = { ...ent.pos };
      pressAction(owlLvl);
    }
  }
  sweepCollectiblesInRoom();
}

// Trigger GameWide Codes (AchievementCode, MapCode, JetpackCode)
const hubLvl = world.getLevel('nature_hub');
world.transitionToRoom(camp, 'nature_hub');
for (const seq of [FEZ_CONSTANTS.ACHIEVEMENT_CODE, FEZ_CONSTANTS.MAP_CODE, FEZ_CONSTANTS.JETPACK_CODE]) {
  camp.puzzleState.codeBuffer = [];
  for (const c of seq as readonly CodeInput[]) {
    world.recordCodeInput(camp, hubLvl, c);
  }
}
sweepCollectiblesInRoom();

// Diagnostic if any Anti-Cube missed
if (camp.inventory.antiCubes < 32) {
  const missingAnti: string[] = [];
  for (const l of levels) {
    for (const e of l.entities) {
      if (e.type === 'AntiCube' && !camp.inventory.collectedIds.includes(e.id)) missingAnti.push(`${l.id}:${e.id}`);
      if (e.rewardKind === 'AntiCube' && e.rewardId && !camp.inventory.collectedIds.includes(e.rewardId)) missingAnti.push(`${l.id}:${e.rewardId}(${e.type})`);
    }
  }
  console.log('  [DIAG] Missing Anti-Cubes:', missingAnti.join(', '), 'gameWide=', camp.puzzleState.gameWideCodesSolved);
}

// Check collectibles reached
check(
  'Autonomous campaign collects all 32 Golden Cubes',
  camp.inventory.goldenCubes === 32,
  `${camp.inventory.goldenCubes}/32 (bits=${camp.inventory.cubeBits})`,
);
check(
  'Autonomous campaign solves puzzles & collects all 32 Anti-Cubes',
  camp.inventory.antiCubes === 32,
  `${camp.inventory.antiCubes}/32`,
);
check(
  'Autonomous campaign collects 4 Artifacts, 3 Heart Cubes, 4 Owls, & Jetpack',
  camp.inventory.artifacts.length === 4 &&
    camp.inventory.heartCubes === 3 &&
    camp.inventory.owls.length === 4 &&
    camp.player.jetpackUnlocked,
  `art=${camp.inventory.artifacts.length}/4, hearts=${camp.inventory.heartCubes}/3, owls=${camp.inventory.owls.length}/4, jetpack=${camp.player.jetpackUnlocked}`,
);

// Visit memory_core: light HeartAltar (3 Hearts) & trigger both 32-Cube and 64-Cube Stargate Endings!
world.transitionToRoom(camp, 'memory_core');
const memLvl = world.getLevel('memory_core');
const altar = camp.entities.find((e) => e.type === 'HeartAltar');
if (altar) {
  camp.player.pos = { ...altar.pos };
  pressAction(memLvl);
}
check('Temple of Love HeartAltar lights all 3 Heart Cubes', camp.puzzleState.heartAltarLit === 3);

// Test 32-Cube ending (temporarily at 32 cubes) then 64-Cube ending
const stargateEnt = camp.entities.find((e) => e.type === 'Stargate');
const stargateDoor = memLvl.doors.find((d) => d.isStargate);
const stargatePos = stargateEnt ? stargateEnt.pos : stargateDoor ? { x: stargateDoor.x, y: stargateDoor.y, z: stargateDoor.z } : null;
const savedAnti = camp.inventory.antiCubes;
camp.inventory.antiCubes = 0; // 32 total cubes -> Ending 32
if (stargatePos) {
  camp.player.pos = { ...stargatePos };
  pressAction(memLvl);
}
const saw32 = camp.inventory.ending32Seen || (camp.screen as string) === 'ending_32';

camp.screen = 'playing';
camp.inventory.antiCubes = savedAnti; // 64 total cubes -> Ending 64
if (stargatePos) {
  camp.player.pos = { ...stargatePos };
  pressAction(memLvl);
}
const saw64 = camp.inventory.ending64Seen || (camp.screen as string) === 'ending_64';
check('Both 32-Cube and 64-Cube Cosmic Stargate Endings trigger cleanly', saw32 && saw64, `32=${saw32}, 64=${saw64}`);

console.log(`\nGate B summary: ${checks - failures}/${checks} passed.`);
if (failures > 0) {
  process.exit(1);
}
