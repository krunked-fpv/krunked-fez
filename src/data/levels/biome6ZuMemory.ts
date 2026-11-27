// ============================================================================
// krunked FEZ — Biome 6: Ancient Zu & Memory Core (4 Sculpted 3D Rooms)
// 1. zu_city_ruins — Ancient Zu City Ruins (Warp Gate #5 + TuningFork + CodeMachine + writing_cube + Heart #3)
// 2. observatory   — Celestial Observatory (Telescope RTLTLTRTRTLT + Orrery + counting_cube)
// 3. clock         — Chronometer Clock Tower (isClockTower: true + 4 ClockHand Anti-Cubes)
// 4. memory_core   — Hyper-Prism Memory Core (BlackHoles + HeartAltar + 32/64-Cube Stargate)
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import type {
  ArtObjectDef,
  BackgroundPlaneDef,
  DoorLink,
  EntityPlacement,
  LevelDef,
} from '../../contracts/index.ts';
import { TRILE_ID } from '../triles.ts';
import { TrileGridBuilder } from './wave1Flagship.ts';

// ============================================================================
// ROOM 1: ANCIENT ZU CITY RUINS (`zu_city_ruins`, 22x22x22)
// ============================================================================

function buildZuCityRuins(): LevelDef {
  const g = new TrileGridBuilder();

  // Cobalt Zu Citadel Foundation (y = 0..2)
  g.fillBox(5, 0, 5, 16, 0, 16, TRILE_ID.ZU_MONOLITH);
  g.fillBox(4, 1, 4, 17, 2, 17, TRILE_ID.ZU_MONOLITH);

  // Grand Zu Plaza (y = 3 -> top y = 4)
  g.fillTopDeck(4, 4, 17, 17, 3, TRILE_ID.ZU_MONOLITH, TRILE_ID.ZU_CYAN_RUNE);

  // Raised Warp Gate #5 Dais (x: 9..12, z: 9..12, y = 4 -> top y = 5)
  g.fillTopDeck(9, 9, 12, 12, 4, TRILE_ID.ZU_MONOLITH, TRILE_ID.ZU_GOLD_RUNE);

  // Upper Zu Observatory Terrace (x: 5..16, z: 4..7, y = 4..7 -> top y = 8)
  g.fillBox(5, 4, 4, 16, 6, 7, TRILE_ID.ZU_MONOLITH);
  g.fillTopDeck(5, 4, 16, 7, 7, TRILE_ID.ZU_MONOLITH, TRILE_ID.ZU_GOLD_RUNE);
  g.column(6, 4, 7, 8, TRILE_ID.LADDER_ALL);
  g.column(15, 4, 7, 8, TRILE_ID.LADDER_ALL);

  // High Heart Sanctuary Floating Plinth (x: 9..12, z: 4..6, y = 11 -> top y = 12)
  g.fillBox(9, 11, 4, 12, 11, 6, TRILE_ID.ZU_PLINTH);
  g.column(10, 8, 11, 7, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_zu_warpgate_5',
      kind: 'warp_gate',
      x: 11,
      y: 5,
      z: 11,
      sx: 2.2,
      sy: 3.4,
      sz: 2.2,
      color: '#2B427A',
      accent: '#FFBE24',
      label: 'Warp Gate #5',
    },
    {
      id: 'art_zu_monolith_1',
      kind: 'ruin_monolith',
      x: 5,
      y: 8,
      z: 5,
      sx: 1.5,
      sy: 4.0,
      sz: 1.2,
      color: '#2B427A',
      accent: '#42EBFF',
    },
    {
      id: 'art_zu_monolith_2',
      kind: 'ruin_monolith',
      x: 16,
      y: 8,
      z: 5,
      sx: 1.5,
      sy: 4.0,
      sz: 1.2,
      color: '#2B427A',
      accent: '#FFBE24',
    },
    {
      id: 'art_zu_arch_1',
      kind: 'arch',
      x: 11,
      y: 8,
      z: 5.5,
      sx: 2.4,
      sy: 3.0,
      sz: 0.9,
      color: '#2B427A',
      accent: '#42EBFF',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_zu_to_nature',
      x: 11,
      y: 4,
      z: 16,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_zu',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_zu_to_observatory',
      x: 7,
      y: 8,
      z: 6,
      face: 'Front',
      targetRoom: 'observatory',
      targetDoorId: 'door_observatory_to_zu',
      label: 'Celestial Observatory',
    },
    {
      id: 'door_zu_to_clock',
      x: 14,
      y: 8,
      z: 6,
      face: 'Front',
      targetRoom: 'clock',
      targetDoorId: 'door_clock_to_zu',
      label: 'Chronometer Clock Tower',
    },
    {
      id: 'door_zu_to_memory',
      x: 11,
      y: 8,
      z: 5,
      face: 'Front',
      targetRoom: 'memory_core',
      targetDoorId: 'door_memory_to_zu',
      label: 'Hyper-Prism Memory Core',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'warpgate_zu_city',
      type: 'WarpGate',
      x: 11,
      y: 5,
      z: 11,
      face: 'Front',
      dialogue: [
        'WARP GATE #5 — Ancient Zu City Ruins.',
        'The Observatory, Clock Tower, and Memory Core ascend from these cobalt terraces.',
      ],
    },
    // TuningFork resonance puzzle -> Anti-Cube!
    {
      id: 'tuningfork_zu',
      type: 'TuningFork',
      x: 6,
      y: 4,
      z: 12,
      face: 'Front',
      puzzleId: 'zu_tuning_fork',
      rewardId: 'anticube_zu_tuningfork',
      rewardKind: 'AntiCube',
      codeSequence: ['SpinLeft', 'SpinRight', 'SpinLeft', 'SpinRight'],
    },
    // CodeMachine glyph puzzle -> Anti-Cube!
    {
      id: 'codemachine_zu',
      type: 'CodeMachine',
      x: 15,
      y: 4,
      z: 12,
      face: 'Front',
      puzzleId: 'zu_code_machine',
      rewardId: 'anticube_zu_codemachine',
      rewardKind: 'AntiCube',
      codeSequence: ['Left', 'Right', 'Up', 'Down', 'SpinRight'],
      dialogue: [
        'ZU CODE MACHINE: Input Left, Right, Up, Down, SpinRight to unlock the vault.',
      ],
    },
    // `writing_cube` Artifact!
    {
      id: 'artifact_writing_cube',
      type: 'Artifact',
      x: 8,
      y: 4.5,
      z: 14,
      face: 'Front',
      artifactId: 'writing_cube',
    },
    // Heart Cube #3 atop high floating Zu plinth!
    {
      id: 'heart_zu_ruins',
      type: 'HeartCube',
      x: 11,
      y: 12.5,
      z: 5,
      face: 'Front',
    },
    // TreasureChest Golden Cube
    {
      id: 'chest_zu_golden',
      type: 'TreasureChest',
      x: 14,
      y: 4,
      z: 15,
      face: 'Front',
      rewardId: 'cube_zu_chest',
      rewardKind: 'GoldenCube',
    },
    // 8 Cube Shards
    { id: 'shard_zu_1', type: 'CubeShard', x: 5, y: 4.5, z: 15, phaseOffset: 0.0 },
    { id: 'shard_zu_2', type: 'CubeShard', x: 16, y: 4.5, z: 15, phaseOffset: 0.8 },
    { id: 'shard_zu_3', type: 'CubeShard', x: 16, y: 4.5, z: 9, phaseOffset: 1.6 },
    { id: 'shard_zu_4', type: 'CubeShard', x: 5, y: 4.5, z: 9, phaseOffset: 2.4 },
    { id: 'shard_zu_5', type: 'CubeShard', x: 8, y: 8.5, z: 6, phaseOffset: 3.2 },
    { id: 'shard_zu_6', type: 'CubeShard', x: 13, y: 8.5, z: 6, phaseOffset: 4.0 },
    { id: 'shard_zu_7', type: 'CubeShard', x: 9, y: 12.5, z: 5, phaseOffset: 4.8 },
    { id: 'shard_zu_8', type: 'CubeShard', x: 12, y: 12.5, z: 5, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_zu_warpgate_rune',
      kind: 'rune',
      x: 11,
      y: 6.7,
      z: 12.15,
      w: 1.4,
      h: 1.8,
      face: 'Front',
      color: '#FFBE24',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_zu_codemachine_glyph',
      kind: 'rune',
      x: 15,
      y: 5.5,
      z: 12.55,
      w: 1.1,
      h: 1.8,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'zu_city_ruins',
    name: 'Ancient Zu City Ruins',
    biome: 'zu',
    trileSet: 'zu',
    skyId: 'zu_sky',
    musicTrack: 'zu',
    size: { x: 22, y: 22, z: 22 },
    spawn: { x: 10, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    hasWarpGate: true,
    nodePos: { x: -4, y: 4, z: -4 },
    mapNeighbors: ['nature_hub', 'observatory', 'clock', 'memory_core'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: CELESTIAL OBSERVATORY (`observatory`, 20x20x20)
// ============================================================================

function buildObservatory(): LevelDef {
  const g = new TrileGridBuilder();

  // Mountain Peak Observatory Foundation (y = 0..2)
  g.fillBox(5, 0, 5, 14, 0, 14, TRILE_ID.OBSERVATORY_SLATE);
  g.fillBox(4, 1, 4, 15, 2, 15, TRILE_ID.OBSERVATORY_SLATE);

  // Snow-dusted Observatory Deck (y = 3 -> top y = 4)
  g.fillTopDeck(4, 4, 15, 15, 3, TRILE_ID.OBSERVATORY_FROST_TURF, TRILE_ID.OBSERVATORY_SLATE);

  // Raised Orrery & Telescope Dome Balcony (x: 6..13, z: 5..10, y = 4..6 -> top y = 7)
  g.fillBox(6, 4, 5, 13, 5, 10, TRILE_ID.OBSERVATORY_SLATE);
  g.fillTopDeck(6, 5, 13, 10, 6, TRILE_ID.OBSERVATORY_SLATE, TRILE_ID.OBSERVATORY_BRASS_RUNE);
  g.column(7, 4, 6, 11, TRILE_ID.LADDER_ALL);

  // High Star-Spire Crown (x: 8..11, z: 6..8, y = 10 -> top y = 11)
  g.fillBox(8, 10, 6, 11, 10, 8, TRILE_ID.OBSERVATORY_BRASS_RUNE);
  g.column(12, 7, 10, 7, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_obs_orrery',
      kind: 'orrery',
      x: 10,
      y: 7,
      z: 7,
      sx: 2.6,
      sy: 3.4,
      sz: 2.6,
      color: '#E8BC54',
      accent: '#75E8FF',
      label: 'Celestial Orrery',
    },
    {
      id: 'art_obs_telescope_stand',
      kind: 'telescope_stand',
      x: 12,
      y: 7,
      z: 9,
      sx: 1.4,
      sy: 2.2,
      sz: 1.4,
      color: '#E8BC54',
      accent: '#364369',
      label: 'Binary Star Telescope',
    },
    {
      id: 'art_obs_arch',
      kind: 'arch',
      x: 6,
      y: 4,
      z: 13.5,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#364369',
      accent: '#E8BC54',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_observatory_to_zu',
      x: 6,
      y: 4,
      z: 14,
      face: 'Front',
      targetRoom: 'zu_city_ruins',
      targetDoorId: 'door_zu_to_observatory',
      label: 'Ancient Zu City Ruins',
    },
  ];

  const entities: EntityPlacement[] = [
    // Observatory Telescope (opens screen = 'telescope', solved by RTLTLTRTRTLT -> RT LT LT RT RT LT)
    {
      id: 'telescope_observatory',
      type: 'Telescope',
      x: 12,
      y: 7,
      z: 9,
      face: 'Front',
      puzzleId: 'observatory_telescope',
      rewardId: 'anticube_observatory_telescope',
      rewardKind: 'AntiCube',
      codeSequence: [
        'SpinRight',
        'SpinLeft',
        'SpinLeft',
        'SpinRight',
        'SpinRight',
        'SpinLeft',
      ],
    },
    {
      id: 'signpost_observatory',
      type: 'Signpost',
      x: 9,
      y: 7,
      z: 9,
      face: 'Front',
      dialogue: [
        'BINARY STAR CODE: Peer into the Telescope to watch the twin star blink RTLTLTRTRTLT (RT, LT, LT, RT, RT, LT).',
      ],
    },
    // `counting_cube` Artifact!
    {
      id: 'artifact_counting_cube',
      type: 'Artifact',
      x: 13,
      y: 4.5,
      z: 13,
      face: 'Front',
      artifactId: 'counting_cube',
    },
    {
      id: 'cube_observatory_dome',
      type: 'GoldenCube',
      x: 10,
      y: 11.5,
      z: 7,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_obs_1', type: 'CubeShard', x: 5, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_obs_2', type: 'CubeShard', x: 14, y: 4.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_obs_3', type: 'CubeShard', x: 8, y: 7.5, z: 6, phaseOffset: 3.0 },
    { id: 'shard_obs_4', type: 'CubeShard', x: 9, y: 11.5, z: 7, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_obs_star_glyph',
      kind: 'rune',
      x: 10,
      y: 9.2,
      z: 5.5,
      w: 1.5,
      h: 1.5,
      face: 'Front',
      color: '#F7CE5E',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'observatory',
    name: 'Celestial Observatory',
    biome: 'zu',
    trileSet: 'observatory',
    skyId: 'observatory_sky',
    musicTrack: 'observatory',
    size: { x: 20, y: 20, z: 20 },
    spawn: { x: 8, y: 4, z: 14 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: -8, y: 6, z: -6 },
    mapNeighbors: ['zu_city_ruins'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: CHRONOMETER CLOCK TOWER (`clock`, 18x28x18)
// ============================================================================

function buildClockTower(): LevelDef {
  const g = new TrileGridBuilder();

  // Base Island (y = 0..2)
  g.fillBox(5, 0, 5, 12, 0, 12, TRILE_ID.CLOCK_STONE);
  g.fillBox(4, 1, 4, 13, 2, 13, TRILE_ID.CLOCK_STONE);

  // Courtyard Deck (y = 3 -> top y = 4)
  g.fillTopDeck(4, 4, 13, 13, 3, TRILE_ID.CLOCK_STONE, TRILE_ID.CLOCK_BRONZE);

  // Tall Clock Tower Shaft (x: 7..10, z: 7..10, y = 4..20)
  g.fillBox(7, 4, 7, 10, 19, 10, TRILE_ID.CLOCK_STONE);
  // Illuminated dial bands at y = 8, 12, 16, 20
  for (const bandY of [8, 12, 16, 20]) {
    g.fillTopDeck(6, 6, 11, 11, bandY, TRILE_ID.CLOCK_GOLD_DIAL, TRILE_ID.CLOCK_BRONZE);
  }
  // Vertical climbing ladders ascending all 4 clock-hand tiers
  g.column(6, 4, 8, 11, TRILE_ID.LADDER_ALL);
  g.column(11, 9, 12, 11, TRILE_ID.LADDER_ALL);
  g.column(11, 13, 16, 6, TRILE_ID.LADDER_ALL);
  g.column(6, 17, 20, 6, TRILE_ID.LADDER_ALL);

  // Crown Belfry Deck (x: 6..11, z: 6..11, y = 20 -> top y = 21)
  g.set(6, 20, 6, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_clock_tower_dial',
      kind: 'clock_tower',
      x: 9,
      y: 21,
      z: 9,
      sx: 3.0,
      sy: 4.5,
      sz: 3.0,
      color: '#E8DEC3',
      accent: '#F7CF63',
      label: 'Grand Chronometer',
    },
    {
      id: 'art_clock_arch',
      kind: 'arch',
      x: 9,
      y: 4,
      z: 12.2,
      sx: 2.2,
      sy: 2.8,
      sz: 0.8,
      color: '#E8DEC3',
      accent: '#F7CF63',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_clock_to_zu',
      x: 9,
      y: 4,
      z: 12,
      face: 'Front',
      targetRoom: 'zu_city_ruins',
      targetDoorId: 'door_zu_to_clock',
      label: 'Ancient Zu City Ruins',
    },
  ];

  const entities: EntityPlacement[] = [
    // 4 ClockHand pillars awarding 4 Anti-Cubes!
    {
      id: 'clockhand_second',
      type: 'ClockHand',
      x: 9,
      y: 9,
      z: 11,
      face: 'Front',
      clockHandKind: 'second',
      puzzleId: 'clock_hand_second',
      rewardId: 'anticube_clock_second',
      rewardKind: 'AntiCube',
    },
    {
      id: 'clockhand_minute',
      type: 'ClockHand',
      x: 11,
      y: 13,
      z: 9,
      face: 'Right',
      clockHandKind: 'minute',
      puzzleId: 'clock_hand_minute',
      rewardId: 'anticube_clock_minute',
      rewardKind: 'AntiCube',
    },
    {
      id: 'clockhand_hour',
      type: 'ClockHand',
      x: 9,
      y: 17,
      z: 6,
      face: 'Back',
      clockHandKind: 'hour',
      puzzleId: 'clock_hand_hour',
      rewardId: 'anticube_clock_hour',
      rewardKind: 'AntiCube',
    },
    {
      id: 'clockhand_day',
      type: 'ClockHand',
      x: 8,
      y: 21,
      z: 8,
      face: 'Left',
      clockHandKind: 'day',
      puzzleId: 'clock_hand_day',
      rewardId: 'anticube_clock_day',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_clock_tower',
      type: 'Signpost',
      x: 6,
      y: 4,
      z: 12,
      face: 'Front',
      dialogue: [
        'CHRONOMETER TOWER: Align all four Clock Hands (Second, Minute, Hour, Day) to claim 4 Anti-Cubes!',
      ],
    },
    {
      id: 'cube_clock_summit',
      type: 'GoldenCube',
      x: 10,
      y: 21.5,
      z: 10,
      face: 'Front',
    },
    // 8 Cube Shards climbing the tower
    { id: 'shard_clock_1', type: 'CubeShard', x: 5, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_clock_2', type: 'CubeShard', x: 12, y: 4.5, z: 12, phaseOffset: 0.8 },
    { id: 'shard_clock_3', type: 'CubeShard', x: 7, y: 9.5, z: 11, phaseOffset: 1.6 },
    { id: 'shard_clock_4', type: 'CubeShard', x: 11, y: 9.5, z: 8, phaseOffset: 2.4 },
    { id: 'shard_clock_5', type: 'CubeShard', x: 11, y: 13.5, z: 7, phaseOffset: 3.2 },
    { id: 'shard_clock_6', type: 'CubeShard', x: 7, y: 17.5, z: 6, phaseOffset: 4.0 },
    { id: 'shard_clock_7', type: 'CubeShard', x: 10, y: 17.5, z: 6, phaseOffset: 4.8 },
    { id: 'shard_clock_8', type: 'CubeShard', x: 9, y: 21.5, z: 11, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_clock_dial_front',
      kind: 'rune',
      x: 9,
      y: 11,
      z: 11.55,
      w: 1.4,
      h: 1.4,
      face: 'Front',
      color: '#F7CF63',
      emissive: true,
    },
    {
      id: 'bg_clock_dial_back',
      kind: 'rune',
      x: 9,
      y: 19,
      z: 5.45,
      w: 1.4,
      h: 1.4,
      face: 'Back',
      color: '#F7CF63',
      emissive: true,
    },
  ];

  return {
    id: 'clock',
    name: 'Chronometer Clock Tower',
    biome: 'zu',
    trileSet: 'clock',
    skyId: 'clock_sky',
    musicTrack: 'clock',
    size: { x: 18, y: 28, z: 18 },
    spawn: { x: 8, y: 4, z: 12 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    isClockTower: true,
    nodePos: { x: -4, y: 8, z: -2 },
    mapNeighbors: ['zu_city_ruins'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 4: HYPER-PRISM MEMORY CORE (`memory_core`, 24x22x24)
// ============================================================================

function buildMemoryCore(): LevelDef {
  const g = new TrileGridBuilder();

  // Floating Void Trixel Sanctuary Entry (x: 9..14, z: 15..19, y = 3 -> top y = 4)
  g.fillBox(10, 2, 16, 13, 2, 18, TRILE_ID.XU_OBSIDIAN);
  g.fillTopDeck(9, 15, 14, 19, 3, TRILE_ID.XU_CYAN_GLYPH, TRILE_ID.XU_OBSIDIAN);

  // Central Stargate Dais (x: 9..14, z: 9..13, y = 4 -> top y = 5)
  g.fillBox(10, 3, 10, 13, 3, 12, TRILE_ID.XU_OBSIDIAN);
  g.fillTopDeck(9, 9, 14, 13, 4, TRILE_ID.CMY_CRYSTAL_CYAN, TRILE_ID.XU_OBSIDIAN);
  // Stepping bridge from entry (z=15) to Stargate Dais (z=13)
  g.set(11, 3, 14, TRILE_ID.ZU_PLINTH);
  g.set(12, 3, 14, TRILE_ID.ZU_PLINTH);

  // West Temple of Love Heart Altar Island (x: 3..6, z: 9..13, y = 5 -> top y = 6)
  g.fillBox(4, 4, 10, 5, 4, 12, TRILE_ID.XU_OBSIDIAN);
  g.fillTopDeck(3, 9, 6, 13, 5, TRILE_ID.CMY_CRYSTAL_MAGENTA, TRILE_ID.CMY_CHALK_TILE);
  g.set(7, 4, 11, TRILE_ID.ZU_PLINTH);
  g.set(8, 4, 11, TRILE_ID.ZU_PLINTH);

  // East Cyan Monolith Prism Island (x: 17..20, z: 9..13, y = 5 -> top y = 6)
  g.fillBox(18, 4, 10, 19, 4, 12, TRILE_ID.XU_OBSIDIAN);
  g.fillTopDeck(17, 9, 20, 13, 5, TRILE_ID.CMY_CRYSTAL_CYAN, TRILE_ID.XU_VOID_CRYSTAL);
  g.set(15, 4, 11, TRILE_ID.ZU_PLINTH);
  g.set(16, 4, 11, TRILE_ID.ZU_PLINTH);

  // North Astral Monolith Crown (x: 9..14, z: 3..6, y = 7 -> top y = 8)
  g.fillBox(10, 6, 4, 13, 6, 5, TRILE_ID.XU_OBSIDIAN);
  g.fillTopDeck(9, 3, 14, 6, 7, TRILE_ID.XU_VOID_CRYSTAL, TRILE_ID.XU_CYAN_GLYPH);
  g.set(11, 5, 8, TRILE_ID.ZU_PLINTH);
  g.set(12, 6, 7, TRILE_ID.ZU_PLINTH);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_memory_stargate',
      kind: 'stargate',
      x: 11.5,
      y: 5,
      z: 11,
      sx: 3.4,
      sy: 4.8,
      sz: 1.6,
      color: '#FFBE24',
      accent: '#42EEFF',
      label: '32/64-Cube Stargate',
    },
    {
      id: 'art_memory_heart_altar',
      kind: 'heart_altar',
      x: 4.5,
      y: 6,
      z: 11,
      sx: 2.2,
      sy: 2.6,
      sz: 2.2,
      color: '#F5F7FA',
      accent: '#FF4AB8',
      label: 'Temple of Love Heart Altar',
    },
    {
      id: 'art_memory_monolith_east',
      kind: 'obelisk',
      x: 19,
      y: 6,
      z: 11,
      sx: 1.4,
      sy: 4.2,
      sz: 1.4,
      color: '#252342',
      accent: '#42EEFF',
    },
    {
      id: 'art_memory_monolith_north',
      kind: 'obelisk',
      x: 11.5,
      y: 8,
      z: 4,
      sx: 1.6,
      sy: 4.6,
      sz: 1.4,
      color: '#252342',
      accent: '#FF4AB8',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_memory_to_nature',
      x: 10,
      y: 4,
      z: 18,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_memory',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_memory_to_zu',
      x: 13,
      y: 4,
      z: 18,
      face: 'Front',
      targetRoom: 'zu_city_ruins',
      targetDoorId: 'door_zu_to_memory',
      label: 'Ancient Zu City Ruins',
    },
  ];

  const entities: EntityPlacement[] = [
    // 32-Cube & 64-Cube Stargate!
    {
      id: 'stargate_memory_core',
      type: 'Stargate',
      x: 12,
      y: 5,
      z: 11,
      face: 'Front',
    },
    // Temple of Love HeartAltar for 3 Heart Cubes!
    {
      id: 'heart_altar_memory',
      type: 'HeartAltar',
      x: 5,
      y: 6,
      z: 11,
      face: 'Front',
      puzzleId: 'temple_of_love_heart_altar',
    },
    // BlackHole void tear hazards flanking the void bridges
    { id: 'blackhole_memory_1', type: 'BlackHole', x: 8, y: 6, z: 14, phaseOffset: 0.0 },
    { id: 'blackhole_memory_2', type: 'BlackHole', x: 15, y: 6, z: 14, phaseOffset: 2.0 },
    { id: 'blackhole_memory_3', type: 'BlackHole', x: 15, y: 8, z: 7, phaseOffset: 4.0 },
    // 3 Memory Core Monolith / Void Anti-Cubes
    {
      id: 'obelisk_memory_cyan',
      type: 'TetrominoObelisk',
      x: 19,
      y: 6,
      z: 11,
      face: 'Front',
      puzzleId: 'memory_cyan_monolith',
      rewardId: 'anticube_memory_cyan',
      rewardKind: 'AntiCube',
      codeSequence: ['Up', 'Down', 'Left', 'Right', 'Jump'],
    },
    {
      id: 'obelisk_memory_magenta',
      type: 'TetrominoObelisk',
      x: 12,
      y: 8,
      z: 5,
      face: 'Front',
      puzzleId: 'memory_magenta_monolith',
      rewardId: 'anticube_memory_magenta',
      rewardKind: 'AntiCube',
      codeSequence: ['SpinRight', 'Up', 'SpinLeft', 'Down', 'Jump'],
    },
    {
      id: 'anticube_memory_void',
      type: 'AntiCube',
      x: 10,
      y: 8.5,
      z: 5,
      face: 'Front',
    },
    {
      id: 'signpost_memory_core',
      type: 'Signpost',
      x: 11,
      y: 4,
      z: 16,
      face: 'Front',
      dialogue: [
        'MEMORY CORE: Approach the Stargate with 32 Cubes for Awakening, or all 64 Cubes for Transcendence.',
        'Place all 3 Heart Cubes upon the Temple of Love Altar to the West.',
      ],
    },
    // 8 Cube Shards
    { id: 'shard_memory_1', type: 'CubeShard', x: 9, y: 4.5, z: 16, phaseOffset: 0.0 },
    { id: 'shard_memory_2', type: 'CubeShard', x: 14, y: 4.5, z: 16, phaseOffset: 0.8 },
    { id: 'shard_memory_3', type: 'CubeShard', x: 10, y: 5.5, z: 12, phaseOffset: 1.6 },
    { id: 'shard_memory_4', type: 'CubeShard', x: 13, y: 5.5, z: 12, phaseOffset: 2.4 },
    { id: 'shard_memory_5', type: 'CubeShard', x: 4, y: 6.5, z: 10, phaseOffset: 3.2 },
    { id: 'shard_memory_6', type: 'CubeShard', x: 18, y: 6.5, z: 10, phaseOffset: 4.0 },
    { id: 'shard_memory_7', type: 'CubeShard', x: 9, y: 8.5, z: 4, phaseOffset: 4.8 },
    { id: 'shard_memory_8', type: 'CubeShard', x: 13, y: 8.5, z: 4, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_memory_prism_1',
      kind: 'rune',
      x: 11.5,
      y: 7.5,
      z: 11.8,
      w: 2.2,
      h: 2.2,
      face: 'Front',
      color: '#42EEFF',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_memory_prism_2',
      kind: 'rune',
      x: 4.5,
      y: 8.0,
      z: 11.5,
      w: 1.4,
      h: 1.4,
      face: 'Front',
      color: '#FF4AB8',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'memory_core',
    name: 'Hyper-Prism Memory Core',
    biome: 'memory',
    trileSet: 'cmycave',
    skyId: 'memory_sky',
    musicTrack: 'memory',
    size: { x: 24, y: 22, z: 24 },
    spawn: { x: 11, y: 4, z: 17 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 0, y: 9, z: -6 },
    mapNeighbors: ['nature_hub', 'zu_city_ruins'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const ZU_CITY_RUINS: LevelDef = buildZuCityRuins();
export const OBSERVATORY: LevelDef = buildObservatory();
export const CLOCK_TOWER: LevelDef = buildClockTower();
export const MEMORY_CORE: LevelDef = buildMemoryCore();

export const BIOME6_ZU_MEMORY_LEVELS: readonly LevelDef[] = [
  ZU_CITY_RUINS,
  OBSERVATORY,
  CLOCK_TOWER,
  MEMORY_CORE,
];
