// ============================================================================
// krunked FEZ — Progression & Collectible Accounting
// Pure deterministic collectible pickup, cube assembly, room completion,
// and full-campaign collectible tally verification.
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

export interface WorldCollectibleTally {
  rooms: number;
  directGoldenCubes: number;
  rewardGoldenCubes: number;
  cubeShards: number;
  assembledGoldenCubes: number;
  totalGoldenCubes: number;
  directAntiCubes: number;
  rewardAntiCubes: number;
  gameWideCodeAntiCubes: number;
  totalAntiCubes: number;
  artifacts: ArtifactId[];
  heartCubes: number;
  owls: string[];
  warpGates: string[];
  skeletonKeys: number;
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
  'ValveWheel',
  'PivotPillar',
  'DestructibleWall',
  'Tombstone',
  'Lantern',
  'Telescope',
  'ClockHand',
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

/**
 * Deterministic collectible economy auditor across the entire MapTree.
 * Counts direct pickups, deduplicated puzzle/chest rewards, 8-bit shard assemblies,
 * and the 2 global code Anti-Cubes (AchievementCode + MapCode).
 */
export function tallyWorldCollectibles(levels: readonly LevelDef[]): WorldCollectibleTally {
  const directGoldenIds = new Set<string>();
  const rewardGoldenIds = new Set<string>();
  const cubeShardIds = new Set<string>();
  const directAntiIds = new Set<string>();
  const rewardAntiIds = new Set<string>();
  const artifactSet = new Set<ArtifactId>();
  const heartCubeIds = new Set<string>();
  const owlSet = new Set<string>();
  const warpGates: string[] = [];
  const keyIds = new Set<string>();

  for (const level of levels) {
    if (level.hasWarpGate) {
      warpGates.push(level.id);
    }

    for (const ent of level.entities) {
      if (ent.type === 'GoldenCube') {
        directGoldenIds.add(ent.id);
      } else if (ent.type === 'CubeShard') {
        cubeShardIds.add(ent.id);
      } else if (ent.type === 'AntiCube') {
        directAntiIds.add(ent.id);
      } else if (ent.type === 'HeartCube') {
        heartCubeIds.add(ent.id);
      } else if (ent.type === 'SkeletonKey') {
        keyIds.add(ent.id);
      } else if (ent.type === 'Artifact' && ent.artifactId) {
        artifactSet.add(ent.artifactId);
      } else if (ent.type === 'Owl' && ent.owlId) {
        owlSet.add(ent.owlId);
      } else if (REWARD_PRODUCER_TYPES.has(ent.type) && ent.rewardId && ent.rewardKind) {
        switch (ent.rewardKind) {
          case 'GoldenCube':
            rewardGoldenIds.add(ent.rewardId);
            break;
          case 'AntiCube':
            rewardAntiIds.add(ent.rewardId);
            break;
          case 'CubeShard':
            cubeShardIds.add(ent.rewardId);
            break;
          case 'HeartCube':
            heartCubeIds.add(ent.rewardId);
            break;
          case 'SkeletonKey':
            keyIds.add(ent.rewardId);
            break;
          case 'Artifact':
            if (ent.artifactId) artifactSet.add(ent.artifactId);
            break;
        }
      }
    }
  }

  const bitsPerCube = FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube;
  const cubeShards = cubeShardIds.size;
  const assembledGoldenCubes = Math.floor(cubeShards / bitsPerCube);
  const gameWideCodeAntiCubes = 2; // AchievementCode + MapCode

  return {
    rooms: levels.length,
    directGoldenCubes: directGoldenIds.size,
    rewardGoldenCubes: rewardGoldenIds.size,
    cubeShards,
    assembledGoldenCubes,
    totalGoldenCubes: directGoldenIds.size + rewardGoldenIds.size + assembledGoldenCubes,
    directAntiCubes: directAntiIds.size,
    rewardAntiCubes: rewardAntiIds.size,
    gameWideCodeAntiCubes,
    totalAntiCubes: directAntiIds.size + rewardAntiIds.size + gameWideCodeAntiCubes,
    artifacts: Array.from(artifactSet),
    heartCubes: heartCubeIds.size,
    owls: Array.from(owlSet),
    warpGates,
    skeletonKeys: keyIds.size,
  };
}
