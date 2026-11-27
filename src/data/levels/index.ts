// ============================================================================
// krunked FEZ — Level Registry
// Central catalog of all 24 interconnected rooms across 6 Biomes (4 per biome).
// Wave 1 flagship rooms appear first so default startup lands on villageville_3d.
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import type { LevelDef } from '../../contracts/index.ts';
import {
  BELL_TOWER,
  NATURE_HUB,
  VILLAGEVILLE_3D,
  WAVE1_FLAGSHIP_LEVELS,
} from './wave1Flagship.ts';
import {
  BIOME1_VILLAGE_EXTRA_LEVELS,
  BOILEROOM,
  GOMEZ_HOUSE_2D,
  SCHOOL,
} from './biome1Village.ts';
import {
  BIOME2_NATURE_EXTRA_LEVELS,
  LIGHTHOUSE,
  WATERFALL,
} from './biome2Nature.ts';
import {
  BIOME3_INDUSTRIAL_LEVELS,
  INDUSTRIAL_HUB,
  MINE_BOMB_PILLAR,
  PIVOT_ONE,
  SPINNING_PLATES,
} from './biome3Industrial.ts';
import {
  BIOME4_SEWER_LAVA_LEVELS,
  LAVA_FORK,
  SEWER_GEYSER,
  SEWER_HUB,
  SEWER_PILLARS,
} from './biome4SewerLava.ts';
import {
  BIOME5_GRAVEYARD_LEVELS,
  CRYPT,
  GRAVEYARD_GATE,
  MAUSOLEUM,
  OWL_TREE,
} from './biome5Graveyard.ts';
import {
  BIOME6_ZU_MEMORY_LEVELS,
  CLOCK_TOWER,
  MEMORY_CORE,
  OBSERVATORY,
  ZU_CITY_RUINS,
} from './biome6ZuMemory.ts';

export const DEFAULT_START_ROOM_ID = 'villageville_3d';

export const ALL_LEVELS: readonly LevelDef[] = [
  ...WAVE1_FLAGSHIP_LEVELS,
  ...BIOME1_VILLAGE_EXTRA_LEVELS,
  ...BIOME2_NATURE_EXTRA_LEVELS,
  ...BIOME3_INDUSTRIAL_LEVELS,
  ...BIOME4_SEWER_LAVA_LEVELS,
  ...BIOME5_GRAVEYARD_LEVELS,
  ...BIOME6_ZU_MEMORY_LEVELS,
];

export const LEVELS_BY_ID: Readonly<Record<string, LevelDef>> = Object.freeze(
  ALL_LEVELS.reduce<Record<string, LevelDef>>((acc, level) => {
    acc[level.id] = level;
    return acc;
  }, {}),
);

export function hasLevel(roomId: string): boolean {
  return Object.prototype.hasOwnProperty.call(LEVELS_BY_ID, roomId);
}

export function getLevel(roomId: string): LevelDef {
  return LEVELS_BY_ID[roomId] ?? VILLAGEVILLE_3D;
}

export {
  // Wave 1 Flagship
  VILLAGEVILLE_3D,
  NATURE_HUB,
  BELL_TOWER,
  WAVE1_FLAGSHIP_LEVELS,
  // Biome 1 Extra
  GOMEZ_HOUSE_2D,
  BOILEROOM,
  SCHOOL,
  BIOME1_VILLAGE_EXTRA_LEVELS,
  // Biome 2 Extra
  WATERFALL,
  LIGHTHOUSE,
  BIOME2_NATURE_EXTRA_LEVELS,
  // Biome 3
  INDUSTRIAL_HUB,
  PIVOT_ONE,
  SPINNING_PLATES,
  MINE_BOMB_PILLAR,
  BIOME3_INDUSTRIAL_LEVELS,
  // Biome 4
  SEWER_HUB,
  SEWER_GEYSER,
  SEWER_PILLARS,
  LAVA_FORK,
  BIOME4_SEWER_LAVA_LEVELS,
  // Biome 5
  GRAVEYARD_GATE,
  MAUSOLEUM,
  CRYPT,
  OWL_TREE,
  BIOME5_GRAVEYARD_LEVELS,
  // Biome 6
  ZU_CITY_RUINS,
  OBSERVATORY,
  CLOCK_TOWER,
  MEMORY_CORE,
  BIOME6_ZU_MEMORY_LEVELS,
};
