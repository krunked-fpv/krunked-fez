import { describe, expect, it } from 'vitest';
import {
  COLLISION_TYPES,
  FEZ_CONSTANTS,
  createEmptyInputFrame,
  type CodeInput,
  type LevelDef,
  type OrthoViewpoint,
  type SimState,
  type TrileSetId,
} from '../src/contracts/index.ts';
import { ALL_TRILE_DEFS, TRILE_DEFS, getTrileDef } from '../src/data/triles.ts';
import { SKIES, getSkyPalette, sampleSkyColors } from '../src/data/skies.ts';
import { ALL_LEVELS, WAVE1_FLAGSHIP_LEVELS } from '../src/data/levels/index.ts';
import { createWorldProvider } from '../src/sim/world.ts';
import {
  ALT_BELL_OBELISK_CODE,
  checkBellPuzzle,
  checkCodeBuffer,
} from '../src/sim/puzzles.ts';
import { collectItem } from '../src/sim/progression.ts';
import { findShortestRoomPath, getMapGraphInfo } from '../src/sim/mapTree.ts';

function makeTestSimState(roomId = 'villageville_3d'): SimState {
  const world = createWorldProvider();
  const level = world.getLevel(roomId);

  const state: SimState = {
    tick: 0,
    rngState: 1337,
    screen: 'playing',
    roomId: level.id,
    viewpoint: level.spawnViewpoint,
    targetViewpoint: level.spawnViewpoint,
    viewRotation: {
      active: false,
      fromViewpoint: level.spawnViewpoint,
      toViewpoint: level.spawnViewpoint,
      fromYaw: 0,
      toYaw: 0,
      currentYaw: 0,
      progress: 1,
      direction: 0,
      queue: [],
    },
    firstPerson: { active: false, yaw: 0, pitch: 0 },
    player: {
      pos: { ...level.spawn },
      prevPos: { ...level.spawn },
      vel: { x: 0, y: 0, z: 0 },
      facing: 1,
      action: 'Idle',
      prevAction: 'Idle',
      actionTimer: 0,
      animFrame: 0,
      grounded: true,
      groundSurface: 'stone',
      inBackground: false,
      onWater: false,
      submergedRatio: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpHoldTimer: 0,
      jumpStartY: level.spawn.y,
      runTimer: 0,
      fallStartY: level.spawn.y,
      lastSafePos: { ...level.spawn },
      lastSafeViewpoint: level.spawnViewpoint,
      carryingEntityId: null,
      carryingHeavy: false,
      hurtTimer: 0,
      invulnerableTimer: 0,
      jetpackUnlocked: false,
      jetpackActive: false,
      fezAwakened: false,
      climbTargetPos: null,
      ledgePos: null,
      ledgeFace: null,
      dropDownTimer: 0,
      teeterDir: 0,
      doorCooldown: 0,
      stepAccum: 0,
      swimPulseTimer: 0,
    },
    camera: {
      center: { x: level.spawn.x, y: level.spawn.y + 1.5, z: level.spawn.z },
      prevCenter: { x: level.spawn.x, y: level.spawn.y + 1.5, z: level.spawn.z },
      viewableWidth: FEZ_CONSTANTS.DEFAULT_VIEWABLE_WIDTH,
      zoom: 1,
      shakeTimer: 0,
      shakeIntensity: 0,
      panOffset: { x: 0, y: 0 },
    },
    timeOfDay: {
      hours: 12,
      dayFraction: 0.5,
      phase: 'Day',
      timeFactor: FEZ_CONSTANTS.TIME_FACTOR_DEFAULT,
      frozen: false,
    },
    entities: [],
    puzzleState: {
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
    },
    inventory: {
      goldenCubes: 0,
      cubeBits: 0,
      antiCubes: 0,
      keys: 0,
      artifacts: [],
      heartCubes: 0,
      owls: [],
      collectedIds: [],
      visitedRooms: [level.id],
      completedRooms: [],
      ngPlusUnlocked: false,
      ending32Seen: false,
      ending64Seen: false,
    },
    worldMap: {
      selectedRoomId: level.id,
      zoomIndex: 2,
      yaw: 0.45,
      pitch: 0.35,
    },
    hud: {
      visibilityTimer: 0,
      alpha: 0,
      lastCollectLabel: '',
    },
    dot: {
      pos: { x: level.spawn.x - 1, y: level.spawn.y + 1.5, z: level.spawn.z },
      prevPos: { x: level.spawn.x - 1, y: level.spawn.y + 1.5, z: level.spawn.z },
      orbitAngle: 0,
      speaking: false,
      message: '',
      messageTimer: 0,
    },
    events: [],
    lastStateHash: 0,
    endingTimer: 0,
  };

  state.entities = world.createInitialEntities(level, state.puzzleState, state.inventory);
  return state;
}

