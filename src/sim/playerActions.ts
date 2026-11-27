// ============================================================================
// krunked FEZ — Complete Protagonist Action State Machine
// Covers Idle/Wink, Walk, Run, Turn, Jump, Fall, FreeFall/Respawn, Land,
// Teeter, ClimbLadder, ClimbVine, Corner/Straight Ledges + Shimmy, DropDown,
// Lift/Carry/Throw crates, Swim/TreadWater, Bouncer, Suffer, Jetpack.
// ============================================================================

import {
  FEZ_CONSTANTS,
  type InputFrame,
  type LevelDef,
  type OrthoViewpoint,
  type PlayerState,
  type RuntimeEntity,
  type SimState,
  type TrileSpatialMap,
} from '../contracts/index.ts';
import {
  clamp,
  cloneVec3,
  copyVec3,
  fromOrthoCoords,
  getDepth,
  getLateral,
  lerp,
  lerpVec3,
  setDepth,
  setLateral,
  worldYToCell,
} from './math3d.ts';
import { nextRange } from './prng.ts';
import {
  computeInBackground,
  detectTeeterDirection,
  findClimbableAt,
  findCornerLedge,
  findStraightLedge,
  getPlayerSize,
  hasStraightLedgeAtCell,
  resolveLateralWalls,
  resolveVerticalMovement,
} from './collision.ts';
import {
  applyHorizontalMovement,
  applyVerticalForces,
  GRAVITY_PER_TICK,
  JUMP_CLIMB_MULTIPLIER,
  JUMP_INITIAL_VY,
  SIM_DT,
} from './physics.ts';
import { snapViewpointImmediate } from './camera.ts';

const PULL_UP_DURATION = 0.2;
const LAND_DURATION = 0.1;
const TURN_DURATION = 0.08;

export function createInitialPlayerState(
  spawn: Readonly<{ x: number; y: number; z: number }>,
  spawnViewpoint: OrthoViewpoint,
): PlayerState {
  return {
    pos: cloneVec3(spawn),
    prevPos: cloneVec3(spawn),
    vel: { x: 0, y: 0, z: 0 },
    facing: 1,
    action: 'Idle',
    prevAction: 'Idle',
    actionTimer: 0,
    animFrame: 0,
    grounded: true,
    groundSurface: 'stone',
    inBackground: false,
    onWater: false,
    submergedRatio: 0,
    coyoteTimer: FEZ_CONSTANTS.COYOTE_TIME,
    jumpBufferTimer: 0,
    jumpHoldTimer: 0,
    jumpStartY: spawn.y,
    runTimer: 0,
    fallStartY: spawn.y,
    lastSafePos: cloneVec3(spawn),
    lastSafeViewpoint: spawnViewpoint,
    carryingEntityId: null,
    carryingHeavy: false,
    hurtTimer: 0,
    invulnerableTimer: 0,
    jetpackUnlocked: false,
    jetpackActive: false,
    fezAwakened: false,
    climbTargetPos: null,
    ledgePos: null,
    ledgeFace: null,
    dropDownTimer: 0,
    teeterDir: 0,
    doorCooldown: 0,
    stepAccum: 0,
    swimPulseTimer: 0,
  };
}

function setAction(player: PlayerState, next: PlayerState['action']): void {
  if (player.action !== next) {
    player.action = next;
    player.actionTimer = 0;
    player.animFrame = 0;
  }
}

export function triggerPlayerSuffer(
  state: SimState,
  reason: string,
  repelDir?: -1 | 1,
): void {
  const player = state.player;
  if (player.invulnerableTimer > 0 && reason !== 'lava' && reason !== 'black_hole') {
    return;
  }
  const dir: -1 | 1 = repelDir ?? (player.facing === 1 ? -1 : 1);
  setAction(player, 'Suffer');
  player.hurtTimer = FEZ_CONSTANTS.SUFFER_PARAMS.hurtTime;
  player.invulnerableTimer = FEZ_CONSTANTS.SUFFER_PARAMS.hurtTime + 0.5;
  player.grounded = false;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.jetpackActive = false;
  player.ledgePos = null;
  player.climbTargetPos = null;
  player.vel.y = 0.095;
  setLateral(player.vel, state.viewpoint, dir * FEZ_CONSTANTS.SUFFER_PARAMS.repelStrength);
  setDepth(player.vel, state.viewpoint, 0);

  state.camera.shakeTimer = 0.25;
  state.camera.shakeIntensity = 0.25;
  state.events.push({ type: 'suffer', pos: cloneVec3(player.pos), reason });
}

export function respawnPlayerAtSafeSpot(state: SimState): void {
  const player = state.player;
  copyVec3(player.pos, player.lastSafePos);
  copyVec3(player.prevPos, player.lastSafePos);
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;
  player.grounded = true;
  player.onWater = false;
  player.submergedRatio = 0;
  player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;
  player.jumpBufferTimer = 0;
  player.jumpHoldTimer = 0;
  player.fallStartY = player.pos.y;
  player.hurtTimer = 0;
  player.jetpackActive = false;
  player.ledgePos = null;
  player.climbTargetPos = null;
  player.teeterDir = 0;
  setAction(player, 'Respawn');

  if (state.viewpoint !== player.lastSafeViewpoint) {
    snapViewpointImmediate(state, player.lastSafeViewpoint);
  }
  state.events.push({ type: 'respawn', pos: cloneVec3(player.pos) });
}

