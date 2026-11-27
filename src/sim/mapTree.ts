// ============================================================================
// krunked FEZ — 3D World Map Graph & Room Connectivity Tree
// Pure graph queries for the 3D World Map UI and navigation validation.
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type BiomeId,
  type LevelDef,
  type SimState,
  type Vec3,
} from '../contracts/index.ts';
import { getRoomCompletionProgress } from './progression.ts';

export interface MapNodeInfo {
  roomId: string;
  name: string;
  biome: BiomeId;
  nodePos: Vec3;
  visited: boolean;
  completed: boolean;
  isCurrent: boolean;
  hasWarpGate: boolean;
  hasUncollectedTreasure: boolean;
  hasUnsolvedSecret: boolean;
  totalCollectibles: number;
  collectedCount: number;
  borderColor: string;
  neighbors: readonly string[];
}

export interface MapEdgeInfo {
  fromRoomId: string;
  toRoomId: string;
  fromPos: Vec3;
  toPos: Vec3;
  isWarpLink: boolean;
  discovered: boolean;
}

export interface MapGraphInfo {
  nodes: readonly MapNodeInfo[];
  edges: readonly MapEdgeInfo[];
  currentRoomId: string;
  totalVisited: number;
  totalCompleted: number;
  warpGateRooms: readonly string[];
}

const VISITED_BORDER_COLOR = '#FFFFFF';
const UNVISITED_BORDER_COLOR = '#6E7A94';

export function getMapGraphInfo(
  levels: readonly LevelDef[],
  state: SimState,
): MapGraphInfo {
  const levelById = new Map<string, LevelDef>();
  for (const level of levels) {
    levelById.set(level.id, level);
  }

  const nodes: MapNodeInfo[] = [];
  const warpGateRooms: string[] = [];
  let totalVisited = 0;
  let totalCompleted = 0;

  for (const level of levels) {
    const visited =
      state.inventory.visitedRooms.includes(level.id) ||
      state.roomId === level.id;
    const progress = getRoomCompletionProgress(level, state);
    const completed =
      progress.completed || state.inventory.completedRooms.includes(level.id);

    if (visited) totalVisited += 1;
    if (completed) totalCompleted += 1;
    if (level.hasWarpGate) warpGateRooms.push(level.id);

    let hasUncollectedTreasure = false;
    let hasUnsolvedSecret = false;

    for (const ent of level.entities) {
      if (
        ent.type === 'CubeShard' ||
        ent.type === 'GoldenCube' ||
        ent.type === 'SkeletonKey' ||
        ent.type === 'Artifact'
      ) {
        if (!state.inventory.collectedIds.includes(ent.id)) {
          hasUncollectedTreasure = true;
        }
      } else if (ent.type === 'TreasureChest' || ent.type === 'WeightSwitch') {
        if (ent.rewardId && !state.inventory.collectedIds.includes(ent.rewardId)) {
          hasUncollectedTreasure = true;
        }
      } else if (
        ent.type === 'AntiCube' ||
        ent.type === 'HeartCube' ||
        ent.type === 'Bell' ||
        ent.type === 'TetrominoObelisk' ||
        ent.type === 'CodeMachine'
      ) {
        const checkId = ent.rewardId ?? ent.id;
        if (!state.inventory.collectedIds.includes(checkId)) {
          hasUnsolvedSecret = true;
        }
      }
    }

    const borderColor = completed
      ? FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR
      : visited
        ? VISITED_BORDER_COLOR
        : UNVISITED_BORDER_COLOR;

    const validNeighbors = level.mapNeighbors.filter((n) => levelById.has(n));

    nodes.push({
      roomId: level.id,
      name: level.name,
      biome: level.biome,
      nodePos: { x: level.nodePos.x, y: level.nodePos.y, z: level.nodePos.z },
      visited,
      completed,
      isCurrent: state.roomId === level.id,
      hasWarpGate: Boolean(level.hasWarpGate),
      hasUncollectedTreasure,
      hasUnsolvedSecret,
      totalCollectibles: progress.total,
      collectedCount: progress.collected,
      borderColor,
      neighbors: validNeighbors,
    });
  }

  // Build deduplicated undirected edges from doors + mapNeighbors
  const seenEdges = new Set<string>();
  const edges: MapEdgeInfo[] = [];

  for (const level of levels) {
    const neighborTargets = new Map<string, boolean>();
    for (const n of level.mapNeighbors) {
      if (levelById.has(n)) {
        neighborTargets.set(n, false);
      }
    }
    for (const door of level.doors) {
      if (levelById.has(door.targetRoom)) {
        const prev = neighborTargets.get(door.targetRoom) ?? false;
        neighborTargets.set(door.targetRoom, prev || Boolean(door.isWarpGate));
      }
    }

    for (const [targetId, isWarpLink] of neighborTargets.entries()) {
      const a = level.id < targetId ? level.id : targetId;
      const b = level.id < targetId ? targetId : level.id;
      const key = `${a}::${b}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);

      const fromLevel = levelById.get(a)!;
      const toLevel = levelById.get(b)!;
      const discovered =
        state.inventory.visitedRooms.includes(a) ||
        state.inventory.visitedRooms.includes(b) ||
        state.roomId === a ||
        state.roomId === b;

      edges.push({
        fromRoomId: a,
        toRoomId: b,
        fromPos: { ...fromLevel.nodePos },
        toPos: { ...toLevel.nodePos },
        isWarpLink,
        discovered,
      });
    }
  }

  return {
    nodes,
    edges,
    currentRoomId: state.roomId,
    totalVisited,
    totalCompleted,
    warpGateRooms,
  };
}

/**
 * Finds the shortest room-to-room path using BFS across map neighbors & doors.
 */
export function findShortestRoomPath(
  levels: readonly LevelDef[],
  fromRoomId: string,
  toRoomId: string,
): string[] | null {
  if (fromRoomId === toRoomId) {
    return [fromRoomId];
  }

  const adj = new Map<string, Set<string>>();
  for (const level of levels) {
    if (!adj.has(level.id)) adj.set(level.id, new Set());
    for (const n of level.mapNeighbors) {
      adj.get(level.id)!.add(n);
      if (!adj.has(n)) adj.set(n, new Set());
      adj.get(n)!.add(level.id);
    }
    for (const d of level.doors) {
      adj.get(level.id)!.add(d.targetRoom);
      if (!adj.has(d.targetRoom)) adj.set(d.targetRoom, new Set());
      adj.get(d.targetRoom)!.add(level.id);
    }
  }

  if (!adj.has(fromRoomId) || !adj.has(toRoomId)) {
    return null;
  }

  const queue: string[] = [fromRoomId];
  const parent = new Map<string, string | null>([[fromRoomId, null]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (parent.has(next)) continue;
      parent.set(next, cur);
      if (next === toRoomId) {
        const path: string[] = [];
        let node: string | null = toRoomId;
        while (node !== null) {
          path.push(node);
          node = parent.get(node) ?? null;
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }

  return null;
}
