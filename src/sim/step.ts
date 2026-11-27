// ============================================================================
// krunked FEZ — Main 60 Hz Deterministic Simulation Entrypoint
// Pure TypeScript headless simulation: zero host, graphics, or audio APIs.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type CodeInput,
  type GameScreen,
  type InputFrame,
  type InventoryState,
  type LevelDef,
  type PuzzleState,
  type SimEvent,
  type SimState,
  type WorldMapState,
  type WorldProvider,
} from '../contracts/index.ts';
import { DEFAULT_RNG_SEED, normalizeSeed } from './prng.ts';
import { hashSimState } from './hash.ts';
import { clamp, cloneVec3, copyVec3, getDepth, getLateral, TWO_PI } from './math3d.ts';
import {
  createInitialDotState,
  createInitialHudState,
  createInitialTimeOfDay,
  triggerHudReveal,
  updateDotCompanion,
  updateHud,
  updateTimeOfDay,
} from './time.ts';
import {
  createInitialCamera,
  createInitialFirstPerson,
  createInitialViewRotation,
  queueViewRotation,
  updateCamera,
  updateFirstPerson,
  updateViewRotation,
} from './camera.ts';
import {
  computeInBackground,
  getPlayerSize,
  resolveVerticalMovement,
} from './collision.ts';
import { SIM_DT, updateDynamicEntities } from './physics.ts';
import {
  createInitialPlayerState,
  stepPlayerActions,
  syncCarriedEntity,
  trySimCrateInteract,
} from './playerActions.ts';

interface PrevAxisEdges {
  moveX: number;
  moveY: number;
}

// Per-SimState isolated rising-edge tracker (no cross-replay shared state, GC-safe)
const prevAxisMap = new WeakMap<SimState, PrevAxisEdges>();

function createInitialPuzzleState(): PuzzleState {
  return {
    solvedPuzzles: [],
    unlockedDoors: [],
    bellHits: { Front: 0, Right: 0, Back: 0, Left: 0 },
    codeBuffer: [],
    codeTimeout: 0,
    sewerWaterOffset: 0,
    pivotAngles: {},
    tombstoneFaces: {},
    cryptProgress: 0,
    clockHandsSolved: { second: false, minute: false, hour: false, day: false },
    telescopeBlinkIndex: 0,
    telescopeProgress: 0,
    heartAltarLit: 0,
    gameWideCodesSolved: [],
    lightningFlash: 0,
    activeSpeech: null,
  };
}

function createInitialInventory(startRoomId: string): InventoryState {
  return {
    goldenCubes: 0,
    cubeBits: 0,
    antiCubes: 0,
    keys: 0,
    artifacts: [],
    heartCubes: 0,
    owls: [],
    collectedIds: [],
    visitedRooms: [startRoomId],
    completedRooms: [],
    ngPlusUnlocked: false,
    ending32Seen: false,
    ending64Seen: false,
  };
}

function createInitialWorldMap(startRoomId: string): WorldMapState {
  return {
    selectedRoomId: startRoomId,
    zoomIndex: 1,
    yaw: 0.65,
    pitch: 0.42,
  };
}

export function createInitialSimState(
  world: WorldProvider,
  startRoomId?: string,
  seed?: number,
): SimState {
  const allLevels = world.getAllLevels();
  const resolvedRoomId =
    startRoomId && world.hasLevel(startRoomId)
      ? startRoomId
      : allLevels[0]?.id ?? startRoomId ?? 'villageville_3d';

  const level = world.getLevel(resolvedRoomId);
  const puzzleState = createInitialPuzzleState();
  const inventory = createInitialInventory(resolvedRoomId);
  const entities = world.createInitialEntities(level, puzzleState, inventory);
  const player = createInitialPlayerState(level.spawn, level.spawnViewpoint);

  const spatial = world.buildSpatialMap(level, puzzleState.pivotAngles, entities);
  const size = getPlayerSize(player);
  const groundProbe = resolveVerticalMovement(
    spatial,
    level.spawnViewpoint,
    getLateral(player.pos, level.spawnViewpoint),
    player.pos.y + 0.02,
    player.pos.y - 0.05,
    getDepth(player.pos, level.spawnViewpoint),
    size.x * 0.5,
    size.y,
    false,
  );
  player.grounded = groundProbe.grounded;
  if (groundProbe.grounded && groundProbe.support) {
    player.pos.y = groundProbe.y;
    player.prevPos.y = groundProbe.y;
    player.lastSafePos.y = groundProbe.y;
    player.groundSurface = groundProbe.support.trile.def.surfaceType;
  }
  player.inBackground = computeInBackground(spatial, level.spawnViewpoint, player.pos, size.y);

  const state: SimState = {
    tick: 0,
    rngState: normalizeSeed(seed ?? DEFAULT_RNG_SEED),
    screen: 'playing',
    roomId: resolvedRoomId,
    viewpoint: level.spawnViewpoint,
    targetViewpoint: level.spawnViewpoint,
    viewRotation: createInitialViewRotation(level.spawnViewpoint),
    firstPerson: createInitialFirstPerson(level.spawnViewpoint),
    player,
    camera: createInitialCamera(player.pos),
    timeOfDay: createInitialTimeOfDay(),
    entities,
    puzzleState,
    inventory,
    worldMap: createInitialWorldMap(resolvedRoomId),
    hud: createInitialHudState(),
    dot: createInitialDotState(player.pos),
    events: [],
    lastStateHash: 0,
    endingTimer: 0,
  };

  prevAxisMap.set(state, { moveX: 0, moveY: 0 });
  state.lastStateHash = hashSimState(state);
  return state;
}