function getEffectiveLiquidHeight(state: SimState, level: LevelDef): number {
  if (level.liquidType === 'None') return -9999;
  const offset = level.biome === 'sewer' ? state.puzzleState.sewerWaterOffset : 0;
  return level.liquidHeight + offset;
}

function findCarriedEntity(state: SimState): RuntimeEntity | null {
  const id = state.player.carryingEntityId;
  if (!id) return null;
  for (let i = 0; i < state.entities.length; i++) {
    const e = state.entities[i]!;
    if (e.id === id) return e;
  }
  return null;
}

export function syncCarriedEntity(state: SimState): void {
  const player = state.player;
  const entity = findCarriedEntity(state);
  if (!entity || !entity.active || entity.collected) {
    player.carryingEntityId = null;
    player.carryingHeavy = false;
    return;
  }
  copyVec3(entity.prevPos, entity.pos);
  entity.carried = true;
  entity.grounded = false;
  entity.vel.x = 0;
  entity.vel.y = 0;
  entity.vel.z = 0;
  entity.pos.x = player.pos.x;
  entity.pos.y = player.pos.y + FEZ_CONSTANTS.PLAYER_BASE_SIZE.y + 0.05;
  entity.pos.z = player.pos.z;
}

export function trySimCrateInteract(state: SimState, input: InputFrame): boolean {
  const player = state.player;
  const vp = state.viewpoint;

  // Throw or drop currently carried crate
  if (player.carryingEntityId !== null) {
    const carried = findCarriedEntity(state);
    const wasHeavy = player.carryingHeavy;
    player.carryingEntityId = null;
    player.carryingHeavy = false;

    if (carried) {
      carried.carried = false;
      carried.grounded = false;
      const pLat = getLateral(player.pos, vp);
      const pDepth = getDepth(player.pos, vp);
      const dropDown = input.moveY < -0.4;
      const offsetLat = player.facing * (dropDown ? 0.65 : 0.72);
      copyVec3(
        carried.pos,
        fromOrthoCoords(pLat + offsetLat, player.pos.y + (dropDown ? 0.15 : 0.65), pDepth, vp),
      );
      copyVec3(carried.prevPos, carried.pos);

      const throwSpeed = dropDown
        ? 0.015
        : FEZ_CONSTANTS.THROW_STRENGTH * (wasHeavy ? 0.75 : 1.0);
      setLateral(carried.vel, vp, player.facing * throwSpeed);
      setDepth(carried.vel, vp, 0);
      carried.vel.y = dropDown ? 0 : FEZ_CONSTANTS.THROW_STRENGTH * (wasHeavy ? 0.85 : 1.15);
    }

    setAction(player, 'Throw');
    state.events.push({ type: 'throw_crate', pos: cloneVec3(player.pos), heavy: wasHeavy });
    return true;
  }

  // Lift nearest PickupCrate / HeavyCrate / Bomb
  if (!player.grounded) return false;
  const pLat = getLateral(player.pos, vp);
  const pDepth = getDepth(player.pos, vp);

  let best: RuntimeEntity | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < state.entities.length; i++) {
    const e = state.entities[i]!;
    if (!e.active || e.collected || e.carried) continue;
    if (e.type !== 'PickupCrate' && e.type !== 'HeavyCrate' && e.type !== 'Bomb') continue;

    const eLat = getLateral(e.pos, vp);
    const eDepth = getDepth(e.pos, vp);
    const dLat = Math.abs(eLat - pLat);
    const dY = Math.abs(e.pos.y - player.pos.y);
    const dDepth = Math.abs(eDepth - pDepth);

    if (dLat <= 1.25 && dY <= 0.85 && dDepth <= 1.5) {
      const score = dLat + dY + dDepth * 0.25;
      if (score < bestDist) {
        bestDist = score;
        best = e;
      }
    }
  }

  if (!best) return false;

  player.carryingEntityId = best.id;
  player.carryingHeavy = best.type === 'HeavyCrate';
  best.carried = true;
  best.grounded = false;
  setAction(player, 'Lift');
  syncCarriedEntity(state);
  state.events.push({
    type: 'lift_crate',
    pos: cloneVec3(player.pos),
    heavy: player.carryingHeavy,
  });
  return true;
}

function executeJump(
  state: SimState,
  fromClimbOrLedgeOrSwim: boolean,
  sideBoostLat = 0,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  const mult = fromClimbOrLedgeOrSwim ? JUMP_CLIMB_MULTIPLIER : 1.0;

  player.vel.y = JUMP_INITIAL_VY * mult;
  if (sideBoostLat !== 0) {
    setLateral(player.vel, vp, sideBoostLat);
  }
  setDepth(player.vel, vp, 0);

  player.grounded = false;
  player.onWater = false;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.jumpHoldTimer = SIM_DT; // First tick of the 0.25s (15-tick) hold span
  player.jumpStartY = player.pos.y;
  player.fallStartY = player.pos.y;
  player.ledgePos = null;
  player.ledgeFace = null;
  player.climbTargetPos = null;
  player.teeterDir = 0;

  setAction(player, player.carryingEntityId !== null ? 'CarryJump' : 'Jump');
  state.events.push({
    type: 'jump',
    pos: cloneVec3(player.pos),
    fromClimb: fromClimbOrLedgeOrSwim,
  });
}

