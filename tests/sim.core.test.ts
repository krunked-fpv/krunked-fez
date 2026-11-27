import { describe, expect, it } from 'vitest';
import {
  createEmptyInputFrame,
  FEZ_CONSTANTS,
  type CodeInput,
  type InputFrame,
  type LevelDef,
  type OrthoViewpoint,
  type ResolvedTrile,
  type RuntimeEntity,
  type SimState,
  type TrileDef,
  type TrileInstance,
  type TrileSpatialMap,
  type WorldProvider,
} from '../src/contracts/index.ts';
import { createInitialSimState, stepSim } from '../src/sim/step.ts';
import { formatHashHex, hashSimState } from '../src/sim/hash.ts';
import { getDayPhase, isInDayPhase, setTimeOfDayHours } from '../src/sim/time.ts';
import { getDepth, getLateral, lateralToCell } from '../src/sim/math3d.ts';
import { triggerPlayerSuffer } from '../src/sim/playerActions.ts';

// ----------------------------------------------------------------------------
// Pure In-Memory Test Harness WorldProvider (zero external dependencies)
// ----------------------------------------------------------------------------

const TEST_TRILE_DEFS: Record<number, TrileDef> = {
  1: {
    id: 1,
    name: 'StoneAllSides',
    set: 'standard',
    collision: 'AllSides',
    actorType: 'None',
    surfaceType: 'stone',
    visualStyle: 'stone_block',
    topColor: '#88aa66',
    sideColor: '#ccaa88',
    accentColor: '#775544',
  },
  2: {
    id: 2,
    name: 'TopOnlyBridge',
    set: 'standard',
    collision: 'TopOnly',
    actorType: 'None',
    surfaceType: 'wood',
    visualStyle: 'bridge_top',
    topColor: '#aa7744',
    sideColor: '#885522',
    accentColor: '#664411',
  },
  3: {
    id: 3,
    name: 'TopNoStraightLedge',
    set: 'standard',
    collision: 'TopNoStraightLedge',
    actorType: 'None',
    surfaceType: 'stone',
    visualStyle: 'stone_block',
    topColor: '#999999',
    sideColor: '#777777',
    accentColor: '#555555',
  },
  4: {
    id: 4,
    name: 'LadderBlock',
    set: 'standard',
    collision: 'None',
    actorType: 'Ladder',
    surfaceType: 'wood',
    climbFaces: ['Front', 'Back'],
    visualStyle: 'ladder_block',
    topColor: '#aa7744',
    sideColor: '#885522',
    accentColor: '#553311',
  },
  5: {
    id: 5,
    name: 'VineBlock',
    set: 'standard',
    collision: 'None',
    actorType: 'Vine',
    surfaceType: 'grass',
    climbFaces: ['Front', 'Right', 'Back', 'Left'],
    visualStyle: 'vine_stone',
    topColor: '#44aa55',
    sideColor: '#338844',
    accentColor: '#226633',
  },
  6: {
    id: 6,
    name: 'BouncerPad',
    set: 'standard',
    collision: 'AllSides',
    actorType: 'Bouncer',
    surfaceType: 'metal',
    visualStyle: 'bouncer_pad',
    topColor: '#ffaa22',
    sideColor: '#cc6600',
    accentColor: '#ffdd66',
  },
};

function makeTrile(x: number, y: number, z: number, trileId = 1): TrileInstance {
  return { x, y, z, trileId, phi: 0 };
}

function buildTestSpatialMap(level: LevelDef): TrileSpatialMap {
  const byKey = new Map<string, { instance: TrileInstance; def: TrileDef }>();
  const all: Array<{ instance: TrileInstance; def: TrileDef }> = [];
  const columns = new Map<string, ResolvedTrile[]>();

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  const vps: OrthoViewpoint[] = ['Front', 'Right', 'Back', 'Left'];

  for (const inst of level.triles) {
    const def = TEST_TRILE_DEFS[inst.trileId] ?? TEST_TRILE_DEFS[1]!;
    const entry = { instance: inst, def };
    byKey.set(`${inst.x},${inst.y},${inst.z}`, entry);
    all.push(entry);

    if (inst.x < minX) minX = inst.x;
    if (inst.y < minY) minY = inst.y;
    if (inst.z < minZ) minZ = inst.z;
    if (inst.x > maxX) maxX = inst.x;
    if (inst.y > maxY) maxY = inst.y;
    if (inst.z > maxZ) maxZ = inst.z;

    for (const vp of vps) {
      const lat = lateralToCell(getLateral(inst, vp));
      const depth = getDepth(inst, vp);
      const colKey = `${vp}|${lat}|${inst.y}`;
      let list = columns.get(colKey);
      if (!list) {
        list = [];
        columns.set(colKey, list);
      }
      list.push({ instance: inst, def, depth });
    }
  }

  // Sort every column front-to-back (descending depth)
  for (const list of columns.values()) {
    list.sort((a, b) => b.depth - a.depth);
  }

  return {
    bounds: {
      min: { x: minX, y: minY, z: minZ },
      max: { x: maxX, y: maxY, z: maxZ },
    },
    get(x, y, z) {
      return byKey.get(`${x},${y},${z}`);
    },
    getColumn(vp, lateral, y) {
      return columns.get(`${vp}|${lateral}|${y}`) ?? [];
    },
    allTriles() {
      return all;
    },
  };
}