function transitionScreen(state: SimState, to: GameScreen): void {
  if (state.screen === to) return;
  const from = state.screen;
  state.screen = to;
  state.events.push({ type: 'screen_change', from, to });
}

function handleScreenInputs(state: SimState, input: InputFrame): boolean {
  if (state.screen === 'playing') {
    if (input.pausePressed) {
      transitionScreen(state, 'paused');
      return true;
    }
    if (input.mapPressed) {
      state.worldMap.selectedRoomId = state.roomId;
      transitionScreen(state, 'map');
      return true;
    }
    if (input.inventoryPressed) {
      transitionScreen(state, 'inventory');
      return true;
    }
    return false;
  }

  if (state.screen === 'paused') {
    if (input.pausePressed) {
      transitionScreen(state, 'playing');
    }
    return true;
  }

  if (state.screen === 'map') {
    if (input.mapPressed || input.pausePressed) {
      transitionScreen(state, 'playing');
      return true;
    }
    const rotX = Math.abs(input.lookX) > 0.05 ? input.lookX : input.moveX;
    const rotY = Math.abs(input.lookY) > 0.05 ? input.lookY : input.moveY;
    state.worldMap.yaw = (state.worldMap.yaw + rotX * 2.0 * SIM_DT + TWO_PI) % TWO_PI;
    state.worldMap.pitch = clamp(state.worldMap.pitch + rotY * 1.5 * SIM_DT, -1.1, 1.1);
    const zoomCount = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE.length;
    if (input.zoomInPressed) {
      state.worldMap.zoomIndex = Math.min(zoomCount - 1, state.worldMap.zoomIndex + 1);
    }
    if (input.zoomOutPressed) {
      state.worldMap.zoomIndex = Math.max(0, state.worldMap.zoomIndex - 1);
    }
    return true;
  }

  if (state.screen === 'inventory') {
    if (input.inventoryPressed || input.pausePressed) {
      transitionScreen(state, 'playing');
    }
    return true;
  }

  if (state.screen === 'telescope') {
    if (input.pausePressed || input.actionPressed) {
      transitionScreen(state, 'playing');
    }
    return true;
  }

  if (state.screen === 'ending_32' || state.screen === 'ending_64') {
    state.endingTimer += SIM_DT;
    return true;
  }

  return true;
}

function emitDiscreteCodeInputs(
  state: SimState,
  level: LevelDef,
  input: InputFrame,
  world: WorldProvider,
): void {
  let prev = prevAxisMap.get(state);
  if (!prev) {
    prev = { moveX: 0, moveY: 0 };
    prevAxisMap.set(state, prev);
  }

  const codes: CodeInput[] = [];
  if (input.moveY > 0.6 && prev.moveY <= 0.6) codes.push('Up');
  if (input.moveY < -0.6 && prev.moveY >= -0.6) codes.push('Down');
  if (input.moveX < -0.6 && prev.moveX >= -0.6) codes.push('Left');
  if (input.moveX > 0.6 && prev.moveX <= 0.6) codes.push('Right');
  if (input.rotateLeftPressed) codes.push('SpinLeft');
  if (input.rotateRightPressed) codes.push('SpinRight');
  if (input.jumpPressed) codes.push('Jump');

  prev.moveX = input.moveX;
  prev.moveY = input.moveY;

  for (let i = 0; i < codes.length; i++) {
    world.recordCodeInput(state, level, codes[i]!);
  }
}

function checkHudEvents(state: SimState, events: readonly SimEvent[]): void {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    switch (ev.type) {
      case 'collect_bit':
        triggerHudReveal(
          state.hud,
          ev.assembledCube ? 'GOLDEN CUBE ASSEMBLED!' : `CUBE BIT ${ev.bits}/8`,
        );
        break;
      case 'collect_cube':
        triggerHudReveal(state.hud, `GOLDEN CUBE (${ev.total})`);
        break;
      case 'collect_anticube':
        triggerHudReveal(state.hud, `ANTI-CUBE (${ev.total})`);
        break;
      case 'collect_key':
        triggerHudReveal(state.hud, `SKELETON KEY (${ev.total})`);
        break;
      case 'collect_artifact':
        triggerHudReveal(state.hud, `ARTIFACT: ${ev.artifactId.toUpperCase()}`);
        break;
      case 'collect_heart':
        triggerHudReveal(state.hud, `HEART CUBE (${ev.total})`);
        break;
      case 'find_owl':
        triggerHudReveal(state.hud, `OWL (${ev.total}/4)`);
        break;
      case 'door_enter':
        triggerHudReveal(state.hud);
        break;
      case 'jetpack_unlock':
        triggerHudReveal(state.hud, 'JETPACK UNLOCKED');
        break;
      case 'fez_awaken':
        triggerHudReveal(state.hud, 'THE FEZ AWAKENS');
        break;
      default:
        break;
    }
  }
}