function checkBouncerContact(
  state: SimState,
  spatial: TrileSpatialMap,
  supportTrileActor?: string,
): boolean {
  const player = state.player;
  const vp = state.viewpoint;

  let triggered = supportTrileActor === 'Bouncer';
  if (!triggered && player.vel.y <= 0.02) {
    const pLat = getLateral(player.pos, vp);
    const pDepth = getDepth(player.pos, vp);
    for (let i = 0; i < state.entities.length; i++) {
      const e = state.entities[i]!;
      if (!e.active || e.type !== 'Bouncer') continue;
      const eLat = getLateral(e.pos, vp);
      const eDepth = getDepth(e.pos, vp);
      if (
        Math.abs(eLat - pLat) <= 0.72 &&
        Math.abs(eDepth - pDepth) <= 1.2 &&
        player.pos.y >= e.pos.y - 0.1 &&
        player.pos.y <= e.pos.y + 1.1
      ) {
        triggered = true;
        e.timer = FEZ_CONSTANTS.BOUNCE_VIBRATE_TIME;
        break;
      }
    }
  }

  if (!triggered) return false;

  player.vel.y = FEZ_CONSTANTS.BOUNCER_RESPONSE;
  player.grounded = false;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.jumpHoldTimer = FEZ_CONSTANTS.JUMP_HOLD_DURATION;
  player.jumpStartY = player.pos.y;
  player.fallStartY = player.pos.y;
  setAction(player, player.carryingEntityId ? 'CarryJump' : 'Jump');

  const size = getPlayerSize(player);
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
  state.events.push({ type: 'bouncer_launch', pos: cloneVec3(player.pos) });
  return true;
}

function stepPullUp(state: SimState, spatial: TrileSpatialMap): void {
  const player = state.player;
  const vp = state.viewpoint;
  const target = player.ledgePos;
  if (!target) {
    setAction(player, 'Idle');
    return;
  }

  const t = clamp(player.actionTimer / PULL_UP_DURATION, 0, 1);
  const next = lerpVec3(player.pos, target, clamp(0.28 + t * 0.45, 0, 1));
  copyVec3(player.pos, next);
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;

  if (player.actionTimer >= PULL_UP_DURATION - 1e-6) {
    copyVec3(player.pos, target);
    player.grounded = true;
    player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;
    player.fallStartY = player.pos.y;
    player.ledgePos = null;
    player.ledgeFace = null;
    setAction(player, 'Idle');
  }

  const size = getPlayerSize(player);
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}

function stepCornerLedge(
  state: SimState,
  input: InputFrame,
  spatial: TrileSpatialMap,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;
  player.grounded = false;

  if (player.actionTimer < 0.06) {
    return;
  }

  // Drop down
  if (input.moveY < -0.45) {
    player.ledgePos = null;
    player.ledgeFace = null;
    player.vel.y = -0.02;
    player.fallStartY = player.pos.y;
    setAction(player, 'Fall');
    return;
  }

  // Jump away from corner ledge
  if (input.jumpPressed && Math.abs(input.moveX) > 0.3 && Math.sign(input.moveX) !== player.facing) {
    const awayDir = Math.sign(input.moveX) as -1 | 1;
    player.facing = awayDir;
    executeJump(state, true, awayDir * FEZ_CONSTANTS.SIDE_JUMP_STRENGTH * FEZ_CONSTANTS.TRILE_PHYSICS_SCALE);
    return;
  }

  // Pull up onto corner ledge
  if (input.moveY > 0.4 || input.jumpPressed) {
    setAction(player, 'PullUpCornerLedge');
    state.events.push({ type: 'pull_up', pos: cloneVec3(player.pos) });
    return;
  }

  const size = getPlayerSize(player);
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}