function hasSolidTop(collision: string): boolean {
  return (
    collision === 'AllSides' ||
    collision === 'TopOnly' ||
    collision === 'TopNoStraightLedge'
  );
}

describe('Trile & Sky Data Catalogs', () => {
  it('covers all 16 TrileSetId biome themes with 64+ distinct IDs and all collision types', () => {
    expect(ALL_TRILE_DEFS.length).toBeGreaterThanOrEqual(64);

    const allSets: TrileSetId[] = [
      'standard',
      'tree',
      'industrial',
      'new_mines',
      'sewer',
      'lava',
      'grave',
      'zu',
      'pyramid',
      'xu',
      'cmycave',
      'village',
      'coastal',
      'bell',
      'observatory',
      'clock',
    ];
    const coveredSets = new Set(ALL_TRILE_DEFS.map((d) => d.set));
    for (const setId of allSets) {
      expect(coveredSets.has(setId)).toBe(true);
    }

    const coveredCollisions = new Set(ALL_TRILE_DEFS.map((d) => d.collision));
    for (const c of COLLISION_TYPES) {
      expect(coveredCollisions.has(c)).toBe(true);
    }

    // Distinct IDs & lookup consistency
    const ids = new Set(ALL_TRILE_DEFS.map((d) => d.id));
    expect(ids.size).toBe(ALL_TRILE_DEFS.length);
    for (const def of ALL_TRILE_DEFS) {
      expect(TRILE_DEFS[def.id]).toBe(def);
      expect(getTrileDef(def.id)).toBe(def);
    }

    // Climb faces defined on Ladder and Vine triles
    const climbables = ALL_TRILE_DEFS.filter(
      (d) => d.actorType === 'Ladder' || d.actorType === 'Vine',
    );
    expect(climbables.length).toBeGreaterThanOrEqual(6);
    for (const c of climbables) {
      expect(c.climbFaces && c.climbFaces.length > 0).toBe(true);
    }
  });

  it('defines distinct 4-phase Dawn/Day/Dusk/Night sky palettes across biomes', () => {
    const requiredSkies = [
      'village_sky',
      'nature_sky',
      'bell_sky',
      'industrial_sky',
      'sewer_sky',
      'lava_sky',
      'graveyard_sky',
      'zu_sky',
      'observatory_sky',
      'clock_sky',
      'memory_sky',
    ];

    for (const skyId of requiredSkies) {
      const sky = getSkyPalette(skyId);
      expect(SKIES[skyId]).toBeDefined();
      expect(sky.id).toBe(skyId);
      // Distinct zenith shifts across all 4 day phases
      expect(sky.Day.zenith).not.toBe(sky.Night.zenith);
      expect(sky.Dawn.horizon).not.toBe(sky.Night.horizon);
      expect(sky.Dusk.sun).not.toBe(sky.Day.sun);
      expect(sky.phases.Day).toEqual(sky.Day);
      expect(sky.phases.Night).toEqual(sky.Night);
    }

    const noon = sampleSkyColors('village_sky', 0.5);
    const midnight = sampleSkyColors('village_sky', 0.0);
    expect(noon.zenith).toBe(getSkyPalette('village_sky').Day.zenith);
    expect(midnight.zenith).toBe(getSkyPalette('village_sky').Night.zenith);
  });
});