export function stepSim(state: SimState, input: InputFrame, world: WorldProvider): void {
  state.events.length = 0;

  // Handle pause / map / inventory / title / ending screens
  if (handleScreenInputs(state, input)) {
    state.lastStateHash = hashSimState(state);
    return;
  }

  let level = world.getLevel(state.roomId);

  // Feed discrete code-machine / tetromino / jetpack inputs
  emitDiscreteCodeInputs(state, level, input, world);

  // Queue 90-degree orthographic spins (up to MAX_ROTATION_QUEUE = 2)
  if (input.rotateLeftPressed) {
    queueViewRotation(state, level, -1);
  }
  if (input.rotateRightPressed) {
    queueViewRotation(state, level, 1);
  }

  // First-person 75-degree look toggle & aim
  updateFirstPerson(state, input, SIM_DT);

  // Advance active 0.45s cubic rotation spline
  const rotationCompleted = updateViewRotation(state, SIM_DT);

  // Spatial map for active room
  let spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);

  if (!state.viewRotation.active && !state.firstPerson.active) {
    let roomChanged = false;

    if (input.actionPressed) {
      const prevRoomId = state.roomId;
      const prevCarryId = state.player.carryingEntityId;
      const interacted = world.tryInteract(state, level, input);

      if (state.roomId !== prevRoomId) {
        roomChanged = true;
        level = world.getLevel(state.roomId);
        spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
        copyVec3(state.player.prevPos, state.player.pos);
        copyVec3(state.camera.center, {
          x: state.player.pos.x,
          y: state.player.pos.y + FEZ_CONSTANTS.CAMERA_FOLLOW.verticalOffset,
          z: state.player.pos.z,
        });
        copyVec3(state.camera.prevCenter, state.camera.center);
      } else if (interacted) {
        if (prevCarryId === null && state.player.carryingEntityId !== null) {
          state.player.action = 'Lift';
          state.player.actionTimer = 0;
          syncCarriedEntity(state);
        } else if (prevCarryId !== null && state.player.carryingEntityId === null) {
          state.player.action = 'Throw';
          state.player.actionTimer = 0;
        }
      } else {
        trySimCrateInteract(state, input);
      }
    }

    if (!roomChanged) {
      stepPlayerActions(state, input, level, spatial);
      updateDynamicEntities(state, spatial);
    }
  } else {
    // Freeze player motion smoothly during 0.45s rotation or FirstPerson inspection
    copyVec3(state.player.prevPos, state.player.pos);
    if (rotationCompleted) {
      const size = getPlayerSize(state.player);
      state.player.inBackground = computeInBackground(
        spatial,
        state.viewpoint,
        state.player.pos,
        size.y,
      );
      if (state.player.grounded) {
        const probe = resolveVerticalMovement(
          spatial,
          state.viewpoint,
          getLateral(state.player.pos, state.viewpoint),
          state.player.pos.y + 0.02,
          state.player.pos.y - 0.05,
          getDepth(state.player.pos, state.viewpoint),
          size.x * 0.5,
          size.y,
          false,
        );
        if (!probe.grounded) {
          state.player.grounded = false;
          state.player.fallStartY = state.player.pos.y;
        } else if (probe.support) {
          state.player.pos.y = probe.y;
          state.player.groundSurface = probe.support.trile.def.surfaceType;
        }
      }
    }
  }

  // World-level puzzle, collectible, switch, and timer tick
  world.updateWorldTick(state, level, input);

  // Sync HUD auto-fade triggers from any emitted events
  checkHudEvents(state, state.events);

  // Advance day/night clock, camera follow, HUD fade, and Dot orbit
  updateTimeOfDay(state.timeOfDay, SIM_DT);
  updateCamera(state, input, SIM_DT);
  updateHud(state.hud, SIM_DT);
  updateDotCompanion(state.dot, state.player, state.viewpoint, SIM_DT);

  // Keep player lastSafePos sane if room changed
  if (!Number.isFinite(state.player.pos.x) || !Number.isFinite(state.player.pos.y)) {
    copyVec3(state.player.pos, cloneVec3(level.spawn));
  }

  state.tick += 1;
  state.lastStateHash = hashSimState(state);
}