function stepStraightLedge(
  state: SimState,
  input: InputFrame,
  spatial: TrileSpatialMap,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  const size = getPlayerSize(player);
  player.vel.x = 0;
  player.vel.y = 0;
  player.vel.z = 0;
  player.grounded = false;

  if (player.actionTimer < 0.06 && player.action === 'GrabStraightLedge') {
    return;
  }

  // Drop off ledge
  if (input.moveY < -0.45) {
    player.ledgePos = null;
    player.ledgeFace = null;
    player.vel.y = -0.02;
    player.fallStartY = player.pos.y;
    setAction(player, 'Fall');
    return;
  }

  // Jump off straight ledge
  if (input.jumpPressed) {
    executeJump(state, true);
    return;
  }

  // Pull up onto straight ledge
  if (input.moveY > 0.5 && player.actionTimer >= 0.14) {
    const lat = getLateral(player.pos, vp);
    const depth = getDepth(player.pos, vp);
    const ledgeTop = player.ledgePos ? player.ledgePos.y : Math.round(player.pos.y + size.y * 0.85);
    player.ledgePos = fromOrthoCoords(lat, ledgeTop, depth, vp);
    setAction(player, 'PullUpStraightLedge');
    state.events.push({ type: 'pull_up', pos: cloneVec3(player.pos) });
    return;
  }

  // Shimmy along straight ledge
  if (Math.abs(input.moveX) > 0.15) {
    const moveDir: 1 | -1 = input.moveX > 0 ? 1 : -1;
    player.facing = moveDir;
    const shimmyStep =
      input.moveX * FEZ_CONSTANTS.WALK_ACCEL * FEZ_CONSTANTS.SHIMMY_SPEED * SIM_DT;
    const curLat = getLateral(player.pos, vp);
    const curDepth = getDepth(player.pos, vp);
    const nextLat = curLat + shimmyStep;
    const ledgeTop = player.ledgePos ? player.ledgePos.y : Math.round(player.pos.y + size.y * 0.85);
    const ledgeY = Math.round(ledgeTop - 1);
    const nextCell = Math.round(nextLat);
    const valid = hasStraightLedgeAtCell(spatial, vp, nextCell, ledgeY, curDepth, size.y);

    if (valid) {
      copyVec3(player.pos, fromOrthoCoords(nextLat, player.pos.y, valid.depth, vp));
      player.ledgePos = fromOrthoCoords(nextLat, ledgeTop, valid.depth, vp);
      setAction(player, 'Shimmy');
      player.animFrame = Math.floor(player.actionTimer * 8) % 4;
    } else {
      setAction(player, 'GrabStraightLedge');
    }
  } else {
    setAction(player, 'GrabStraightLedge');
  }

  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}

function stepClimbing(
  state: SimState,
  input: InputFrame,
  spatial: TrileSpatialMap,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  const size = getPlayerSize(player);
  const halfWidth = size.x * 0.5;
  const isVine = player.action === 'ClimbVine';

  // Jump off ladder / vine with 0.775x jump strength
  if (input.jumpPressed) {
    const sideBoost =
      Math.abs(input.moveX) > 0.2
        ? Math.sign(input.moveX) * FEZ_CONSTANTS.SIDE_JUMP_STRENGTH * FEZ_CONSTANTS.TRILE_PHYSICS_SCALE
        : 0;
    executeJump(state, true, sideBoost);
    return;
  }

  const baseSpeed = isVine
    ? FEZ_CONSTANTS.WALK_ACCEL * FEZ_CONSTANTS.CLIMB_VINE_SPEED * SIM_DT
    : FEZ_CONSTANTS.WALK_ACCEL * FEZ_CONSTANTS.CLIMB_LADDER_SPEED * SIM_DT;

  const dy = clamp(input.moveY, -1, 1) * baseSpeed;
  const dx = isVine
    ? clamp(input.moveX, -1, 1) * baseSpeed * FEZ_CONSTANTS.VINE_SIDE_CLIMBING_FACTOR
    : 0;

  let curLat = getLateral(player.pos, vp);
  let curDepth = getDepth(player.pos, vp);

  // Gently center horizontally on ladder rungs
  if (!isVine && player.climbTargetPos) {
    const targetLat = getLateral(player.climbTargetPos, vp);
    curLat = lerp(curLat, targetLat, 0.25);
  }

  const latRes = resolveLateralWalls(
    spatial,
    vp,
    curLat,
    curLat + dx,
    player.pos.y,
    curDepth,
    halfWidth,
    size.y,
  );
  const nextLat = latRes.lat;
  const nextY = player.pos.y + dy;

  // Climbing down onto solid ground dismounts cleanly
  if (dy < 0) {
    const vertCheck = resolveVerticalMovement(
      spatial,
      vp,
      nextLat,
      player.pos.y,
      nextY,
      curDepth,
      halfWidth,
      size.y,
      false,
    );
    if (vertCheck.grounded && vertCheck.support) {
      copyVec3(player.pos, fromOrthoCoords(nextLat, vertCheck.y, vertCheck.depth, vp));
      player.grounded = true;
      player.groundSurface = vertCheck.support.trile.def.surfaceType;
      player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;
      player.climbTargetPos = null;
      setAction(player, 'Idle');
      player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
      return;
    }
  }

  const testPos = fromOrthoCoords(nextLat, nextY, curDepth, vp);
  const stillOn = findClimbableAt(
    spatial,
    vp,
    testPos,
    size.y,
    state.entities,
    dy < 0,
    isVine ? 'vine' : 'ladder',
  );

  if (stillOn) {
    curDepth = stillOn.depth;
    copyVec3(player.pos, fromOrthoCoords(nextLat, nextY, curDepth, vp));
    player.climbTargetPos = cloneVec3(stillOn.worldPos);
    player.vel.x = 0;
    player.vel.y = 0;
    player.vel.z = 0;
    player.fallStartY = player.pos.y;

    const moved = Math.abs(dy) + Math.abs(dx);
    if (moved > 1e-4) {
      player.stepAccum += moved;
      player.animFrame = Math.floor(player.actionTimer * 8) % 4;
      if (player.stepAccum >= 0.45) {
        player.stepAccum = 0;
        state.events.push({
          type: 'climb_step',
          pos: cloneVec3(player.pos),
          kind: isVine ? 'vine' : 'ladder',
        });
      }
    }
  } else if (dy > 0) {
    // Reached top of ladder/vine: step cleanly onto the top ledge if solid
    const topFloorY = worldYToCell(player.pos.y + 0.5);
    const vertTop = resolveVerticalMovement(
      spatial,
      vp,
      nextLat,
      topFloorY + 1.05,
      topFloorY + 0.95,
      curDepth,
      halfWidth,
      size.y,
      false,
    );
    if (vertTop.grounded) {
      copyVec3(player.pos, fromOrthoCoords(nextLat, vertTop.y, vertTop.depth, vp));
      player.grounded = true;
      player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;
      player.climbTargetPos = null;
      setAction(player, 'Idle');
    } else {
      // Stop at top of climbable without falling off accidentally
      player.vel.y = 0;
    }
  } else if (isVine && Math.abs(dx) > 0) {
    // Reached horizontal edge of vine: hold at edge rather than falling involuntarily
    player.vel.x = 0;
    player.vel.z = 0;
  } else {
    // Dismounted bottom in midair
    player.climbTargetPos = null;
    player.fallStartY = player.pos.y;
    setAction(player, 'Fall');
  }

  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}

