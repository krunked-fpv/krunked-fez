// ============================================================================
// krunked FEZ — Biome 5: Graveyard & Twilight Forest (4 Sculpted 3D Rooms)
// 1. graveyard_gate — Moonlit Graveyard Gate (Warp Gate #4 + Rain/Lightning + Owl #3)
// 2. mausoleum      — Tombstone Mausoleum (4 rotating Tombstones + `skull` Artifact)
// 3. crypt          — Lantern Crypt Maze (4-lantern directional sequence + Heart Cube #2)
// 4. owl_tree       — Twilight Owl Sanctuary (4-Owl Anti-Cube Shrine)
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
// ROOM 1: MOONLIT GRAVEYARD GATE (`graveyard_gate`, 22x20x22)
// ============================================================================

function buildGraveyardGate(): LevelDef {
  const g = new TrileGridBuilder();

  // Moonlit Graveyard Island Base (y = 0..2)
  g.fillBox(5, 0, 5, 16, 0, 16, TRILE_ID.GRAVE_SLATE);
  g.fillBox(4, 1, 4, 17, 2, 17, TRILE_ID.GRAVE_SLATE);

  // Main Graveyard Courtyard (y = 3 -> top y = 4)
  g.fillTopDeck(4, 4, 17, 17, 3, TRILE_ID.GRAVE_TURF, TRILE_ID.GRAVE_SLATE);

  // Raised Warp Gate #4 Dais (x: 9..12, z: 9..12, y = 4 -> top y = 5)
  g.fillTopDeck(9, 9, 12, 12, 4, TRILE_ID.GRAVE_SLATE, TRILE_ID.ZU_CYAN_RUNE);

  // North Crypt Gatehouse & Ivy Climb (x: 7..14, z: 4..7, y = 4..8 -> top y = 9)
  g.fillBox(7, 4, 4, 14, 7, 7, TRILE_ID.GRAVE_SLATE);
  g.fillBox(8, 4, 7, 10, 7, 7, TRILE_ID.GRAVE_CRYPT_VINE);
  g.fillTopDeck(7, 4, 14, 7, 8, TRILE_ID.GRAVE_TURF, TRILE_ID.GRAVE_SLATE);
  g.column(13, 4, 8, 8, TRILE_ID.LADDER_ALL);

  // Spectral Lightning-Revealed High Lookout (x: 15..17, z: 5..7, y = 8 -> top y = 9)
  g.fillBox(15, 8, 5, 17, 8, 7, TRILE_ID.GRAVE_SLATE);
  g.set(14, 8, 6, TRILE_ID.WOOD_PLANK);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_grave_warpgate_4',
      kind: 'warp_gate',
      x: 11,
      y: 5,
      z: 11,
      sx: 2.2,
      sy: 3.4,
      sz: 2.2,
      color: '#484961',
      accent: '#C5D8FF',
      label: 'Warp Gate #4',
    },
    {
      id: 'art_grave_tree_1',
      kind: 'tree',
      x: 5,
      y: 4,
      z: 10,
      sx: 2.0,
      sy: 4.2,
      sz: 2.0,
      color: '#5B8A7A',
      accent: '#484961',
    },
    {
      id: 'art_grave_tomb_decor_1',
      kind: 'tombstone',
      x: 6,
      y: 4,
      z: 14,
      sx: 0.9,
      sy: 2.0,
      sz: 0.6,
      color: '#6E708A',
      accent: '#C5D8FF',
    },
    {
      id: 'art_grave_tomb_decor_2',
      kind: 'tombstone',
      x: 15,
      y: 4,
      z: 14,
      sx: 0.9,
      sy: 2.0,
      sz: 0.6,
      color: '#6E708A',
      accent: '#C5D8FF',
    },
    {
      id: 'art_grave_arch_north',
      kind: 'arch',
      x: 11,
      y: 9,
      z: 5.5,
      sx: 2.4,
      sy: 3.0,
      sz: 0.9,
      color: '#6E708A',
      accent: '#9ED4B7',
    },
    {
      id: 'art_grave_lantern_1',
      kind: 'lantern_post',
      x: 8,
      y: 4,
      z: 15.5,
      sx: 0.5,
      sy: 1.9,
      sz: 0.5,
      color: '#484961',
      accent: '#A6BCC2',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_graveyard_to_nature',
      x: 10,
      y: 4,
      z: 16,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_graveyard',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_graveyard_to_mausoleum',
      x: 16,
      y: 4,
      z: 11,
      face: 'Right',
      targetRoom: 'mausoleum',
      targetDoorId: 'door_mausoleum_to_graveyard',
      label: 'Tombstone Mausoleum',
    },
    {
      id: 'door_graveyard_to_crypt',
      x: 5,
      y: 4,
      z: 11,
      face: 'Left',
      targetRoom: 'crypt',
      targetDoorId: 'door_crypt_to_graveyard',
      label: 'Lantern Crypt Maze',
    },
    {
      id: 'door_graveyard_to_owltree',
      x: 11,
      y: 9,
      z: 6,
      face: 'Front',
      targetRoom: 'owl_tree',
      targetDoorId: 'door_owltree_to_graveyard',
      label: 'Twilight Owl Sanctuary',
    },
  ];

  const entities: EntityPlacement[] = [
    {
      id: 'warpgate_graveyard_gate',
      type: 'WarpGate',
      x: 11,
      y: 5,
      z: 11,
      face: 'Front',
      dialogue: [
        'WARP GATE #4 — Moonlit Graveyard Gate.',
        'Thunder flashes reveal spectral paths across the rainy cliffs!',
      ],
    },
    // Owl #3 perched on the storm lookout!
    {
      id: 'owl_entity_graveyard',
      type: 'Owl',
      x: 16,
      y: 9,
      z: 6,
      face: 'Front',
      owlId: 'owl_graveyard',
      dialogue: [
        'HOOO... Lightning illuminates what darkness conceals.',
        'Gather all four of us at the Twilight Owl Sanctuary above!',
      ],
    },
    {
      id: 'obelisk_graveyard_storm',
      type: 'TetrominoObelisk',
      x: 8,
      y: 9,
      z: 6,
      face: 'Front',
      puzzleId: 'graveyard_storm_obelisk',
      rewardId: 'anticube_graveyard_storm',
      rewardKind: 'AntiCube',
      codeSequence: ['Down', 'Up', 'SpinLeft', 'SpinRight'],
    },
    {
      id: 'cube_graveyard_gate',
      type: 'GoldenCube',
      x: 14,
      y: 4.5,
      z: 15,
      face: 'Front',
    },
    {
      id: 'key_graveyard_gate',
      type: 'SkeletonKey',
      x: 7,
      y: 4.5,
      z: 15,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_grave_1', type: 'CubeShard', x: 5, y: 4.5, z: 15, phaseOffset: 0.0 },
    { id: 'shard_grave_2', type: 'CubeShard', x: 16, y: 4.5, z: 8, phaseOffset: 1.5 },
    { id: 'shard_grave_3', type: 'CubeShard', x: 9, y: 9.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_grave_4', type: 'CubeShard', x: 15, y: 9.5, z: 6, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_grave_lightning_plat_1',
      kind: 'lightning_platform',
      x: 14.5,
      y: 8.5,
      z: 6.5,
      w: 2.4,
      h: 0.7,
      face: 'Front',
      color: '#C5D8FF',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_grave_lantern_glow',
      kind: 'lantern_glow',
      x: 8,
      y: 5.6,
      z: 15.5,
      w: 1.4,
      h: 1.4,
      face: 'Front',
      color: '#C5D8FF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'graveyard_gate',
    name: 'Moonlit Graveyard Gate',
    biome: 'graveyard',
    trileSet: 'grave',
    skyId: 'graveyard_sky',
    musicTrack: 'graveyard',
    size: { x: 22, y: 20, z: 22 },
    spawn: { x: 11, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    hasRain: true,
    hasLightning: true,
    hasWarpGate: true,
    nodePos: { x: 4, y: -1, z: -8 },
    mapNeighbors: ['nature_hub', 'mausoleum', 'crypt', 'owl_tree'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: TOMBSTONE MAUSOLEUM (`mausoleum`, 20x18x20)
// ============================================================================

function buildMausoleum(): LevelDef {
  const g = new TrileGridBuilder();

  // Mausoleum Foundation (y = 0..2)
  g.fillBox(4, 0, 4, 15, 0, 15, TRILE_ID.GRAVE_SLATE);
  g.fillBox(3, 1, 3, 16, 2, 16, TRILE_ID.GRAVE_SLATE);

  // Main Tombstone Courtyard (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 16, 16, 3, TRILE_ID.GRAVE_TURF, TRILE_ID.GRAVE_SLATE);

  // Elevated Skull Relic Crypt Dais (x: 7..12, z: 4..7, y = 4..6 -> top y = 7)
  g.fillBox(7, 4, 4, 12, 5, 7, TRILE_ID.GRAVE_SLATE);
  g.fillTopDeck(7, 4, 12, 7, 6, TRILE_ID.GRAVE_SLATE, TRILE_ID.BELL_GOLD_RUNE);
  g.column(7, 4, 6, 8, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_mausoleum_arch',
      kind: 'arch',
      x: 10,
      y: 7,
      z: 4.8,
      sx: 2.6,
      sy: 3.2,
      sz: 0.9,
      color: '#6E708A',
      accent: '#F2ECE0',
    },
    {
      id: 'art_mausoleum_pillar_1',
      kind: 'pillar',
      x: 4,
      y: 4,
      z: 6,
      sx: 1.0,
      sy: 3.4,
      sz: 1.0,
      color: '#6E708A',
      accent: '#C5D8FF',
    },
    {
      id: 'art_mausoleum_pillar_2',
      kind: 'pillar',
      x: 15,
      y: 4,
      z: 6,
      sx: 1.0,
      sy: 3.4,
      sz: 1.0,
      color: '#6E708A',
      accent: '#C5D8FF',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_mausoleum_to_graveyard',
      x: 5,
      y: 4,
      z: 14,
      face: 'Front',
      targetRoom: 'graveyard_gate',
      targetDoorId: 'door_graveyard_to_mausoleum',
      label: 'Moonlit Graveyard Gate',
    },
  ];

  const entities: EntityPlacement[] = [
    // 4 Rotating Tombstone Pillars -> align all 4 to targetFace ('Back') to summon Anti-Cube!
    {
      id: 'tombstone_1',
      type: 'Tombstone',
      x: 6,
      y: 4,
      z: 10,
      face: 'Front',
      targetFace: 'Back',
      puzzleId: 'mausoleum_tombstones',
      rewardId: 'anticube_mausoleum_tombstones',
      rewardKind: 'AntiCube',
    },
    {
      id: 'tombstone_2',
      type: 'Tombstone',
      x: 9,
      y: 4,
      z: 10,
      face: 'Right',
      targetFace: 'Back',
      puzzleId: 'mausoleum_tombstones',
      rewardId: 'anticube_mausoleum_tombstones',
      rewardKind: 'AntiCube',
    },
    {
      id: 'tombstone_3',
      type: 'Tombstone',
      x: 12,
      y: 4,
      z: 10,
      face: 'Left',
      targetFace: 'Back',
      puzzleId: 'mausoleum_tombstones',
      rewardId: 'anticube_mausoleum_tombstones',
      rewardKind: 'AntiCube',
    },
    {
      id: 'tombstone_4',
      type: 'Tombstone',
      x: 14,
      y: 4,
      z: 10,
      face: 'Front',
      targetFace: 'Back',
      puzzleId: 'mausoleum_tombstones',
      rewardId: 'anticube_mausoleum_tombstones',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_mausoleum',
      type: 'Signpost',
      x: 8,
      y: 4,
      z: 14,
      face: 'Front',
      dialogue: [
        'MAUSOLEUM RIDDLE: Turn all four tombstones to face North (Back) beneath the moon!',
      ],
    },
    // `skull` Artifact!
    {
      id: 'artifact_skull',
      type: 'Artifact',
      x: 10,
      y: 7.5,
      z: 6,
      face: 'Front',
      artifactId: 'skull',
    },
    // TreasureChest Golden Cube
    {
      id: 'chest_mausoleum_golden',
      type: 'TreasureChest',
      x: 14,
      y: 4,
      z: 14,
      face: 'Front',
      rewardId: 'cube_mausoleum_chest',
      rewardKind: 'GoldenCube',
    },
    // 4 Cube Shards
    { id: 'shard_mausoleum_1', type: 'CubeShard', x: 4, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_mausoleum_2', type: 'CubeShard', x: 15, y: 4.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_mausoleum_3', type: 'CubeShard', x: 8, y: 7.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_mausoleum_4', type: 'CubeShard', x: 12, y: 7.5, z: 5, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_mausoleum_rune',
      kind: 'rune',
      x: 10,
      y: 8.6,
      z: 4.4,
      w: 1.4,
      h: 1.8,
      face: 'Front',
      color: '#C5D8FF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'mausoleum',
    name: 'Tombstone Mausoleum',
    biome: 'graveyard',
    trileSet: 'grave',
    skyId: 'graveyard_sky',
    musicTrack: 'graveyard',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 6, y: 4, z: 14 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 8, y: -1, z: -11 },
    mapNeighbors: ['graveyard_gate'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: LANTERN CRYPT MAZE (`crypt`, 20x18x20)
// ============================================================================

function buildCrypt(): LevelDef {
  const g = new TrileGridBuilder();

  // Crypt Chamber Base (y = 0..2)
  g.fillBox(4, 0, 4, 15, 0, 15, TRILE_ID.GRAVE_SLATE);
  g.fillBox(3, 1, 3, 16, 2, 16, TRILE_ID.GRAVE_SLATE);

  // Main Cross-Shaped Lantern Courtyard (y = 3 -> top y = 4)
  g.fillTopDeck(3, 3, 16, 16, 3, TRILE_ID.GRAVE_SLATE, TRILE_ID.STONE_BLOCK);

  // Central Crypt Altar Pillar (x: 9..10, z: 9..10, y = 4..7 -> top y = 8)
  g.fillBox(9, 4, 9, 10, 6, 10, TRILE_ID.GRAVE_SLATE);
  g.fillTopDeck(9, 9, 10, 10, 7, TRILE_ID.GRAVE_SLATE, TRILE_ID.ZU_CYAN_RUNE);
  g.column(8, 4, 7, 10, TRILE_ID.LADDER_ALL);

  // 4 Directional Lantern Alcove Pedestals (Front, Right, Back, Left)
  g.fillBox(8, 3, 14, 11, 3, 15, TRILE_ID.BELL_GOLD_RUNE); // Front wing
  g.fillBox(14, 3, 8, 15, 3, 11, TRILE_ID.BELL_GOLD_RUNE); // Right wing
  g.fillBox(8, 3, 4, 11, 3, 5, TRILE_ID.BELL_GOLD_RUNE); // Back wing
  g.fillBox(4, 3, 8, 5, 3, 11, TRILE_ID.BELL_GOLD_RUNE); // Left wing

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_crypt_arch_front',
      kind: 'arch',
      x: 10,
      y: 4,
      z: 15.2,
      sx: 2.0,
      sy: 2.6,
      sz: 0.7,
      color: '#6E708A',
      accent: '#FFE07D',
    },
    {
      id: 'art_crypt_arch_right',
      kind: 'arch',
      x: 15.2,
      y: 4,
      z: 10,
      sx: 0.7,
      sy: 2.6,
      sz: 2.0,
      color: '#6E708A',
      accent: '#FFE07D',
    },
    {
      id: 'art_crypt_arch_back',
      kind: 'arch',
      x: 10,
      y: 4,
      z: 4.8,
      sx: 2.0,
      sy: 2.6,
      sz: 0.7,
      color: '#6E708A',
      accent: '#FFE07D',
    },
    {
      id: 'art_crypt_arch_left',
      kind: 'arch',
      x: 4.8,
      y: 4,
      z: 10,
      sx: 0.7,
      sy: 2.6,
      sz: 2.0,
      color: '#6E708A',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_crypt_to_graveyard',
      x: 6,
      y: 4,
      z: 15,
      face: 'Front',
      targetRoom: 'graveyard_gate',
      targetDoorId: 'door_graveyard_to_crypt',
      label: 'Moonlit Graveyard Gate',
    },
  ];

  const entities: EntityPlacement[] = [
    // 4-Door Directional Lantern Maze sequence (Front=1 -> Right=2 -> Back=3 -> Left=4)
    {
      id: 'crypt_lantern_1',
      type: 'Lantern',
      x: 10,
      y: 4,
      z: 14,
      face: 'Front',
      phaseOffset: 1,
      puzzleId: 'crypt_lantern_maze',
      rewardId: 'anticube_crypt_maze',
      rewardKind: 'AntiCube',
    },
    {
      id: 'crypt_lantern_2',
      type: 'Lantern',
      x: 14,
      y: 4,
      z: 10,
      face: 'Right',
      phaseOffset: 2,
      puzzleId: 'crypt_lantern_maze',
      rewardId: 'anticube_crypt_maze',
      rewardKind: 'AntiCube',
    },
    {
      id: 'crypt_lantern_3',
      type: 'Lantern',
      x: 10,
      y: 4,
      z: 5,
      face: 'Back',
      phaseOffset: 3,
      puzzleId: 'crypt_lantern_maze',
      rewardId: 'anticube_crypt_maze',
      rewardKind: 'AntiCube',
    },
    {
      id: 'crypt_lantern_4',
      type: 'Lantern',
      x: 5,
      y: 4,
      z: 10,
      face: 'Left',
      phaseOffset: 4,
      puzzleId: 'crypt_lantern_maze',
      rewardId: 'anticube_crypt_maze',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_crypt_maze',
      type: 'Signpost',
      x: 7,
      y: 4,
      z: 14,
      face: 'Front',
      dialogue: [
        'LANTERN CRYPT: Ignite the four directional lanterns in clockwise compass order.',
        'Front (1) -> Right (2) -> Back (3) -> Left (4)!',
      ],
    },
    // Heart Cube #2 hidden atop central crypt pillar!
    {
      id: 'heart_crypt',
      type: 'HeartCube',
      x: 10,
      y: 8.5,
      z: 10,
      face: 'Front',
    },
    // 8 Cube Shards
    { id: 'shard_crypt_1', type: 'CubeShard', x: 4, y: 4.5, z: 14, phaseOffset: 0.0 },
    { id: 'shard_crypt_2', type: 'CubeShard', x: 15, y: 4.5, z: 14, phaseOffset: 0.8 },
    { id: 'shard_crypt_3', type: 'CubeShard', x: 15, y: 4.5, z: 5, phaseOffset: 1.6 },
    { id: 'shard_crypt_4', type: 'CubeShard', x: 4, y: 4.5, z: 5, phaseOffset: 2.4 },
    { id: 'shard_crypt_5', type: 'CubeShard', x: 8, y: 4.5, z: 12, phaseOffset: 3.2 },
    { id: 'shard_crypt_6', type: 'CubeShard', x: 12, y: 4.5, z: 12, phaseOffset: 4.0 },
    { id: 'shard_crypt_7', type: 'CubeShard', x: 12, y: 4.5, z: 7, phaseOffset: 4.8 },
    { id: 'shard_crypt_8', type: 'CubeShard', x: 9, y: 8.5, z: 9, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_crypt_glow_1',
      kind: 'lantern_glow',
      x: 10,
      y: 5.2,
      z: 14,
      w: 1.2,
      h: 1.2,
      face: 'Front',
      color: '#FFE07D',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_crypt_glow_2',
      kind: 'lantern_glow',
      x: 14,
      y: 5.2,
      z: 10,
      w: 1.2,
      h: 1.2,
      face: 'Right',
      color: '#FFE07D',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'crypt',
    name: 'Lantern Crypt Maze',
    biome: 'graveyard',
    trileSet: 'grave',
    skyId: 'graveyard_sky',
    musicTrack: 'graveyard',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 7, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 0, y: -2, z: -11 },
    mapNeighbors: ['graveyard_gate'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 4: TWILIGHT OWL SANCTUARY (`owl_tree`, 20x22x20)
// ============================================================================

function buildOwlTree(): LevelDef {
  const g = new TrileGridBuilder();

  // Giant Ancient Twilight Tree Base (y = 0..2)
  g.fillBox(5, 0, 5, 14, 0, 14, TRILE_ID.TREE_BARK);
  g.fillBox(4, 1, 4, 15, 2, 15, TRILE_ID.TREE_BARK);

  // Lower Canopy Glade (y = 3 -> top y = 4)
  g.fillTopDeck(4, 4, 15, 15, 3, TRILE_ID.TREE_TURF, TRILE_ID.TREE_BARK);

  // Central Heartwood Trunk (x: 8..11, z: 8..11, y = 4..10)
  g.fillBox(8, 4, 8, 11, 10, 11, TRILE_ID.TREE_BARK);
  g.fillBox(8, 4, 11, 10, 9, 11, TRILE_ID.TREE_VINE);
  g.column(12, 4, 10, 10, TRILE_ID.LADDER_ALL);

  // Upper Owl Sanctuary Bough Canopy (x: 5..14, z: 5..14, y = 10 -> top y = 11)
  g.fillTopDeck(5, 5, 14, 14, 10, TRILE_ID.TREE_TURF, TRILE_ID.TREE_BRANCH);
  g.set(12, 10, 10, TRILE_ID.LADDER_ALL);
  g.fillBox(9, 10, 9, 10, 10, 10, TRILE_ID.BELL_GOLD_RUNE);

  // High Golden Nest Branch (x: 8..11, z: 5..7, y = 14 -> top y = 15)
  g.fillBox(8, 14, 5, 11, 14, 7, TRILE_ID.TREE_BRANCH);
  g.column(9, 11, 14, 7, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_owltree_shrine',
      kind: 'obelisk',
      x: 10,
      y: 11,
      z: 9.2,
      sx: 1.6,
      sy: 3.6,
      sz: 1.2,
      color: '#484961',
      accent: '#FFBE24',
      label: 'Owl Sanctuary Shrine',
    },
    {
      id: 'art_owltree_canopy_1',
      kind: 'tree',
      x: 5,
      y: 4,
      z: 6,
      sx: 2.2,
      sy: 4.5,
      sz: 2.2,
      color: '#3FA84A',
      accent: '#663E24',
    },
    {
      id: 'art_owltree_canopy_2',
      kind: 'tree',
      x: 14,
      y: 4,
      z: 6,
      sx: 2.2,
      sy: 4.5,
      sz: 2.2,
      color: '#48BD52',
      accent: '#663E24',
    },
    {
      id: 'art_owltree_lantern',
      kind: 'lantern_post',
      x: 7,
      y: 11,
      z: 12,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#663E24',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_owltree_to_graveyard',
      x: 10,
      y: 4,
      z: 14,
      face: 'Front',
      targetRoom: 'graveyard_gate',
      targetDoorId: 'door_graveyard_to_owltree',
      label: 'Moonlit Graveyard Gate',
    },
  ];

  const entities: EntityPlacement[] = [
    // Owl Sanctuary Shrine: unlocks Anti-Cube once all 4 Owls are found!
    {
      id: 'owl_sanctuary_shrine',
      type: 'TetrominoObelisk',
      x: 10,
      y: 11,
      z: 10,
      face: 'Front',
      puzzleId: 'owl_sanctuary',
      rewardId: 'anticube_owl_sanctuary',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_owl_sanctuary',
      type: 'Signpost',
      x: 8,
      y: 11,
      z: 11,
      face: 'Front',
      dialogue: [
        'OWL SANCTUARY: Find all 4 Ancient Owls (Lighthouse, Waterfall, Graveyard, Windmill) to awaken this shrine!',
      ],
    },
    {
      id: 'cube_owl_tree',
      type: 'GoldenCube',
      x: 10,
      y: 15.5,
      z: 6,
      face: 'Front',
    },
    // 4 Cube Shards
    { id: 'shard_owltree_1', type: 'CubeShard', x: 5, y: 4.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_owltree_2', type: 'CubeShard', x: 14, y: 4.5, z: 12, phaseOffset: 1.5 },
    { id: 'shard_owltree_3', type: 'CubeShard', x: 6, y: 11.5, z: 9, phaseOffset: 3.0 },
    { id: 'shard_owltree_4', type: 'CubeShard', x: 13, y: 11.5, z: 9, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_owltree_foliage',
      kind: 'foliage',
      x: 10,
      y: 11.4,
      z: 14.3,
      w: 2.4,
      h: 1.0,
      face: 'Front',
      color: '#56C75A',
      animated: true,
    },
    {
      id: 'bg_owltree_rune',
      kind: 'rune',
      x: 10,
      y: 12.8,
      z: 10.6,
      w: 1.2,
      h: 2.0,
      face: 'Front',
      color: '#FFBE24',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'owl_tree',
    name: 'Twilight Owl Sanctuary',
    biome: 'graveyard',
    trileSet: 'tree',
    skyId: 'graveyard_sky',
    musicTrack: 'graveyard',
    size: { x: 20, y: 22, z: 20 },
    spawn: { x: 9, y: 4, z: 14 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 4, y: 2, z: -13 },
    mapNeighbors: ['graveyard_gate'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const GRAVEYARD_GATE: LevelDef = buildGraveyardGate();
export const MAUSOLEUM: LevelDef = buildMausoleum();
export const CRYPT: LevelDef = buildCrypt();
export const OWL_TREE: LevelDef = buildOwlTree();

export const BIOME5_GRAVEYARD_LEVELS: readonly LevelDef[] = [
  GRAVEYARD_GATE,
  MAUSOLEUM,
  CRYPT,
  OWL_TREE,
];
