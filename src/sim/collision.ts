// ============================================================================
// krunked FEZ — 2.5D Orthographic Collision & Depth Projection
// Trile (x,y,z) bounds: [x-0.5, x+0.5] x [y, y+1] x [z-0.5, z+0.5]
// Player/Entity pos: bottom-center (x, feetY, z).
// ============================================================================

import {
  FEZ_CONSTANTS,
  type CollisionType,
  type OrthoViewpoint,
  type PlayerState,
  type ResolvedTrile,
  type RuntimeEntity,
  type TrileSpatialMap,
  type Vec3,
} from '../contracts/index.ts';
import {
  fromOrthoCoords,
  getDepth,
  getLateral,
  lateralToCell,
  worldYToCell,
} from './math3d.ts';

const DEPTH_MATCH_EPS = 0.55;
const BG_OCCLUSION_EPS = 0.45;
const FOOT_INSET = 0.02;
const BODY_Y_INSET = 0.05;

export function getPlayerSize(player: Readonly<PlayerState>): Readonly<Vec3> {
  if (player.carryingEntityId !== null) {
    return player.carryingHeavy
      ? FEZ_CONSTANTS.PLAYER_CARRY_HEAVY_SIZE
      : FEZ_CONSTANTS.PLAYER_CARRY_LIGHT_SIZE;
  }
  return FEZ_CONSTANTS.PLAYER_BASE_SIZE;
}

export function isSolidAllSides(col: CollisionType): boolean {
  return col === 'AllSides';
}

export function isSolidTop(col: CollisionType): boolean {
  return col === 'AllSides' || col === 'TopOnly' || col === 'TopNoStraightLedge';
}

export function isSolidVisual(col: CollisionType): boolean {
  return col !== 'None' && col !== 'Immaterial';
}

export function allowsStraightLedge(col: CollisionType): boolean {
  return col === 'AllSides' || col === 'TopOnly';
}

export function allowsCornerLedge(col: CollisionType): boolean {
  return col === 'AllSides' || col === 'TopOnly' || col === 'TopNoStraightLedge';
}

export function isUnobstructedSupport(
  spatial: TrileSpatialMap,
  trile: ResolvedTrile,
  playerHeight: number,
): boolean {
  const { x, y, z } = trile.instance;
  const above1 = spatial.get(x, y + 1, z);
  if (above1 && isSolidAllSides(above1.def.collision)) {
    return false;
  }
  if (playerHeight > 1.05) {
    const above2 = spatial.get(x, y + 2, z);
    if (above2 && isSolidAllSides(above2.def.collision)) {
      return false;
    }
  }
  return true;
}

export function hasWallAtDepth(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  lat: number,
  y: number,
  halfWidth: number,
  height: number,
  targetDepth: number,
): boolean {
  const minCell = Math.floor(lat - halfWidth + FOOT_INSET + 0.5);
  const maxCell = Math.floor(lat + halfWidth - FOOT_INSET + 0.5);
  const minY = worldYToCell(y + BODY_Y_INSET);
  const maxY = worldYToCell(y + height - BODY_Y_INSET);

  for (let c = minCell; c <= maxCell; c++) {
    for (let ty = minY; ty <= maxY; ty++) {
      const col = spatial.getColumn(vp, c, ty);
      for (let i = 0; i < col.length; i++) {
        const t = col[i]!;
        if (isSolidAllSides(t.def.collision) && Math.abs(t.depth - targetDepth) <= DEPTH_MATCH_EPS) {
          return true;
        }
      }
    }
  }
  return false;
}

export interface ColumnSupportLookup {
  sameDepth: ResolvedTrile | null;
  frontmost: ResolvedTrile | null;
}

