// ============================================================================
// krunked FEZ — Wave 1 Flagship Vertical Slice (3 Sculpted 3D Diorama Rooms)
// 1. villageville_3d — Village Island (20x18x20)
// 2. nature_hub      — Nature & Coastal Hub (24x20x24)
// 3. bell_tower      — Ancient Bell Sanctuary (18x26x18)
//
// Coordinate convention (locked with @simcore and @renderer):
// - Trile (x,y,z) occupies [x-0.5, x+0.5] x [y, y+1] x [z-0.5, z+0.5]
//   (top surface at exact integer y+1).
// - Spawns, doors, entities, and art objects use bottom-center (x, baseY, z).
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import type {
  ArtObjectDef,
  BackgroundPlaneDef,
  DoorLink,
  EntityPlacement,
  LevelDef,
  TrileInstance,
} from '../../contracts/index.ts';
import { TRILE_ID } from '../triles.ts';

export class TrileGridBuilder {
  private readonly map = new Map<string, TrileInstance>();

  set(x: number, y: number, z: number, trileId: number, phi: 0 | 1 | 2 | 3 = 0): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    this.map.set(`${ix},${iy},${iz}`, { x: ix, y: iy, z: iz, trileId, phi });
  }

  delete(x: number, y: number, z: number): void {
    this.map.delete(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  fillBox(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    trileId: number,
    phi: 0 | 1 | 2 | 3 = 0,
  ): void {
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        for (let z = z0; z <= z1; z += 1) {
          this.set(x, y, z, trileId, phi);
        }
      }
    }
  }

  fillTopDeck(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    y: number,
    perimeterId: number,
    interiorId: number,
  ): void {
    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) {
        const isEdge = x === x0 || x === x1 || z === z0 || z === z1;
        this.set(x, y, z, isEdge ? perimeterId : interiorId);
      }
    }
  }

  column(x: number, y0: number, y1: number, z: number, trileId: number): void {
    for (let y = y0; y <= y1; y += 1) {
      this.set(x, y, z, trileId);
    }
  }

  build(): TrileInstance[] {
    return Array.from(this.map.values());
  }
}

// ============================================================================
// ROOM 1: VILLAGE ISLAND (`villageville_3d`, 20x18x20)
// ============================================================================