function makeTestLevel(overrides: Partial<LevelDef> = {}): LevelDef {
  const floor: TrileInstance[] = [];
  for (let x = -6; x <= 14; x++) {
    floor.push(makeTrile(x, 0, 5, 1));
  }
  return {
    id: 'test_room',
    name: 'Test Room',
    biome: 'village',
    trileSet: 'standard',
    skyId: 'village_day',
    musicTrack: 'village',
    size: { x: 24, y: 20, z: 24 },
    spawn: { x: 2, y: 1, z: 5 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 0, y: 0, z: 0 },
    mapNeighbors: [],
    triles: floor,
    artObjects: [],
    doors: [],
    entities: [],
    bgPlanes: [],
    ...overrides,
  };
}

function createMockWorld(level: LevelDef, recordedCodes: CodeInput[] = []): WorldProvider {
  const spatial = buildTestSpatialMap(level);
  return {
    getLevel: () => level,
    hasLevel: (id) => id === level.id,
    getAllLevels: () => [level],
    getTrileDef: (id) => TEST_TRILE_DEFS[id] ?? TEST_TRILE_DEFS[1]!,
    getAllTrileDefs: () => Object.values(TEST_TRILE_DEFS),
    buildSpatialMap: () => spatial,
    createInitialEntities: (lvl) =>
      lvl.entities.map<RuntimeEntity>((ep) => ({
        id: ep.id,
        type: ep.type,
        pos: { x: ep.x, y: ep.y, z: ep.z },
        prevPos: { x: ep.x, y: ep.y, z: ep.z },
        vel: { x: 0, y: 0, z: 0 },
        homePos: { x: ep.x, y: ep.y, z: ep.z },
        face: ep.face ?? 'Front',
        active: true,
        collected: false,
        opened: false,
        carried: false,
        grounded: true,
        timer: 0,
        stateValue: 0,
        phaseOffset: ep.phaseOffset ?? 0,
      })),
    updateWorldTick: () => {},
    tryInteract: () => false,
    recordCodeInput: (_state, _lvl, code) => {
      recordedCodes.push(code);
    },
    transitionToRoom: () => false,
    isRoomCompleted: () => false,
  };
}

function stepN(
  state: SimState,
  world: WorldProvider,
  ticks: number,
  inputOrFn: Partial<InputFrame> | ((tick: number) => Partial<InputFrame>) = {},
): void {
  for (let i = 0; i < ticks; i++) {
    const patch = typeof inputOrFn === 'function' ? inputOrFn(i) : inputOrFn;
    stepSim(state, { ...createEmptyInputFrame(), ...patch }, world);
  }
}

// ----------------------------------------------------------------------------
// Core 60 Hz FEZ Physics & Determinism Tests
// ----------------------------------------------------------------------------