function stepSwimming(
  state: SimState,
  input: InputFrame,
  level: LevelDef,
  spatial: TrileSpatialMap,
  waterY: number,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  const size = getPlayerSize(player);
  const halfWidth = size.x * 0.5;
  const sw = FEZ_CONSTANTS.SWIM_PARAMS;

  const targetFloatY = waterY - sw.maxSubmerged;
  const depthBelowTarget = targetFloatY - player.pos.y;

  // Buoyancy pulls player gently toward surface float line
  if (depthBelowTarget > -0.05) {
    player.vel.y += sw.buoyancy * clamp(depthBelowTarget * 4 + 0.65, -0.5, 2.2);
  } else {
    player.vel.y -= GRAVITY_PER_TICK * 0.65;
  }
  player.vel.y *= FEZ_CONSTANTS.WATER_FRICTION;

  // Swim jump out of water (0.775x jump strength)
  if (player.jumpBufferTimer > 1e-6) {
    executeJump(state, true);
    state.events.push({
      type: 'splash',
      pos: cloneVec3(player.pos),
      liquid: level.liquidType,
      entering: false,
    });
    return;
  }

  const moveX = clamp(input.moveX, -1, 1);
  let vLat = getLateral(player.vel, vp);

  if (Math.abs(moveX) > 0.1) {
    player.facing = moveX > 0 ? 1 : -1;
    player.swimPulseTimer += SIM_DT;
    const pulseBoost =
      player.swimPulseTimer >= sw.pulseDelay ? 1.55 : 0.85;
    if (player.swimPulseTimer >= sw.pulseDelay) {
      player.swimPulseTimer = 0;
    }
    vLat =
      vLat * FEZ_CONSTANTS.WATER_FRICTION +
      moveX * FEZ_CONSTANTS.WALK_ACCEL * 0.52 * pulseBoost * FEZ_CONSTANTS.TRILE_PHYSICS_SCALE * SIM_DT;
    setAction(player, 'Swim');
    player.animFrame = Math.floor(player.actionTimer * 6) % 4;
  } else {
    vLat *= FEZ_CONSTANTS.WATER_FRICTION;
    if (Math.abs(vLat) < 1e-4) vLat = 0;
    player.swimPulseTimer = 0;
    setAction(player, 'TreadWater');
    player.animFrame = Math.floor(player.actionTimer * 4) % 4;
  }

  setLateral(player.vel, vp, vLat);
  setDepth(player.vel, vp, 0);

  const oldLat = getLateral(player.pos, vp);
  const oldDepth = getDepth(player.pos, vp);
  const latRes = resolveLateralWalls(
    spatial,
    vp,
    oldLat,
    oldLat + vLat,
    player.pos.y,
    oldDepth,
    halfWidth,
    size.y,
  );
  if (latRes.hitLeft || latRes.hitRight) {
    setLateral(player.vel, vp, 0);
  }

  const vertRes = resolveVerticalMovement(
    spatial,
    vp,
    latRes.lat,
    player.pos.y,
    player.pos.y + player.vel.y,
    oldDepth,
    halfWidth,
    size.y,
    false,
  );
  if (vertRes.grounded && player.vel.y < 0) {
    player.vel.y = 0;
  }

  copyVec3(player.pos, fromOrthoCoords(latRes.lat, vertRes.y, vertRes.depth, vp));
  player.grounded = false;
  player.fallStartY = player.pos.y;
  player.submergedRatio = clamp((waterY - player.pos.y) / size.y, 0, 1);
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}

