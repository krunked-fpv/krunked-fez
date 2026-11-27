import { describe, expect, it } from 'vitest';
import {
  FEZ_CONSTANTS,
  createEmptyInputFrame,
  type CodeInput,
  type OrthoViewpoint,
  type SimState,
} from '../src/contracts/index.ts';
import { ALL_LEVELS } from '../src/data/levels/index.ts';
import { SKIES } from '../src/data/skies.ts';
import { createWorldProvider } from '../src/sim/world.ts';
import {
  CRUMBLE_RESPAWN_TICKS,
  CRUMBLE_TRIGGER_TICKS,
  LIGHTNING_PERIOD_TICKS,
  SPIN_BLOCK_PERIOD_TICKS,
  TELESCOPE_CODE_SEQUENCE,
} from '../src/sim/puzzles.ts';
import { tallyWorldCollectibles } from '../src/sim/progression.ts';
import { findShortestRoomPath, getMapGraphInfo } from '../src/sim/mapTree.ts';

const FLOATING_ACTOR_TYPES = new Set([
  'SpinBlock',
  'CrumbleBlock',
  'GeyserPlatform',
  'DestructibleWall',
  'BlackHole',
]);

function hasSolidTop(collision: string): boolean {
  return (
    collision === 'AllSides' ||
    collision === 'TopOnly' ||
    collision === 'TopNoStraightLedge'
  );
}

