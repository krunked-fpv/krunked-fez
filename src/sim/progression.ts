// ============================================================================
// krunked FEZ — Progression & Collectible Accounting
// Pure deterministic collectible pickup, cube assembly, and room completion.
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type ArtifactId,
  type InventoryState,
  type LevelDef,
  type SimState,
  type Vec3,
} from '../contracts/index.ts';

export type CollectibleKind =
  | 'CubeShard'
  | 'GoldenCube'
  | 'AntiCube'
  | 'SkeletonKey'
  | 'Artifact'
  | 'HeartCube';

export interface CollectItemResult {
  collected: boolean;
  assembledCube: boolean;
  kind: CollectibleKind;
}

export function getTotalCubes(inventory: InventoryState): number {
  return inventory.goldenCubes + inventory.antiCubes;
}

export function markHudCollect(state: SimState, label: string): void {
  state.hud.visibilityTimer = FEZ_CONSTANTS.HUD_TIMINGS.visibleSec;
  state.hud.alpha = 1;
  state.hud.lastCollectLabel = label;
}

export function recordRoomVisited(state: SimState, roomId: string): void {
  if (!state.inventory.visitedRooms.includes(roomId)) {
    state.inventory.visitedRooms.push(roomId);
  }
}

function checkEndingThresholds(state: SimState): void {
  const total = getTotalCubes(state.inventory);
  if (total >= 32 && !state.inventory.ending32Seen) {
    state.inventory.ngPlusUnlocked = true;
    state.events.push({ type: 'ending_trigger', kind: '32' });
  }
  if (total >= 64 && !state.inventory.ending64Seen) {
    state.inventory.ngPlusUnlocked = true;
    state.events.push({ type: 'ending_trigger', kind: '64' });
  }
}

export function collectItem(
  state: SimState,
  itemId: string,
  kind: CollectibleKind,
  pos: Vec3,
  extra?: { artifactId?: ArtifactId; puzzleId?: string },
): CollectItemResult {
  if (state.inventory.collectedIds.includes(itemId)) {
    return { collected: false, assembledCube: false, kind };
  }

  state.inventory.collectedIds.push(itemId);
  const posCopy: Vec3 = { x: pos.x, y: pos.y, z: pos.z };

  switch (kind) {
    case 'CubeShard': {
      state.inventory.cubeBits += 1;
      let assembledCube = false;
      if (state.inventory.cubeBits >= FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube) {
        state.inventory.cubeBits -= FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube;
        state.inventory.goldenCubes += 1;
        assembledCube = true;
      }

      state.events.push({
        type: 'collect_bit',
        pos: posCopy,
        bits: state.inventory.cubeBits,
        assembledCube,
      });

      if (assembledCube) {
        state.events.push({
          type: 'collect_cube',
          pos: posCopy,
          total: state.inventory.goldenCubes,
        });
        markHudCollect(state, `GOLDEN CUBE ASSEMBLED (${state.inventory.goldenCubes})`);
        checkEndingThresholds(state);
      } else {
        markHudCollect(
          state,
          `CUBE SHARD ${state.inventory.cubeBits}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube}`,
        );
      }
      return { collected: true, assembledCube, kind };
    }

    case 'GoldenCube': {
      state.inventory.goldenCubes += 1;
      state.events.push({
        type: 'collect_cube',
        pos: posCopy,
        total: state.inventory.goldenCubes,
      });
      markHudCollect(state, `GOLDEN CUBE (${state.inventory.goldenCubes})`);
      checkEndingThresholds(state);
      return { collected: true, assembledCube: false, kind };
    }

    case 'AntiCube': {
      state.inventory.antiCubes += 1;
      state.events.push({
        type: 'collect_anticube',
        pos: posCopy,
        total: state.inventory.antiCubes,
        puzzleId: extra?.puzzleId,
      });
      markHudCollect(state, `ANTI-CUBE (${state.inventory.antiCubes})`);
      checkEndingThresholds(state);
      return { collected: true, assembledCube: false, kind };
    }

    case 'SkeletonKey': {
      state.inventory.keys += 1;
      state.events.push({
        type: 'collect_key',
        pos: posCopy,
        total: state.inventory.keys,
      });
      markHudCollect(state, `SKELETON KEY (${state.inventory.keys})`);
      return { collected: true, assembledCube: false, kind };
    }

    case 'Artifact': {
      const artifactId = extra?.artifactId ?? 'tome';
      if (!state.inventory.artifacts.includes(artifactId)) {
        state.inventory.artifacts.push(artifactId);
      }
      state.events.push({
        type: 'collect_artifact',
        pos: posCopy,
        artifactId,
      });
      markHudCollect(state, `ARTIFACT: ${artifactId.toUpperCase()}`);
      return { collected: true, assembledCube: false, kind };
    }

    case 'HeartCube': {
      state.inventory.heartCubes += 1;
      state.events.push({
        type: 'collect_heart',
        pos: posCopy,
        total: state.inventory.heartCubes,
      });
      markHudCollect(state, `HEART CUBE (${state.inventory.heartCubes})`);
      return { collected: true, assembledCube: false, kind };
    }
  }
}

export function recordOwlFound(state: SimState, owlId: string, pos: Vec3): boolean {
  if (state.inventory.owls.includes(owlId)) {
    return false;
  }
  state.inventory.owls.push(owlId);
  state.events.push({
    type: 'find_owl',
    pos: { x: pos.x, y: pos.y, z: pos.z },
    owlId,
    total: state.inventory.owls.length,
  });
  markHudCollect(state, `OWL FOUND (${state.inventory.owls.length})`);
  return true;
}

const DIRECT_COLLECTIBLE_TYPES = new Set<string>([
  'CubeShard',
  'GoldenCube',
  'AntiCube',
  'HeartCube',
  'SkeletonKey',
  'Artifact',
]);

const REWARD_PRODUCER_TYPES = new Set<string>([
  'TreasureChest',
  'Bell',
  'TetrominoObelisk',
  'WeightSwitch',
  'CodeMachine',
  'TuningFork',
  'HeartAltar',
]);

export function getRoomCompletionProgress(
  level: LevelDef,
  state: SimState,
): { total: number; collected: number; completed: boolean } {
  const requiredIds = new Set<string>();

  for (const ent of level.entities) {
    if (DIRECT_COLLECTIBLE_TYPES.has(ent.type)) {
      requiredIds.add(ent.id);
    } else if (REWARD_PRODUCER_TYPES.has(ent.type) && ent.rewardId) {
      requiredIds.add(ent.rewardId);
    } else if (ent.type === 'Owl' && ent.owlId) {
      requiredIds.add(`owl:${ent.owlId}`);
    }
  }

  let collected = 0;
  for (const reqId of requiredIds) {
    if (reqId.startsWith('owl:')) {
      const owlId = reqId.slice(4);
      if (state.inventory.owls.includes(owlId)) {
        collected += 1;
      }
    } else if (state.inventory.collectedIds.includes(reqId)) {
      collected += 1;
    }
  }

  const total = requiredIds.size;
  const completed = total > 0 && collected >= total;
  return { total, collected, completed };
}

export function syncRoomCompletion(state: SimState, level: LevelDef): boolean {
  const { completed } = getRoomCompletionProgress(level, state);
  if (completed && !state.inventory.completedRooms.includes(level.id)) {
    state.inventory.completedRooms.push(level.id);
  }
  return completed;
}