describe('Wave 1 Flagship Rooms — Grounding, Geometry & Reachability', () => {
  const world = createWorldProvider();

  it('exposes all 3 flagship rooms with unique trile coords and grounded spawns/doors/entities', () => {
    const roomIds = ['villageville_3d', 'nature_hub', 'bell_tower'];
    expect(WAVE1_FLAGSHIP_LEVELS.map((l) => l.id)).toEqual(roomIds);
    expect(ALL_LEVELS.length).toBeGreaterThanOrEqual(3);
    for (const id of roomIds) {
      expect(ALL_LEVELS.some((l) => l.id === id)).toBe(true);
    }

    for (const roomId of roomIds) {
      expect(world.hasLevel(roomId)).toBe(true);
      const level = world.getLevel(roomId);
      const spatial = world.buildSpatialMap(level);

      // No duplicate trile coordinates
      const seen = new Set<string>();
      for (const t of level.triles) {
        const key = `${t.x},${t.y},${t.z}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }

      // Spawn sits directly on solid floor and does NOT clip into AllSides block
      const spawnFloor = spatial.get(level.spawn.x, level.spawn.y - 1, level.spawn.z);
      expect(spawnFloor, `${roomId} spawn floor missing`).toBeDefined();
      expect(hasSolidTop(spawnFloor!.def.collision)).toBe(true);
      const spawnBody = spatial.get(level.spawn.x, level.spawn.y, level.spawn.z);
      expect(spawnBody?.def.collision).not.toBe('AllSides');

      // Every door has a valid target room/door, grounded floor, and clear standing space
      for (const door of level.doors) {
        expect(world.hasLevel(door.targetRoom)).toBe(true);
        const target = world.getLevel(door.targetRoom);
        expect(target.doors.some((d) => d.id === door.targetDoorId)).toBe(true);

        const doorFloor = spatial.get(door.x, door.y - 1, door.z);
        expect(doorFloor, `${roomId} door ${door.id} floor missing`).toBeDefined();
        expect(hasSolidTop(doorFloor!.def.collision)).toBe(true);

        const doorBody = spatial.get(door.x, door.y, door.z);
        expect(doorBody?.def.collision).not.toBe('AllSides');
      }

      // Every placed entity has solid floor at floor(y)-1 and does not clip into AllSides
      for (const ent of level.entities) {
        const baseY = Math.floor(ent.y);
        const floor = spatial.get(ent.x, baseY - 1, ent.z);
        expect(floor, `${roomId} entity ${ent.id} floor missing`).toBeDefined();
        expect(hasSolidTop(floor!.def.collision)).toBe(true);

        const occupying = spatial.get(ent.x, baseY, ent.z);
        expect(
          occupying?.def.collision,
          `${roomId} entity ${ent.id} clips AllSides`,
        ).not.toBe('AllSides');
      }
    }
  });

  it('has signature diorama features in villageville_3d, nature_hub, and bell_tower', () => {
    const village = world.getLevel('villageville_3d');
    const villageSpatial = world.buildSpatialMap(village);

    // 1. Foreground stone pillar at (11, 4, 15) stands in front of walkway z=13
    const pillarCol = villageSpatial.getColumn('Front', 11, 4);
    expect(pillarCol.length).toBeGreaterThan(0);
    expect(pillarCol[0]!.depth).toBe(15);
    expect(pillarCol[0]!.depth).toBeGreaterThan(village.spawn.z);

    // 2. Orthographic perspective bridge: Ledge A at (14, 6, 10) and Shrine Ledge B at (15, 6, 4)
    const ledgeA = villageSpatial.getColumn('Front', 14, 6);
    const ledgeB = villageSpatial.getColumn('Front', 15, 6);
    expect(ledgeA.length).toBeGreaterThan(0);
    expect(ledgeB.length).toBeGreaterThan(0);
    expect(ledgeA[0]!.instance.z).toBe(10);
    expect(ledgeB[0]!.instance.z).toBe(4);
    expect(Math.abs(ledgeA[0]!.instance.z - ledgeB[0]!.instance.z)).toBe(6);

    // 3. 8 Cube Shards + 1 Golden Cube + FezPedestal + Crate
    expect(village.entities.filter((e) => e.type === 'CubeShard').length).toBe(8);
    expect(village.entities.filter((e) => e.type === 'GoldenCube').length).toBe(1);
    expect(village.entities.some((e) => e.type === 'FezPedestal')).toBe(true);
    expect(village.entities.some((e) => e.type === 'PickupCrate')).toBe(true);

    // 4. Nature Hub water, waterfall curtain, Warp Gate #1, Treasure Chest, 8 shards
    const nature = world.getLevel('nature_hub');
    expect(nature.liquidType).toBe('Water');
    expect(nature.liquidHeight).toBeCloseTo(2.2, 5);
    expect(nature.hasWarpGate).toBe(true);
    expect(nature.bgPlanes.some((p) => p.kind === 'waterfall')).toBe(true);
    expect(nature.artObjects.some((a) => a.kind === 'warp_gate')).toBe(true);
    expect(nature.entities.some((e) => e.type === 'TreasureChest')).toBe(true);
    expect(nature.entities.filter((e) => e.type === 'CubeShard').length).toBe(8);

    // 5. Bell Tower ladders, vine walls, WeightSwitch+Crate, Bell, TetrominoObelisk
    const bell = world.getLevel('bell_tower');
    const bellSpatial = world.buildSpatialMap(bell);
    expect(bellSpatial.allTriles().some((t) => t.def.actorType === 'Ladder')).toBe(true);
    expect(bellSpatial.allTriles().some((t) => t.def.actorType === 'Vine')).toBe(true);
    expect(bell.entities.some((e) => e.type === 'WeightSwitch')).toBe(true);
    expect(bell.entities.some((e) => e.type === 'PickupCrate')).toBe(true);
    expect(bell.entities.some((e) => e.type === 'Bell')).toBe(true);
    expect(bell.entities.some((e) => e.type === 'TetrominoObelisk')).toBe(true);
  });
});

describe('buildSpatialMap().getColumn() Front-to-Back Sorting Across All 4 Viewpoints', () => {
  const world = createWorldProvider();

  it('sorts columns strictly descending in depth (frontmost first) for Front, Right, Back, and Left', () => {
    const syntheticLevel: LevelDef = {
      ...world.getLevel('villageville_3d'),
      id: 'synthetic_ortho_test',
      triles: [
        // Same Front/Back column (x=5, y=2) at z=2, 7, 14
        { x: 5, y: 2, z: 2, trileId: 1, phi: 0 },
        { x: 5, y: 2, z: 14, trileId: 1, phi: 0 },
        { x: 5, y: 2, z: 7, trileId: 1, phi: 0 },
        // Same Right/Left column (z=7, y=2) at x=1, 5, 11
        { x: 1, y: 2, z: 7, trileId: 2, phi: 0 },
        { x: 11, y: 2, z: 7, trileId: 2, phi: 0 },
      ],
    };

    const map = world.buildSpatialMap(syntheticLevel);

    // Front: lat = x = 5, depth = z -> descending: 14, 7, 2
    const frontCol = map.getColumn('Front', 5, 2);
    expect(frontCol.map((t) => t.depth)).toEqual([14, 7, 2]);
    expect(frontCol.map((t) => t.instance.z)).toEqual([14, 7, 2]);

    // Back: lat = -x = -5, depth = -z -> descending: -2, -7, -14 (z=2 is frontmost!)
    const backCol = map.getColumn('Back', -5, 2);
    expect(backCol.map((t) => t.depth)).toEqual([-2, -7, -14]);
    expect(backCol.map((t) => t.instance.z)).toEqual([2, 7, 14]);

    // Right: lat = -z = -7, depth = x -> descending: 11, 5, 1
    const rightCol = map.getColumn('Right', -7, 2);
    expect(rightCol.map((t) => t.depth)).toEqual([11, 5, 1]);
    expect(rightCol.map((t) => t.instance.x)).toEqual([11, 5, 1]);

    // Left: lat = z = 7, depth = -x -> descending: -1, -5, -11 (x=1 is frontmost!)
    const leftCol = map.getColumn('Left', 7, 2);
    expect(leftCol.map((t) => t.depth)).toEqual([-1, -5, -11]);
    expect(leftCol.map((t) => t.instance.x)).toEqual([1, 5, 11]);
  });

  it('maintains front-to-back monotonic depth order on every real room column', () => {
    const viewpoints: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];
    for (const level of ALL_LEVELS) {
      const map = world.buildSpatialMap(level);
      for (const vp of viewpoints) {
        for (let lat = -25; lat <= 25; lat += 1) {
          for (let y = 0; y <= level.size.y; y += 1) {
            const col = map.getColumn(vp, lat, y);
            for (let i = 1; i < col.length; i += 1) {
              expect(col[i - 1]!.depth).toBeGreaterThan(col[i]!.depth);
            }
          }
        }
      }
    }
  });
});

describe('Puzzle Mechanics, Collectibles & Room Transitions', () => {
  const world = createWorldProvider();

  it('solves the 4-Face Bell Tower 1-3-6-10 puzzle and summons an Anti-Cube', () => {
    expect(checkBellPuzzle({ Front: 1, Right: 3, Back: 6, Left: 10 })).toBe(true);
    expect(checkBellPuzzle({ Front: 1, Right: 2, Back: 6, Left: 10 })).toBe(false);
    expect(checkBellPuzzle({ Front: 2, Right: 3, Back: 6, Left: 10 })).toBe(false);

    const state = makeTestSimState('bell_tower');
    const level = world.getLevel('bell_tower');
    const bell = state.entities.find((e) => e.type === 'Bell')!;
    expect(bell).toBeDefined();

    // Stand right beside the bell
    state.player.pos = { x: bell.pos.x, y: bell.pos.y, z: bell.pos.z };
    const input = createEmptyInputFrame();

    const hits: Array<[OrthoViewpoint, number]> = [
      ['Front', 1],
      ['Right', 3],
      ['Back', 6],
      ['Left', 10],
    ];

    for (const [vp, count] of hits) {
      state.viewpoint = vp;
      for (let i = 0; i < count; i += 1) {
        expect(world.tryInteract(state, level, input)).toBe(true);
      }
    }

    expect(state.puzzleState.solvedPuzzles).toContain('bell_tower_1_3_6_10');
    const antiCube = state.entities.find((e) => e.type === 'AntiCube');
    expect(antiCube).toBeDefined();
    expect(state.events.some((e) => e.type === 'puzzle_solved')).toBe(true);

    // Walking on the bell terrace collects the summoned Anti-Cube
    world.updateWorldTick(state, level, input);
    expect(state.inventory.antiCubes).toBe(1);
    expect(antiCube!.collected).toBe(true);
  });

  it('triggers Tetromino Obelisk (primary & alt codes), Jetpack code, and 2.0s buffer timeout', () => {
    expect(
      checkCodeBuffer(['Left', 'Up', 'Right', 'Down', 'Left'], ['Up', 'Right', 'Down', 'Left']),
    ).toBe(true);
    expect(checkCodeBuffer(['Up', 'Right', 'Down'], ['Up', 'Right', 'Down', 'Left'])).toBe(false);

    // Primary Tetromino Obelisk code on bell_tower
    const state1 = makeTestSimState('bell_tower');
    const bellLevel = world.getLevel('bell_tower');
    const primarySeq: CodeInput[] = ['Up', 'Right', 'Down', 'Left'];
    for (const c of primarySeq) {
      world.recordCodeInput(state1, bellLevel, c);
    }
    expect(state1.puzzleState.solvedPuzzles).toContain('bell_tower_obelisk');
    expect(state1.entities.some((e) => e.id === 'anticube_bell_obelisk')).toBe(true);

    // Alternate spin sequence on bell_tower obelisk
    const state2 = makeTestSimState('bell_tower');
    for (const c of ALT_BELL_OBELISK_CODE) {
      world.recordCodeInput(state2, bellLevel, c);
    }
    expect(state2.puzzleState.solvedPuzzles).toContain('bell_tower_obelisk');
    expect(state2.entities.some((e) => e.id === 'anticube_bell_obelisk')).toBe(true);

    // Global JETPACK_CODE unlocks jetpack
    const state3 = makeTestSimState('villageville_3d');
    const village = world.getLevel('villageville_3d');
    expect(state3.player.jetpackUnlocked).toBe(false);
    for (const c of FEZ_CONSTANTS.JETPACK_CODE) {
      world.recordCodeInput(state3, village, c);
    }
    expect(state3.player.jetpackUnlocked).toBe(true);
    expect(state3.events.some((e) => e.type === 'jetpack_unlock')).toBe(true);

    // Global ACHIEVEMENT_CODE awards Anti-Cube
    for (const c of FEZ_CONSTANTS.ACHIEVEMENT_CODE) {
      world.recordCodeInput(state3, village, c);
    }
    expect(state3.inventory.antiCubes).toBe(1);

    // 2.0s code buffer timeout clears stale inputs
    world.recordCodeInput(state3, village, 'Up');
    expect(state3.puzzleState.codeBuffer.length).toBe(1);
    const emptyInput = createEmptyInputFrame();
    for (let i = 0; i < 125; i += 1) {
      world.updateWorldTick(state3, village, emptyInput);
    }
    expect(state3.puzzleState.codeBuffer.length).toBe(0);
    expect(state3.puzzleState.codeTimeout).toBe(0);
  });

  it('assembles 8 Cube Shards into 1 Golden Cube via collectItem and world proximity pickup', () => {
    // 1. Direct collectItem check
    const s1 = makeTestSimState('villageville_3d');
    for (let i = 1; i <= 7; i += 1) {
      const res = collectItem(s1, `test_bit_${i}`, 'CubeShard', { x: i, y: 4, z: 10 });
      expect(res.collected).toBe(true);
      expect(res.assembledCube).toBe(false);
      expect(s1.inventory.cubeBits).toBe(i);
      expect(s1.inventory.goldenCubes).toBe(0);
    }
    const eighth = collectItem(s1, 'test_bit_8', 'CubeShard', { x: 8, y: 4, z: 10 });
    expect(eighth.collected).toBe(true);
    expect(eighth.assembledCube).toBe(true);
    expect(s1.inventory.cubeBits).toBe(0);
    expect(s1.inventory.goldenCubes).toBe(1);

    // 2. Real proximity pickup of all 8 Cube Shards + shrine Golden Cube in villageville_3d
    const s2 = makeTestSimState('villageville_3d');
    const village = world.getLevel('villageville_3d');
    const input = createEmptyInputFrame();

    for (const shard of village.entities.filter((e) => e.type === 'CubeShard')) {
      s2.player.pos = { x: shard.x, y: shard.y - 0.5, z: shard.z };
      world.updateWorldTick(s2, village, input);
    }
    expect(s2.inventory.cubeBits).toBe(0);
    expect(s2.inventory.goldenCubes).toBe(1);

    // Collect floating shrine Golden Cube -> completes Village Island!
    const shrineCube = village.entities.find((e) => e.type === 'GoldenCube')!;
    s2.player.pos = { x: shrineCube.x, y: shrineCube.y - 0.5, z: shrineCube.z };
    world.updateWorldTick(s2, village, input);
    expect(s2.inventory.goldenCubes).toBe(2);
    expect(world.isRoomCompleted(s2, 'villageville_3d')).toBe(true);

    const mapInfo = getMapGraphInfo(world.getAllLevels(), s2);
    const villageNode = mapInfo.nodes.find((n) => n.roomId === 'villageville_3d')!;
    expect(villageNode.completed).toBe(true);
    expect(villageNode.borderColor).toBe(FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR);
  });

  it('supports Fez pedestal awakening, crate + WeightSwitch Golden Cube, and Treasure Chest', () => {
    // Fez pedestal
    const vState = makeTestSimState('villageville_3d');
    const village = world.getLevel('villageville_3d');
    const pedestal = village.entities.find((e) => e.type === 'FezPedestal')!;
    vState.player.pos = { x: pedestal.x, y: pedestal.y, z: pedestal.z };
    expect(world.tryInteract(vState, village, createEmptyInputFrame())).toBe(true);
    expect(vState.player.fezAwakened).toBe(true);
    expect(vState.events.some((e) => e.type === 'fez_awaken')).toBe(true);

    // Treasure Chest in nature_hub
    const nState = makeTestSimState('nature_hub');
    const nature = world.getLevel('nature_hub');
    const chest = nature.entities.find((e) => e.type === 'TreasureChest')!;
    nState.player.pos = { x: chest.x, y: chest.y, z: chest.z };
    expect(world.tryInteract(nState, nature, createEmptyInputFrame())).toBe(true);
    expect(nState.inventory.goldenCubes).toBe(1);
    expect(nState.events.some((e) => e.type === 'open_chest')).toBe(true);

    // Carryable Crate + WeightSwitch in bell_tower
    const bState = makeTestSimState('bell_tower');
    const bell = world.getLevel('bell_tower');
    const crate = bState.entities.find((e) => e.type === 'PickupCrate')!;
    const sw = bState.entities.find((e) => e.type === 'WeightSwitch')!;

    // Pick up crate
    bState.player.pos = { x: crate.pos.x, y: crate.pos.y, z: crate.pos.z };
    expect(world.tryInteract(bState, bell, createEmptyInputFrame())).toBe(true);
    expect(bState.player.carryingEntityId).toBe(crate.id);

    // Carry to WeightSwitch and gently place it down (moveY < -0.5)
    bState.player.pos = { x: sw.pos.x - 0.7, y: sw.pos.y, z: sw.pos.z };
    bState.player.facing = 1;
    const placeInput = { ...createEmptyInputFrame(), moveY: -1 };
    expect(world.tryInteract(bState, bell, placeInput)).toBe(true);
    expect(bState.player.carryingEntityId).toBeNull();

    // Tick so crate lands on switch and activates WeightSwitch -> spawns Golden Cube!
    for (let i = 0; i < 15; i += 1) {
      world.updateWorldTick(bState, bell, createEmptyInputFrame());
    }
    expect(crate.grounded).toBe(true);
    expect(crate.pos.y).toBe(4);
    expect(bState.puzzleState.solvedPuzzles).toContain('bell_weight_switch');
    expect(bState.entities.some((e) => e.id === 'cube_bell_weight_switch')).toBe(true);

    // Also test parabolic crate throw lands squarely on y=4 without sinking
    bState.player.pos = { x: crate.pos.x, y: crate.pos.y, z: crate.pos.z };
    expect(world.tryInteract(bState, bell, createEmptyInputFrame())).toBe(true);
    expect(world.tryInteract(bState, bell, createEmptyInputFrame())).toBe(true); // throw arc
    for (let i = 0; i < 60; i += 1) {
      world.updateWorldTick(bState, bell, createEmptyInputFrame());
    }
    expect(crate.grounded).toBe(true);
    expect(crate.pos.y).toBe(4);
  });

  it('transitions cleanly through doors between all 3 rooms and preserves connected MapGraphInfo', () => {
    const state = makeTestSimState('villageville_3d');
    const input = createEmptyInputFrame();

    // Village -> Nature Hub via door interaction
    const village = world.getLevel('villageville_3d');
    const vDoor = village.doors.find((d) => d.targetRoom === 'nature_hub')!;
    state.player.pos = { x: vDoor.x, y: vDoor.y, z: vDoor.z };
    state.player.doorCooldown = 0;
    expect(world.tryInteract(state, village, input)).toBe(true);
    expect(state.roomId).toBe('nature_hub');
    expect(state.inventory.visitedRooms).toContain('nature_hub');

    // Verify landed at target door in nature_hub
    const nature = world.getLevel('nature_hub');
    const nReturnDoor = nature.doors.find((d) => d.id === vDoor.targetDoorId)!;
    expect(state.player.pos).toEqual({
      x: nReturnDoor.x,
      y: nReturnDoor.y,
      z: nReturnDoor.z,
    });

    // Nature Hub -> Bell Tower via door interaction
    const nToBell = nature.doors.find((d) => d.targetRoom === 'bell_tower')!;
    state.player.pos = { x: nToBell.x, y: nToBell.y, z: nToBell.z };
    state.player.doorCooldown = 0;
    expect(world.tryInteract(state, nature, input)).toBe(true);
    expect(state.roomId).toBe('bell_tower');
    expect(state.inventory.visitedRooms).toContain('bell_tower');

    // Bell Tower -> Nature Hub -> Village Island return
    const bell = world.getLevel('bell_tower');
    const bToNature = bell.doors.find((d) => d.targetRoom === 'nature_hub')!;
    state.player.pos = { x: bToNature.x, y: bToNature.y, z: bToNature.z };
    state.player.doorCooldown = 0;
    expect(world.tryInteract(state, bell, input)).toBe(true);
    expect(state.roomId).toBe('nature_hub');

    // Map graph connectivity across flagship rooms (and full expanded MapTree)
    const graph = getMapGraphInfo(world.getAllLevels(), state);
    expect(graph.nodes.length).toBeGreaterThanOrEqual(3);
    expect(graph.totalVisited).toBe(3);
    expect(graph.warpGateRooms).toContain('nature_hub');
    expect(
      findShortestRoomPath(world.getAllLevels(), 'villageville_3d', 'bell_tower'),
    ).toEqual(['villageville_3d', 'nature_hub', 'bell_tower']);
  });
});
