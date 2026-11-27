// ============================================================================
// krunked FEZ — Biome 3: Industrial & New Mines (4 Sculpted 3D Diorama Rooms)
// 1. industrial_hub   — Industrial Hub (Warp Gate #2 + windmill gears + HeavyCrate WeightSwitch + Owl #4 + LockedDoor)
// 2. pivot_one        — Pivot Foundry (rotatable PivotPillar altering bridge geometry)
// 3. spinning_plates  — Spinning Plates (timed SpinBlock platforms + Bouncers)
// 4. mine_bomb_pillar — Mine Bomb Pillar (Bomb carry/throw + DestructibleWall + CrumbleBlock bridge)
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
// ROOM 1: INDUSTRIAL HUB (`industrial_hub`, 22x20x22)
// ============================================================================

function buildIndustrialHub(): LevelDef {
  const g = new TrileGridBuilder();

  // Heavy foundry island foundation (y = 0..2)
  g.fillBox(5, 0, 5, 16, 0, 16, TRILE_ID.MINE_ROCK);
  g.fillBox(4, 1, 4, 17, 1, 17, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillBox(3, 2, 3, 18, 2, 18, TRILE_ID.INDUSTRIAL_STEEL);

  // Main Foundry Deck (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 18, 18, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.STONE_BLOCK);

  // Raised Warp Gate #2 Dais (x: 9..12, z: 9..12, y = 4 -> top y = 5)
  g.fillTopDeck(9, 9, 12, 12, 4, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.BELL_GOLD_RUNE);

  // Upper Steel Catwalk Ring (y = 7 -> top y = 8)
  g.fillBox(5, 4, 4, 16, 6, 6, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(5, 4, 16, 6, 7, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);

  // Access Ladders to Upper Catwalk
  g.column(6, 4, 7, 7, TRILE_ID.INDUSTRIAL_LADDER);
  g.column(15, 4, 7, 7, TRILE_ID.INDUSTRIAL_LADDER);

  // East Gear Tower Platform (x: 15..18, z: 10..14, y = 4..6 -> top y = 7)
  g.fillBox(15, 4, 10, 18, 5, 14, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(15, 10, 18, 14, 6, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);
  g.column(14, 4, 6, 12, TRILE_ID.INDUSTRIAL_LADDER);

  // West Chest Gantry (x: 3..6, z: 10..13, y = 7 -> top y = 8)
  g.fillBox(3, 7, 10, 6, 7, 13, TRILE_ID.INDUSTRIAL_CATWALK);
  g.set(7, 7, 11, TRILE_ID.INDUSTRIAL_CATWALK);
  g.set(4, 4, 11, TRILE_ID.INDUSTRIAL_BOUNCER); // pneumatic piston launch to gantry!

  // High Windmill Crane Loft (x: 8..13, z: 4..6, y = 11 -> top y = 12)
  g.fillBox(8, 11, 4, 13, 11, 6, TRILE_ID.INDUSTRIAL_CATWALK);
  g.column(8, 8, 11, 7, TRILE_ID.INDUSTRIAL_LADDER);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_ind_warpgate_2',
      kind: 'warp_gate',
      x: 11,
      y: 5,
      z: 11,
      sx: 2.2,
      sy: 3.4,
      sz: 2.2,
      color: '#48535C',
      accent: '#42EBFF',
      label: 'Warp Gate #2',
    },
    {
      id: 'art_ind_windmill_1',
      kind: 'windmill',
      x: 17,
      y: 7,
      z: 12,
      sx: 1.8,
      sy: 5.4,
      sz: 1.8,
      color: '#6C7A85',
      accent: '#DE853E',
      label: 'Foundry Windmill',
    },
    {
      id: 'art_ind_windmill_2',
      kind: 'windmill',
      x: 6,
      y: 8,
      z: 5,
      sx: 1.5,
      sy: 4.2,
      sz: 1.5,
      color: '#6C7A85',
      accent: '#F0A44B',
    },
    {
      id: 'art_ind_pipe_1',
      kind: 'pipe',
      x: 11,
      y: 4,
      z: 7,
      sx: 1.2,
      sy: 3.2,
      sz: 1.2,
      color: '#525E69',
      accent: '#DE853E',
    },
    {
      id: 'art_ind_obelisk',
      kind: 'obelisk',
      x: 11,
      y: 12,
      z: 4.5,
      sx: 1.3,
      sy: 3.8,
      sz: 1.0,
      color: '#48535C',
      accent: '#F0A44B',
    },
    {
      id: 'art_ind_crate_stack',
      kind: 'crate_stack',
      x: 4.5,
      y: 4,
      z: 15.5,
      sx: 1.6,
      sy: 1.8,
      sz: 1.6,
      color: '#9A6738',
      accent: '#E5BA82',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_industrial_to_nature',
      x: 6,
      y: 4,
      z: 16,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_industrial',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_industrial_to_pivot',
      x: 16,
      y: 7,
      z: 11,
      face: 'Right',
      targetRoom: 'pivot_one',
      targetDoorId: 'door_pivot_to_industrial',
      label: 'Pivot Foundry',
    },
    {
      id: 'door_industrial_to_spinning',
      x: 14,
      y: 8,
      z: 5,
      face: 'Front',
      targetRoom: 'spinning_plates',
      targetDoorId: 'door_spinning_to_industrial',
      label: 'Spinning Plates',
    },
    {
      id: 'door_industrial_to_mine',
      x: 15,
      y: 4,
      z: 16,
      face: 'Front',
      targetRoom: 'mine_bomb_pillar',
      targetDoorId: 'door_mine_to_industrial',
      locked: true,
      label: 'Mine Bomb Pillar (Locked)',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'warpgate_industrial_hub',
      type: 'WarpGate',
      x: 11,
      y: 5,
      z: 11,
      face: 'Front',
      dialogue: [
        'WARP GATE #2 — Industrial Foundry Hub.',
        'Find the Skeleton Key on the plaza to unlock the sealed Mine Quarry door!',
      ],
    },
    {
      id: 'key_industrial_hub',
      type: 'SkeletonKey',
      x: 8,
      y: 4.5,
      z: 15,
      face: 'Front',
    },
    // Heavy Crate + Windmill WeightSwitch -> Anti-Cube!
    {
      id: 'heavycrate_windmill_1',
      type: 'HeavyCrate',
      x: 12,
      y: 4,
      z: 15,
      face: 'Front',
    },
    {
      id: 'switch_windmill_heavy',
      type: 'WeightSwitch',
      x: 10,
      y: 4,
      z: 15,
      face: 'Front',
      puzzleId: 'windmill_heavy_switch',
      rewardId: 'anticube_windmill_switch',
      rewardKind: 'AntiCube',
    },
    // Owl #4 perched atop the Foundry Windmill Loft!
    {
      id: 'owl_entity_windmill',
      type: 'Owl',
      x: 9,
      y: 12,
      z: 5,
      face: 'Front',
      owlId: 'owl_windmill',
      dialogue: [
        'HOOO... Four eyes watch the turning blades of the foundry.',
        'Seek my siblings by the Lighthouse, Waterfall, and Graveyard.',
      ],
    },
    {
      id: 'chest_industrial_golden',
      type: 'TreasureChest',
      x: 4,
      y: 8,
      z: 12,
      face: 'Front',
      rewardId: 'cube_industrial_chest',
      rewardKind: 'GoldenCube',
    },
    {
      id: 'obelisk_industrial_gears',
      type: 'TetrominoObelisk',
      x: 11,
      y: 12,
      z: 5,
      face: 'Front',
      puzzleId: 'industrial_hub_obelisk',
      rewardId: 'anticube_industrial_obelisk',
      rewardKind: 'AntiCube',
      codeSequence: ['SpinLeft', 'SpinRight', 'Up', 'Jump'],
    },
    {
      id: 'signpost_industrial_hub',
      type: 'Signpost',
      x: 10,
      y: 4,
      z: 17,
      face: 'Front',
      dialogue: [
        'FOUNDRY CRANE CIPHER: SpinLeft, SpinRight, Up, Jump atop the high crane.',
        'Set the Heavy Crate on the floor pressure switch to summon a second Anti-Cube!',
      ],
    },
    // 8 Cube Shards
    { id: 'shard_indhub_1', type: 'CubeShard', x: 4, y: 4.5, z: 14, phaseOffset: 0.0 },
    { id: 'shard_indhub_2', type: 'CubeShard', x: 13, y: 4.5, z: 15, phaseOffset: 0.8 },
    { id: 'shard_indhub_3', type: 'CubeShard', x: 17, y: 4.5, z: 8, phaseOffset: 1.6 },
    { id: 'shard_indhub_4', type: 'CubeShard', x: 16, y: 7.5, z: 13, phaseOffset: 2.4 },
    { id: 'shard_indhub_5', type: 'CubeShard', x: 7, y: 8.5, z: 5, phaseOffset: 3.2 },
    { id: 'shard_indhub_6', type: 'CubeShard', x: 12, y: 8.5, z: 5, phaseOffset: 4.0 },
    { id: 'shard_indhub_7', type: 'CubeShard', x: 5, y: 8.5, z: 10, phaseOffset: 4.8 },
    { id: 'shard_indhub_8', type: 'CubeShard', x: 12, y: 12.5, z: 5, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_ind_rune_gate',
      kind: 'rune',
      x: 11,
      y: 6.8,
      z: 12.15,
      w: 1.3,
      h: 1.8,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_ind_obelisk_glyph',
      kind: 'rune',
      x: 11,
      y: 13.8,
      z: 5.55,
      w: 1.0,
      h: 2.2,
      face: 'Front',
      color: '#F0A44B',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'industrial_hub',
    name: 'Industrial Foundry Hub',
    biome: 'industrial',
    trileSet: 'industrial',
    skyId: 'industrial_sky',
    musicTrack: 'industrial',
    size: { x: 22, y: 20, z: 22 },
    spawn: { x: 8, y: 4, z: 16 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    hasWarpGate: true,
    nodePos: { x: 10, y: 0, z: 0 },
    mapNeighbors: ['nature_hub', 'pivot_one', 'spinning_plates', 'mine_bomb_pillar'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: PIVOT FOUNDRY (`pivot_one`, 20x18x20)
// ============================================================================

function buildPivotOne(): LevelDef {
  const g = new TrileGridBuilder();

  // Entry South Platform (x: 7..12, z: 14..17, y = 2..3 -> top y = 4)
  g.fillBox(7, 2, 14, 12, 2, 17, TRILE_ID.MINE_ROCK);
  g.fillTopDeck(7, 14, 12, 17, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);

  // Central Pivot Pedestal (x = 10, z = 10, y = 0..3 -> top y = 4)
  g.column(10, 0, 2, 10, TRILE_ID.INDUSTRIAL_STEEL);
  g.set(10, 3, 10, TRILE_ID.BELL_GOLD_RUNE);

  // East Dock (x: 14..16, z: 9..11, y = 3 -> top y = 4) — connected at angle 0 (+X)
  g.fillBox(14, 2, 9, 16, 2, 11, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(14, 9, 16, 11, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);

  // West Golden Shrine (x: 3..6, z: 9..11, y = 3 -> top y = 4) — connected at angle 2 (-X)
  g.fillBox(3, 2, 9, 6, 2, 11, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(3, 9, 6, 11, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.BELL_GOLD_RUNE);

  // North Balcony (x: 8..12, z: 4..6, y = 3 -> top y = 4) — connected at angle 3 (-Z)
  g.fillBox(8, 2, 4, 12, 2, 6, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(8, 4, 12, 6, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);

  // South walkway connecting entry platform (z=14) to pivot hub (z=11)
  g.set(10, 3, 13, TRILE_ID.INDUSTRIAL_CATWALK);
  g.set(10, 3, 12, TRILE_ID.INDUSTRIAL_CATWALK);
  g.set(10, 3, 11, TRILE_ID.INDUSTRIAL_CATWALK);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_pivot_one_arm',
      kind: 'pillar',
      x: 10,
      y: 4,
      z: 10,
      sx: 1.2,
      sy: 3.2,
      sz: 1.2,
      color: '#6C7A85',
      accent: '#42EBFF',
      pivotGroupId: 'pivot_one',
      label: 'Rotary Pivot Monolith',
    },
    {
      id: 'art_pivot_arch_west',
      kind: 'arch',
      x: 4.5,
      y: 4,
      z: 10,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#6C7A85',
      accent: '#FFBE24',
    },
    {
      id: 'art_pivot_pipe_north',
      kind: 'pipe',
      x: 10,
      y: 4,
      z: 4.5,
      sx: 1.2,
      sy: 3.0,
      sz: 1.2,
      color: '#48535C',
      accent: '#DE853E',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_pivot_to_industrial',
      x: 9,
      y: 4,
      z: 16,
      face: 'Front',
      targetRoom: 'industrial_hub',
      targetDoorId: 'door_industrial_to_pivot',
      label: 'Industrial Foundry Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'pivot_one_main',
      type: 'PivotPillar',
      x: 10,
      y: 4,
      z: 10,
      face: 'Front',
      pivotGroupId: 'pivot_one',
      targetFace: 'Back',
      puzzleId: 'pivot_one_align',
      rewardId: 'anticube_pivot_one',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_pivot_one',
      type: 'Signpost',
      x: 11,
      y: 4,
      z: 15,
      face: 'Front',
      dialogue: [
        'ROTARY PIVOT: Interact with the central handle to turn the steel bridge 90 degrees.',
        'Align the pivot arm West (Back) to reach the Golden Shrine and summon an Anti-Cube!',
      ],
    },
    {
      id: 'cube_pivot_one',
      type: 'GoldenCube',
      x: 4,
      y: 4.5,
      z: 10,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_pivot_1', type: 'CubeShard', x: 8, y: 4.5, z: 15, phaseOffset: 0.0 },
    { id: 'shard_pivot_2', type: 'CubeShard', x: 15, y: 4.5, z: 10, phaseOffset: 1.5 },
    { id: 'shard_pivot_3', type: 'CubeShard', x: 5, y: 4.5, z: 10, phaseOffset: 3.0 },
    { id: 'shard_pivot_4', type: 'CubeShard', x: 10, y: 4.5, z: 5, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_pivot_rune',
      kind: 'rune',
      x: 10,
      y: 6.2,
      z: 10.65,
      w: 1.0,
      h: 1.6,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'pivot_one',
    name: 'Pivot Foundry',
    biome: 'industrial',
    trileSet: 'industrial',
    skyId: 'industrial_sky',
    musicTrack: 'industrial',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 10, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 13, y: 2, z: -2 },
    mapNeighbors: ['industrial_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: SPINNING PLATES (`spinning_plates`, 20x20x18)
// ============================================================================

function buildSpinningPlates(): LevelDef {
  const g = new TrileGridBuilder();

  // West Starting Dock (x: 3..6, z: 7..11, y = 2..3 -> top y = 4)
  g.fillBox(3, 2, 7, 6, 2, 11, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(3, 7, 6, 11, 3, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);

  // Mid Safe Steel Island (x: 10..11, z: 8..10, y = 5 -> top y = 6)
  g.fillBox(10, 4, 8, 11, 4, 10, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(10, 8, 11, 10, 5, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.INDUSTRIAL_CATWALK);
  g.set(10, 5, 9, TRILE_ID.INDUSTRIAL_BOUNCER);

  // High Summit Prize Deck (x: 14..17, z: 7..11, y = 8..9 -> top y = 10)
  g.fillBox(14, 8, 7, 17, 8, 11, TRILE_ID.INDUSTRIAL_STEEL);
  g.fillTopDeck(14, 7, 17, 11, 9, TRILE_ID.INDUSTRIAL_STEEL, TRILE_ID.BELL_GOLD_RUNE);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_spin_windmill',
      kind: 'windmill',
      x: 16,
      y: 10,
      z: 8,
      sx: 1.6,
      sy: 4.5,
      sz: 1.6,
      color: '#6C7A85',
      accent: '#F0A44B',
    },
    {
      id: 'art_spin_arch',
      kind: 'arch',
      x: 4,
      y: 4,
      z: 9,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#6C7A85',
      accent: '#DE853E',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_spinning_to_industrial',
      x: 4,
      y: 4,
      z: 9,
      face: 'Front',
      targetRoom: 'industrial_hub',
      targetDoorId: 'door_industrial_to_spinning',
      label: 'Industrial Foundry Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Alternating timed SpinBlock platforms (180-tick cycle, staggered by phaseOffset!)
    { id: 'spin_plate_1', type: 'SpinBlock', x: 7, y: 4, z: 9, phaseOffset: 0 },
    { id: 'spin_plate_2', type: 'SpinBlock', x: 8, y: 4, z: 9, phaseOffset: 0 },
    { id: 'spin_plate_3', type: 'SpinBlock', x: 9, y: 5, z: 9, phaseOffset: 180 },
    { id: 'spin_plate_4', type: 'SpinBlock', x: 12, y: 7, z: 9, phaseOffset: 90 },
    { id: 'spin_plate_5', type: 'SpinBlock', x: 13, y: 8, z: 9, phaseOffset: 270 },
    {
      id: 'signpost_spin_plates',
      type: 'Signpost',
      x: 5,
      y: 4,
      z: 10,
      face: 'Front',
      dialogue: [
        'TIMED SPIN PLATES: Platforms phase between solid and ghost every 3 seconds!',
      ],
    },
    {
      id: 'anticube_spinning_plates',
      type: 'AntiCube',
      x: 16,
      y: 10.5,
      z: 9,
      face: 'Front',
    },
    // 4 Cube Shards (grounded on static islands)
    { id: 'shard_spin_1', type: 'CubeShard', x: 6, y: 4.5, z: 8, phaseOffset: 0.0 },
    { id: 'shard_spin_2', type: 'CubeShard', x: 11, y: 6.5, z: 9, phaseOffset: 1.5 },
    { id: 'shard_spin_3', type: 'CubeShard', x: 14, y: 10.5, z: 8, phaseOffset: 3.0 },
    { id: 'shard_spin_4', type: 'CubeShard', x: 15, y: 10.5, z: 10, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_spin_lantern',
      kind: 'lantern_glow',
      x: 16,
      y: 11.4,
      z: 9,
      w: 1.5,
      h: 1.5,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'spinning_plates',
    name: 'Spinning Plates',
    biome: 'industrial',
    trileSet: 'industrial',
    skyId: 'industrial_sky',
    musicTrack: 'industrial',
    size: { x: 20, y: 20, z: 18 },
    spawn: { x: 5, y: 4, z: 9 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 13, y: 3, z: 2 },
    mapNeighbors: ['industrial_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 4: MINE BOMB PILLAR (`mine_bomb_pillar`, 20x18x20)
// Includes Bomb + DestructibleWall AND CrumbleBlock shale bridge!
// ============================================================================

function buildMineBombPillar(): LevelDef {
  const g = new TrileGridBuilder();

  // Quarry Island Base (y = 0..2)
  g.fillBox(4, 0, 4, 15, 0, 15, TRILE_ID.MINE_ROCK);
  g.fillBox(3, 1, 3, 16, 2, 16, TRILE_ID.MINE_ROCK);

  // Main Mine Deck (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 16, 16, 3, TRILE_ID.MINE_ROCK, TRILE_ID.STONE_BLOCK);

  // Central Cracked Quarry Pillar (x: 9..11, z: 7..10, y = 4..8 -> top y = 9)
  // Leave (10, 4, 11) empty for the dynamic DestructibleWall entity!
  g.fillBox(9, 4, 7, 11, 7, 10, TRILE_ID.MINE_ROCK);
  g.fillTopDeck(9, 7, 11, 10, 8, TRILE_ID.MINE_ROCK, TRILE_ID.BELL_GOLD_RUNE);

  // High West Scaffold Ledge (x: 3..5, z: 7..9, y = 8 -> top y = 9)
  // Connected to Central Pillar (x = 9) via CrumbleBlock shale tiles at x = 6, 7, 8!
  g.fillBox(3, 8, 7, 5, 8, 9, TRILE_ID.MINE_SCAFFOLD);
  g.column(4, 4, 8, 10, TRILE_ID.LADDER_ALL);
  g.column(12, 4, 8, 9, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_mine_arch',
      kind: 'arch',
      x: 5,
      y: 4,
      z: 13.5,
      sx: 2.0,
      sy: 2.6,
      sz: 0.9,
      color: '#B57750',
      accent: '#E8B368',
    },
    {
      id: 'art_mine_crates',
      kind: 'crate_stack',
      x: 14,
      y: 4,
      z: 13,
      sx: 1.6,
      sy: 1.8,
      sz: 1.6,
      color: '#9A6738',
      accent: '#E3B47A',
    },
    {
      id: 'art_mine_lantern',
      kind: 'lantern_post',
      x: 7,
      y: 4,
      z: 13.5,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#6B4828',
      accent: '#FFCE73',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_mine_to_industrial',
      x: 5,
      y: 4,
      z: 14,
      face: 'Front',
      targetRoom: 'industrial_hub',
      targetDoorId: 'door_industrial_to_mine',
      label: 'Industrial Foundry Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Carryable Bomb + DestructibleWall -> Anti-Cube!
    {
      id: 'bomb_mine_1',
      type: 'Bomb',
      x: 8,
      y: 4,
      z: 12,
      face: 'Front',
    },
    {
      id: 'wall_mine_blast',
      type: 'DestructibleWall',
      x: 10,
      y: 4,
      z: 11,
      face: 'Front',
      puzzleId: 'mine_bomb_wall',
      rewardId: 'anticube_mine_bomb',
      rewardKind: 'AntiCube',
    },
    // CrumbleBlock shale bridge at y = 8 (top = 9) spanning x = 6..8, z = 8
    { id: 'crumble_mine_1', type: 'CrumbleBlock', x: 6, y: 8, z: 8, phaseOffset: 0 },
    { id: 'crumble_mine_2', type: 'CrumbleBlock', x: 7, y: 8, z: 8, phaseOffset: 0 },
    { id: 'crumble_mine_3', type: 'CrumbleBlock', x: 8, y: 8, z: 8, phaseOffset: 0 },
    {
      id: 'signpost_mine_bomb',
      type: 'Signpost',
      x: 6,
      y: 4,
      z: 12,
      face: 'Front',
      dialogue: [
        'BLAST QUARRY: Lift the Bomb (Act) and toss it at the cracked brick wall to expose an Anti-Cube!',
        'Watch your step on the upper crumbling shale bridge!',
      ],
    },
    {
      id: 'cube_mine_shaft',
      type: 'GoldenCube',
      x: 10,
      y: 9.5,
      z: 8,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_mine_1', type: 'CubeShard', x: 4, y: 4.5, z: 10, phaseOffset: 0.0 },
    { id: 'shard_mine_2', type: 'CubeShard', x: 15, y: 4.5, z: 10, phaseOffset: 1.5 },
    { id: 'shard_mine_3', type: 'CubeShard', x: 4, y: 9.5, z: 8, phaseOffset: 3.0 },
    { id: 'shard_mine_4', type: 'CubeShard', x: 11, y: 9.5, z: 9, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_mine_lantern_glow',
      kind: 'lantern_glow',
      x: 7,
      y: 5.5,
      z: 13.5,
      w: 1.3,
      h: 1.3,
      face: 'Front',
      color: '#FFCE73',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'mine_bomb_pillar',
    name: 'Mine Bomb Pillar',
    biome: 'industrial',
    trileSet: 'new_mines',
    skyId: 'industrial_sky',
    musicTrack: 'industrial',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 6, y: 4, z: 14 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 14, y: -1, z: 0 },
    mapNeighbors: ['industrial_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const INDUSTRIAL_HUB: LevelDef = buildIndustrialHub();
export const PIVOT_ONE: LevelDef = buildPivotOne();
export const SPINNING_PLATES: LevelDef = buildSpinningPlates();
export const MINE_BOMB_PILLAR: LevelDef = buildMineBombPillar();

export const BIOME3_INDUSTRIAL_LEVELS: readonly LevelDef[] = [
  INDUSTRIAL_HUB,
  PIVOT_ONE,
  SPINNING_PLATES,
  MINE_BOMB_PILLAR,
];
