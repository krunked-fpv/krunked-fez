// ============================================================================
// krunked FEZ — Level Registry
// Central catalog of playable rooms (Wave 1 Flagship Vertical Slice).
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import type { LevelDef } from '../../contracts/index.ts';
import {
  BELL_TOWER,
  NATURE_HUB,
  VILLAGEVILLE_3D,
  WAVE1_FLAGSHIP_LEVELS,
} from './wave1Flagship.ts';

export const DEFAULT_START_ROOM_ID = 'villageville_3d';

export const ALL_LEVELS: readonly LevelDef[] = [...WAVE1_FLAGSHIP_LEVELS];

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

export { VILLAGEVILLE_3D, NATURE_HUB, BELL_TOWER, WAVE1_FLAGSHIP_LEVELS };
