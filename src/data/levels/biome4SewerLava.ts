// ============================================================================
// krunked FEZ — Biome 4: Sewer & Volcanic Lava (4 Sculpted 3D Diorama Rooms)
// 1. sewer_hub     — Sewer Cistern Hub (Warp Gate #3 + ValveWheel controlling global sewerWaterOffset)
// 2. sewer_geyser  — Geyser Shaft (rising GeyserPlatform columns + Sewer liquid)
// 3. sewer_pillars — Sluice Pillars (rising tide + QR/glyph monolith)
// 4. lava_fork     — Volcanic Lava Fork (Lava liquid hazard + Crumble bridges + hidden Anti-Cube)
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
// ROOM 1: SEWER CISTERN HUB (`sewer_hub`, 22x20x22)
// ============================================================================

function buildSewerHub(): LevelDef {
  const g = new TrileGridBuilder();

  // Submerged Cistern Floor (y = 0..1; liquidHeight = 6.5, drains by -2.5 / -5.0!)
  g.fillBox(3, 0, 3, 18, 0, 18, TRILE_ID.SEWER_BRICK);
  g.fillBox(4, 1, 4, 17, 1, 17, TRILE_ID.SEWER_BRICK);

  // Lower Drain Deck exposed once valve drains sewer (-5.0 -> water drops to 1.5!)
  g.fillTopDeck(5, 5, 16, 16, 2, TRILE_ID.SEWER_BRICK, TRILE_ID.SEWER_GRATE);

  // High Upper Walkways & Warp Gate #3 Dais (above initial high tide 6.5 -> top y = 8)
  g.fillBox(4, 3, 13, 17, 6, 17, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(4, 13, 17, 17, 7, TRILE_ID.SEWER_CONDUIT, TRILE_ID.SEWER_BRICK);

  // Central Warp Gate #3 Dais (x: 9..12, z: 9..12, y = 3..7 -> top y = 8)
  g.fillBox(9, 3, 9, 12, 6, 12, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(9, 9, 12, 12, 7, TRILE_ID.SEWER_CONDUIT, TRILE_ID.BELL_GOLD_RUNE);

  // North Valve Platform (x: 8..13, z: 4..7, y = 3..7 -> top y = 8)
  g.fillBox(8, 3, 4, 13, 6, 7, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(8, 4, 13, 7, 7, TRILE_ID.SEWER_CONDUIT, TRILE_ID.SEWER_GRATE);

  // Connecting Grate Bridges at y = 7 (top y = 8)
  g.set(10, 7, 8, TRILE_ID.SEWER_GRATE);
  g.set(11, 7, 8, TRILE_ID.SEWER_GRATE);

  // Mossy Vine & Ladder Down into Drained Basin (y = 3..7)
  g.fillBox(6, 3, 12, 7, 7, 12, TRILE_ID.SEWER_VINE);
  g.column(14, 3, 7, 12, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_sewer_warpgate_3',
      kind: 'warp_gate',
      x: 11,
      y: 8,
      z: 11,
      sx: 2.2,
      sy: 3.4,
      sz: 2.2,
      color: '#365C43',
      accent: '#85E06E',
      label: 'Warp Gate #3',
    },
    {
      id: 'art_sewer_valve_stand',
      kind: 'valve_stand',
      x: 10,
      y: 8,
      z: 6,
      sx: 1.4,
      sy: 2.0,
      sz: 1.4,
      color: '#529684',
      accent: '#D9483B',
      label: 'Cistern Drain Valve',
    },
    {
      id: 'art_sewer_pipe_west',
      kind: 'pipe',
      x: 5,
      y: 8,
      z: 14,
      sx: 1.3,
      sy: 3.5,
      sz: 1.3,
      color: '#529684',
      accent: '#8CE6C8',
    },
    {
      id: 'art_sewer_pipe_east',
      kind: 'pipe',
      x: 16,
      y: 8,
      z: 14,
      sx: 1.3,
      sy: 3.5,
      sz: 1.3,
      color: '#529684',
      accent: '#8CE6C8',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_sewer_to_nature',
      x: 7,
      y: 8,
      z: 16,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_sewer',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_sewer_to_geyser',
      x: 15,
      y: 8,
      z: 16,
      face: 'Front',
      targetRoom: 'sewer_geyser',
      targetDoorId: 'door_geyser_to_sewer',
      label: 'Geyser Shaft',
    },
    {
      id: 'door_sewer_to_pillars',
      x: 12,
      y: 8,
      z: 5,
      face: 'Front',
      targetRoom: 'sewer_pillars',
      targetDoorId: 'door_pillars_to_sewer',
      label: 'Sluice Pillars',
    },
    {
      id: 'door_sewer_to_lava',
      x: 11,
      y: 3,
      z: 8,
      face: 'Front',
      targetRoom: 'lava_fork',
      targetDoorId: 'door_lava_to_sewer',
      label: 'Volcanic Lava Fork',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'warpgate_sewer_hub',
      type: 'WarpGate',
      x: 11,
      y: 8,
      z: 11,
      face: 'Front',
      dialogue: [
        'WARP GATE #3 — Sewer Cistern Hub.',
        'Turn the crimson Valve Wheel twice to drain all connected sewer rooms by -5.0!',
      ],
    },
    // ValveWheel cycling sewerWaterOffset (0 -> -2.5 -> -5.0 -> 0) -> Anti-Cube!
    {
      id: 'valve_sewer_main',
      type: 'ValveWheel',
      x: 10,
      y: 8,
      z: 6,
      face: 'Front',
      puzzleId: 'sewer_valve_drain',
      rewardId: 'anticube_sewer_valve',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_sewer_valve',
      type: 'Signpost',
      x: 8,
      y: 8,
      z: 14,
      face: 'Front',
      dialogue: [
        'CISTERN CONTROL: Rotate the north Valve Wheel to drain the tide and expose the Lava Fork passage below.',
      ],
    },
    {
      id: 'cube_sewer_hub',
      type: 'GoldenCube',
      x: 7,
      y: 3.5,
      z: 8,
      face: 'Front',
    },
    {
      id: 'key_sewer_hub',
      type: 'SkeletonKey',
      x: 15,
      y: 3.5,
      z: 8,
      face: 'Front',
    },
    // 8 Cube Shards
    { id: 'shard_sewer_1', type: 'CubeShard', x: 5, y: 8.5, z: 16, phaseOffset: 0.0 },
    { id: 'shard_sewer_2', type: 'CubeShard', x: 11, y: 8.5, z: 16, phaseOffset: 0.8 },
    { id: 'shard_sewer_3', type: 'CubeShard', x: 16, y: 8.5, z: 15, phaseOffset: 1.6 },
    { id: 'shard_sewer_4', type: 'CubeShard', x: 9, y: 8.5, z: 5, phaseOffset: 2.4 },
    { id: 'shard_sewer_5', type: 'CubeShard', x: 6, y: 3.5, z: 6, phaseOffset: 3.2 },
    { id: 'shard_sewer_6', type: 'CubeShard', x: 15, y: 3.5, z: 6, phaseOffset: 4.0 },
    { id: 'shard_sewer_7', type: 'CubeShard', x: 6, y: 3.5, z: 10, phaseOffset: 4.8 },
    { id: 'shard_sewer_8', type: 'CubeShard', x: 15, y: 3.5, z: 10, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_sewer_warpgate_rune',
      kind: 'rune',
      x: 11,
      y: 9.7,
      z: 12.15,
      w: 1.3,
      h: 1.8,
      face: 'Front',
      color: '#85E06E',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'sewer_hub',
    name: 'Sewer Cistern Hub',
    biome: 'sewer',
    trileSet: 'sewer',
    skyId: 'sewer_sky',
    musicTrack: 'sewer',
    size: { x: 22, y: 20, z: 22 },
    spawn: { x: 9, y: 8, z: 16 },
    spawnViewpoint: 'Front',
    liquidType: 'Sewer',
    liquidHeight: 6.5,
    hasWarpGate: true,
    nodePos: { x: 4, y: -4, z: 4 },
    mapNeighbors: ['nature_hub', 'sewer_geyser', 'sewer_pillars', 'lava_fork'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: GEYSER SHAFT (`sewer_geyser`, 20x20x18)
// ============================================================================

function buildSewerGeyser(): LevelDef {
  const g = new TrileGridBuilder();

  // Submerged Shaft Basin (y = 0..1; liquidHeight = 3.0)
  g.fillBox(3, 0, 4, 16, 0, 14, TRILE_ID.SEWER_BRICK);
  g.fillBox(3, 1, 4, 16, 1, 14, TRILE_ID.SEWER_BRICK);

  // West Entry Conduit Deck (x: 3..6, z: 7..11, y = 2..3 -> top y = 4)
  g.fillBox(3, 2, 7, 6, 2, 11, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(3, 7, 6, 11, 3, TRILE_ID.SEWER_CONDUIT, TRILE_ID.SEWER_GRATE);

  // Mid Vaulted Pipe Pier (x: 10..11, z: 8..10, y = 2..6 -> top y = 7)
  g.fillBox(10, 2, 8, 11, 5, 10, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(10, 8, 11, 10, 6, TRILE_ID.SEWER_CONDUIT, TRILE_ID.SEWER_GRATE);

  // East High Geyser Summit Sanctuary (x: 14..17, z: 7..11, y = 8..9 -> top y = 10)
  g.fillBox(14, 8, 7, 17, 8, 11, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(14, 7, 17, 11, 9, TRILE_ID.SEWER_CONDUIT, TRILE_ID.BELL_GOLD_RUNE);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_geyser_pipe_1',
      kind: 'pipe',
      x: 8,
      y: 2,
      z: 9,
      sx: 1.2,
      sy: 2.2,
      sz: 1.2,
      color: '#529684',
      accent: '#8CE6C8',
    },
    {
      id: 'art_geyser_pipe_2',
      kind: 'pipe',
      x: 12,
      y: 2,
      z: 9,
      sx: 1.2,
      sy: 3.4,
      sz: 1.2,
      color: '#529684',
      accent: '#8CE6C8',
    },
    {
      id: 'art_geyser_arch',
      kind: 'arch',
      x: 4,
      y: 4,
      z: 9,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#568A66',
      accent: '#A4F092',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_geyser_to_sewer',
      x: 4,
      y: 4,
      z: 9,
      face: 'Front',
      targetRoom: 'sewer_hub',
      targetDoorId: 'door_sewer_to_geyser',
      label: 'Sewer Cistern Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Rising GeyserPlatform columns riding sewer water jets!
    { id: 'geyser_plat_1', type: 'GeyserPlatform', x: 8, y: 4, z: 9, phaseOffset: 0 },
    { id: 'geyser_plat_2', type: 'GeyserPlatform', x: 12, y: 6, z: 9, phaseOffset: 80 },
    { id: 'geyser_plat_3', type: 'GeyserPlatform', x: 13, y: 7, z: 9, phaseOffset: 160 },
    {
      id: 'signpost_geyser',
      type: 'Signpost',
      x: 5,
      y: 4,
      z: 10,
      face: 'Front',
      dialogue: [
        'GEYSER SHAFT: Ride the rising sewer geyser platforms up to the high eastern shrine!',
      ],
    },
    {
      id: 'anticube_sewer_geyser',
      type: 'AntiCube',
      x: 16,
      y: 10.5,
      z: 9,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_geyser_1', type: 'CubeShard', x: 6, y: 4.5, z: 8, phaseOffset: 0.0 },
    { id: 'shard_geyser_2', type: 'CubeShard', x: 11, y: 7.5, z: 9, phaseOffset: 1.5 },
    { id: 'shard_geyser_3', type: 'CubeShard', x: 14, y: 10.5, z: 8, phaseOffset: 3.0 },
    { id: 'shard_geyser_4', type: 'CubeShard', x: 15, y: 10.5, z: 10, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_geyser_mist_1',
      kind: 'waterfall',
      x: 8,
      y: 4.0,
      z: 9.4,
      w: 1.2,
      h: 4.0,
      face: 'Front',
      color: '#9BF584',
      animated: true,
    },
  ];

  return {
    id: 'sewer_geyser',
    name: 'Geyser Shaft',
    biome: 'sewer',
    trileSet: 'sewer',
    skyId: 'sewer_sky',
    musicTrack: 'sewer',
    size: { x: 20, y: 20, z: 18 },
    spawn: { x: 5, y: 4, z: 9 },
    spawnViewpoint: 'Front',
    liquidType: 'Sewer',
    liquidHeight: 3.0,
    nodePos: { x: 7, y: -5, z: 6 },
    mapNeighbors: ['sewer_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: SLUICE PILLARS (`sewer_pillars`, 20x18x20)
// ============================================================================

function buildSewerPillars(): LevelDef {
  const g = new TrileGridBuilder();

  // Cistern Basin (y = 0..1; liquidHeight = 5.5 -> lowered by global sewerWaterOffset!)
  g.fillBox(3, 0, 3, 16, 0, 16, TRILE_ID.SEWER_BRICK);
  g.fillBox(4, 1, 4, 15, 1, 15, TRILE_ID.SEWER_BRICK);

  // Entry Pillar Terrace (x: 4..8, z: 11..15, y = 2..6 -> top y = 7)
  g.fillBox(4, 2, 11, 8, 5, 15, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(4, 11, 8, 15, 6, TRILE_ID.SEWER_CONDUIT, TRILE_ID.SEWER_GRATE);

  // Rising-Tide Stepping Pillars (y = 2..5 -> top y = 6, 4)
  g.fillBox(10, 2, 12, 11, 5, 13, TRILE_ID.SEWER_BRICK);
  g.fillBox(13, 2, 10, 14, 5, 11, TRILE_ID.SEWER_BRICK);
  g.fillBox(11, 2, 6, 13, 6, 8, TRILE_ID.SEWER_BRICK);
  g.fillTopDeck(11, 6, 13, 8, 6, TRILE_ID.SEWER_CONDUIT, TRILE_ID.BELL_GOLD_RUNE);

  // Lower Sluice Shelf revealed when tide drops (x: 5..8, z: 5..8, y = 2..3 -> top y = 4)
  g.fillBox(5, 2, 5, 8, 3, 8, TRILE_ID.SEWER_BRICK);
  g.column(9, 4, 6, 7, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_sewer_qr_monolith',
      kind: 'obelisk',
      x: 12,
      y: 7,
      z: 6.4,
      sx: 1.8,
      sy: 3.6,
      sz: 0.8,
      color: '#365C43',
      accent: '#A4F092',
      label: 'QR Glyph Monolith',
    },
    {
      id: 'art_sewer_pillars_pipe',
      kind: 'pipe',
      x: 5,
      y: 7,
      z: 12,
      sx: 1.2,
      sy: 3.0,
      sz: 1.2,
      color: '#529684',
      accent: '#8CE6C8',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_pillars_to_sewer',
      x: 6,
      y: 7,
      z: 14,
      face: 'Front',
      targetRoom: 'sewer_hub',
      targetDoorId: 'door_sewer_to_pillars',
      label: 'Sewer Cistern Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // QR / Glyph Monolith -> Anti-Cube!
    {
      id: 'obelisk_sewer_qr',
      type: 'TetrominoObelisk',
      x: 12,
      y: 7,
      z: 7,
      face: 'Front',
      puzzleId: 'sewer_qr_monolith',
      rewardId: 'anticube_sewer_qr',
      rewardKind: 'AntiCube',
      codeSequence: ['SpinLeft', 'SpinLeft', 'SpinRight', 'Jump'],
    },
    {
      id: 'signpost_sewer_qr',
      type: 'Signpost',
      x: 7,
      y: 7,
      z: 13,
      face: 'Front',
      dialogue: [
        'SLUICE QR MONOLITH: Decoded cipher reads SpinLeft, SpinLeft, SpinRight, Jump.',
      ],
    },
    // 4 Cube Shards
    { id: 'shard_sewerpil_1', type: 'CubeShard', x: 5, y: 7.5, z: 13, phaseOffset: 0.0 },
    { id: 'shard_sewerpil_2', type: 'CubeShard', x: 11, y: 6.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_sewerpil_3', type: 'CubeShard', x: 14, y: 6.5, z: 10, phaseOffset: 3.0 },
    { id: 'shard_sewerpil_4', type: 'CubeShard', x: 7, y: 4.5, z: 7, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_sewer_qr_tablet',
      kind: 'qr_tablet',
      x: 12,
      y: 8.6,
      z: 6.85,
      w: 1.6,
      h: 1.6,
      face: 'Front',
      color: '#CAFFA8',
      emissive: true,
    },
  ];

  return {
    id: 'sewer_pillars',
    name: 'Sluice Pillars',
    biome: 'sewer',
    trileSet: 'sewer',
    skyId: 'sewer_sky',
    musicTrack: 'sewer',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 6, y: 7, z: 13 },
    spawnViewpoint: 'Front',
    liquidType: 'Sewer',
    liquidHeight: 5.5,
    nodePos: { x: 1, y: -5, z: 6 },
    mapNeighbors: ['sewer_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 4: VOLCANIC LAVA FORK (`lava_fork`, 22x18x20)
// ============================================================================

function buildLavaFork(): LevelDef {
  const g = new TrileGridBuilder();

  // Volcanic Magma Caldera Floor (y = 0..1; liquidHeight = 2.4 -> Lava hazard!)
  g.fillBox(3, 0, 3, 18, 0, 16, TRILE_ID.LAVA_BASALT);
  g.fillBox(4, 1, 4, 17, 1, 15, TRILE_ID.LAVA_MAGMA_SEAM);

  // Entry Basalt Landing (x: 4..7, z: 8..12, y = 2..3 -> top y = 4)
  g.fillBox(4, 2, 8, 7, 2, 12, TRILE_ID.LAVA_BASALT);
  g.fillTopDeck(4, 8, 7, 12, 3, TRILE_ID.LAVA_BASALT, TRILE_ID.LAVA_MAGMA_SEAM);

  // Central Volcanic Fork Island (x: 10..12, z: 8..12, y = 2..4 -> top y = 5)
  g.fillBox(10, 2, 8, 12, 3, 12, TRILE_ID.LAVA_BASALT);
  g.fillTopDeck(10, 8, 12, 12, 4, TRILE_ID.LAVA_BASALT, TRILE_ID.LAVA_MAGMA_SEAM);
  g.set(8, 3, 10, TRILE_ID.LAVA_BRIDGE);
  g.set(9, 4, 10, TRILE_ID.LAVA_BRIDGE);

  // North Fork Golden Cube Spire (x: 10..12, z: 4..6, y = 2..6 -> top y = 7)
  g.fillBox(10, 2, 4, 12, 5, 6, TRILE_ID.LAVA_BASALT);
  g.fillTopDeck(10, 4, 12, 6, 6, TRILE_ID.LAVA_BASALT, TRILE_ID.BELL_GOLD_RUNE);
  g.set(11, 5, 7, TRILE_ID.LAVA_BRIDGE);

  // East Hidden Anti-Cube Obsidian Island (x: 15..18, z: 8..12, y = 2..5 -> top y = 6)
  g.fillBox(15, 2, 8, 18, 4, 12, TRILE_ID.LAVA_BASALT);
  g.fillTopDeck(15, 8, 18, 12, 5, TRILE_ID.LAVA_BASALT, TRILE_ID.LAVA_MAGMA_SEAM);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_lava_arch',
      kind: 'arch',
      x: 5,
      y: 4,
      z: 10,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#40343B',
      accent: '#FF6F2E',
    },
    {
      id: 'art_lava_pillar_east',
      kind: 'pillar',
      x: 17,
      y: 6,
      z: 10,
      sx: 1.2,
      sy: 3.2,
      sz: 1.2,
      color: '#40343B',
      accent: '#FFD65A',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_lava_to_sewer',
      x: 5,
      y: 4,
      z: 10,
      face: 'Front',
      targetRoom: 'sewer_hub',
      targetDoorId: 'door_sewer_to_lava',
      label: 'Sewer Cistern Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Brittle Lava CrumbleBlock stepping stones from central fork (x=12) to east Anti-Cube island (x=15)
    { id: 'crumble_lava_1', type: 'CrumbleBlock', x: 13, y: 4, z: 10, phaseOffset: 0 },
    { id: 'crumble_lava_2', type: 'CrumbleBlock', x: 14, y: 5, z: 10, phaseOffset: 0 },
    {
      id: 'signpost_lava_fork',
      type: 'Signpost',
      x: 6,
      y: 4,
      z: 11,
      face: 'Front',
      dialogue: [
        'VOLCANIC FORK: Never touch the molten magma below! Sprint across the brittle obsidian ledges.',
      ],
    },
    {
      id: 'cube_lava_fork',
      type: 'GoldenCube',
      x: 11,
      y: 7.5,
      z: 5,
      face: 'Front',
    },
    {
      id: 'anticube_lava_fork',
      type: 'AntiCube',
      x: 16,
      y: 6.5,
      z: 10,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_lava_1', type: 'CubeShard', x: 7, y: 4.5, z: 9, phaseOffset: 0.0 },
    { id: 'shard_lava_2', type: 'CubeShard', x: 11, y: 5.5, z: 11, phaseOffset: 1.5 },
    { id: 'shard_lava_3', type: 'CubeShard', x: 11, y: 7.5, z: 6, phaseOffset: 3.0 },
    { id: 'shard_lava_4', type: 'CubeShard', x: 17, y: 6.5, z: 9, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_lava_glow',
      kind: 'lantern_glow',
      x: 16,
      y: 7.6,
      z: 10,
      w: 1.8,
      h: 1.8,
      face: 'Front',
      color: '#FF6F2E',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'lava_fork',
    name: 'Volcanic Lava Fork',
    biome: 'lava',
    trileSet: 'lava',
    skyId: 'lava_sky',
    musicTrack: 'lava',
    size: { x: 22, y: 18, z: 20 },
    spawn: { x: 6, y: 4, z: 10 },
    spawnViewpoint: 'Front',
    liquidType: 'Lava',
    liquidHeight: 2.4,
    nodePos: { x: 4, y: -7, z: 8 },
    mapNeighbors: ['sewer_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const SEWER_HUB: LevelDef = buildSewerHub();
export const SEWER_GEYSER: LevelDef = buildSewerGeyser();
export const SEWER_PILLARS: LevelDef = buildSewerPillars();
export const LAVA_FORK: LevelDef = buildLavaFork();

export const BIOME4_SEWER_LAVA_LEVELS: readonly LevelDef[] = [
  SEWER_HUB,
  SEWER_GEYSER,
  SEWER_PILLARS,
  LAVA_FORK,
];