function makeTestSimState(roomId = 'villageville_3d'): SimState {
  const world = createWorldProvider();
  const level = world.getLevel(roomId);

  const state: SimState = {
    tick: 0,
    rngState: 202604,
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
      fezAwakened: true,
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

describe('Wave 2 — Full 24-Room, 6-Biome MapTree Connectivity & Grounding', () => {
  const world = createWorldProvider();

  it('contains all 24 symmetric rooms across 6 biomes, all reachable via BFS', () => {
    const expectedRoomIds = [
      // Biome 1 (Village)
      'gomez_house_2d',
      'villageville_3d',
      'boileroom',
      'school',
      // Biome 2 (Nature & Coast)
      'nature_hub',
      'waterfall',
      'lighthouse',
      'bell_tower',
      // Biome 3 (Industrial)
      'industrial_hub',
      'pivot_one',
      'spinning_plates',
      'mine_bomb_pillar',
      // Biome 4 (Sewer & Lava)
      'sewer_hub',
      'sewer_geyser',
      'sewer_pillars',
      'lava_fork',
      // Biome 5 (Graveyard & Forest)
      'graveyard_gate',
      'mausoleum',
      'crypt',
      'owl_tree',
      // Biome 6 (Ancient Zu & Memory Core)
      'zu_city_ruins',
      'observatory',
      'clock',
      'memory_core',
    ];

    expect(ALL_LEVELS.length).toBe(FEZ_CONSTANTS.COLLECTIBLE_TARGETS.rooms);
    expect(ALL_LEVELS.length).toBe(24);

    const uniqueIds = new Set(ALL_LEVELS.map((l) => l.id));
    expect(uniqueIds.size).toBe(24);
    for (const id of expectedRoomIds) {
      expect(world.hasLevel(id), `missing room ${id}`).toBe(true);
    }

    // BFS reachability from both gomez_house_2d and villageville_3d to every room
    for (const startRoom of ['gomez_house_2d', 'villageville_3d']) {
      for (const level of ALL_LEVELS) {
        const path = findShortestRoomPath(ALL_LEVELS, startRoom, level.id);
        expect(path, `no path from ${startRoom} to ${level.id}`).not.toBeNull();
        expect(path![0]).toBe(startRoom);
        expect(path![path!.length - 1]).toBe(level.id);
      }
    }

    const state = makeTestSimState('villageville_3d');
    const graph = getMapGraphInfo(ALL_LEVELS, state);
    expect(graph.nodes.length).toBe(24);
    expect(graph.edges.length).toBeGreaterThanOrEqual(23);
    expect(graph.warpGateRooms.length).toBe(FEZ_CONSTANTS.COLLECTIBLE_TARGETS.warpGates);
  });

  it('guarantees solid grounding, unique trile coords, valid skies, and bidirectional doors on all 24 rooms', () => {
    for (const level of ALL_LEVELS) {
      expect(SKIES[level.skyId], `${level.id} sky ${level.skyId}`).toBeDefined();

      // Unique trile coordinates
      const trileKeys = new Set<string>();
      for (const t of level.triles) {
        const key = `${t.x},${t.y},${t.z}`;
        expect(trileKeys.has(key), `${level.id} duplicate trile ${key}`).toBe(false);
        trileKeys.add(key);
      }

      const spatial = world.buildSpatialMap(level);

      // Spawn sits solidly on floor and does not clip AllSides
      const spawnFloor = spatial.get(level.spawn.x, level.spawn.y - 1, level.spawn.z);
      expect(spawnFloor, `${level.id} spawn floor missing`).toBeDefined();
      expect(hasSolidTop(spawnFloor!.def.collision), `${level.id} spawn floor not solid top`).toBe(true);
      const spawnBody = spatial.get(level.spawn.x, level.spawn.y, level.spawn.z);
      expect(spawnBody?.def.collision, `${level.id} spawn clips AllSides`).not.toBe('AllSides');

      // Every door is grounded, clear, and bidirectionally paired
      for (const door of level.doors) {
        expect(world.hasLevel(door.targetRoom), `${level.id} door ${door.id} bad target`).toBe(true);
        const target = world.getLevel(door.targetRoom);
        const backDoor = target.doors.find((d) => d.id === door.targetDoorId);
        expect(backDoor, `${level.id} door ${door.id} missing targetDoorId ${door.targetDoorId}`).toBeDefined();
        expect(backDoor!.targetRoom, `${level.id} door ${door.id} non-reciprocal`).toBe(level.id);

        const doorFloor = spatial.get(door.x, door.y - 1, door.z);
        expect(doorFloor, `${level.id} door ${door.id} floor missing`).toBeDefined();
        expect(hasSolidTop(doorFloor!.def.collision)).toBe(true);

        const doorBody = spatial.get(door.x, door.y, door.z);
        expect(doorBody?.def.collision, `${level.id} door ${door.id} clips AllSides`).not.toBe('AllSides');
      }

      // Every non-floating entity sits solidly on floor and does not clip AllSides
      for (const ent of level.entities) {
        if (FLOATING_ACTOR_TYPES.has(ent.type)) continue;
        const baseY = Math.floor(ent.y);
        const floor = spatial.get(ent.x, baseY - 1, ent.z);
        expect(floor, `${level.id} entity ${ent.id} floor missing at (${ent.x},${baseY - 1},${ent.z})`).toBeDefined();
        expect(hasSolidTop(floor!.def.collision)).toBe(true);

        const body = spatial.get(ent.x, baseY, ent.z);
        expect(body?.def.collision, `${level.id} entity ${ent.id} clips AllSides`).not.toBe('AllSides');
      }
    }
  });
});

describe('Wave 2 — Exact Collectible Economy Tally', () => {
  it('matches FEZ_CONSTANTS.COLLECTIBLE_TARGETS verbatim (32 GC + 32 AC + 4 Artifacts + 3 Hearts + 4 Owls + 5 WarpGates)', () => {
    const tally = tallyWorldCollectibles(ALL_LEVELS);
    const targets = FEZ_CONSTANTS.COLLECTIBLE_TARGETS;

    expect(tally.rooms).toBe(targets.rooms);
    expect(tally.cubeShards % targets.cubeBitsPerCube).toBe(0);
    expect(tally.cubeShards).toBe(128);
    expect(tally.assembledGoldenCubes).toBe(16);
    expect(tally.directGoldenCubes + tally.rewardGoldenCubes).toBe(16);
    expect(tally.totalGoldenCubes).toBe(targets.goldenCubes);

    expect(tally.gameWideCodeAntiCubes).toBe(2);
    expect(tally.directAntiCubes + tally.rewardAntiCubes).toBe(30);
    expect(tally.totalAntiCubes).toBe(targets.antiCubes);

    expect(tally.artifacts.length).toBe(targets.artifacts);
    expect(new Set(tally.artifacts)).toEqual(
      new Set(['tome', 'writing_cube', 'counting_cube', 'skull']),
    );

    expect(tally.heartCubes).toBe(targets.heartCubes);

    expect(tally.owls.length).toBe(targets.owls);
    expect(new Set(tally.owls)).toEqual(
      new Set(['owl_lighthouse', 'owl_waterfall', 'owl_graveyard', 'owl_windmill']),
    );

    expect(tally.warpGates.length).toBe(targets.warpGates);
    expect(new Set(tally.warpGates)).toEqual(
      new Set([
        'nature_hub',
        'industrial_hub',
        'sewer_hub',
        'graveyard_gate',
        'zu_city_ruins',
      ]),
    );
  });
});

describe('Wave 2 — Complete FEZ Puzzle Archetype Mechanics', () => {
  const world = createWorldProvider();
  const emptyInput = createEmptyInputFrame();

  it('supports gomez_house_2d 2D-only bedroom + Fez awakening + door to villageville_3d', () => {
    const bedroom = world.getLevel('gomez_house_2d');
    expect(bedroom.is2DOnly).toBe(true);

    const state = makeTestSimState('gomez_house_2d');
    state.player.fezAwakened = false;

    const pedestal = state.entities.find((e) => e.type === 'FezPedestal')!;
    expect(pedestal).toBeDefined();
    state.player.pos = { ...pedestal.pos };
    expect(world.tryInteract(state, bedroom, emptyInput)).toBe(true);
    expect(state.player.fezAwakened).toBe(true);
    expect(state.events.some((e) => e.type === 'fez_awaken')).toBe(true);

    // Advance speech and exit bedroom door to villageville_3d
    state.puzzleState.activeSpeech = null;
    const door = bedroom.doors.find((d) => d.targetRoom === 'villageville_3d')!;
    state.player.pos = { x: door.x, y: door.y, z: door.z };
    expect(world.tryInteract(state, bedroom, emptyInput)).toBe(true);
    expect(state.roomId).toBe('villageville_3d');
  });

  it('cycles ValveWheel sewerWaterOffset (0 -> -2.5 -> -5.0 -> 0), emits valve_turn, and spawns Anti-Cube', () => {
    const state = makeTestSimState('sewer_hub');
    const level = world.getLevel('sewer_hub');
    const valve = state.entities.find((e) => e.type === 'ValveWheel')!;
    expect(valve).toBeDefined();
    state.player.pos = { ...valve.pos };

    // Turn 1: 0 -> -2.5
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.sewerWaterOffset).toBe(-2.5);
    expect(state.events.some((e) => e.type === 'valve_turn' && e.newWaterOffset === -2.5)).toBe(true);

    // Turn 2: -2.5 -> -5.0 (solves sewer valve puzzle!)
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.sewerWaterOffset).toBe(-5.0);
    expect(state.puzzleState.solvedPuzzles).toContain('sewer_valve_drain');
    expect(state.entities.some((e) => e.id === 'anticube_sewer_valve')).toBe(true);

    // Turn 3: -5.0 -> 0
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.sewerWaterOffset).toBe(0);
  });

  it('rotates PivotPillar geometry in buildSpatialMap, emits pivot_turn, and solves at target alignment', () => {
    const state = makeTestSimState('pivot_one');
    const level = world.getLevel('pivot_one');
    const pivot = state.entities.find((e) => e.type === 'PivotPillar')!;
    expect(pivot).toBeDefined();
    state.player.pos = { ...pivot.pos };

    // Angle 0 (+X arm at x=11..13, y=3, z=10)
    const map0 = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(map0.get(12, 3, 10)).toBeDefined();
    expect(map0.get(8, 3, 10)).toBeUndefined();

    // Turn 1 -> angle 1 (Right / +Z)
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.pivotAngles['pivot_one']).toBe(1);
    expect(state.events.some((e) => e.type === 'pivot_turn' && e.angleSteps === 1)).toBe(true);

    // Turn 2 -> angle 2 (Back / -X): geometry now bridges West (x=7..9, y=3, z=10) & solves!
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.pivotAngles['pivot_one']).toBe(2);
    expect(state.puzzleState.solvedPuzzles).toContain('pivot_one_align');
    expect(state.entities.some((e) => e.id === 'anticube_pivot_one')).toBe(true);

    const map2 = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(map2.get(8, 3, 10)).toBeDefined();
    expect(map2.get(12, 3, 10)).toBeUndefined();
  });

  it('cycles SpinBlock solid/ghost every 180 ticks and reflects state in buildSpatialMap', () => {
    const state = makeTestSimState('spinning_plates');
    const level = world.getLevel('spinning_plates');
    const plateA = state.entities.find((e) => e.id === 'spin_plate_1')!; // phaseOffset 0
    const plateB = state.entities.find((e) => e.id === 'spin_plate_3')!; // phaseOffset 180

    // Tick 0: plateA solid, plateB ghost
    state.tick = 0;
    world.updateWorldTick(state, level, emptyInput);
    expect(plateA.stateValue).toBe(1);
    expect(plateB.stateValue).toBe(0);
    let spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(spatial.get(plateA.pos.x, plateA.pos.y, plateA.pos.z)).toBeDefined();
    expect(spatial.get(plateB.pos.x, plateB.pos.y, plateB.pos.z)).toBeUndefined();

    // Tick 180: flipped! plateA ghost, plateB solid
    state.tick = SPIN_BLOCK_PERIOD_TICKS;
    world.updateWorldTick(state, level, emptyInput);
    expect(plateA.stateValue).toBe(0);
    expect(plateB.stateValue).toBe(1);
    spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(spatial.get(plateA.pos.x, plateA.pos.y, plateA.pos.z)).toBeUndefined();
    expect(spatial.get(plateB.pos.x, plateB.pos.y, plateB.pos.z)).toBeDefined();
  });

  it('crumbles CrumbleBlock 45 ticks after standing and respawns 180 ticks later', () => {
    const state = makeTestSimState('mine_bomb_pillar');
    const level = world.getLevel('mine_bomb_pillar');
    const tile = state.entities.find((e) => e.type === 'CrumbleBlock')!;
    expect(tile).toBeDefined();
    expect(tile.active).toBe(true);

    // Stand on top of CrumbleBlock (top surface = tile.pos.y + 1)
    state.player.pos = { x: tile.pos.x, y: tile.pos.y + 1, z: tile.pos.z };
    state.player.grounded = true;
    world.updateWorldTick(state, level, emptyInput);
    expect(tile.stateValue).toBe(1); // triggered!

    // Step off and advance 45 ticks -> crumbles!
    state.player.pos = { ...level.spawn };
    for (let i = 0; i < CRUMBLE_TRIGGER_TICKS; i += 1) {
      world.updateWorldTick(state, level, emptyInput);
    }
    expect(tile.active).toBe(false);
    const crumbledMap = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(crumbledMap.get(tile.pos.x, tile.pos.y, tile.pos.z)).toBeUndefined();

    // Advance 180 ticks -> respawns!
    for (let i = 0; i < CRUMBLE_RESPAWN_TICKS; i += 1) {
      world.updateWorldTick(state, level, emptyInput);
    }
    expect(tile.active).toBe(true);
    const respawnedMap = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(respawnedMap.get(tile.pos.x, tile.pos.y, tile.pos.z)).toBeDefined();
  });

  it('oscillates GeyserPlatform deterministically and updates spatial platform elevation', () => {
    const state = makeTestSimState('sewer_geyser');
    const level = world.getLevel('sewer_geyser');
    const geyser = state.entities.find((e) => e.id === 'geyser_plat_1')!;
    const baseY = geyser.homePos.y;

    state.tick = 0;
    world.updateWorldTick(state, level, emptyInput);
    expect(geyser.pos.y).toBeCloseTo(baseY, 5);

    state.tick = 120; // peak of 240-tick cycle (+3.0 triles)
    world.updateWorldTick(state, level, emptyInput);
    expect(geyser.pos.y).toBeCloseTo(baseY + 3.0, 5);

    const spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(spatial.get(geyser.pos.x, Math.round(geyser.pos.y), geyser.pos.z)).toBeDefined();
  });

  it('blasts DestructibleWall with thrown Bomb, emits bomb_explode, and reveals Anti-Cube', () => {
    const state = makeTestSimState('mine_bomb_pillar');
    const level = world.getLevel('mine_bomb_pillar');
    const bomb = state.entities.find((e) => e.type === 'Bomb')!;
    const wall = state.entities.find((e) => e.type === 'DestructibleWall')!;
    expect(bomb).toBeDefined();
    expect(wall).toBeDefined();
    expect(wall.active).toBe(true);

    // Pick up Bomb
    state.player.pos = { ...bomb.pos };
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.player.carryingEntityId).toBe(bomb.id);

    // Carry next to DestructibleWall and throw it!
    state.player.pos = { x: wall.pos.x - 1.2, y: wall.pos.y, z: wall.pos.z };
    state.player.facing = 1;
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(bomb.stateValue).toBe(1);

    // Tick until detonation
    for (let i = 0; i < 60; i += 1) {
      world.updateWorldTick(state, level, emptyInput);
    }

    expect(wall.active).toBe(false);
    expect(wall.stateValue).toBe(1);
    expect(state.events.some((e) => e.type === 'bomb_explode')).toBe(true);
    expect(state.puzzleState.solvedPuzzles).toContain('mine_bomb_wall');
    expect(state.entities.some((e) => e.id === 'anticube_mine_bomb')).toBe(true);

    const spatial = world.buildSpatialMap(level, state.puzzleState.pivotAngles, state.entities);
    expect(spatial.get(wall.pos.x, wall.pos.y, wall.pos.z)).toBeUndefined();
  });

  it('rotates Mausoleum Tombstones to targetFace and spawns Anti-Cube', () => {
    const state = makeTestSimState('mausoleum');
    const level = world.getLevel('mausoleum');
    const tombstones = state.entities.filter((e) => e.type === 'Tombstone');
    expect(tombstones.length).toBe(4);

    for (const tomb of tombstones) {
      state.player.pos = { ...tomb.pos };
      let guard = 0;
      while (tomb.face !== tomb.targetFace && guard < 4) {
        expect(world.tryInteract(state, level, emptyInput)).toBe(true);
        guard += 1;
      }
      expect(tomb.face).toBe(tomb.targetFace);
    }

    expect(state.puzzleState.solvedPuzzles).toContain('mausoleum_tombstones');
    expect(state.entities.some((e) => e.id === 'anticube_mausoleum_tombstones')).toBe(true);
  });

  it('advances Crypt 4-lantern sequence and spawns Anti-Cube at cryptProgress === 4', () => {
    const state = makeTestSimState('crypt');
    const level = world.getLevel('crypt');
    const lanterns = state.entities
      .filter((e) => e.type === 'Lantern')
      .sort((a, b) => a.phaseOffset - b.phaseOffset);
    expect(lanterns.length).toBe(4);

    // Interacting out of order (lantern #2 first) resets progress cleanly to 0
    state.player.pos = { ...lanterns[1]!.pos };
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.cryptProgress).toBe(0);

    // Correct compass order 1 -> 2 -> 3 -> 4
    for (let i = 0; i < lanterns.length; i += 1) {
      state.player.pos = { ...lanterns[i]!.pos };
      expect(world.tryInteract(state, level, emptyInput)).toBe(true);
      expect(state.puzzleState.cryptProgress).toBe(i + 1);
    }

    expect(state.puzzleState.solvedPuzzles).toContain('crypt_lantern_maze');
    expect(state.entities.some((e) => e.id === 'anticube_crypt_maze')).toBe(true);
  });

  it('records all 4 Owls across biomes and unlocks Owl Sanctuary Anti-Cube in owl_tree', () => {
    const state = makeTestSimState('lighthouse');
    const owlRooms = ['lighthouse', 'waterfall', 'graveyard_gate', 'industrial_hub'];

    for (const roomId of owlRooms) {
      world.transitionToRoom(state, roomId);
      const lvl = world.getLevel(roomId);
      const owl = state.entities.find((e) => e.type === 'Owl')!;
      expect(owl, `missing owl in ${roomId}`).toBeDefined();
      state.player.pos = { ...owl.pos };
      expect(world.tryInteract(state, lvl, emptyInput)).toBe(true);
      state.puzzleState.activeSpeech = null;
    }

    expect(state.inventory.owls.length).toBe(4);

    // Transition to owl_tree and unlock Owl Sanctuary Anti-Cube
    world.transitionToRoom(state, 'owl_tree');
    const owlTree = world.getLevel('owl_tree');
    world.updateWorldTick(state, owlTree, emptyInput);

    expect(state.puzzleState.solvedPuzzles).toContain('owl_sanctuary');
    expect(state.entities.some((e) => e.id === 'anticube_owl_sanctuary')).toBe(true);
  });

  it('opens Observatory Telescope screen and solves RTLTLTRTRTLT binary star code', () => {
    const state = makeTestSimState('observatory');
    const level = world.getLevel('observatory');
    const scope = state.entities.find((e) => e.type === 'Telescope')!;
    expect(scope).toBeDefined();

    state.player.pos = { ...scope.pos };
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.screen).toBe('telescope');

    state.screen = 'playing';
    for (const c of TELESCOPE_CODE_SEQUENCE) {
      world.recordCodeInput(state, level, c);
    }
    expect(state.puzzleState.solvedPuzzles).toContain('observatory_telescope');
    expect(state.entities.some((e) => e.id === 'anticube_observatory_telescope')).toBe(true);
  });

  it('aligns all 4 Clock Tower hands (second/minute/hour/day) for 4 Anti-Cubes', () => {
    const state = makeTestSimState('clock');
    const level = world.getLevel('clock');
    expect(level.isClockTower).toBe(true);

    const kinds: Array<'second' | 'minute' | 'hour' | 'day'> = [
      'second',
      'minute',
      'hour',
      'day',
    ];
    for (const kind of kinds) {
      const hand = state.entities.find(
        (e) => e.type === 'ClockHand' && e.clockHandKind === kind,
      )!;
      expect(hand).toBeDefined();
      state.player.pos = { ...hand.pos };
      expect(world.tryInteract(state, level, emptyInput)).toBe(true);
      expect(state.puzzleState.clockHandsSolved[kind]).toBe(true);
      expect(state.entities.some((e) => e.id === `anticube_clock_${kind}`)).toBe(true);
    }
  });

  it('solves Ancient Zu TuningFork & CodeMachine for their Anti-Cubes', () => {
    const state = makeTestSimState('zu_city_ruins');
    const level = world.getLevel('zu_city_ruins');

    // TuningFork via interaction
    const fork = state.entities.find((e) => e.type === 'TuningFork')!;
    state.player.pos = { ...fork.pos };
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.solvedPuzzles).toContain('zu_tuning_fork');
    expect(state.entities.some((e) => e.id === 'anticube_zu_tuningfork')).toBe(true);

    // CodeMachine via code sequence
    const machine = state.entities.find((e) => e.type === 'CodeMachine')!;
    for (const c of machine.codeSequence as readonly CodeInput[]) {
      world.recordCodeInput(state, level, c);
    }
    expect(state.puzzleState.solvedPuzzles).toContain('zu_code_machine');
    expect(state.entities.some((e) => e.id === 'anticube_zu_codemachine')).toBe(true);
  });

  it('activates HeartAltar with 3 Heart Cubes, Stargate 32/64 endings, and BlackHole suffer in memory_core', () => {
    const state = makeTestSimState('memory_core');
    const level = world.getLevel('memory_core');

    // HeartAltar with < 3 hearts
    const altar = state.entities.find((e) => e.type === 'HeartAltar')!;
    state.player.pos = { ...altar.pos };
    state.inventory.heartCubes = 2;
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.heartAltarLit).toBe(2);
    expect(state.puzzleState.solvedPuzzles).not.toContain('temple_of_love_heart_altar');

    // HeartAltar with 3 hearts -> lights 3 & emits puzzle_solved
    state.inventory.heartCubes = 3;
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.puzzleState.heartAltarLit).toBe(3);
    expect(state.puzzleState.solvedPuzzles).toContain('temple_of_love_heart_altar');
    expect(
      state.events.some(
        (e) => e.type === 'puzzle_solved' && e.puzzleId === 'temple_of_love_heart_altar',
      ),
    ).toBe(true);

    // Stargate with < 32 cubes -> door_locked
    const stargate = state.entities.find((e) => e.type === 'Stargate')!;
    state.player.pos = { ...stargate.pos };
    state.events = [];
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.screen).toBe('playing');
    expect(state.events.some((e) => e.type === 'door_locked')).toBe(true);

    // Stargate with 32 cubes -> ending_32
    state.inventory.goldenCubes = 32;
    state.events = [];
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.screen).toBe('ending_32');
    expect(state.events.some((e) => e.type === 'ending_trigger' && e.kind === '32')).toBe(true);

    // Stargate with 64 cubes -> ending_64
    state.screen = 'playing';
    state.inventory.antiCubes = 32;
    state.events = [];
    expect(world.tryInteract(state, level, emptyInput)).toBe(true);
    expect(state.screen).toBe('ending_64');
    expect(state.events.some((e) => e.type === 'ending_trigger' && e.kind === '64')).toBe(true);

    // BlackHole hazard triggers Suffer
    state.screen = 'playing';
    const bh = state.entities.find((e) => e.type === 'BlackHole')!;
    state.player.pos = { ...bh.pos };
    state.player.action = 'Idle';
    state.player.invulnerableTimer = 0;
    state.events = [];
    world.updateWorldTick(state, level, emptyInput);
    expect(state.player.action).toBe('Suffer');
    expect(state.events.some((e) => e.type === 'suffer' && e.reason === 'black_hole')).toBe(true);
  });

  it('unlocks LockedDoor with SkeletonKey and pulses deterministic lightning in graveyard_gate', () => {
    // LockedDoor in industrial_hub
    const state = makeTestSimState('industrial_hub');
    const indLevel = world.getLevel('industrial_hub');
    const lockedDoor = indLevel.doors.find((d) => d.locked)!;
    expect(lockedDoor).toBeDefined();

    // Without key -> blocked
    state.player.pos = { x: lockedDoor.x, y: lockedDoor.y, z: lockedDoor.z };
    expect(world.tryInteract(state, indLevel, emptyInput)).toBe(true);
    expect(state.roomId).toBe('industrial_hub');
    expect(state.events.some((e) => e.type === 'door_locked')).toBe(true);

    // Pick up SkeletonKey on plaza and unlock door!
    const keyEnt = state.entities.find((e) => e.type === 'SkeletonKey')!;
    state.player.pos = { x: keyEnt.pos.x, y: keyEnt.pos.y - 0.5, z: keyEnt.pos.z };
    world.updateWorldTick(state, indLevel, emptyInput);
    expect(state.inventory.keys).toBe(1);

    state.player.pos = { x: lockedDoor.x, y: lockedDoor.y, z: lockedDoor.z };
    expect(world.tryInteract(state, indLevel, emptyInput)).toBe(true);
    expect(state.inventory.keys).toBe(0);
    expect(state.puzzleState.unlockedDoors).toContain(lockedDoor.id);
    expect(state.roomId).toBe(lockedDoor.targetRoom);

    // Deterministic lightning flash in graveyard_gate
    const stormState = makeTestSimState('graveyard_gate');
    const graveLevel = world.getLevel('graveyard_gate');
    expect(graveLevel.hasRain).toBe(true);
    expect(graveLevel.hasLightning).toBe(true);

    stormState.tick = LIGHTNING_PERIOD_TICKS;
    world.updateWorldTick(stormState, graveLevel, emptyInput);
    expect(stormState.puzzleState.lightningFlash).toBe(1.0);
    expect(stormState.events.some((e) => e.type === 'lightning_strike')).toBe(true);

    // Global MAP_CODE awards its Anti-Cube
    for (const c of FEZ_CONSTANTS.MAP_CODE) {
      world.recordCodeInput(stormState, graveLevel, c);
    }
    expect(stormState.inventory.antiCubes).toBe(1);
    expect(stormState.puzzleState.gameWideCodesSolved).toContain('map_code');

    // Viewpoint order sanity check on all 4 faces
    const vps: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];
    expect(vps.length).toBe(4);
  });
});