export function findSupportInColumn(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  latCell: number,
  floorY: number,
  currentDepth: number,
  ignoreTopOnly: boolean,
  playerHeight: number,
): ColumnSupportLookup {
  const col = spatial.getColumn(vp, latCell, floorY);
  let sameDepth: ResolvedTrile | null = null;
  let bestSameDist = Infinity;
  let frontmost: ResolvedTrile | null = null;

  for (let i = 0; i < col.length; i++) {
    const t = col[i]!;
    if (!isSolidTop(t.def.collision)) continue;
    if (ignoreTopOnly && t.def.collision !== 'AllSides') continue;
    if (!isUnobstructedSupport(spatial, t, playerHeight)) continue;

    if (frontmost === null || t.depth > frontmost.depth) {
      frontmost = t;
    }
    const d = Math.abs(t.depth - currentDepth);
    if (d <= DEPTH_MATCH_EPS && d < bestSameDist) {
      bestSameDist = d;
      sameDepth = t;
    }
  }

  return { sameDepth, frontmost };
}

export interface SupportHit {
  trile: ResolvedTrile;
  floorTop: number;
  snappedDepth: boolean;
  supportLatCell: number;
}

export function resolveSupportAtRow(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  lat: number,
  floorY: number,
  currentDepth: number,
  halfWidth: number,
  height: number,
  ignoreTopOnly: boolean,
): SupportHit | null {
  const floorTop = floorY + 1;
  const centerCell = lateralToCell(lat);
  const leftCell = Math.floor(lat - halfWidth + FOOT_INSET + 0.5);
  const rightCell = Math.floor(lat + halfWidth - FOOT_INSET + 0.5);

  // Tier 1: Center cell at current player depth
  const centerLookup = findSupportInColumn(
    spatial,
    vp,
    centerCell,
    floorY,
    currentDepth,
    ignoreTopOnly,
    height,
  );
  if (centerLookup.sameDepth) {
    return {
      trile: centerLookup.sameDepth,
      floorTop,
      snappedDepth: false,
      supportLatCell: centerCell,
    };
  }

  // Tier 2: Center cell perspective-bridge snap to frontmost unobstructed support
  if (
    centerLookup.frontmost &&
    !hasWallAtDepth(spatial, vp, lat, floorTop, halfWidth, height, centerLookup.frontmost.depth)
  ) {
    return {
      trile: centerLookup.frontmost,
      floorTop,
      snappedDepth: Math.abs(centerLookup.frontmost.depth - currentDepth) > DEPTH_MATCH_EPS,
      supportLatCell: centerCell,
    };
  }

  // Tier 3: Edge feet at current depth (preserves cliff overhang & Teeter)
  const edgeCells: number[] = [];
  if (leftCell !== centerCell) edgeCells.push(leftCell);
  if (rightCell !== centerCell && rightCell !== leftCell) edgeCells.push(rightCell);

  const edgeLookups: Array<{ cell: number; lookup: ColumnSupportLookup }> = [];
  for (let i = 0; i < edgeCells.length; i++) {
    const cell = edgeCells[i]!;
    const lookup = findSupportInColumn(
      spatial,
      vp,
      cell,
      floorY,
      currentDepth,
      ignoreTopOnly,
      height,
    );
    edgeLookups.push({ cell, lookup });
    if (lookup.sameDepth) {
      return {
        trile: lookup.sameDepth,
        floorTop,
        snappedDepth: false,
        supportLatCell: cell,
      };
    }
  }

  // Tier 4: Edge feet perspective-bridge snap (catching platform edge on landing)
  for (let i = 0; i < edgeLookups.length; i++) {
    const entry = edgeLookups[i]!;
    const fm = entry.lookup.frontmost;
    if (fm && !hasWallAtDepth(spatial, vp, lat, floorTop, halfWidth, height, fm.depth)) {
      return {
        trile: fm,
        floorTop,
        snappedDepth: Math.abs(fm.depth - currentDepth) > DEPTH_MATCH_EPS,
        supportLatCell: entry.cell,
      };
    }
  }

  return null;
}

export interface LateralResolution {
  lat: number;
  hitLeft: boolean;
  hitRight: boolean;
}