describe('simcore: core 60 Hz FEZ physics', () => {
  it('verifies tap jump apex (~1.5-1.65 triles) and full-hold jump apex (~2.7-2.9 triles)', () => {
    const level = makeTestLevel();
    const world = createMockWorld(level);

    // Tap jump: press jump on tick 0, release immediately on tick 1+
    const tapState = createInitialSimState(world);
    const startY = tapState.player.pos.y;
    let tapMaxY = startY;
    for (let t = 0; t < 60; t++) {
      stepSim(
        tapState,
        {
          ...createEmptyInputFrame(),
          jumpPressed: t === 0,
          jumpHeld: t === 0,
        },
        world,
      );
      if (tapState.player.pos.y > tapMaxY) tapMaxY = tapState.player.pos.y;
    }
    const tapApex = tapMaxY - startY;
    expect(tapApex).toBeGreaterThanOrEqual(1.5);
    expect(tapApex).toBeLessThanOrEqual(1.65);

    // Full-hold jump: hold jump continuously across entire jump arc
    const holdState = createInitialSimState(world);
    let holdMaxY = startY;
    for (let t = 0; t < 80; t++) {
      stepSim(
        holdState,
        {
          ...createEmptyInputFrame(),
          jumpPressed: t === 0,
          jumpHeld: true,
        },
        world,
      );
      if (holdState.player.pos.y > holdMaxY) holdMaxY = holdState.player.pos.y;
    }
    const holdApex = holdMaxY - startY;
    expect(holdApex).toBeGreaterThanOrEqual(2.7);
    expect(holdApex).toBeLessThanOrEqual(2.9);
  });

  it('reaches exact FEZ steady walk (4.7 triles/s) and run (5.875 triles/s) speeds', () => {
    const triles: TrileInstance[] = [];
    for (let x = 0; x <= 40; x++) triles.push(makeTrile(x, 0, 5, 1));
    const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 2, y: 1, z: 5 } }));

    // Walk at partial stick (<= 0.5 avoids run timer) -> 0.5 * 4.7 = 2.35 triles/s
    const walkState = createInitialSimState(world);
    stepN(walkState, world, 60, { moveX: 0.45 });
    expect(walkState.player.action).toBe('Walk');
    expect(walkState.player.vel.x * 60).toBeCloseTo(4.7 * 0.45, 2);

    // Full stick: transitions from Walk -> Run after 0.2s (12 ticks) and stabilizes at 5.875 triles/s
    const runState = createInitialSimState(world);
    stepN(runState, world, 8, { moveX: 1.0 });
    expect(runState.player.action).toBe('Walk');
    stepN(runState, world, 60, { moveX: 1.0 });
    expect(runState.player.action).toBe('Run');
    expect(runState.player.vel.x * 60).toBeCloseTo(FEZ_CONSTANTS.RUN_ACCEL, 2);
  });

  it('honors coyote time (0.10s / 6 ticks) after walking off a ledge, then blocks jump after window expires', () => {
    const triles = [makeTrile(0, 0, 5), makeTrile(1, 0, 5), makeTrile(2, 0, 5)];
    const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 2, y: 1, z: 5 } }));

    // Case 1: Walk off right edge and jump on 4th airborne tick (within 6-tick coyote window)
    const okState = createInitialSimState(world);
    let airborneTicks = 0;
    let jumped = false;
    for (let t = 0; t < 80; t++) {
      const triggerJump = !okState.player.grounded && airborneTicks === 4 && !jumped;
      stepSim(
        okState,
        {
          ...createEmptyInputFrame(),
          moveX: 1,
          jumpPressed: triggerJump,
          jumpHeld: triggerJump,
        },
        world,
      );
      if (triggerJump) {
        jumped = okState.player.vel.y > 0.1;
        break;
      }
      if (!okState.player.grounded) airborneTicks++;
    }
    expect(jumped).toBe(true);
    expect(okState.player.action).toBe('Jump');

    // Case 2: Wait 8 airborne ticks (> 6-tick coyote window), jump press must fail
    const lateState = createInitialSimState(world);
    let lateAirTicks = 0;
    let lateJumped = false;
    for (let t = 0; t < 80; t++) {
      const triggerJump = !lateState.player.grounded && lateAirTicks === 8;
      stepSim(
        lateState,
        {
          ...createEmptyInputFrame(),
          moveX: 1,
          jumpPressed: triggerJump,
          jumpHeld: triggerJump,
        },
        world,
      );
      if (triggerJump) {
        lateJumped = lateState.player.vel.y > 0.05;
        break;
      }
      if (!lateState.player.grounded) lateAirTicks++;
    }
    expect(lateJumped).toBe(false);
  });

  it('triggers jump buffer (60ms) immediately upon landing when pressed just before touchdown', () => {
    const world = createMockWorld(makeTestLevel());
    const state = createInitialSimState(world);
    // Start slightly above floor and falling so we land in 3 ticks (~50ms < 60ms)
    state.player.pos.y = 1.24;
    state.player.grounded = false;
    state.player.coyoteTimer = 0;
    state.player.vel.y = -0.09;
    state.player.action = 'Fall';

    let sawLandEvent = false;
    let sawJumpEvent = false;
    for (let t = 0; t < 6; t++) {
      stepSim(
        state,
        {
          ...createEmptyInputFrame(),
          jumpPressed: t === 0,
          jumpHeld: true,
        },
        world,
      );
      for (const ev of state.events) {
        if (ev.type === 'land') sawLandEvent = true;
        if (ev.type === 'jump') sawJumpEvent = true;
      }
    }
    expect(sawLandEvent).toBe(true);
    expect(sawJumpEvent).toBe(true);
    expect(state.player.pos.y).toBeGreaterThan(1.3);
    expect(state.player.action).toBe('Jump');
  });

  it('crosses orthographic 2.5D depth bridges seamlessly and snaps player depth plane', () => {
    // Platform A at z=2 (x=0..4), Platform B at z=8 (x=5..9): 6-trile depth gap!
    const triles: TrileInstance[] = [];
    for (let x = 0; x <= 4; x++) triles.push(makeTrile(x, 0, 2, 1));
    for (let x = 5; x <= 9; x++) triles.push(makeTrile(x, 0, 8, 1));

    const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 2, y: 1, z: 2 } }));
    const state = createInitialSimState(world);
    expect(state.player.pos.z).toBeCloseTo(2, 3);
    expect(state.player.grounded).toBe(true);

    // Walk right across the visual bridge seam at x=4.5..5.5
    stepN(state, world, 75, { moveX: 1 });

    expect(state.player.pos.x).toBeGreaterThan(6.0);
    expect(state.player.pos.z).toBeCloseTo(8, 3);
    expect(state.player.pos.y).toBeCloseTo(1, 3);
    expect(state.player.grounded).toBe(true);
  });

  it('detects player.inBackground when walking behind a foreground pillar without colliding with it', () => {
    const triles: TrileInstance[] = [];
    for (let x = 0; x <= 10; x++) triles.push(makeTrile(x, 0, 4, 1));
    // Tall foreground pillar at x=5, z=9 (5 triles in front of player in Front view)
    triles.push(makeTrile(5, 0, 9, 1));
    triles.push(makeTrile(5, 1, 9, 1));
    triles.push(makeTrile(5, 2, 9, 1));

    const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 2, y: 1, z: 4 } }));
    const state = createInitialSimState(world);
    expect(state.player.inBackground).toBe(false);

    let sawInBackground = false;
    for (let t = 0; t < 90; t++) {
      stepSim(state, { ...createEmptyInputFrame(), moveX: 1 }, world);
      if (state.player.inBackground) sawInBackground = true;
    }

    expect(sawInBackground).toBe(true);
    // Must pass cleanly behind pillar (x > 6.5) while remaining on depth z=4
    expect(state.player.pos.x).toBeGreaterThan(6.5);
    expect(state.player.pos.z).toBeCloseTo(4, 3);
    expect(state.player.inBackground).toBe(false);
  });

  it('never clips into AllSides walls and respects HUGGING_DISTANCE = 0.002', () => {
    const triles: TrileInstance[] = [];
    for (let x = 0; x <= 10; x++) triles.push(makeTrile(x, 0, 5, 1));
    // Solid AllSides wall at x=6, y=1..2, z=5 (left face at x=5.5)
    triles.push(makeTrile(6, 1, 5, 1));
    triles.push(makeTrile(6, 2, 5, 1));

    const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 3, y: 1, z: 5 } }));
    const state = createInitialSimState(world);

    const halfWidth = FEZ_CONSTANTS.PLAYER_BASE_SIZE.x * 0.5;
    const maxAllowedX = 5.5 - halfWidth;

    for (let t = 0; t < 120; t++) {
      stepSim(state, { ...createEmptyInputFrame(), moveX: 1 }, world);
      expect(state.player.pos.x).toBeLessThanOrEqual(maxAllowedX + 1e-6);
    }

    expect(state.player.pos.x).toBeCloseTo(maxAllowedX - FEZ_CONSTANTS.HUGGING_DISTANCE, 4);
  });
});

