// ============================================================================
// krunked FEZ — Biome 2: Nature & Coast (2 Additional Rooms + Wave 1 nature_hub & bell_tower)
// 1. waterfall  — Waterfall Cavern (behind-waterfall Tetromino secret + Water Tower Pivot + Owl #2 + Heart Cube #1)
// 2. lighthouse — Coastal Lighthouse (coastal spire + Owl #1 + Lighthouse Obelisk + SkeletonKey)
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
// ROOM 1: WATERFALL CAVERN (`waterfall`, 22x22x22)
// ============================================================================

function buildWaterfall(): LevelDef {
  const g = new TrileGridBuilder();

  // Lagoon Seabed (y = 0..1; liquidHeight = 2.2)
  g.fillBox(3, 0, 3, 18, 0, 18, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(4, 1, 4, 17, 1, 17, TRILE_ID.COASTAL_WATER_TRIM);

  // Foreground Riverbank Island (x: 6..15, z: 12..16, y = 2..3 -> top y = 4)
  g.fillTopDeck(6, 12, 15, 16, 2, TRILE_ID.COASTAL_WATER_TRIM, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(6, 12, 15, 16, 3, TRILE_ID.TREE_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Towering Waterfall Cliff & Secret Grotto Behind Curtain (x: 7..14, z: 5..8, y = 2..11 -> top y = 12)
  g.fillBox(7, 2, 5, 14, 10, 8, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(7, 5, 8, 14, 7, 8, TRILE_ID.TREE_VINE);
  g.fillTopDeck(7, 5, 14, 8, 11, TRILE_ID.TREE_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Stepping bridge from riverbank to waterfall base
  g.set(10, 3, 11, TRILE_ID.COASTAL_DOCK);
  g.set(10, 3, 10, TRILE_ID.COASTAL_DOCK);
  g.set(10, 3, 9, TRILE_ID.COASTAL_DOCK);
  g.set(11, 3, 9, TRILE_ID.COASTAL_DOCK);
  g.column(13, 4, 11, 9, TRILE_ID.LADDER_ALL);

  // Water Tower Rotary Pivot Pedestal floating East of the Waterfall (x = 16, z = 10, y = 0..6 -> top y = 7)
  // Surrounding space open so PivotPillar arm bridges cleanly!
  g.column(16, 0, 5, 10, TRILE_ID.COASTAL_LIMESTONE);
  g.set(16, 6, 10, TRILE_ID.BELL_GOLD_RUNE);
  g.set(15, 5, 12, TRILE_ID.TREE_BRANCH); // hop step (top 6)
  g.set(15, 6, 11, TRILE_ID.TREE_BRANCH); // hop step (top 7)

  // Heart Cube High Canopy Perch (x: 4..6, z: 6..8, y = 11 -> top y = 12)
  g.fillBox(4, 11, 6, 6, 11, 8, TRILE_ID.TREE_BRANCH);
  g.set(7, 11, 7, TRILE_ID.TREE_BRANCH);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_waterfall_curtain',
      kind: 'waterfall_column',
      x: 10.5,
      y: 2.2,
      z: 8.6,
      sx: 3.0,
      sy: 9.8,
      sz: 0.5,
      color: '#5CE6FA',
      accent: '#F0FFFF',
      label: 'Cascading Waterfall',
    },
    {
      id: 'art_waterfall_pivot_tower',
      kind: 'pillar',
      x: 16,
      y: 7,
      z: 10,
      sx: 1.3,
      sy: 3.4,
      sz: 1.3,
      color: '#4EC96B',
      accent: '#42EBFF',
      pivotGroupId: 'water_tower_pivot',
      label: 'Water Tower Pivot',
    },
    {
      id: 'art_waterfall_tree_1',
      kind: 'tree',
      x: 5,
      y: 12,
      z: 7,
      sx: 2.0,
      sy: 3.8,
      sz: 2.0,
      color: '#48BD52',
      accent: '#8C5B38',
    },
    {
      id: 'art_waterfall_obelisk',
      kind: 'obelisk',
      x: 10,
      y: 4,
      z: 8.8,
      sx: 1.3,
      sy: 3.4,
      sz: 0.8,
      color: '#2B427A',
      accent: '#42EBFF',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_waterfall_to_nature',
      x: 8,
      y: 4,
      z: 15,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_waterfall',
      label: 'Nature & Coastal Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Behind-waterfall Tetromino secret obelisk -> Anti-Cube #1 in waterfall!
    {
      id: 'obelisk_waterfall_secret',
      type: 'TetrominoObelisk',
      x: 10,
      y: 4,
      z: 9,
      face: 'Front',
      puzzleId: 'waterfall_tetromino_secret',
      rewardId: 'anticube_waterfall_secret',
      rewardKind: 'AntiCube',
      codeSequence: ['Left', 'SpinLeft', 'Right', 'SpinRight', 'Up'],
    },
    // Folded Water Tower PivotPillar -> Anti-Cube #2 in waterfall!
    {
      id: 'pivot_water_tower',
      type: 'PivotPillar',
      x: 16,
      y: 7,
      z: 10,
      face: 'Front',
      pivotGroupId: 'water_tower_pivot',
      targetFace: 'Right',
      puzzleId: 'water_tower_pivot_secret',
      rewardId: 'anticube_water_tower',
      rewardKind: 'AntiCube',
    },
    // Owl #2 perched on waterfall cliff summit!
    {
      id: 'owl_entity_waterfall',
      type: 'Owl',
      x: 12,
      y: 12,
      z: 7,
      face: 'Front',
      owlId: 'owl_waterfall',
      dialogue: [
        'HOOO... Secrets hide behind rushing waters and turning sluices.',
        'Only when all four Owls gather in the Twilight Tree shall the shrine open.',
      ],
    },
    // Heart Cube #1 hidden on the high canopy perch!
    {
      id: 'heart_waterfall',
      type: 'HeartCube',
      x: 5,
      y: 12.5,
      z: 7,
      face: 'Front',
    },
    // Golden Cube on cliff summit
    {
      id: 'cube_waterfall_grotto',
      type: 'GoldenCube',
      x: 9,
      y: 12.5,
      z: 6,
      face: 'Front',
    },
    {
      id: 'signpost_waterfall',
      type: 'Signpost',
      x: 12,
      y: 4,
      z: 14,
      face: 'Front',
      dialogue: [
        'WATERFALL GROTTO: Whisper Left, SpinLeft, Right, SpinRight, Up behind the falls.',
        'Turn the Water Tower Pivot East (Right) to reveal its hidden Anti-Cube!',
      ],
    },
    // 4 Cube Shards
    { id: 'shard_waterfall_1', type: 'CubeShard', x: 7, y: 4.5, z: 14, phaseOffset: 0.0 },
    { id: 'shard_waterfall_2', type: 'CubeShard', x: 14, y: 4.5, z: 14, phaseOffset: 1.5 },
    { id: 'shard_waterfall_3', type: 'CubeShard', x: 11, y: 12.5, z: 7, phaseOffset: 3.0 },
    { id: 'shard_waterfall_4', type: 'CubeShard', x: 6, y: 12.5, z: 8, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_waterfall_stream',
      kind: 'waterfall',
      x: 10.5,
      y: 7.0,
      z: 8.75,
      w: 3.2,
      h: 9.8,
      face: 'Front',
      color: '#5CE8FF',
      animated: true,
    },
    {
      id: 'bg_waterfall_mist',
      kind: 'waterfall',
      x: 10.5,
      y: 2.8,
      z: 9.1,
      w: 3.8,
      h: 1.6,
      face: 'Front',
      color: '#E6FFFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'waterfall',
    name: 'Waterfall Cavern',
    biome: 'nature',
    trileSet: 'tree',
    skyId: 'nature_sky',
    musicTrack: 'nature',
    size: { x: 22, y: 22, z: 22 },
    spawn: { x: 10, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'Water',
    liquidHeight: 2.2,
    nodePos: { x: 4, y: 2, z: -4 },
    mapNeighbors: ['nature_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: COASTAL LIGHTHOUSE (`lighthouse`, 20x24x20)
// ============================================================================

function buildLighthouse(): LevelDef {
  const g = new TrileGridBuilder();

  // Coastal Reef Seabed (y = 0..1; liquidHeight = 2.0)
  g.fillBox(3, 0, 3, 16, 0, 16, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(4, 1, 4, 15, 1, 15, TRILE_ID.COASTAL_WATER_TRIM);

  // Rocky Coastal Promontory (x: 5..14, z: 5..14, y = 2..3 -> top y = 4)
  g.fillTopDeck(5, 5, 14, 14, 2, TRILE_ID.COASTAL_WATER_TRIM, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(5, 5, 14, 14, 3, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Tall Coastal Lighthouse Spire (x: 8..11, z: 8..11, y = 4..16 -> top y = 17)
  g.fillBox(8, 4, 8, 11, 15, 11, TRILE_ID.COASTAL_LIMESTONE);
  // Crimson-terracotta coastal stripes at y = 7 and y = 12
  for (const sy of [7, 12]) {
    g.fillTopDeck(8, 8, 11, 11, sy, TRILE_ID.VILLAGE_ROOF, TRILE_ID.COASTAL_LIMESTONE);
  }
  // Spiral Exterior Balconies & Ladders climbing around all 4 sides
  g.fillBox(7, 7, 12, 11, 7, 12, TRILE_ID.COASTAL_DOCK); // Front mid balcony (top 8)
  g.column(8, 4, 7, 12, TRILE_ID.LADDER_ALL);

  g.fillBox(12, 11, 7, 12, 11, 12, TRILE_ID.COASTAL_DOCK); // Right upper balcony (top 12)
  g.column(12, 8, 11, 11, TRILE_ID.LADDER_ALL);

  g.fillBox(7, 15, 7, 12, 15, 7, TRILE_ID.COASTAL_DOCK); // Back pinnacle step (top 16)
  g.column(12, 12, 15, 8, TRILE_ID.LADDER_ALL);

  // Lighthouse Beacon Lantern Deck (x: 7..12, z: 7..12, y = 16 -> top y = 17)
  g.fillTopDeck(7, 7, 12, 12, 16, TRILE_ID.COASTAL_LIMESTONE, TRILE_ID.BELL_GOLD_RUNE);
  g.set(12, 16, 8, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_coastal_lighthouse',
      kind: 'lighthouse',
      x: 10,
      y: 17,
      z: 10,
      sx: 2.6,
      sy: 4.5,
      sz: 2.6,
      color: '#F2E7CA',
      accent: '#D96646',
      label: 'Coastal Beacon',
    },
    {
      id: 'art_lighthouse_arch',
      kind: 'arch',
      x: 6,
      y: 4,
      z: 13.2,
      sx: 2.0,
      sy: 2.6,
      sz: 0.8,
      color: '#F2E7CA',
      accent: '#72D2CC',
    },
    {
      id: 'art_lighthouse_tree',
      kind: 'tree',
      x: 13.5,
      y: 4,
      z: 13,
      sx: 1.8,
      sy: 3.4,
      sz: 1.8,
      color: '#4EC96B',
      accent: '#8A5831',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_lighthouse_to_nature',
      x: 6,
      y: 4,
      z: 13,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_lighthouse',
      label: 'Nature & Coastal Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Owl #1 perched high on the coastal lighthouse balcony!
    {
      id: 'owl_entity_lighthouse',
      type: 'Owl',
      x: 10,
      y: 17,
      z: 11,
      face: 'Front',
      owlId: 'owl_lighthouse',
      dialogue: [
        'HOOO... From this lighthouse spire I watch the horizon bend across four skies.',
        'Seek my three siblings by the Waterfall, Graveyard, and Industrial Windmill!',
      ],
    },
    // Lighthouse Sea-Horizon Obelisk -> Anti-Cube!
    {
      id: 'obelisk_lighthouse_spire',
      type: 'TetrominoObelisk',
      x: 13,
      y: 4,
      z: 6,
      face: 'Back',
      puzzleId: 'lighthouse_spire_obelisk',
      rewardId: 'anticube_lighthouse_spire',
      rewardKind: 'AntiCube',
      codeSequence: ['SpinRight', 'SpinRight', 'Up', 'Down'],
    },
    {
      id: 'cube_lighthouse_beacon',
      type: 'GoldenCube',
      x: 8,
      y: 17.5,
      z: 8,
      face: 'Front',
    },
    {
      id: 'key_lighthouse_pier',
      type: 'SkeletonKey',
      x: 13,
      y: 4.5,
      z: 12,
      face: 'Front',
    },
    {
      id: 'signpost_lighthouse',
      type: 'Signpost',
      x: 9,
      y: 4,
      z: 13,
      face: 'Front',
      dialogue: [
        'LIGHTHOUSE CIPHER: SpinRight, SpinRight, Up, Down by the north coastal monolith.',
      ],
    },
    // 4 Cube Shards climbing the lighthouse spiral
    { id: 'shard_lighthouse_1', type: 'CubeShard', x: 6, y: 4.5, z: 7, phaseOffset: 0.0 },
    { id: 'shard_lighthouse_2', type: 'CubeShard', x: 10, y: 8.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_lighthouse_3', type: 'CubeShard', x: 12, y: 12.5, z: 9, phaseOffset: 3.0 },
    { id: 'shard_lighthouse_4', type: 'CubeShard', x: 9, y: 17.5, z: 7, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_lighthouse_beacon_glow',
      kind: 'lantern_glow',
      x: 10,
      y: 20.0,
      z: 11.4,
      w: 2.2,
      h: 2.2,
      face: 'Front',
      color: '#FFF5B8',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'lighthouse',
    name: 'Coastal Lighthouse',
    biome: 'nature',
    trileSet: 'coastal',
    skyId: 'nature_sky',
    musicTrack: 'nature',
    size: { x: 20, y: 24, z: 20 },
    spawn: { x: 7, y: 4, z: 13 },
    spawnViewpoint: 'Front',
    liquidType: 'Water',
    liquidHeight: 2.0,
    nodePos: { x: 8, y: 1, z: 3 },
    mapNeighbors: ['nature_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const WATERFALL: LevelDef = buildWaterfall();
export const LIGHTHOUSE: LevelDef = buildLighthouse();

export const BIOME2_NATURE_EXTRA_LEVELS: readonly LevelDef[] = [
  WATERFALL,
  LIGHTHOUSE,
];
