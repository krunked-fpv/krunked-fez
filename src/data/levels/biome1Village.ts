// ============================================================================
// krunked FEZ — Biome 1: Village (3 Additional Rooms + Wave 1 villageville_3d)
// 1. gomez_house_2d — Gomez's Bedroom (is2DOnly: true, bed + Fez awakening)
// 2. boileroom      — Village Boiler Room (secret Tetromino code wall + Key chest)
// 3. school         — Village Schoolhouse (blackboard + glyph clues + `tome` Artifact)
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
// ROOM 1: GOMEZ'S BEDROOM (`gomez_house_2d`, 16x14x10)
// ============================================================================

function buildGomezHouse2D(): LevelDef {
  const g = new TrileGridBuilder();

  // Cozy 2D Bedroom Floor & Timber Walls (z = 4..6, main walkway z = 5)
  g.fillBox(2, 2, 4, 13, 2, 6, TRILE_ID.VILLAGE_BRICK);
  g.fillTopDeck(2, 4, 13, 6, 3, TRILE_ID.VILLAGE_TIMBER, TRILE_ID.WOOD_PLANK);

  // Back interior wall backdrop (z = 3, y = 4..9)
  g.fillBox(2, 4, 3, 13, 9, 3, TRILE_ID.VILLAGE_BRICK);
  g.column(2, 4, 9, 3, TRILE_ID.VILLAGE_TIMBER);
  g.column(13, 4, 9, 3, TRILE_ID.VILLAGE_TIMBER);

  // Loft Bookshelf Balcony (x: 4..11, y = 7 -> top y = 8, z = 5)
  for (let x = 4; x <= 11; x += 1) {
    g.set(x, 7, 5, TRILE_ID.VILLAGE_BALCONY);
  }
  g.column(5, 4, 7, 5, TRILE_ID.LADDER_FRONT);

  // Terracotta Roof Cap (y = 10)
  g.fillBox(2, 10, 3, 13, 10, 6, TRILE_ID.VILLAGE_ROOF);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_gomez_bed',
      kind: 'bed',
      x: 4,
      y: 4,
      z: 4.6,
      sx: 2.2,
      sy: 1.2,
      sz: 1.2,
      color: '#D96646',
      accent: '#F2E5C9',
      label: 'Gomez Bed',
    },
    {
      id: 'art_gomez_door_arch',
      kind: 'arch',
      x: 11,
      y: 4,
      z: 4.2,
      sx: 2.0,
      sy: 2.6,
      sz: 0.7,
      color: '#B67D4B',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_gomez_to_village',
      x: 11,
      y: 4,
      z: 5,
      face: 'Front',
      targetRoom: 'villageville_3d',
      targetDoorId: 'door_village_to_gomez',
      label: 'Village Island',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'pedestal_gomez_fez',
      type: 'FezPedestal',
      x: 8,
      y: 4,
      z: 5,
      face: 'Front',
      dialogue: [
        'Good morning! Your crimson Fez glimmers beside the bed.',
        'Step outside to Village Island and rotate the 3rd dimension!',
      ],
    },
    {
      id: 'signpost_gomez_note',
      type: 'Signpost',
      x: 6,
      y: 4,
      z: 5,
      face: 'Front',
      dialogue: [
        'NOTE FROM GEEZER: Meet me outside in the village plaza when you wake up!',
      ],
    },
    // 4 Cube Shards inside Gomez's cozy loft
    { id: 'shard_gomez_1', type: 'CubeShard', x: 4, y: 8.5, z: 5, phaseOffset: 0.0 },
    { id: 'shard_gomez_2', type: 'CubeShard', x: 7, y: 8.5, z: 5, phaseOffset: 1.5 },
    { id: 'shard_gomez_3', type: 'CubeShard', x: 9, y: 8.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_gomez_4', type: 'CubeShard', x: 11, y: 8.5, z: 5, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_gomez_window_1',
      kind: 'window_glow',
      x: 7,
      y: 6.2,
      z: 3.6,
      w: 1.6,
      h: 1.6,
      face: 'Front',
      color: '#B8ECFF',
      emissive: true,
    },
    {
      id: 'bg_gomez_window_2',
      kind: 'window_glow',
      x: 10,
      y: 6.2,
      z: 3.6,
      w: 1.6,
      h: 1.6,
      face: 'Front',
      color: '#FFE07D',
      emissive: true,
    },
  ];

  return {
    id: 'gomez_house_2d',
    name: "Gomez's Bedroom",
    biome: 'village',
    trileSet: 'village',
    skyId: 'village_sky',
    musicTrack: 'village',
    size: { x: 16, y: 14, z: 10 },
    spawn: { x: 6, y: 4, z: 5 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    is2DOnly: true,
    nodePos: { x: -3, y: 1, z: 0 },
    mapNeighbors: ['villageville_3d'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: VILLAGE BOILER ROOM (`boileroom`, 18x16x18)
// ============================================================================

function buildBoilerRoom(): LevelDef {
  const g = new TrileGridBuilder();

  // Brick Sub-Cellar Foundation (y = 0..2)
  g.fillBox(4, 0, 4, 13, 0, 13, TRILE_ID.STONE_BLOCK);
  g.fillBox(3, 1, 3, 14, 2, 14, TRILE_ID.VILLAGE_BRICK);

  // Main Boiler Floor (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 14, 14, 3, TRILE_ID.STONE_BLOCK, TRILE_ID.VILLAGE_COBBLE);

  // Warm Boiler Masonry Alcove & Tetromino Code Wall (x: 6..11, z: 4..6, y = 4..8 -> top y = 9)
  g.fillBox(6, 4, 4, 11, 7, 6, TRILE_ID.VILLAGE_BRICK);
  g.fillTopDeck(6, 4, 11, 6, 8, TRILE_ID.STONE_BLOCK, TRILE_ID.VILLAGE_LANTERN_BLOCK);
  g.column(6, 4, 8, 7, TRILE_ID.LADDER_ALL);

  // Side Pipe Shelf (x: 12..14, z: 8..11, y = 6 -> top y = 7)
  g.fillBox(12, 6, 8, 14, 6, 11, TRILE_ID.WOOD_PLANK);
  g.set(11, 5, 9, TRILE_ID.WOOD_PLANK); // step

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_boiler_pipe_1',
      kind: 'pipe',
      x: 5,
      y: 4,
      z: 5,
      sx: 1.2,
      sy: 4.2,
      sz: 1.2,
      color: '#6C7A85',
      accent: '#DE853E',
    },
    {
      id: 'art_boiler_pipe_2',
      kind: 'pipe',
      x: 12,
      y: 4,
      z: 5,
      sx: 1.2,
      sy: 4.2,
      sz: 1.2,
      color: '#6C7A85',
      accent: '#DE853E',
    },
    {
      id: 'art_boiler_crates',
      kind: 'crate_stack',
      x: 4.2,
      y: 4,
      z: 11,
      sx: 1.4,
      sy: 1.6,
      sz: 1.4,
      color: '#9A6738',
      accent: '#E5BA82',
    },
    {
      id: 'art_boiler_obelisk',
      kind: 'obelisk',
      x: 9,
      y: 4,
      z: 6.7,
      sx: 1.4,
      sy: 3.4,
      sz: 0.8,
      color: '#D8BE94',
      accent: '#42EBFF',
      label: 'Boiler Tetromino Wall',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_boiler_to_village',
      x: 9,
      y: 4,
      z: 13,
      face: 'Front',
      targetRoom: 'villageville_3d',
      targetDoorId: 'door_village_to_boiler',
      label: 'Village Island',
    },
  ];

  const entities: EntityPlacement[] = [
    // Secret Tetromino Code Wall -> Anti-Cube!
    {
      id: 'obelisk_boileroom_wall',
      type: 'TetrominoObelisk',
      x: 9,
      y: 4,
      z: 7,
      face: 'Front',
      puzzleId: 'boileroom_tetromino_wall',
      rewardId: 'anticube_boileroom_wall',
      rewardKind: 'AntiCube',
      codeSequence: ['Up', 'SpinRight', 'Left', 'Jump'],
    },
    {
      id: 'signpost_boileroom_wall',
      type: 'Signpost',
      x: 7,
      y: 4,
      z: 11,
      face: 'Front',
      dialogue: [
        'BOILER WALL ETCHING: Trace the Tetromino sequence Up, SpinRight, Left, Jump!',
      ],
    },
    // Skeleton Key Chest on the high shelf
    {
      id: 'chest_boileroom_key',
      type: 'TreasureChest',
      x: 13,
      y: 7,
      z: 9,
      face: 'Front',
      rewardId: 'key_boileroom_chest',
      rewardKind: 'SkeletonKey',
    },
    // 4 Cube Shards
    { id: 'shard_boiler_1', type: 'CubeShard', x: 5, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_boiler_2', type: 'CubeShard', x: 13, y: 4.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_boiler_3', type: 'CubeShard', x: 8, y: 9.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_boiler_4', type: 'CubeShard', x: 10, y: 9.5, z: 5, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_boiler_tetromino_rune',
      kind: 'rune',
      x: 9,
      y: 6.0,
      z: 6.55,
      w: 1.6,
      h: 2.2,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'boileroom',
    name: 'Village Boiler Room',
    biome: 'village',
    trileSet: 'standard',
    skyId: 'village_sky',
    musicTrack: 'village',
    size: { x: 18, y: 16, z: 18 },
    spawn: { x: 8, y: 4, z: 12 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: -2, y: -2, z: 2 },
    mapNeighbors: ['villageville_3d'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: VILLAGE SCHOOLHOUSE (`school`, 18x16x18)
// ============================================================================

function buildSchool(): LevelDef {
  const g = new TrileGridBuilder();

  // Schoolhouse Foundation (y = 0..2)
  g.fillBox(4, 0, 4, 13, 0, 13, TRILE_ID.VILLAGE_BRICK);
  g.fillBox(3, 1, 3, 14, 2, 14, TRILE_ID.VILLAGE_TIMBER);

  // Main Classroom Floor (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 14, 14, 3, TRILE_ID.VILLAGE_TIMBER, TRILE_ID.WOOD_PLANK);

  // Raised Chalkboard Teaching Stage (x: 5..12, z: 4..6, y = 4 -> top y = 5)
  g.fillBox(5, 4, 4, 12, 4, 6, TRILE_ID.VILLAGE_COBBLE);

  // Study Mezzanine Loft (x: 4..13, z: 4..5, y = 8 -> top y = 9)
  g.fillBox(4, 8, 4, 13, 8, 5, TRILE_ID.VILLAGE_BALCONY);
  g.column(4, 4, 8, 6, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_school_blackboard',
      kind: 'blackboard',
      x: 9,
      y: 5,
      z: 4.4,
      sx: 4.2,
      sy: 2.6,
      sz: 0.4,
      color: '#253830',
      accent: '#E8D5A8',
      label: 'Krunked Glyph Blackboard',
    },
    {
      id: 'art_school_arch',
      kind: 'arch',
      x: 9,
      y: 4,
      z: 13.3,
      sx: 2.0,
      sy: 2.6,
      sz: 0.7,
      color: '#B67D4B',
      accent: '#F2E5C9',
    },
    {
      id: 'art_school_lantern',
      kind: 'lantern_post',
      x: 13,
      y: 4,
      z: 11,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#8A5831',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_school_to_village',
      x: 9,
      y: 4,
      z: 13,
      face: 'Front',
      targetRoom: 'villageville_3d',
      targetDoorId: 'door_village_to_school',
      label: 'Village Island',
    },
  ];

  const entities: EntityPlacement[] = [
    // `tome` Artifact on the reading mezzanine!
    {
      id: 'artifact_tome',
      type: 'Artifact',
      x: 9,
      y: 9.5,
      z: 5,
      face: 'Front',
      artifactId: 'tome',
    },
    // Blackboard Krunked Glyph Cipher -> Anti-Cube!
    {
      id: 'obelisk_school_blackboard',
      type: 'TetrominoObelisk',
      x: 9,
      y: 5,
      z: 5,
      face: 'Front',
      puzzleId: 'school_blackboard_cipher',
      rewardId: 'anticube_school_blackboard',
      rewardKind: 'AntiCube',
      codeSequence: ['Left', 'Right', 'SpinLeft', 'Jump'],
    },
    {
      id: 'villager_teacher',
      type: 'Villager',
      x: 7,
      y: 5,
      z: 6,
      face: 'Front',
      dialogue: [
        'Today we study the Zuish alphabet — read top-to-bottom, right-to-left!',
        'The chalkboard spells a hidden cipher: Left, Right, SpinLeft, Jump.',
        'And do not miss the red Tome resting on the upper study loft!',
      ],
    },
    // 4 Cube Shards
    { id: 'shard_school_1', type: 'CubeShard', x: 4, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_school_2', type: 'CubeShard', x: 13, y: 4.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_school_3', type: 'CubeShard', x: 6, y: 9.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_school_4', type: 'CubeShard', x: 12, y: 9.5, z: 5, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_school_glyph_1',
      kind: 'blackboard_glyph',
      x: 9,
      y: 6.3,
      z: 4.65,
      w: 3.4,
      h: 1.8,
      face: 'Front',
      color: '#F2F7E8',
      emissive: true,
    },
  ];

  return {
    id: 'school',
    name: 'Village Schoolhouse',
    biome: 'village',
    trileSet: 'village',
    skyId: 'village_sky',
    musicTrack: 'village',
    size: { x: 18, y: 16, z: 18 },
    spawn: { x: 8, y: 4, z: 12 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 0, y: 2, z: -3 },
    mapNeighbors: ['villageville_3d'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const GOMEZ_HOUSE_2D: LevelDef = buildGomezHouse2D();
export const BOILEROOM: LevelDef = buildBoilerRoom();
export const SCHOOL: LevelDef = buildSchool();

export const BIOME1_VILLAGE_EXTRA_LEVELS: readonly LevelDef[] = [
  GOMEZ_HOUSE_2D,
  BOILEROOM,
  SCHOOL,
];