function stepSuffer(
  state: SimState,
  level: LevelDef,
  spatial: TrileSpatialMap,
): void {
  const player = state.player;
  const vp = state.viewpoint;
  const size = getPlayerSize(player);
  const halfWidth = size.x * 0.5;

  // 0.5x gravity while Suffer
  player.vel.y = Math.max(
    -FEZ_CONSTANTS.FALLING_SPEED_LIMIT,
    player.vel.y - GRAVITY_PER_TICK * 0.5,
  );
  const vLat = getLateral(player.vel, vp) * FEZ_CONSTANTS.AIR_FRICTION;
  setLateral(player.vel, vp, vLat);

  const oldLat = getLateral(player.pos, vp);
  const oldDepth = getDepth(player.pos, vp);
  const latRes = resolveLateralWalls(
    spatial,
    vp,
    oldLat,
    oldLat + vLat,
    player.pos.y,
    oldDepth,
    halfWidth,
    size.y,
  );
  if (latRes.hitLeft || latRes.hitRight) {
    setLateral(player.vel, vp, 0);
  }

  const vertRes = resolveVerticalMovement(
    spatial,
    vp,
    latRes.lat,
    player.pos.y,
    player.pos.y + player.vel.y,
    oldDepth,
    halfWidth,
    size.y,
    false,
  );
  if (vertRes.grounded) {
    player.vel.y = 0;
    setLateral(player.vel, vp, getLateral(player.vel, vp) * FEZ_CONSTANTS.SLIDING_FRICTION);
  }
  copyVec3(player.pos, fromOrthoCoords(latRes.lat, vertRes.y, vertRes.depth, vp));
  player.grounded = vertRes.grounded;
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);

  if (player.hurtTimer <= 0) {
    const waterY = getEffectiveLiquidHeight(state, level);
    if (level.liquidType === 'Lava' && player.pos.y < waterY + 0.1) {
      respawnPlayerAtSafeSpot(state);
    } else {
      setAction(player, player.grounded ? 'Idle' : 'Fall');
    }
  }
}