function buildVillageIsland(): LevelDef {
  const g = new TrileGridBuilder();

  // Floating island tapered underside (y = 0..2)
  g.fillBox(6, 0, 6, 13, 0, 13, TRILE_ID.STONE_BLOCK);
  g.fillBox(5, 1, 5, 14, 1, 14, TRILE_ID.VILLAGE_COBBLE);
  g.fillBox(4, 2, 4, 15, 2, 15, TRILE_ID.VILLAGE_BRICK);

  // Main Lower Village Plaza deck (y = 3, top surface y = 4)
  g.fillTopDeck(4, 4, 15, 15, 3, TRILE_ID.VILLAGE_GRASS, TRILE_ID.VILLAGE_COBBLE);

  // Sculpted grass overhangs along island rim (y = 3)
  g.set(3, 3, 12, TRILE_ID.VILLAGE_GRASS);
  g.set(3, 3, 13, TRILE_ID.VILLAGE_GRASS);
  g.set(16, 3, 12, TRILE_ID.VILLAGE_GRASS);
  g.set(16, 3, 13, TRILE_ID.VILLAGE_GRASS);
  g.set(8, 3, 16, TRILE_ID.VILLAGE_GRASS);
  g.set(9, 3, 16, TRILE_ID.VILLAGE_GRASS);
  g.set(10, 3, 16, TRILE_ID.VILLAGE_GRASS);
  g.set(8, 3, 3, TRILE_ID.VILLAGE_GRASS);
  g.set(9, 3, 3, TRILE_ID.VILLAGE_GRASS);

  // Foreground Stone Pillar at (11, 4..8, 15) — stands 2 triles IN FRONT of main
  // walkway (z = 13) so walking past x = 11 showcases behind-wall silhouette cutout!
  g.column(11, 4, 6, 15, TRILE_ID.VILLAGE_BRICK);
  g.set(11, 7, 15, TRILE_ID.VILLAGE_LANTERN_BLOCK);
  g.set(11, 8, 15, TRILE_ID.VILLAGE_ROOF);

  // Mid-Tier Village Terrace (x: 5..13, z: 5..9, y = 4..6 -> top surface y = 7)
  // Leaves open sunlit lower promenade all around (z=4, z=10..15, x=4, x=14..15)
  g.fillBox(5, 4, 5, 13, 5, 9, TRILE_ID.VILLAGE_BRICK);
  // Corner timber framing
  g.column(5, 4, 5, 9, TRILE_ID.VILLAGE_TIMBER);
  g.column(13, 4, 5, 9, TRILE_ID.VILLAGE_TIMBER);
  g.column(5, 4, 5, 5, TRILE_ID.VILLAGE_TIMBER);
  g.column(13, 4, 5, 5, TRILE_ID.VILLAGE_TIMBER);
  g.fillTopDeck(5, 5, 13, 9, 6, TRILE_ID.VILLAGE_GRASS, TRILE_ID.VILLAGE_COBBLE);

  // Front Climbing Ladder from Lower Plaza (y = 4) to Mid-Tier (y = 7)
  g.column(8, 4, 6, 10, TRILE_ID.LADDER_ALL);

  // Front-Right Sandstone Stairs along z = 10 up to Mid-Tier (y = 7)
  g.set(10, 4, 10, TRILE_ID.VILLAGE_COBBLE); // top 5
  g.column(11, 4, 5, 10, TRILE_ID.VILLAGE_COBBLE); // top 6
  g.column(12, 4, 5, 10, TRILE_ID.VILLAGE_BRICK);
  g.set(12, 6, 10, TRILE_ID.VILLAGE_GRASS); // top 7

  // Upper Village House Foundation & Terracotta Roof (x: 5..8, z: 5..7, y = 7..9 -> top y = 10)
  g.fillBox(5, 7, 5, 8, 8, 7, TRILE_ID.VILLAGE_BRICK);
  g.column(5, 7, 8, 7, TRILE_ID.VILLAGE_TIMBER);
  g.column(8, 7, 8, 7, TRILE_ID.VILLAGE_TIMBER);
  g.fillBox(5, 9, 5, 8, 9, 7, TRILE_ID.VILLAGE_ROOF);

  // Timber Balcony Stairs from Mid-Tier (y = 7) to Rooftop Lookout (y = 10)
  g.set(9, 7, 7, TRILE_ID.VILLAGE_BALCONY); // top 8
  g.set(9, 8, 6, TRILE_ID.VILLAGE_BALCONY); // top 9

  // SIGNATURE ORTHOGRAPHIC PERSPECTIVE BRIDGE:
  // Ledge A extends East at z = 10 (x = 13..14, y = 6 -> top y = 7).
  // Ledge B (Floating Golden Cube Shrine) begins at x = 15, z = 4 (y = 6 -> top y = 7).
  // Separated by 6 triles in Z (10 - 4 = 6), they kiss seamlessly in Front view!
  g.set(13, 6, 10, TRILE_ID.VILLAGE_BRIDGE);
  g.set(14, 6, 10, TRILE_ID.VILLAGE_BRIDGE);

  // Floating Golden Cube Shrine Island (x: 15..18, z: 3..5, y = 6 -> top y = 7)
  g.set(15, 6, 4, TRILE_ID.VILLAGE_BRIDGE);
  g.fillBox(16, 5, 3, 18, 5, 5, TRILE_ID.STONE_BLOCK);
  g.set(17, 4, 4, TRILE_ID.STONE_BLOCK);
  g.fillTopDeck(16, 3, 18, 5, 6, TRILE_ID.VILLAGE_GRASS, TRILE_ID.BELL_GOLD_RUNE);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_village_house_upper',
      kind: 'house',
      x: 6,
      y: 10,
      z: 5.6,
      sx: 2.0,
      sy: 2.4,
      sz: 1.6,
      color: '#F2E5C9',
      accent: '#D96646',
      label: 'Gomez Cottage',
    },
    {
      id: 'art_village_house_mid',
      kind: 'house',
      x: 11.5,
      y: 7,
      z: 6,
      sx: 2.4,
      sy: 2.4,
      sz: 2.0,
      color: '#EBD9B7',
      accent: '#C95A3E',
    },
    {
      id: 'art_village_windmill',
      kind: 'windmill',
      x: 5.5,
      y: 7,
      z: 8.2,
      sx: 1.4,
      sy: 4.0,
      sz: 1.4,
      color: '#DEC794',
      accent: '#B67D4B',
    },
    {
      id: 'art_village_tree_west',
      kind: 'tree',
      x: 4.2,
      y: 4,
      z: 10,
      sx: 1.8,
      sy: 3.4,
      sz: 1.8,
      color: '#4EC252',
      accent: '#8A5831',
    },
    {
      id: 'art_village_tree_back',
      kind: 'tree',
      x: 12,
      y: 4,
      z: 4.2,
      sx: 1.8,
      sy: 3.2,
      sz: 1.8,
      color: '#58CC54',
      accent: '#8A5831',
    },
    {
      id: 'art_village_tree_shrine',
      kind: 'tree',
      x: 18,
      y: 7,
      z: 3.5,
      sx: 1.4,
      sy: 2.6,
      sz: 1.4,
      color: '#63D458',
      accent: '#8A5831',
    },
    {
      id: 'art_village_door_arch',
      kind: 'arch',
      x: 14,
      y: 4,
      z: 11.2,
      sx: 2.2,
      sy: 2.8,
      sz: 0.9,
      color: '#E8D5A8',
      accent: '#FFBE24',
    },
    {
      id: 'art_village_shrine_arch',
      kind: 'arch',
      x: 17,
      y: 7,
      z: 3.3,
      sx: 2.2,
      sy: 2.8,
      sz: 0.8,
      color: '#E8D5A8',
      accent: '#FFBE24',
    },
    {
      id: 'art_village_lantern_1',
      kind: 'lantern_post',
      x: 8,
      y: 4,
      z: 14.2,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#6B4828',
      accent: '#FFE07D',
    },
    {
      id: 'art_village_lantern_2',
      kind: 'lantern_post',
      x: 13.5,
      y: 7,
      z: 9.2,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#6B4828',
      accent: '#FFE07D',
    },
    {
      id: 'art_village_bridge_post',
      kind: 'bridge_post',
      x: 14.3,
      y: 7,
      z: 10.3,
      sx: 0.4,
      sy: 1.2,
      sz: 0.4,
      color: '#9C6B39',
      accent: '#F4CF92',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_village_to_nature',
      x: 14,
      y: 4,
      z: 12,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_village',
      label: 'Nature & Coastal Hub',
    },
    {
      id: 'door_village_to_gomez',
      x: 6,
      y: 10,
      z: 7,
      face: 'Front',
      targetRoom: 'gomez_house_2d',
      targetDoorId: 'door_gomez_to_village',
      label: "Gomez's Bedroom",
    },
    {
      id: 'door_village_to_boiler',
      x: 4,
      y: 4,
      z: 11,
      face: 'Front',
      targetRoom: 'boileroom',
      targetDoorId: 'door_boiler_to_village',
      label: 'Village Boiler Room',
    },
    {
      id: 'door_village_to_school',
      x: 12,
      y: 7,
      z: 8,
      face: 'Front',
      targetRoom: 'school',
      targetDoorId: 'door_school_to_village',
      label: 'Village Schoolhouse',
    },
  ];

  const entities: EntityPlacement[] = [
    // Fez Awakening Pedestal near spawn
    {
      id: 'pedestal_fez_awakening',
      type: 'FezPedestal',
      x: 9,
      y: 4,
      z: 13,
      face: 'Front',
      dialogue: [
        'A luminous crimson Fez rests upon the stone plinth!',
        'Use Q / E (or LB / RB) to rotate the 3rd dimension!',
      ],
    },
    // Friendly Villagers
    {
      id: 'villager_elder',
      type: 'Villager',
      x: 6,
      y: 4,
      z: 13,
      face: 'Front',
      dialogue: [
        'Welcome to Village Island, traveler!',
        'Step up to the crimson Fez pedestal to awaken a hidden dimension.',
        'Collect 8 shimmering Cube Shards to assemble a Golden Cube!',
      ],
    },
    {
      id: 'villager_architect',
      type: 'Villager',
      x: 14,
      y: 4,
      z: 8,
      face: 'Right',
      dialogue: [
        'Look up at that floating shrine across the chasm!',
        'In 3D it sits 6 triles back... yet from the Front view, the planks meet!',
      ],
    },
    {
      id: 'signpost_village_bridge',
      type: 'Signpost',
      x: 13,
      y: 7,
      z: 10,
      face: 'Front',
      dialogue: [
        'PERSPECTIVE BRIDGE: Align the planks from Front view and walk right across!',
      ],
    },
    // Liftable Crate on plaza
    {
      id: 'crate_village_1',
      type: 'PickupCrate',
      x: 5,
      y: 4,
      z: 12,
      face: 'Front',
    },
    // Golden Cube on the Floating Perspective-Bridge Shrine!
    {
      id: 'cube_village_shrine',
      type: 'GoldenCube',
      x: 17,
      y: 7.5,
      z: 4,
      face: 'Front',
    },
    // 8 Collectible Cube Shards (assemble into 1 Golden Cube!)
    { id: 'shard_village_1', type: 'CubeShard', x: 4, y: 4.5, z: 13, phaseOffset: 0.0 },
    { id: 'shard_village_2', type: 'CubeShard', x: 13, y: 4.5, z: 13, phaseOffset: 0.8 },
    { id: 'shard_village_3', type: 'CubeShard', x: 15, y: 4.5, z: 7, phaseOffset: 1.6 },
    { id: 'shard_village_4', type: 'CubeShard', x: 9, y: 4.5, z: 4, phaseOffset: 2.4 },
    { id: 'shard_village_5', type: 'CubeShard', x: 4, y: 4.5, z: 7, phaseOffset: 3.2 },
    { id: 'shard_village_6', type: 'CubeShard', x: 11, y: 7.5, z: 8, phaseOffset: 4.0 },
    { id: 'shard_village_7', type: 'CubeShard', x: 7, y: 7.5, z: 9, phaseOffset: 4.8 },
    { id: 'shard_village_8', type: 'CubeShard', x: 8, y: 10.5, z: 7, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_village_flower_1',
      kind: 'flower',
      x: 5,
      y: 4.35,
      z: 14.5,
      w: 0.8,
      h: 0.7,
      face: 'Front',
      color: '#FF7EA8',
      animated: true,
    },
    {
      id: 'bg_village_flower_2',
      kind: 'flower',
      x: 10,
      y: 4.35,
      z: 14.5,
      w: 0.8,
      h: 0.7,
      face: 'Front',
      color: '#FFE066',
      animated: true,
    },
    {
      id: 'bg_village_foliage_1',
      kind: 'foliage',
      x: 7,
      y: 7.35,
      z: 9.4,
      w: 1.4,
      h: 0.8,
      face: 'Front',
      color: '#6CE35B',
      animated: true,
    },
    {
      id: 'bg_village_foliage_2',
      kind: 'foliage',
      x: 16.5,
      y: 7.35,
      z: 5.4,
      w: 1.2,
      h: 0.8,
      face: 'Front',
      color: '#7CE868',
      animated: true,
    },
    {
      id: 'bg_village_lantern_glow_1',
      kind: 'lantern_glow',
      x: 11,
      y: 7.5,
      z: 15.55,
      w: 1.4,
      h: 1.4,
      face: 'Front',
      color: '#FFE38A',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_village_window_1',
      kind: 'window_glow',
      x: 6.5,
      y: 8.0,
      z: 7.55,
      w: 0.9,
      h: 0.9,
      face: 'Front',
      color: '#FFD97A',
      emissive: true,
    },
    {
      id: 'bg_village_window_2',
      kind: 'window_glow',
      x: 11.5,
      y: 8.1,
      z: 7.05,
      w: 0.9,
      h: 0.9,
      face: 'Front',
      color: '#FFD97A',
      emissive: true,
    },
  ];

  return {
    id: 'villageville_3d',
    name: 'Village Island',
    biome: 'village',
    trileSet: 'village',
    skyId: 'village_sky',
    musicTrack: 'village',
    size: { x: 20, y: 18, z: 20 },
    spawn: { x: 7, y: 4, z: 13 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 0, y: 0, z: 0 },
    mapNeighbors: ['gomez_house_2d', 'boileroom', 'school', 'nature_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 2: NATURE & COASTAL HUB (`nature_hub`, 24x20x24)
// ============================================================================

function buildNatureHub(): LevelDef {
  const g = new TrileGridBuilder();

  // Underwater limestone seabed & coral reef (y = 0..1; liquidHeight = 2.2)
  g.fillBox(2, 0, 2, 21, 0, 21, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(4, 1, 4, 19, 1, 19, TRILE_ID.COASTAL_WATER_TRIM);

  // Central Coastal Hub Island (x: 7..16, z: 7..16, y = 2..3 -> top surface y = 4)
  g.fillTopDeck(7, 7, 16, 16, 2, TRILE_ID.COASTAL_WATER_TRIM, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(7, 7, 16, 16, 3, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Sculpted grass rim overhangs at y = 3
  g.set(6, 3, 13, TRILE_ID.COASTAL_TURF);
  g.set(6, 3, 14, TRILE_ID.COASTAL_TURF);
  g.set(17, 3, 11, TRILE_ID.COASTAL_TURF);
  g.set(17, 3, 12, TRILE_ID.COASTAL_TURF);

  // Raised Ceremonial Warp Gate Dais (x: 11..13, z: 11..13, y = 4 -> top surface y = 5)
  g.fillTopDeck(11, 11, 13, 13, 4, TRILE_ID.COASTAL_LIMESTONE, TRILE_ID.BELL_GOLD_RUNE);

  // Mossy Waterfall Cliff rising on North side (x: 9..14, z: 6..9, y = 4..11 -> top y = 12)
  g.fillBox(9, 4, 6, 14, 10, 9, TRILE_ID.COASTAL_LIMESTONE);
  // Mossy ruin bands on cliff faces
  g.fillBox(9, 6, 9, 14, 7, 9, TRILE_ID.MOSSY_RUIN);
  g.fillBox(9, 9, 6, 14, 9, 6, TRILE_ID.MOSSY_RUIN);
  g.fillTopDeck(9, 6, 14, 9, 11, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Direct Waterfall Cliff Ladder on East-Front edge (x = 14, y = 4..11, z = 10)
  g.column(14, 4, 11, 10, TRILE_ID.LADDER_ALL);

  // Floating Lily-Pad Stepping Stones at y = 2 (top surface y = 3, above water 2.2!)
  // West lagoon lily-pad path
  g.set(5, 2, 15, TRILE_ID.COASTAL_LILYPAD);
  g.set(3, 2, 15, TRILE_ID.COASTAL_LILYPAD);
  g.set(3, 2, 12, TRILE_ID.COASTAL_LILYPAD);
  g.set(3, 2, 9, TRILE_ID.COASTAL_LILYPAD);
  g.set(5, 2, 7, TRILE_ID.COASTAL_LILYPAD);

  // East lagoon lily-pad path
  g.set(18, 2, 15, TRILE_ID.COASTAL_LILYPAD);
  g.set(20, 2, 13, TRILE_ID.COASTAL_LILYPAD);
  g.set(20, 2, 10, TRILE_ID.COASTAL_LILYPAD);
  g.set(18, 2, 8, TRILE_ID.COASTAL_LILYPAD);

  // ROTATING MULTI-FACE DEPTH TERRACES & BRIDGES:
  // 1) Front-East Terrace (x: 18..20, z: 14..16, y = 4..5 -> top y = 6)
  g.set(17, 4, 15, TRILE_ID.COASTAL_DOCK); // step up from hub (top 5)
  g.fillBox(18, 4, 14, 20, 4, 16, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(18, 14, 20, 16, 5, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // 2) Right-View Depth Bridge (x = 15, z = 11..13, y = 6 -> top 7)
  // Connects Front-East (z=14) to Back-East (z=10) seamlessly in Right view!
  g.set(15, 6, 13, TRILE_ID.COASTAL_DOCK);
  g.set(15, 6, 12, TRILE_ID.COASTAL_DOCK);
  g.set(15, 6, 11, TRILE_ID.COASTAL_DOCK);

  // 3) Back-East Terrace (x: 18..20, z: 8..10, y = 6..7 -> top y = 8)
  g.set(19, 5, 9, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(18, 6, 8, 20, 6, 10, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(18, 8, 20, 10, 7, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // 4) Back-View Depth Bridge (x = 15..17, z = 5, y = 8 -> top 9)
  // Connects Back-East (x=18, z=8) to Cliffside Back Ledge (x=14, z=5) in Back view!
  g.set(17, 8, 5, TRILE_ID.COASTAL_DOCK);
  g.set(16, 8, 5, TRILE_ID.COASTAL_DOCK);
  g.set(15, 8, 5, TRILE_ID.COASTAL_DOCK);

  // 5) Cliffside Back Ledge (x: 8..14, z = 5, y = 9 -> top y = 10)
  for (let x = 8; x <= 14; x += 1) {
    g.set(x, 9, 5, TRILE_ID.COASTAL_DOCK);
  }

  // 6) Back-West Chest Terrace (x: 4..7, z: 6..8, y = 8..9 -> top y = 10)
  g.fillBox(5, 7, 7, 6, 7, 7, TRILE_ID.COASTAL_LIMESTONE);
  g.fillBox(4, 8, 6, 7, 8, 8, TRILE_ID.COASTAL_LIMESTONE);
  g.fillTopDeck(4, 6, 7, 8, 9, TRILE_ID.COASTAL_TURF, TRILE_ID.COASTAL_LIMESTONE);

  // Ladder from Back-West Terrace (y = 10) up to Waterfall Summit (y = 12)
  g.column(8, 10, 11, 7, TRILE_ID.LADDER_ALL);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_nature_warp_gate_1',
      kind: 'warp_gate',
      x: 12,
      y: 5,
      z: 12,
      sx: 2.2,
      sy: 3.4,
      sz: 2.2,
      color: '#2B427A',
      accent: '#42EBFF',
      label: 'Warp Gate #1',
    },
    {
      id: 'art_nature_bell_arch',
      kind: 'arch',
      x: 12,
      y: 12,
      z: 7.2,
      sx: 2.4,
      sy: 3.0,
      sz: 0.9,
      color: '#E2CB96',
      accent: '#FFBE24',
    },
    {
      id: 'art_nature_waterfall_col',
      kind: 'waterfall_column',
      x: 11.5,
      y: 2.2,
      z: 9.4,
      sx: 2.4,
      sy: 9.8,
      sz: 0.5,
      color: '#5CE6FA',
      accent: '#F0FFFF',
    },
    {
      id: 'art_nature_tree_1',
      kind: 'tree',
      x: 8,
      y: 4,
      z: 11,
      sx: 2.0,
      sy: 3.6,
      sz: 2.0,
      color: '#3FBD5A',
      accent: '#7A5132',
    },
    {
      id: 'art_nature_tree_2',
      kind: 'tree',
      x: 15.5,
      y: 4,
      z: 13.5,
      sx: 1.8,
      sy: 3.2,
      sz: 1.8,
      color: '#4EC964',
      accent: '#7A5132',
    },
    {
      id: 'art_nature_tree_3',
      kind: 'tree',
      x: 19.5,
      y: 8,
      z: 8.5,
      sx: 1.6,
      sy: 3.0,
      sz: 1.6,
      color: '#52D46A',
      accent: '#7A5132',
    },
    {
      id: 'art_nature_tree_4',
      kind: 'tree',
      x: 4.2,
      y: 10,
      z: 8.2,
      sx: 1.6,
      sy: 2.8,
      sz: 1.6,
      color: '#4BC762',
      accent: '#7A5132',
    },
    {
      id: 'art_nature_lantern_1',
      kind: 'lantern_post',
      x: 10.5,
      y: 4,
      z: 15.8,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#6B4828',
      accent: '#FFE07D',
    },
    {
      id: 'art_nature_lantern_2',
      kind: 'lantern_post',
      x: 13.5,
      y: 12,
      z: 8.6,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#6B4828',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_nature_to_village',
      x: 9,
      y: 4,
      z: 15,
      face: 'Front',
      targetRoom: 'villageville_3d',
      targetDoorId: 'door_village_to_nature',
      label: 'Village Island',
    },
    {
      id: 'door_nature_to_bell',
      x: 12,
      y: 12,
      z: 8,
      face: 'Front',
      targetRoom: 'bell_tower',
      targetDoorId: 'door_bell_to_nature',
      label: 'Ancient Bell Sanctuary',
    },
    {
      id: 'door_nature_to_waterfall',
      x: 11,
      y: 4,
      z: 10,
      face: 'Front',
      targetRoom: 'waterfall',
      targetDoorId: 'door_waterfall_to_nature',
      label: 'Waterfall Cavern',
    },
    {
      id: 'door_nature_to_lighthouse',
      x: 16,
      y: 4,
      z: 15,
      face: 'Front',
      targetRoom: 'lighthouse',
      targetDoorId: 'door_lighthouse_to_nature',
      label: 'Coastal Lighthouse',
    },
    {
      id: 'door_nature_to_industrial',
      x: 18,
      y: 6,
      z: 15,
      face: 'Right',
      targetRoom: 'industrial_hub',
      targetDoorId: 'door_industrial_to_nature',
      label: 'Industrial Foundry Hub',
    },
    {
      id: 'door_nature_to_sewer',
      x: 7,
      y: 4,
      z: 12,
      face: 'Left',
      targetRoom: 'sewer_hub',
      targetDoorId: 'door_sewer_to_nature',
      label: 'Sewer Cistern Hub',
    },
    {
      id: 'door_nature_to_graveyard',
      x: 15,
      y: 4,
      z: 10,
      face: 'Back',
      targetRoom: 'graveyard_gate',
      targetDoorId: 'door_graveyard_to_nature',
      label: 'Moonlit Graveyard Gate',
    },
    {
      id: 'door_nature_to_zu',
      x: 18,
      y: 8,
      z: 9,
      face: 'Back',
      targetRoom: 'zu_city_ruins',
      targetDoorId: 'door_zu_to_nature',
      label: 'Ancient Zu City Ruins',
    },
    {
      id: 'door_nature_to_memory',
      x: 9,
      y: 12,
      z: 7,
      face: 'Front',
      targetRoom: 'memory_core',
      targetDoorId: 'door_memory_to_nature',
      label: 'Hyper-Prism Memory Core',
    },
  ];

  const entities: EntityPlacement[] = [
    // Warp Gate #1 interactive monolith
    {
      id: 'warpgate_nature_hub',
      type: 'WarpGate',
      x: 12,
      y: 5,
      z: 12,
      face: 'Front',
      dialogue: [
        'WARP GATE #1 — Nature & Coastal Hub.',
        'Open the 3D World Map (M / Tab) to fast-travel between Warp Gates!',
      ],
    },
    {
      id: 'signpost_nature_hub',
      type: 'Signpost',
      x: 14,
      y: 4,
      z: 15,
      face: 'Front',
      dialogue: [
        'Climb the waterfall cliff or cross the rotating depth bridges to reach the Ancient Bell Sanctuary!',
      ],
    },
    // Treasure Chest containing a Golden Cube on the Back-West Terrace!
    {
      id: 'chest_nature_golden',
      type: 'TreasureChest',
      x: 5,
      y: 10,
      z: 7,
      face: 'Front',
      rewardId: 'cube_nature_chest',
      rewardKind: 'GoldenCube',
    },
    // 8 Collectible Cube Shards (assemble into 1 Golden Cube!)
    { id: 'shard_nature_1', type: 'CubeShard', x: 3, y: 3.5, z: 15, phaseOffset: 0.0 },
    { id: 'shard_nature_2', type: 'CubeShard', x: 3, y: 3.5, z: 9, phaseOffset: 0.8 },
    { id: 'shard_nature_3', type: 'CubeShard', x: 20, y: 3.5, z: 13, phaseOffset: 1.6 },
    { id: 'shard_nature_4', type: 'CubeShard', x: 19, y: 6.5, z: 15, phaseOffset: 2.4 },
    { id: 'shard_nature_5', type: 'CubeShard', x: 19, y: 8.5, z: 9, phaseOffset: 3.2 },
    { id: 'shard_nature_6', type: 'CubeShard', x: 11, y: 10.5, z: 5, phaseOffset: 4.0 },
    { id: 'shard_nature_7', type: 'CubeShard', x: 6, y: 10.5, z: 7, phaseOffset: 4.8 },
    { id: 'shard_nature_8', type: 'CubeShard', x: 10, y: 12.5, z: 8, phaseOffset: 5.6 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_nature_waterfall_front',
      kind: 'waterfall',
      x: 11.5,
      y: 7.0,
      z: 9.55,
      w: 2.6,
      h: 9.8,
      face: 'Front',
      color: '#5CE8FF',
      emissive: false,
      animated: true,
    },
    {
      id: 'bg_nature_waterfall_mist',
      kind: 'waterfall',
      x: 11.5,
      y: 2.8,
      z: 9.7,
      w: 3.2,
      h: 1.4,
      face: 'Front',
      color: '#E6FFFF',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_nature_foliage_1',
      kind: 'foliage',
      x: 8,
      y: 4.35,
      z: 16.4,
      w: 1.4,
      h: 0.8,
      face: 'Front',
      color: '#56D96B',
      animated: true,
    },
    {
      id: 'bg_nature_flower_1',
      kind: 'flower',
      x: 15,
      y: 4.35,
      z: 16.4,
      w: 0.9,
      h: 0.7,
      face: 'Front',
      color: '#FF94C2',
      animated: true,
    },
    {
      id: 'bg_nature_lantern_glow_1',
      kind: 'lantern_glow',
      x: 10.5,
      y: 5.5,
      z: 15.8,
      w: 1.2,
      h: 1.2,
      face: 'Front',
      color: '#FFE082',
      emissive: true,
      animated: true,
    },
    {
      id: 'bg_nature_warpgate_rune',
      kind: 'rune',
      x: 12,
      y: 6.7,
      z: 13.15,
      w: 1.2,
      h: 1.8,
      face: 'Front',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'nature_hub',
    name: 'Nature & Coastal Hub',
    biome: 'nature',
    trileSet: 'coastal',
    skyId: 'nature_sky',
    musicTrack: 'nature',
    size: { x: 24, y: 20, z: 24 },
    spawn: { x: 10, y: 4, z: 15 },
    spawnViewpoint: 'Front',
    liquidType: 'Water',
    liquidHeight: 2.2,
    hasWarpGate: true,
    nodePos: { x: 4, y: 0, z: 0 },
    mapNeighbors: [
      'villageville_3d',
      'waterfall',
      'lighthouse',
      'bell_tower',
      'industrial_hub',
      'sewer_hub',
      'graveyard_gate',
      'zu_city_ruins',
      'memory_core',
    ],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

// ============================================================================
// ROOM 3: ANCIENT BELL SANCTUARY (`bell_tower`, 18x26x18)
// ============================================================================

function buildBellTower(): LevelDef {
  const g = new TrileGridBuilder();

  // Tapered sanctuary island underside (y = 0..2)
  g.fillBox(5, 0, 5, 12, 0, 12, TRILE_ID.STONE_BLOCK);
  g.fillBox(4, 1, 4, 13, 1, 13, TRILE_ID.BELL_SANCTUARY_STONE);
  g.fillBox(3, 2, 3, 14, 2, 14, TRILE_ID.BELL_SANCTUARY_STONE);

  // Grand Sanctuary Courtyard Deck (y = 3 -> top surface y = 4)
  g.fillTopDeck(3, 3, 14, 14, 3, TRILE_ID.BELL_SANCTUARY_STONE, TRILE_ID.STONE_BLOCK);
  // Gilded rune corner accents on courtyard
  g.set(3, 3, 3, TRILE_ID.BELL_GOLD_RUNE);
  g.set(14, 3, 3, TRILE_ID.BELL_GOLD_RUNE);
  g.set(3, 3, 14, TRILE_ID.BELL_GOLD_RUNE);
  g.set(14, 3, 14, TRILE_ID.BELL_GOLD_RUNE);

  // Central Monumental Carved Tower Shaft (x: 6..11, z: 6..11, y = 4..16)
  g.fillBox(6, 4, 6, 11, 16, 11, TRILE_ID.BELL_SANCTUARY_STONE);

  // Gilded resonance rune bands around shaft at y = 8 and y = 13
  for (let x = 6; x <= 11; x += 1) {
    g.set(x, 8, 6, TRILE_ID.BELL_GOLD_RUNE);
    g.set(x, 8, 11, TRILE_ID.BELL_GOLD_RUNE);
    g.set(x, 13, 6, TRILE_ID.BELL_GOLD_RUNE);
    g.set(x, 13, 11, TRILE_ID.BELL_GOLD_RUNE);
  }
  for (let z = 6; z <= 11; z += 1) {
    g.set(6, 8, z, TRILE_ID.BELL_GOLD_RUNE);
    g.set(11, 8, z, TRILE_ID.BELL_GOLD_RUNE);
    g.set(6, 13, z, TRILE_ID.BELL_GOLD_RUNE);
    g.set(11, 13, z, TRILE_ID.BELL_GOLD_RUNE);
  }

  // ROUTE 1 (FRONT FACE): Climbing Ladder (x = 10, y = 4..8, z = 12) -> Front Balcony (y = 9)
  for (let x = 7; x <= 12; x += 1) {
    g.set(x, 8, 12, TRILE_ID.BELL_CORNICE); // top 9
  }
  g.column(10, 4, 8, 12, TRILE_ID.BELL_LADDER_ALL);

  // ROUTE 2 (RIGHT FACE): Lush Vine Wall + Corner Balcony -> Mid-Tower Terrace (y = 14)
  for (let z = 9; z <= 11; z += 1) {
    g.set(12, 8, z, TRILE_ID.BELL_CORNICE); // top 9
  }
  // Right exterior face covered in climbable Vine Stone (x = 11, z = 7..10, y = 9..13)
  g.fillBox(11, 9, 7, 11, 13, 10, TRILE_ID.BELL_VINE_WALL);
  // Adjacent Sanctuary Ladder for smooth alternate ascent (x = 12, y = 9..13, z = 10)
  g.column(12, 9, 13, 10, TRILE_ID.BELL_LADDER_ALL);

  // Mid-Tower East & Back Terrace (y = 13 -> top surface y = 14)
  for (let z = 5; z <= 9; z += 1) {
    g.set(12, 13, z, TRILE_ID.BELL_CORNICE);
  }
  for (let x = 5; x <= 12; x += 1) {
    g.set(x, 13, 5, TRILE_ID.BELL_CORNICE);
  }

  // ROUTE 3 (LEFT FACE): Stepped Ledge Grab / Shimmy Cornices + Vine Wall + Ladder (y = 14..18)
  g.fillBox(6, 14, 7, 6, 16, 10, TRILE_ID.BELL_VINE_WALL);
  g.set(5, 13, 6, TRILE_ID.BELL_CORNICE); // smooth walkway to ladder base (top 14)
  g.set(5, 13, 7, TRILE_ID.BELL_CORNICE); // ladder base support (top 14)
  g.set(5, 14, 8, TRILE_ID.BELL_CORNICE); // top 15
  g.set(5, 15, 9, TRILE_ID.BELL_CORNICE); // top 16
  g.set(5, 16, 10, TRILE_ID.BELL_CORNICE); // top 17
  g.column(5, 14, 17, 7, TRILE_ID.BELL_LADDER_ALL);

  // GRAND BELL BELFRY TERRACE (x: 5..12, z: 5..12, y = 17 -> top surface y = 18)
  g.fillTopDeck(5, 5, 12, 12, 17, TRILE_ID.BELL_GOLD_RUNE, TRILE_ID.BELL_SANCTUARY_STONE);
  // Keep ladder top open-through at (5, 17, 7)
  g.set(5, 17, 7, TRILE_ID.BELL_LADDER_ALL);

  // 4 Open Belfry Corner Columns (y = 18..22) & Ornate Stone Belfry Canopy Roof (y = 23..24)
  g.column(5, 18, 22, 5, TRILE_ID.BELL_SANCTUARY_STONE);
  g.column(12, 18, 22, 5, TRILE_ID.BELL_SANCTUARY_STONE);
  g.column(5, 18, 22, 12, TRILE_ID.BELL_SANCTUARY_STONE);
  g.column(12, 18, 22, 12, TRILE_ID.BELL_SANCTUARY_STONE);
  g.fillTopDeck(5, 5, 12, 12, 23, TRILE_ID.BELL_SANCTUARY_STONE, TRILE_ID.BELL_GOLD_RUNE);
  g.fillBox(7, 24, 7, 10, 24, 10, TRILE_ID.BELL_GOLD_RUNE);

  const artObjects: ArtObjectDef[] = [
    {
      id: 'art_bell_frame',
      kind: 'bell_frame',
      x: 9,
      y: 18,
      z: 9,
      sx: 2.6,
      sy: 4.5,
      sz: 2.6,
      color: '#D4A548',
      accent: '#FFE588',
      label: 'Ancient Resonance Bell',
    },
    {
      id: 'art_bell_obelisk',
      kind: 'obelisk',
      x: 9,
      y: 4,
      z: 3.3,
      sx: 1.4,
      sy: 4.2,
      sz: 1.0,
      color: '#2B427A',
      accent: '#42EBFF',
      label: 'Tetromino Monolith',
    },
    {
      id: 'art_bell_door_arch',
      kind: 'arch',
      x: 7,
      y: 4,
      z: 12.2,
      sx: 2.2,
      sy: 2.8,
      sz: 0.8,
      color: '#E2CB96',
      accent: '#FFBE24',
    },
    {
      id: 'art_bell_pillar_1',
      kind: 'pillar',
      x: 4,
      y: 4,
      z: 13.5,
      sx: 0.9,
      sy: 3.0,
      sz: 0.9,
      color: '#D8C08E',
      accent: '#F5C44E',
    },
    {
      id: 'art_bell_pillar_2',
      kind: 'pillar',
      x: 13.5,
      y: 4,
      z: 13.5,
      sx: 0.9,
      sy: 3.0,
      sz: 0.9,
      color: '#D8C08E',
      accent: '#F5C44E',
    },
    {
      id: 'art_bell_lantern_1',
      kind: 'lantern_post',
      x: 11,
      y: 4,
      z: 14.2,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#7A5B32',
      accent: '#FFE07D',
    },
    {
      id: 'art_bell_lantern_2',
      kind: 'lantern_post',
      x: 6,
      y: 18,
      z: 6,
      sx: 0.5,
      sy: 1.8,
      sz: 0.5,
      color: '#7A5B32',
      accent: '#FFE07D',
    },
  ];

  const doors: DoorLink[] = [
    {
      id: 'door_bell_to_nature',
      x: 7,
      y: 4,
      z: 13,
      face: 'Front',
      targetRoom: 'nature_hub',
      targetDoorId: 'door_nature_to_bell',
      label: 'Nature & Coastal Hub',
    },
  ];

  const entities: EntityPlacement[] = [
    // Carryable Crate + WeightSwitch Puzzle (solving spawns a Golden Cube!)
    {
      id: 'crate_bell_1',
      type: 'PickupCrate',
      x: 12,
      y: 4,
      z: 13,
      face: 'Front',
    },
    {
      id: 'switch_bell_weight',
      type: 'WeightSwitch',
      x: 5,
      y: 4,
      z: 13,
      face: 'Front',
      puzzleId: 'bell_weight_switch',
      rewardId: 'cube_bell_weight_switch',
      rewardKind: 'GoldenCube',
    },
    // Iconic 4-Face Ancient Bell (1 Front, 3 Right, 6 Back, 10 Left -> summons Anti-Cube!)
    {
      id: 'bell_sanctuary_main',
      type: 'Bell',
      x: 9,
      y: 18,
      z: 9,
      face: 'Front',
      puzzleId: 'bell_tower_1_3_6_10',
      rewardId: 'anticube_bell_resonance',
      rewardKind: 'AntiCube',
    },
    {
      id: 'signpost_bell_tally',
      type: 'Signpost',
      x: 6,
      y: 18,
      z: 11,
      face: 'Front',
      dialogue: [
        'RESONANCE TALLY: Strike the Great Bell from all four faces.',
        'Front: 1  |  Right: 3  |  Back: 6  |  Left: 10.',
      ],
    },
    // Tetromino Obelisk (['Up', 'Right', 'Down', 'Left'] or ['SpinRight', 'SpinLeft', 'SpinRight', 'SpinLeft'] -> summons Anti-Cube!)
    {
      id: 'obelisk_bell_tetromino',
      type: 'TetrominoObelisk',
      x: 9,
      y: 4,
      z: 4,
      face: 'Back',
      puzzleId: 'bell_tower_obelisk',
      rewardId: 'anticube_bell_obelisk',
      rewardKind: 'AntiCube',
      codeSequence: ['Up', 'Right', 'Down', 'Left'],
    },
    {
      id: 'signpost_bell_obelisk',
      type: 'Signpost',
      x: 7,
      y: 4,
      z: 4,
      face: 'Back',
      dialogue: [
        'TETROMINO OBELISK: Trace the compass cipher (Up, Right, Down, Left) or alternate spins (R, L, R, L).',
      ],
    },
    // 4 Bonus Cube Shards along the vertical sanctuary climb
    { id: 'shard_bell_1', type: 'CubeShard', x: 11, y: 9.5, z: 12, phaseOffset: 0.0 },
    { id: 'shard_bell_2', type: 'CubeShard', x: 12, y: 14.5, z: 7, phaseOffset: 1.5 },
    { id: 'shard_bell_3', type: 'CubeShard', x: 7, y: 14.5, z: 5, phaseOffset: 3.0 },
    { id: 'shard_bell_4', type: 'CubeShard', x: 11, y: 18.5, z: 11, phaseOffset: 4.5 },
  ];

  const bgPlanes: BackgroundPlaneDef[] = [
    {
      id: 'bg_bell_vine_right',
      kind: 'vine_decal',
      x: 11.55,
      y: 11.5,
      z: 8.5,
      w: 3.2,
      h: 4.8,
      face: 'Right',
      color: '#4CC752',
      animated: true,
    },
    {
      id: 'bg_bell_vine_left',
      kind: 'vine_decal',
      x: 5.45,
      y: 15.5,
      z: 8.5,
      w: 3.2,
      h: 3.2,
      face: 'Left',
      color: '#4CC752',
      animated: true,
    },
    {
      id: 'bg_bell_rune_front',
      kind: 'rune',
      x: 9,
      y: 20.5,
      z: 12.55,
      w: 1.2,
      h: 1.6,
      face: 'Front',
      color: '#FFBE24',
      emissive: true,
    },
    {
      id: 'bg_bell_rune_right',
      kind: 'rune',
      x: 12.55,
      y: 20.5,
      z: 9,
      w: 1.2,
      h: 1.6,
      face: 'Right',
      color: '#FFBE24',
      emissive: true,
    },
    {
      id: 'bg_bell_rune_back',
      kind: 'rune',
      x: 9,
      y: 20.5,
      z: 4.45,
      w: 1.2,
      h: 1.6,
      face: 'Back',
      color: '#FFBE24',
      emissive: true,
    },
    {
      id: 'bg_bell_rune_left',
      kind: 'rune',
      x: 4.45,
      y: 20.5,
      z: 9,
      w: 1.2,
      h: 1.6,
      face: 'Left',
      color: '#FFBE24',
      emissive: true,
    },
    {
      id: 'bg_bell_obelisk_glyph',
      kind: 'rune',
      x: 9,
      y: 6.2,
      z: 3.85,
      w: 1.0,
      h: 2.6,
      face: 'Back',
      color: '#42EBFF',
      emissive: true,
      animated: true,
    },
  ];

  return {
    id: 'bell_tower',
    name: 'Ancient Bell Sanctuary',
    biome: 'nature',
    trileSet: 'bell',
    skyId: 'bell_sky',
    musicTrack: 'bell',
    size: { x: 18, y: 26, z: 18 },
    spawn: { x: 9, y: 4, z: 13 },
    spawnViewpoint: 'Front',
    liquidType: 'None',
    liquidHeight: 0,
    nodePos: { x: 4, y: 4, z: 0 },
    mapNeighbors: ['nature_hub'],
    triles: g.build(),
    artObjects,
    doors,
    entities,
    bgPlanes,
  };
}

export const VILLAGEVILLE_3D: LevelDef = buildVillageIsland();
export const NATURE_HUB: LevelDef = buildNatureHub();
export const BELL_TOWER: LevelDef = buildBellTower();

export const WAVE1_FLAGSHIP_LEVELS: readonly LevelDef[] = [
  VILLAGEVILLE_3D,
  NATURE_HUB,
  BELL_TOWER,
];