export function resolveLateralWalls(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  oldLat: number,
  newLat: number,
  y: number,
  depth: number,
  halfWidth: number,
  height: number,
): LateralResolution {
  const hug = FEZ_CONSTANTS.HUGGING_DISTANCE;
  const minY = worldYToCell(y + BODY_Y_INSET);
  const maxY = worldYToCell(y + height - BODY_Y_INSET);

  let resolvedLat = newLat;
  let hitLeft = false;
  let hitRight = false;

  const delta = newLat - oldLat;

  if (delta > 0) {
    const startCell = Math.floor(oldLat + halfWidth + 0.5);
    const endCell = Math.floor(newLat + halfWidth + hug + 0.5);
    for (let c = startCell; c <= endCell; c++) {
      let blocked = false;
      for (let ty = minY; ty <= maxY; ty++) {
        const col = spatial.getColumn(vp, c, ty);
        for (let i = 0; i < col.length; i++) {
          const t = col[i]!;
          if (isSolidAllSides(t.def.collision) && Math.abs(t.depth - depth) <= DEPTH_MATCH_EPS) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (blocked) {
        const wallLeft = c - 0.5;
        if (oldLat + halfWidth <= wallLeft + 0.05 && resolvedLat + halfWidth > wallLeft - hug) {
          resolvedLat = Math.min(resolvedLat, wallLeft - halfWidth - hug);
          hitRight = true;
          break;
        }
      }
    }
  } else if (delta < 0) {
    const startCell = Math.floor(oldLat - halfWidth + 0.5);
    const endCell = Math.floor(newLat - halfWidth - hug + 0.5);
    for (let c = startCell; c >= endCell; c--) {
      let blocked = false;
      for (let ty = minY; ty <= maxY; ty++) {
        const col = spatial.getColumn(vp, c, ty);
        for (let i = 0; i < col.length; i++) {
          const t = col[i]!;
          if (isSolidAllSides(t.def.collision) && Math.abs(t.depth - depth) <= DEPTH_MATCH_EPS) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (blocked) {
        const wallRight = c + 0.5;
        if (oldLat - halfWidth >= wallRight - 0.05 && resolvedLat - halfWidth < wallRight + hug) {
          resolvedLat = Math.max(resolvedLat, wallRight + halfWidth + hug);
          hitLeft = true;
          break;
        }
      }
    }
  } else {
    // Stationary overlap guard (e.g. expanded carry hitbox next to a wall)
    const leftCell = Math.floor(resolvedLat - halfWidth + 0.5);
    const rightCell = Math.floor(resolvedLat + halfWidth + 0.5);
    for (let c = leftCell; c <= rightCell; c++) {
      let blocked = false;
      for (let ty = minY; ty <= maxY; ty++) {
        const col = spatial.getColumn(vp, c, ty);
        for (let i = 0; i < col.length; i++) {
          const t = col[i]!;
          if (isSolidAllSides(t.def.collision) && Math.abs(t.depth - depth) <= DEPTH_MATCH_EPS) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (blocked) {
        const cellCenter = c;
        if (resolvedLat < cellCenter) {
          resolvedLat = Math.min(resolvedLat, c - 0.5 - halfWidth - hug);
          hitRight = true;
        } else {
          resolvedLat = Math.max(resolvedLat, c + 0.5 + halfWidth + hug);
          hitLeft = true;
        }
      }
    }
  }

  return { lat: resolvedLat, hitLeft, hitRight };
}

export interface VerticalResolution {
  y: number;
  depth: number;
  grounded: boolean;
  hitCeiling: boolean;
  support: SupportHit | null;
}

export function resolveVerticalMovement(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  lat: number,
  oldY: number,
  newY: number,
  depth: number,
  halfWidth: number,
  height: number,
  ignoreTopOnly: boolean,
): VerticalResolution {
  const hug = FEZ_CONSTANTS.HUGGING_DISTANCE;

  // Ascending: ceiling collision against AllSides at current depth
  if (newY > oldY) {
    const oldHead = oldY + height;
    const newHead = newY + height;
    const minCell = Math.floor(lat - halfWidth + FOOT_INSET + 0.5);
    const maxCell = Math.floor(lat + halfWidth - FOOT_INSET + 0.5);
    const startY = worldYToCell(oldHead);
    const endY = worldYToCell(newHead + hug);

    let clampedY = newY;
    let hitCeiling = false;

    for (let ty = startY; ty <= endY; ty++) {
      let blocked = false;
      for (let c = minCell; c <= maxCell; c++) {
        const col = spatial.getColumn(vp, c, ty);
        for (let i = 0; i < col.length; i++) {
          const t = col[i]!;
          if (isSolidAllSides(t.def.collision) && Math.abs(t.depth - depth) <= DEPTH_MATCH_EPS) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (blocked && oldHead <= ty + 0.06 && clampedY + height > ty - hug) {
        clampedY = Math.min(clampedY, ty - height - hug);
        hitCeiling = true;
        break;
      }
    }

    return {
      y: clampedY,
      depth,
      grounded: false,
      hitCeiling,
      support: null,
    };
  }

  // Descending or flat: sweep floor rows top-down
  const startRow = worldYToCell(oldY - 1e-4);
  const endRow = worldYToCell(newY - 0.005);

  for (let floorY = startRow; floorY >= endRow; floorY--) {
    const floorTop = floorY + 1;
    if (oldY < floorTop - 0.08) continue;
    if (newY > floorTop + 0.005) continue;

    const hit = resolveSupportAtRow(
      spatial,
      vp,
      lat,
      floorY,
      depth,
      halfWidth,
      height,
      ignoreTopOnly,
    );
    if (hit) {
      return {
        y: hit.floorTop,
        depth: hit.trile.depth,
        grounded: true,
        hitCeiling: false,
        support: hit,
      };
    }
  }

  return {
    y: newY,
    depth,
    grounded: false,
    hitCeiling: false,
    support: null,
  };
}

export function detectTeeterDirection(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  lat: number,
  floorY: number,
  depth: number,
  supportLatCell: number,
  height: number,
): -1 | 0 | 1 {
  const offset = lat - supportLatCell;
  if (offset >= FEZ_CONSTANTS.TEETER_THRESHOLD) {
    const rightSupport = findSupportInColumn(
      spatial,
      vp,
      supportLatCell + 1,
      floorY,
      depth,
      false,
      height,
    );
    if (!rightSupport.sameDepth && !rightSupport.frontmost) {
      return 1;
    }
  } else if (offset <= -FEZ_CONSTANTS.TEETER_THRESHOLD) {
    const leftSupport = findSupportInColumn(
      spatial,
      vp,
      supportLatCell - 1,
      floorY,
      depth,
      false,
      height,
    );
    if (!leftSupport.sameDepth && !leftSupport.frontmost) {
      return -1;
    }
  }
  return 0;
}

export function computeInBackground(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  pos: Readonly<Vec3>,
  height: number,
): boolean {
  const latCell = lateralToCell(getLateral(pos, vp));
  const pDepth = getDepth(pos, vp);
  const yLow = worldYToCell(pos.y + 0.12);
  const yHigh = worldYToCell(pos.y + Math.max(0.2, height - 0.12));

  for (let ty = yLow; ty <= yHigh; ty++) {
    const col = spatial.getColumn(vp, latCell, ty);
    for (let i = 0; i < col.length; i++) {
      const t = col[i]!;
      if (isSolidVisual(t.def.collision) && t.depth > pDepth + BG_OCCLUSION_EPS) {
        return true;
      }
    }
  }
  return false;
}

export interface ClimbableHit {
  kind: 'ladder' | 'vine';
  latCell: number;
  yCell: number;
  depth: number;
  worldPos: Vec3;
}

export function findClimbableAt(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  pos: Readonly<Vec3>,
  height: number,
  entities: readonly RuntimeEntity[],
  searchDown: boolean,
  kindFilter?: 'ladder' | 'vine',
): ClimbableHit | null {
  const lat = getLateral(pos, vp);
  const pDepth = getDepth(pos, vp);
  const centerCell = lateralToCell(lat);

  const rows: number[] = [
    worldYToCell(pos.y + 0.3),
    worldYToCell(pos.y + height * 0.75),
  ];
  if (searchDown) {
    rows.push(worldYToCell(pos.y - 0.25));
  }

  let bestSame: ClimbableHit | null = null;
  let bestSameDist = Infinity;
  let bestFront: ClimbableHit | null = null;

  for (let r = 0; r < rows.length; r++) {
    const ty = rows[r]!;
    const col = spatial.getColumn(vp, centerCell, ty);
    for (let i = 0; i < col.length; i++) {
      const t = col[i]!;
      const actor = t.def.actorType;
      const kind: 'ladder' | 'vine' | null =
        actor === 'Ladder' ? 'ladder' : actor === 'Vine' ? 'vine' : null;
      if (!kind) continue;
      if (kindFilter && kind !== kindFilter) continue;
      if (t.def.climbFaces && t.def.climbFaces.length > 0 && !t.def.climbFaces.includes(vp)) {
        continue;
      }

      const hit: ClimbableHit = {
        kind,
        latCell: centerCell,
        yCell: ty,
        depth: t.depth,
        worldPos: { x: t.instance.x, y: t.instance.y, z: t.instance.z },
      };

      const d = Math.abs(t.depth - pDepth);
      if (d <= DEPTH_MATCH_EPS && d < bestSameDist) {
        bestSameDist = d;
        bestSame = hit;
      }
      if (bestFront === null || hit.depth > bestFront.depth) {
        bestFront = hit;
      }
    }
  }

  if (bestSame) return bestSame;
  if (bestFront) return bestFront;

  // Fallback check against RuntimeEntity ladders/vines
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i]!;
    if (!e.active) continue;
    const kind: 'ladder' | 'vine' | null =
      e.type === 'Ladder' ? 'ladder' : e.type === 'Vine' ? 'vine' : null;
    if (!kind) continue;
    if (kindFilter && kind !== kindFilter) continue;

    const eLat = getLateral(e.pos, vp);
    const eDepth = getDepth(e.pos, vp);
    if (
      Math.abs(eLat - lat) <= 0.6 &&
      pos.y >= e.pos.y - 0.35 &&
      pos.y <= e.pos.y + 1.25
    ) {
      return {
        kind,
        latCell: lateralToCell(eLat),
        yCell: worldYToCell(e.pos.y),
        depth: eDepth,
        worldPos: { ...e.pos },
      };
    }
  }

  return null;
}

export interface LedgeHit {
  kind: 'corner' | 'straight';
  trile: ResolvedTrile;
  ledgeTop: number;
  hangPos: Vec3;
  pullTargetPos: Vec3;
}

export function findCornerLedge(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  player: Readonly<PlayerState>,
  moveX: number,
  halfWidth: number,
  height: number,
): LedgeHit | null {
  const th = FEZ_CONSTANTS.CORNER_LEDGE_THRESHOLDS;
  if (player.vel.y > th.vel) return null;
  if (Math.abs(moveX) < th.move) return null;

  const dir: 1 | -1 = moveX > 0 ? 1 : -1;
  const lat = getLateral(player.pos, vp);
  const pDepth = getDepth(player.pos, vp);
  // Retail FEZ measures dist (0.35) from player body center (~feetY + 0.55 * height) to ledge top
  const grabRefY = player.pos.y + height * 0.55;

  const adjCell = lateralToCell(lat + dir * (halfWidth + 0.32));
  const candidateRows = [worldYToCell(grabRefY - 0.5), worldYToCell(grabRefY)];

  for (let r = 0; r < candidateRows.length; r++) {
    const ledgeY = candidateRows[r]!;
    const ledgeTop = ledgeY + 1;
    if (Math.abs(ledgeTop - grabRefY) > th.dist) continue;

    // Require minimum jump height or clear downward descent
    const jumpedHighEnough = ledgeTop - player.jumpStartY >= th.minJumpDist;
    const isFallingDown = player.vel.y < -0.015;
    if (!jumpedHighEnough && !isFallingDown) continue;

    const col = spatial.getColumn(vp, adjCell, ledgeY);
    let picked: ResolvedTrile | null = null;
    for (let i = 0; i < col.length; i++) {
      const t = col[i]!;
      if (!allowsCornerLedge(t.def.collision)) continue;
      if (!isUnobstructedSupport(spatial, t, height)) continue;
      if (Math.abs(t.depth - pDepth) <= DEPTH_MATCH_EPS) {
        picked = t;
        break;
      }
      if (picked === null || t.depth > picked.depth) {
        picked = t;
      }
    }
    if (!picked) continue;

    // Ensure the side cell next to the corner at the player's side is open
    const sideCell = adjCell - dir;
    const sideCol = spatial.getColumn(vp, sideCell, ledgeY);
    let sideBlocked = false;
    for (let i = 0; i < sideCol.length; i++) {
      const s = sideCol[i]!;
      if (isSolidAllSides(s.def.collision) && Math.abs(s.depth - picked.depth) <= DEPTH_MATCH_EPS) {
        sideBlocked = true;
        break;
      }
    }
    if (sideBlocked) continue;

    const hangLat = adjCell - dir * (0.5 + halfWidth * 0.65);
    const hangY = ledgeTop - height * 0.85;
    const pullLat = adjCell;

    return {
      kind: 'corner',
      trile: picked,
      ledgeTop,
      hangPos: fromOrthoCoords(hangLat, hangY, picked.depth, vp),
      pullTargetPos: fromOrthoCoords(pullLat, ledgeTop, picked.depth, vp),
    };
  }

  return null;
}

export function findStraightLedge(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  player: Readonly<PlayerState>,
  moveY: number,
  height: number,
): LedgeHit | null {
  const th = FEZ_CONSTANTS.STRAIGHT_LEDGE_THRESHOLDS;
  if (th.holdUp && moveY < 0.4) return null;
  if (player.vel.y > 0.04) return null;

  const lat = getLateral(player.pos, vp);
  const pDepth = getDepth(player.pos, vp);
  const grabRefY = player.pos.y + height * 0.6;
  const centerCell = lateralToCell(lat);
  const candidateRows = [worldYToCell(grabRefY - 0.5), worldYToCell(grabRefY)];

  for (let r = 0; r < candidateRows.length; r++) {
    const ledgeY = candidateRows[r]!;
    const ledgeTop = ledgeY + 1;
    if (Math.abs(ledgeTop - grabRefY) > 0.35) continue;

    const jumpedHighEnough = ledgeTop - player.jumpStartY >= th.minJumpDist;
    const isFallingDown = player.vel.y < -0.015;
    if (!jumpedHighEnough && !isFallingDown) continue;

    const col = spatial.getColumn(vp, centerCell, ledgeY);
    let picked: ResolvedTrile | null = null;
    for (let i = 0; i < col.length; i++) {
      const t = col[i]!;
      if (!allowsStraightLedge(t.def.collision)) continue;
      if (!isUnobstructedSupport(spatial, t, height)) continue;
      if (Math.abs(t.depth - pDepth) <= DEPTH_MATCH_EPS) {
        picked = t;
        break;
      }
      if (picked === null || t.depth > picked.depth) {
        picked = t;
      }
    }
    if (!picked) continue;

    const hangY = ledgeTop - height * 0.85;
    return {
      kind: 'straight',
      trile: picked,
      ledgeTop,
      hangPos: fromOrthoCoords(lat, hangY, picked.depth, vp),
      pullTargetPos: fromOrthoCoords(lat, ledgeTop, picked.depth, vp),
    };
  }

  return null;
}

export function hasStraightLedgeAtCell(
  spatial: TrileSpatialMap,
  vp: OrthoViewpoint,
  latCell: number,
  ledgeY: number,
  depth: number,
  height: number,
): ResolvedTrile | null {
  const col = spatial.getColumn(vp, latCell, ledgeY);
  let fallback: ResolvedTrile | null = null;
  for (let i = 0; i < col.length; i++) {
    const t = col[i]!;
    if (!allowsStraightLedge(t.def.collision)) continue;
    if (!isUnobstructedSupport(spatial, t, height)) continue;
    if (Math.abs(t.depth - depth) <= DEPTH_MATCH_EPS) {
      return t;
    }
    if (fallback === null || t.depth > fallback.depth) {
      fallback = t;
    }
  }
  return fallback;
}