export function stepPlayerActions(
  state: SimState,
  input: InputFrame,
  level: LevelDef,
  spatial: TrileSpatialMap,
): void {
  const player = state.player;
  const vp = state.viewpoint;

  copyVec3(player.prevPos, player.pos);
  player.prevAction = player.action;
  player.actionTimer += SIM_DT;

  // Advance timers
  if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - SIM_DT);
  if (player.invulnerableTimer > 0) {
    player.invulnerableTimer = Math.max(0, player.invulnerableTimer - SIM_DT);
  }
  if (player.dropDownTimer > 0) {
    player.dropDownTimer = Math.max(0, player.dropDownTimer - SIM_DT);
  }
  if (player.doorCooldown > 0) {
    player.doorCooldown = Math.max(0, player.doorCooldown - SIM_DT);
  }

  // Jump input buffer (60ms ~ 4 ticks)
  if (input.jumpPressed) {
    player.jumpBufferTimer = FEZ_CONSTANTS.JUMP_BUFFER_MS / 1000;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - SIM_DT);
  }

  // Handle special modal actions first
  if (player.action === 'Suffer') {
    stepSuffer(state, level, spatial);
    syncCarriedEntity(state);
    return;
  }
  if (player.action === 'PullUpCornerLedge' || player.action === 'PullUpStraightLedge') {
    stepPullUp(state, spatial);
    syncCarriedEntity(state);
    return;
  }
  if (player.action === 'GrabCornerLedge') {
    stepCornerLedge(state, input, spatial);
    return;
  }
  if (player.action === 'GrabStraightLedge' || player.action === 'Shimmy') {
    stepStraightLedge(state, input, spatial);
    return;
  }
  if (player.action === 'ClimbLadder' || player.action === 'ClimbVine') {
    stepClimbing(state, input, spatial);
    return;
  }

  const size = getPlayerSize(player);
  const halfWidth = size.x * 0.5;

  // Check Liquid immersion (Lava hazard vs Swim/TreadWater)
  const waterY = getEffectiveLiquidHeight(state, level);
  const submerged = waterY - player.pos.y;
  if (level.liquidType === 'Lava' && submerged > 0.15) {
    triggerPlayerSuffer(state, 'lava');
    return;
  }
  if (level.liquidType !== 'None' && level.liquidType !== 'Lava' && submerged > 0.15) {
    if (!player.onWater) {
      player.onWater = true;
      state.events.push({
        type: 'splash',
        pos: cloneVec3(player.pos),
        liquid: level.liquidType,
        entering: true,
      });
    }
    stepSwimming(state, input, level, spatial, waterY);
    syncCarriedEntity(state);
    return;
  } else if (player.onWater) {
    player.onWater = false;
    player.submergedRatio = 0;
    state.events.push({
      type: 'splash',
      pos: cloneVec3(player.pos),
      liquid: level.liquidType,
      entering: false,
    });
  }

  // Check entering ClimbLadder / ClimbVine when pressing Up or Down
  if (
    player.carryingEntityId === null &&
    Math.abs(input.moveY) > 0.5 &&
    player.action !== 'DropDown'
  ) {
    const climb = findClimbableAt(
      spatial,
      vp,
      player.pos,
      size.y,
      state.entities,
      input.moveY < -0.5,
    );
    if (climb) {
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.vel.x = 0;
      player.vel.y = 0;
      player.vel.z = 0;
      player.climbTargetPos = cloneVec3(climb.worldPos);
      const targetLat = climb.kind === 'ladder' ? climb.latCell : getLateral(player.pos, vp);
      const startY =
        input.moveY < -0.5 && climb.yCell < worldYToCell(player.pos.y)
          ? player.pos.y - 0.15
          : player.pos.y;
      copyVec3(player.pos, fromOrthoCoords(targetLat, startY, climb.depth, vp));
      setAction(player, climb.kind === 'vine' ? 'ClimbVine' : 'ClimbLadder');
      player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
      return;
    }
  }

  // Check DropDown on TopOnly / TopNoStraightLedge platforms (Down + Jump)
  let justJumpedThisTick = false;
  if (player.grounded && input.moveY < -0.5 && input.jumpPressed) {
    const floorCheck = resolveVerticalMovement(
      spatial,
      vp,
      getLateral(player.pos, vp),
      player.pos.y,
      player.pos.y - 0.02,
      getDepth(player.pos, vp),
      halfWidth,
      size.y,
      false,
    );
    const colType = floorCheck.support?.trile.def.collision;
    if (colType === 'TopOnly' || colType === 'TopNoStraightLedge') {
      player.dropDownTimer = 0.22;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.vel.y = -FEZ_CONSTANTS.DROP_DOWN_SPEED;
      player.fallStartY = player.pos.y;
      setAction(player, 'DropDown');
    }
  }

  // Check grounded / coyote jump initiation
  if (
    player.action !== 'DropDown' &&
    player.jumpBufferTimer > 1e-6 &&
    (player.grounded || player.coyoteTimer > 1e-6)
  ) {
    executeJump(state, false);
    justJumpedThisTick = true;
  }

  // Update coyote timer: full while grounded, decays over 6 ticks (0.10s) when airborne
  if (player.grounded) {
    player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - SIM_DT);
  }

  // Horizontal velocity update
  const { isRunning, turning } = applyHorizontalMovement(player, vp, input);

  // Vertical forces (jump-hold boost, gravity, jetpack, fall speed clamp)
  applyVerticalForces(player, input, justJumpedThisTick);

  // Integrate & resolve lateral walls (zero clipping, HUGGING_DISTANCE = 0.002)
  const oldLat = getLateral(player.pos, vp);
  const oldDepth = getDepth(player.pos, vp);
  const vLat = getLateral(player.vel, vp);

  const latRes = resolveLateralWalls(
    spatial,
    vp,
    oldLat,
    oldLat + vLat,
    player.pos.y,
    oldDepth,
    halfWidth,
    size.y,
  );
  if (latRes.hitLeft || latRes.hitRight) {
    setLateral(player.vel, vp, 0);
  }

  // Integrate & resolve vertical ceiling/floor + perspective bridge depth snap
  const wasGrounded = player.grounded;
  const preLandVy = player.vel.y;
  const vertRes = resolveVerticalMovement(
    spatial,
    vp,
    latRes.lat,
    player.pos.y,
    player.pos.y + player.vel.y,
    oldDepth,
    halfWidth,
    size.y,
    player.dropDownTimer > 0,
  );

  copyVec3(player.pos, fromOrthoCoords(latRes.lat, vertRes.y, vertRes.depth, vp));

  if (vertRes.hitCeiling) {
    player.vel.y = 0;
    player.jumpHoldTimer = FEZ_CONSTANTS.JUMP_HOLD_DURATION;
  }

  if (vertRes.grounded && vertRes.support) {
    player.grounded = true;
    player.vel.y = 0;
    player.jetpackActive = false;
    player.groundSurface = vertRes.support.trile.def.surfaceType;
    player.coyoteTimer = FEZ_CONSTANTS.COYOTE_TIME;

    // Check bouncer floor / entity launch
    if (checkBouncerContact(state, spatial, vertRes.support.trile.def.actorType)) {
      syncCarriedEntity(state);
      return;
    }

    // Just landed from air
    if (!wasGrounded) {
      const impactSpeed = Math.abs(preLandVy);
      state.events.push({
        type: 'land',
        pos: cloneVec3(player.pos),
        impactSpeed,
        surface: player.groundSurface,
      });

      // Immediate buffered jump on exact landing tick (with ceiling check)
      if (player.jumpBufferTimer > 1e-6) {
        executeJump(state, false);
        const postSize = getPlayerSize(player);
        const bounceVert = resolveVerticalMovement(
          spatial,
          vp,
          latRes.lat,
          player.pos.y,
          player.pos.y + player.vel.y,
          vertRes.depth,
          postSize.x * 0.5,
          postSize.y,
          false,
        );
        player.pos.y = bounceVert.y;
        if (bounceVert.hitCeiling) {
          player.vel.y = 0;
          player.jumpHoldTimer = FEZ_CONSTANTS.JUMP_HOLD_DURATION;
        }
        player.inBackground = computeInBackground(spatial, vp, player.pos, postSize.y);
        syncCarriedEntity(state);
        return;
      }

      if (impactSpeed > 0.14 && !player.carryingEntityId) {
        setAction(player, 'Land');
      }
    }

    player.fallStartY = player.pos.y;

    // Teeter detection (overhang >= 0.45 with no adjacent support)
    player.teeterDir = detectTeeterDirection(
      spatial,
      vp,
      latRes.lat,
      vertRes.support.trile.instance.y,
      vertRes.depth,
      vertRes.support.supportLatCell,
      size.y,
    );

    // Record safe respawn anchor when firmly grounded (not teetering)
    if (player.teeterDir === 0 && !player.onWater) {
      copyVec3(player.lastSafePos, player.pos);
      player.lastSafeViewpoint = vp;
    }

    // Grounded action state selection
    const absVelLat = Math.abs(getLateral(player.vel, vp));
    const keepingTransient =
      (player.action === 'Land' && player.actionTimer < LAND_DURATION && absVelLat < 0.02) ||
      (player.action === 'Lift' && player.actionTimer < 0.18) ||
      (player.action === 'Throw' && player.actionTimer < 0.16) ||
      (player.action === 'Respawn' && player.actionTimer < 0.2) ||
      (player.action === 'Turn' && player.actionTimer < TURN_DURATION);

    if (!keepingTransient) {
      if (player.carryingEntityId !== null) {
        if (absVelLat > 0.006 || Math.abs(input.moveX) > 0.1) {
          setAction(player, 'CarryWalk');
        } else {
          setAction(player, 'CarryIdle');
        }
      } else if (turning) {
        setAction(player, 'Turn');
      } else if (absVelLat > 0.006 || Math.abs(input.moveX) > 0.1) {
        setAction(player, isRunning ? 'Run' : 'Walk');
      } else if (player.teeterDir !== 0) {
        setAction(player, 'Teeter');
      } else if (player.action === 'IdleWink') {
        if (player.actionTimer >= 0.35) {
          setAction(player, 'Idle');
        }
      } else {
        setAction(player, 'Idle');
        if (player.actionTimer >= 3.2) {
          const winkChance = nextRange(state, 0, 1);
          if (winkChance < 0.35) {
            setAction(player, 'IdleWink');
          } else {
            player.actionTimer = 1.5;
          }
        }
      }
    }

    // Footstep cadence
    if (player.action === 'Walk' || player.action === 'Run' || player.action === 'CarryWalk') {
      player.stepAccum += absVelLat;
      player.animFrame = Math.floor(player.actionTimer * (isRunning ? 14 : 10)) % 6;
      const stride = isRunning ? 1.15 : 0.95;
      if (player.stepAccum >= stride) {
        player.stepAccum = 0;
        state.events.push({
          type: 'footstep',
          pos: cloneVec3(player.pos),
          surface: player.groundSurface,
          running: isRunning,
        });
      }
    } else {
      player.stepAccum = 0;
    }
  } else {
    // Airborne
    if (wasGrounded) {
      player.fallStartY = player.pos.y;
    }
    player.grounded = false;
    player.teeterDir = 0;

    // Track highest point of jump/arc so freefall distance measures from apex
    if (player.vel.y > 0 && player.pos.y > player.fallStartY) {
      player.fallStartY = player.pos.y;
    }

    // Check airborne bouncer entity contact
    if (checkBouncerContact(state, spatial)) {
      syncCarriedEntity(state);
      return;
    }

    // Check Corner Ledge & Straight Ledge grab (when not carrying or dropping down)
    if (player.carryingEntityId === null && player.dropDownTimer <= 0) {
      const corner = findCornerLedge(spatial, vp, player, input.moveX, halfWidth, size.y);
      if (corner) {
        copyVec3(player.pos, corner.hangPos);
        player.vel.x = 0;
        player.vel.y = 0;
        player.vel.z = 0;
        player.ledgePos = cloneVec3(corner.pullTargetPos);
        player.ledgeFace = vp;
        setAction(player, 'GrabCornerLedge');
        player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
        state.events.push({ type: 'grab_ledge', pos: cloneVec3(player.pos), kind: 'corner' });
        return;
      }

      const straight = findStraightLedge(spatial, vp, player, input.moveY, size.y);
      if (straight) {
        copyVec3(player.pos, straight.hangPos);
        player.vel.x = 0;
        player.vel.y = 0;
        player.vel.z = 0;
        player.ledgePos = cloneVec3(straight.pullTargetPos);
        player.ledgeFace = vp;
        setAction(player, 'GrabStraightLedge');
        player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
        state.events.push({ type: 'grab_ledge', pos: cloneVec3(player.pos), kind: 'straight' });
        return;
      }
    }

    // FreeFall panic & safe respawn thresholds
    const fallDist = Math.max(0, player.fallStartY - player.pos.y);
    const freeFallThreshold = level.isClockTower
      ? FEZ_CONSTANTS.FREEFALL_THRESHOLDS.clockTowerStart
      : FEZ_CONSTANTS.FREEFALL_THRESHOLDS.startTriles;

    if (
      fallDist >= FEZ_CONSTANTS.FREEFALL_THRESHOLDS.freeFallEnd ||
      player.pos.y < -128
    ) {
      respawnPlayerAtSafeSpot(state);
      player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
      syncCarriedEntity(state);
      return;
    }

    if (!player.jetpackActive) {
      if (fallDist >= freeFallThreshold && player.vel.y < 0) {
        if (player.action !== 'FreeFall') {
          setAction(player, 'FreeFall');
          state.events.push({ type: 'freefall_start', pos: cloneVec3(player.pos) });
        }
      } else if (player.vel.y < -0.005) {
        if (player.action !== 'DropDown' || player.dropDownTimer <= 0) {
          setAction(player, player.carryingEntityId ? 'CarryJump' : 'Fall');
        }
      } else if (player.action !== 'Jump' && player.action !== 'CarryJump') {
        setAction(player, player.carryingEntityId ? 'CarryJump' : 'Jump');
      }
    }
  }

  syncCarriedEntity(state);
  player.inBackground = computeInBackground(spatial, vp, player.pos, size.y);
}