describe('simcore: camera rotation spline, actions, and time of day', () => {
  it('completes 90-degree rotation spline in 0.45s (27 ticks) and caps queue at 2 spins', () => {
    const world = createMockWorld(makeTestLevel());
    const state = createInitialSimState(world);
    expect(state.viewpoint).toBe('Front');

    // Trigger initial spin + 3 queued spins (3rd must be ignored because MAX_ROTATION_QUEUE = 2)
    stepSim(state, { ...createEmptyInputFrame(), rotateRightPressed: true }, world);
    expect(state.viewRotation.active).toBe(true);
    expect(state.viewRotation.toViewpoint).toBe('Right');

    stepSim(state, { ...createEmptyInputFrame(), rotateRightPressed: true }, world);
    stepSim(state, { ...createEmptyInputFrame(), rotateRightPressed: true }, world);
    stepSim(state, { ...createEmptyInputFrame(), rotateRightPressed: true }, world);
    expect(state.viewRotation.queue.length).toBe(FEZ_CONSTANTS.MAX_ROTATION_QUEUE);
    expect(state.targetViewpoint).toBe('Left'); // Front -> Right -> Back -> Left (3 total spins)

    // Mid-spin cubic ease check (yaw monotonically advances)
    const yawMid = state.viewRotation.currentYaw;
    expect(yawMid).toBeGreaterThan(0);
    expect(yawMid).toBeLessThan(Math.PI * 0.5);

    // Remaining ticks of first spin (27 ticks total; we already stepped 4 ticks)
    stepN(state, world, 23);
    expect(state.viewpoint).toBe('Right');
    expect(state.viewRotation.active).toBe(true); // immediately started 2nd queued spin
    expect(state.viewRotation.toViewpoint).toBe('Back');

    // Complete 2nd and 3rd spins (27 + 27 = 54 ticks)
    stepN(state, world, 54);
    expect(state.viewpoint).toBe('Left');
    expect(state.viewRotation.active).toBe(false);
    expect(state.viewRotation.queue.length).toBe(0);
    expect(state.viewRotation.currentYaw).toBeCloseTo((3 * Math.PI) / 2, 5);
  });

  it('handles FreeFall panic (8 triles / 10 in clockTower) and safe respawn at 36 triles', () => {
    const triles = [makeTrile(2, 50, 5, 1)];
    const level = makeTestLevel({ triles, spawn: { x: 2, y: 51, z: 5 } });
    const world = createMockWorld(level);
    const state = createInitialSimState(world);
    expect(state.player.grounded).toBe(true);

    // Walk off platform into void
    let sawFreeFall = false;
    let sawRespawn = false;
    let freeFallDropDist = 0;

    for (let t = 0; t < 240; t++) {
      stepSim(state, { ...createEmptyInputFrame(), moveX: t < 20 ? 1 : 0 }, world);
      if (state.player.action === 'FreeFall' && !sawFreeFall) {
        sawFreeFall = true;
        freeFallDropDist = state.player.fallStartY - state.player.pos.y;
      }
      if (state.events.some((e) => e.type === 'respawn')) {
        sawRespawn = true;
        break;
      }
    }

    expect(sawFreeFall).toBe(true);
    expect(freeFallDropDist).toBeGreaterThanOrEqual(FEZ_CONSTANTS.FREEFALL_THRESHOLDS.startTriles);
    expect(sawRespawn).toBe(true);
    expect(state.player.pos.y).toBeCloseTo(51, 1);

    // ClockTower threshold = 10 triles
    const clockLevel = makeTestLevel({
      triles,
      spawn: { x: 2, y: 51, z: 5 },
      isClockTower: true,
    });
    const clockWorld = createMockWorld(clockLevel);
    const clockState = createInitialSimState(clockWorld);
    let clockFreeFallDrop = 0;
    for (let t = 0; t < 160; t++) {
      stepSim(clockState, { ...createEmptyInputFrame(), moveX: t < 20 ? 1 : 0 }, clockWorld);
      if (clockState.player.action === 'FreeFall') {
        clockFreeFallDrop = clockState.player.fallStartY - clockState.player.pos.y;
        break;
      }
    }
    expect(clockFreeFallDrop).toBeGreaterThanOrEqual(
      FEZ_CONSTANTS.FREEFALL_THRESHOLDS.clockTowerStart,
    );
  });

  it('supports Teeter, DropDown on TopOnly, Ladder/Vine climbing, Bouncer, Swim, Crates, Suffer, Jetpack', () => {
    // 1) DropDown on TopOnly
    const dropTriles = [
      makeTrile(2, 4, 5, 2), // TopOnly bridge
      makeTrile(2, 0, 5, 1), // Lower AllSides floor
    ];
    const dropWorld = createMockWorld(makeTestLevel({ triles: dropTriles, spawn: { x: 2, y: 5, z: 5 } }));
    const dropState = createInitialSimState(dropWorld);
    stepSim(dropState, { ...createEmptyInputFrame(), moveY: -1, jumpPressed: true }, dropWorld);
    expect(dropState.player.action).toBe('DropDown');
    stepN(dropState, dropWorld, 45);
    expect(dropState.player.pos.y).toBeCloseTo(1, 2);

    // 2) Teeter at cliff edge (offset >= 0.45)
    const teeterWorld = createMockWorld(
      makeTestLevel({ triles: [makeTrile(2, 0, 5, 1)], spawn: { x: 2, y: 1, z: 5 } }),
    );
    const teeterState = createInitialSimState(teeterWorld);
    teeterState.player.pos.x = 2.52;
    stepN(teeterState, teeterWorld, 3);
    expect(teeterState.player.teeterDir).toBe(1);
    expect(teeterState.player.action).toBe('Teeter');

    // 3) Ladder climb & 0.775x jump off
    const ladderTriles = [
      makeTrile(2, 0, 5, 1),
      makeTrile(2, 1, 5, 4),
      makeTrile(2, 2, 5, 4),
      makeTrile(2, 3, 5, 4),
    ];
    const ladderWorld = createMockWorld(
      makeTestLevel({ triles: ladderTriles, spawn: { x: 2, y: 1, z: 5 } }),
    );
    const ladderState = createInitialSimState(ladderWorld);
    stepN(ladderState, ladderWorld, 15, { moveY: 1 });
    expect(ladderState.player.action).toBe('ClimbLadder');
    expect(ladderState.player.pos.y).toBeGreaterThan(1.3);
    stepSim(ladderState, { ...createEmptyInputFrame(), jumpPressed: true }, ladderWorld);
    expect(ladderState.player.vel.y).toBeCloseTo(0.15 * 1.025 * 0.775, 4);

    // 4) Bouncer pad (0.32 response)
    const bouncerTriles = [makeTrile(2, 0, 5, 6)];
    const bouncerWorld = createMockWorld(
      makeTestLevel({ triles: bouncerTriles, spawn: { x: 2, y: 2, z: 5 } }),
    );
    const bouncerState = createInitialSimState(bouncerWorld);
    let bounced = false;
    for (let t = 0; t < 40; t++) {
      stepSim(bouncerState, createEmptyInputFrame(), bouncerWorld);
      if (bouncerState.events.some((e) => e.type === 'bouncer_launch')) {
        bounced = true;
        expect(bouncerState.player.vel.y).toBeCloseTo(FEZ_CONSTANTS.BOUNCER_RESPONSE, 4);
        break;
      }
    }
    expect(bounced).toBe(true);

    // 5) Swim & TreadWater
    const waterTriles = [makeTrile(2, 0, 5, 1), makeTrile(3, 0, 5, 1), makeTrile(4, 0, 5, 1)];
    const waterWorld = createMockWorld(
      makeTestLevel({
        triles: waterTriles,
        spawn: { x: 2, y: 2, z: 5 },
        liquidType: 'Water',
        liquidHeight: 3.0,
      }),
    );
    const waterState = createInitialSimState(waterWorld);
    stepN(waterState, waterWorld, 20);
    expect(waterState.player.onWater).toBe(true);
    expect(waterState.player.action).toBe('TreadWater');
    stepN(waterState, waterWorld, 15, { moveX: 1 });
    expect(waterState.player.action).toBe('Swim');

    // 6) Crate Lift / Carry / Throw
    const crateLevel = makeTestLevel({
      entities: [{ id: 'crate_1', type: 'HeavyCrate', x: 2.6, y: 1, z: 5 }],
    });
    const crateWorld = createMockWorld(crateLevel);
    const crateState = createInitialSimState(crateWorld);
    stepSim(crateState, { ...createEmptyInputFrame(), actionPressed: true }, crateWorld);
    expect(crateState.player.carryingEntityId).toBe('crate_1');
    expect(crateState.player.carryingHeavy).toBe(true);
    stepN(crateState, crateWorld, 25, { moveX: 1 });
    expect(crateState.player.action).toBe('CarryWalk');
    // Heavy carry speed capped at 0.7x walk speed
    expect(crateState.player.vel.x * 60).toBeLessThanOrEqual(FEZ_CONSTANTS.WALK_ACCEL * 0.72);
    stepSim(crateState, { ...createEmptyInputFrame(), actionPressed: true }, crateWorld);
    expect(crateState.player.carryingEntityId).toBeNull();
    expect(crateState.player.action).toBe('Throw');

    // 7) Suffer & Jetpack
    const miscWorld = createMockWorld(makeTestLevel());
    const miscState = createInitialSimState(miscWorld);
    triggerPlayerSuffer(miscState, 'test_hazard', -1);
    expect(miscState.player.action).toBe('Suffer');
    expect(miscState.player.hurtTimer).toBeCloseTo(1.0, 3);
    stepN(miscState, miscWorld, 65);
    expect(miscState.player.action).not.toBe('Suffer');

    miscState.player.jetpackUnlocked = true;
    const preJetY = miscState.player.pos.y;
    stepN(miscState, miscWorld, 50, (t) => ({ jumpPressed: t === 0, jumpHeld: true }));
    expect(miscState.player.jetpackActive).toBe(true);
    expect(miscState.player.action).toBe('Jetpack');
    expect(miscState.player.pos.y).toBeGreaterThan(preJetY + 3.0);
  });

  it('tracks Day/Night phases accurately using FEZ_CONSTANTS.DAY_PHASE_FRACTIONS and TimeFactor 260', () => {
    const world = createMockWorld(makeTestLevel());
    const state = createInitialSimState(world);

    expect(state.timeOfDay.hours).toBeCloseTo(12.0, 5);
    expect(state.timeOfDay.phase).toBe('Day');
    expect(state.timeOfDay.timeFactor).toBe(FEZ_CONSTANTS.TIME_FACTOR_DEFAULT);

    // Check all 4 phases across 24-hour cycle
    setTimeOfDayHours(state.timeOfDay, 4.0);
    expect(state.timeOfDay.phase).toBe('Dawn');
    expect(isInDayPhase(state.timeOfDay.dayFraction, 'Dawn')).toBe(true);

    setTimeOfDayHours(state.timeOfDay, 12.0);
    expect(state.timeOfDay.phase).toBe('Day');
    expect(isInDayPhase(state.timeOfDay.dayFraction, 'Day')).toBe(true);

    setTimeOfDayHours(state.timeOfDay, 19.0);
    expect(state.timeOfDay.phase).toBe('Dusk');
    expect(isInDayPhase(state.timeOfDay.dayFraction, 'Dusk')).toBe(true);

    setTimeOfDayHours(state.timeOfDay, 23.0);
    expect(state.timeOfDay.phase).toBe('Night');
    expect(isInDayPhase(state.timeOfDay.dayFraction, 'Night')).toBe(true);
    expect(getDayPhase(0.02)).toBe('Night');

    // Advance 60 ticks (1 real sec) -> advances 260 game seconds = 260/3600 hours
    setTimeOfDayHours(state.timeOfDay, 12.0, false);
    stepN(state, world, 60);
    expect(state.timeOfDay.hours).toBeCloseTo(12.0 + 260 / 3600, 5);
  });

  it('produces identical FNV-1a hashSimState() across two identical replays', () => {
    const triles: TrileInstance[] = [];
    for (let x = 0; x <= 10; x++) triles.push(makeTrile(x, 0, 5, 1));
    triles.push(makeTrile(11, 0, 9, 1));
    triles.push(makeTrile(12, 0, 9, 1));
    triles.push(makeTrile(5, 1, 9, 1));

    const runReplay = (): { finalHash: number; hex: string; snapshots: number[] } => {
      const codes: CodeInput[] = [];
      const world = createMockWorld(makeTestLevel({ triles, spawn: { x: 2, y: 1, z: 5 } }), codes);
      const state = createInitialSimState(world, 'test_room', 0x1337c0de);
      const snapshots: number[] = [];

      for (let t = 0; t < 240; t++) {
        const input = createEmptyInputFrame();
        if (t < 50) input.moveX = 1;
        if (t === 15) {
          input.jumpPressed = true;
          input.jumpHeld = true;
        } else if (t > 15 && t < 30) {
          input.jumpHeld = true;
        }
        if (t === 60) input.rotateRightPressed = true;
        if (t === 62) input.rotateLeftPressed = true;
        if (t >= 130 && t < 180) input.moveX = 1;
        if (t === 190) input.firstPersonPressed = true;
        if (t > 190 && t < 210) {
          input.lookX = 0.7;
          input.lookY = 0.4;
        }
        if (t === 210) input.firstPersonPressed = true;

        stepSim(state, input, world);
        if (t % 30 === 0) {
          snapshots.push(state.lastStateHash);
        }
      }

      const finalHash = hashSimState(state);
      return { finalHash, hex: formatHashHex(finalHash), snapshots };
    };

    const replayA = runReplay();
    const replayB = runReplay();

    expect(replayA.finalHash).toBe(replayB.finalHash);
    expect(replayA.hex).toBe(replayB.hex);
    expect(replayA.hex).toMatch(/^[0-9a-f]{8}$/);
    expect(replayA.snapshots).toEqual(replayB.snapshots);
  });

  it('handles corner ledge grab/pull-up, straight ledge shimmy/pull-up, and rejects TopNoStraightLedge', () => {
    // Corner ledge grab & pull-up: tap jump (~1.58 triles) onto 2-trile-high ledge (top at y=3)
    const cornerTriles = [
      makeTrile(2, 0, 5, 1),
      makeTrile(3, 0, 5, 1),
      makeTrile(4, 0, 5, 1),
      makeTrile(5, 1, 5, 1),
      makeTrile(5, 2, 5, 1), // top at y=3 (2 triles above floor y=1 >= 1.25)
      makeTrile(6, 2, 5, 1),
    ];
    const cornerWorld = createMockWorld(
      makeTestLevel({ triles: cornerTriles, spawn: { x: 4.1, y: 1, z: 5 } }),
    );
    const cornerState = createInitialSimState(cornerWorld);
    let grabbedCorner = false;
    for (let t = 0; t < 45; t++) {
      stepSim(
        cornerState,
        {
          ...createEmptyInputFrame(),
          moveX: 1,
          jumpPressed: t === 0,
          jumpHeld: t === 0,
        },
        cornerWorld,
      );
      if (cornerState.player.action === 'GrabCornerLedge') {
        grabbedCorner = true;
        break;
      }
    }
    expect(grabbedCorner).toBe(true);
    // Hold Up past min hang delay to pull up onto y=3
    stepN(cornerState, cornerWorld, 25, { moveY: 1 });
    expect(cornerState.player.pos.y).toBeCloseTo(3, 2);
    expect(cornerState.player.grounded).toBe(true);

    // Straight ledge grab, shimmy, and pull-up on TopOnly (2-trile-high platform on tap jump)
    const straightTriles = [
      makeTrile(2, 0, 5, 1),
      makeTrile(3, 0, 5, 1),
      makeTrile(4, 0, 5, 1),
      makeTrile(2, 2, 5, 2), // TopOnly (allows straight ledge)
      makeTrile(3, 2, 5, 2),
      makeTrile(4, 2, 5, 2),
    ];
    const straightWorld = createMockWorld(
      makeTestLevel({ triles: straightTriles, spawn: { x: 2.5, y: 1, z: 5 } }),
    );
    const straightState = createInitialSimState(straightWorld);
    let grabbedStraight = false;
    for (let t = 0; t < 45; t++) {
      stepSim(
        straightState,
        {
          ...createEmptyInputFrame(),
          moveY: 1,
          jumpPressed: t === 0,
          jumpHeld: t === 0,
        },
        straightWorld,
      );
      if (straightState.player.action === 'GrabStraightLedge') {
        grabbedStraight = true;
        break;
      }
    }
    expect(grabbedStraight).toBe(true);
    const preShimmyX = straightState.player.pos.x;
    stepN(straightState, straightWorld, 20, { moveX: 1 });
    expect(straightState.player.action).toBe('Shimmy');
    expect(straightState.player.pos.x).toBeGreaterThan(preShimmyX + 0.1);
    stepN(straightState, straightWorld, 30, { moveY: 1 });
    expect(straightState.player.pos.y).toBeCloseTo(3, 2);

    // TopNoStraightLedge rejects GrabStraightLedge
    const noLedgeTriles = [
      makeTrile(2, 0, 5, 1),
      makeTrile(2, 2, 5, 3), // TopNoStraightLedge
    ];
    const noLedgeWorld = createMockWorld(
      makeTestLevel({ triles: noLedgeTriles, spawn: { x: 2, y: 1, z: 5 } }),
    );
    const noLedgeState = createInitialSimState(noLedgeWorld);
    let grabbedForbidden = false;
    for (let t = 0; t < 45; t++) {
      stepSim(
        noLedgeState,
        {
          ...createEmptyInputFrame(),
          moveY: 1,
          jumpPressed: t === 0,
          jumpHeld: t === 0,
        },
        noLedgeWorld,
      );
      if (noLedgeState.player.action === 'GrabStraightLedge') {
        grabbedForbidden = true;
      }
    }
    expect(grabbedForbidden).toBe(false);
  });

  it('supports Vine climbing with 0.75 side factor, all 4 ortho viewpoints, HUD fade, FirstPerson clamp, and Dot orbit', () => {
    // Vine 2D climbing
    const vineTriles = [
      makeTrile(2, 0, 5, 1),
      makeTrile(2, 1, 5, 5),
      makeTrile(3, 1, 5, 5),
      makeTrile(2, 2, 5, 5),
      makeTrile(3, 2, 5, 5),
    ];
    const vineWorld = createMockWorld(
      makeTestLevel({ triles: vineTriles, spawn: { x: 2, y: 1, z: 5 } }),
    );
    const vineState = createInitialSimState(vineWorld);
    stepSim(vineState, { ...createEmptyInputFrame(), moveY: 1 }, vineWorld);
    expect(vineState.player.action).toBe('ClimbVine');
    const vineStartX = vineState.player.pos.x;
    const vineStartY = vineState.player.pos.y;
    stepN(vineState, vineWorld, 15, { moveX: 1, moveY: 1 });
    const dx = vineState.player.pos.x - vineStartX;
    const dy = vineState.player.pos.y - vineStartY;
    expect(dy).toBeGreaterThan(0.3);
    expect(dx / dy).toBeCloseTo(FEZ_CONSTANTS.VINE_SIDE_CLIMBING_FACTOR, 2);

    // Right viewpoint (lat=-z, depth=+x): walking right decreases z & crosses depth bridge in x
    const rightTriles = [
      makeTrile(2, 0, 6, 1),
      makeTrile(2, 0, 5, 1),
      makeTrile(8, 0, 4, 1),
      makeTrile(8, 0, 3, 1),
    ];
    const rightWorld = createMockWorld(
      makeTestLevel({
        triles: rightTriles,
        spawn: { x: 2, y: 1, z: 6 },
        spawnViewpoint: 'Right',
      }),
    );
    const rightState = createInitialSimState(rightWorld);
    stepN(rightState, rightWorld, 45, { moveX: 1 });
    expect(rightState.player.pos.z).toBeLessThan(4.5);
    expect(rightState.player.pos.x).toBeCloseTo(8, 2);
    expect(rightState.player.grounded).toBe(true);

    // HUD fade (3s visible, then 1s fade-out -> alpha reaches 0 by 4.1s = 246 ticks)
    const hudWorld = createMockWorld(makeTestLevel());
    const hudState = createInitialSimState(hudWorld);
    expect(hudState.hud.alpha).toBe(1);
    stepN(hudState, hudWorld, 170);
    expect(hudState.hud.alpha).toBe(1);
    stepN(hudState, hudWorld, 80);
    expect(hudState.hud.alpha).toBeCloseTo(0, 2);

    // FirstPerson 75-deg yaw/pitch clamp & Dot companion movement
    const dotStartX = hudState.dot.pos.x;
    stepSim(hudState, { ...createEmptyInputFrame(), firstPersonPressed: true }, hudWorld);
    expect(hudState.firstPerson.active).toBe(true);
    stepN(hudState, hudWorld, 120, { lookX: 1, lookY: 1 });
    const maxRad = (FEZ_CONSTANTS.FIRST_PERSON_FOV_DEG * Math.PI) / 180;
    expect(Math.abs(hudState.firstPerson.pitch)).toBeCloseTo(maxRad, 3);
    expect(Math.abs(hudState.firstPerson.yaw)).toBeCloseTo(maxRad, 3);
    expect(hudState.dot.pos.x).not.toBe(dotStartX);
  });
});
