// ============================================================================
// krunked FEZ — Core 60 Hz Physics Equations & Dynamic Entity Physics
// Velocity units: triles per 60 Hz tick (pos += vel per tick, dt = 1/60).
// ============================================================================

import {
  FEZ_CONSTANTS,
  type InputFrame,
  type OrthoViewpoint,
  type PlayerState,
  type SimState,
  type TrileSpatialMap,
} from '../contracts/index.ts';
import {
  clamp,
  copyVec3,
  fromOrthoCoords,
  getDepth,
  getLateral,
  setDepth,
  setLateral,
} from './math3d.ts';
import { resolveLateralWalls, resolveVerticalMovement } from './collision.ts';

export const SIM_DT = FEZ_CONSTANTS.SIM_DT;
export const PHYSICS_SCALE = FEZ_CONSTANTS.TRILE_PHYSICS_SCALE;
export const GRAVITY_PER_TICK = FEZ_CONSTANTS.GRAVITY * PHYSICS_SCALE * SIM_DT; // 0.007875
export const JUMP_INITIAL_VY = PHYSICS_SCALE * FEZ_CONSTANTS.UP_JUMP_STRENGTH; // 0.15375
export const JUMP_CLIMB_MULTIPLIER = 0.775;
export const JUMP_HOLD_BOOST_PER_TICK = (SIM_DT * 0.6 * FEZ_CONSTANTS.UP_JUMP_STRENGTH) * 0.5; // 0.005125
export const HEAVY_CARRY_HORIZ_FACTOR = 0.7;

export function applyHorizontalMovement(
  player: PlayerState,
  vp: OrthoViewpoint,
  input: InputFrame,
): { isRunning: boolean; turning: boolean } {
  const moveX = clamp(input.moveX, -1, 1);
  const absMoveX = Math.abs(moveX);

  if (player.grounded && absMoveX > FEZ_CONSTANTS.RUN_INPUT_THRESHOLD && !player.carryingEntityId) {
    player.runTimer = Math.min(1, player.runTimer + SIM_DT);
  } else if (absMoveX <= FEZ_CONSTANTS.RUN_INPUT_THRESHOLD || player.carryingEntityId) {
    player.runTimer = 0;
  }

  const isRunning =
    player.runTimer >= FEZ_CONSTANTS.SECONDS_BEFORE_RUN - 1e-6 && !player.carryingEntityId;
  const baseAccel = isRunning ? FEZ_CONSTANTS.RUN_ACCEL : FEZ_CONSTANTS.WALK_ACCEL;
  const carryMult = player.carryingHeavy ? HEAVY_CARRY_HORIZ_FACTOR : 1.0;

  let vLat = getLateral(player.vel, vp);
  const turning =
    player.grounded &&
    absMoveX > 0.25 &&
    Math.abs(vLat) > 0.035 &&
    Math.sign(moveX) !== Math.sign(vLat);

  if (absMoveX > 0.05) {
    player.facing = moveX > 0 ? 1 : -1;
  }

  if (player.grounded) {
    // v_next = v * GROUND_FRICTION + accel * 0.15 * dt
    // Steady speed = accel * dt = 4.7 triles/s (walk) or 5.875 triles/s (run)
    vLat = vLat * FEZ_CONSTANTS.GROUND_FRICTION + moveX * baseAccel * carryMult * PHYSICS_SCALE * SIM_DT;
    if (absMoveX < 0.05 && Math.abs(vLat) < 1e-4) {
      vLat = 0;
    }
  } else {
    const airMax = FEZ_CONSTANTS.FALL_MAX_HORIZ_SPEED * carryMult * SIM_DT;
    vLat =
      vLat * FEZ_CONSTANTS.AIR_FRICTION +
      moveX * baseAccel * carryMult * FEZ_CONSTANTS.AIR_CONTROL * PHYSICS_SCALE * SIM_DT;
    vLat = clamp(vLat, -airMax, airMax);
  }

  setLateral(player.vel, vp, vLat);
  setDepth(player.vel, vp, 0);
  return { isRunning, turning };
}

export function applyVerticalForces(
  player: PlayerState,
  input: InputFrame,
  justJumpedThisTick: boolean,
): void {
  if (justJumpedThisTick) {
    // Launch tick integrates pure initial jump impulse (vy0 = 0.15375)
    // so tap-jump apex = 1.57875 triles and full-hold apex = 2.804125 triles.
    return;
  }

  if (player.grounded) {
    player.jetpackActive = false;
    return;
  }

  const isJumpAction = player.action === 'Jump' || player.action === 'CarryJump';
  if (isJumpAction) {
    if (input.jumpHeld && player.jumpHoldTimer < FEZ_CONSTANTS.JUMP_HOLD_DURATION - 1e-6) {
      player.vel.y += JUMP_HOLD_BOOST_PER_TICK;
      player.jumpHoldTimer += SIM_DT;
    } else if (!input.jumpHeld) {
      player.jumpHoldTimer = FEZ_CONSTANTS.JUMP_HOLD_DURATION;
    }
  }

  const gravScale = player.action === 'Suffer' ? 0.5 : 1.0;
  player.vel.y -= GRAVITY_PER_TICK * gravScale;

  // Jetpack thrust when unlocked and holding jump in air after initial jump hold
  const canJetpack =
    player.jetpackUnlocked &&
    input.jumpHeld &&
    player.action !== 'Suffer' &&
    (player.action === 'Fall' ||
      player.action === 'FreeFall' ||
      player.action === 'Jetpack' ||
      (isJumpAction &&
        player.jumpHoldTimer >= FEZ_CONSTANTS.JUMP_HOLD_DURATION - 1e-6 &&
        player.vel.y <= 0.05));

  if (canJetpack) {
    player.jetpackActive = true;
    player.action = 'Jetpack';
    player.vel.y = Math.min(0.22, player.vel.y + FEZ_CONSTANTS.JETPACK_THRUST);
    player.fallStartY = player.pos.y;
  } else {
    player.jetpackActive = false;
  }

  const fallLimit =
    player.carryingEntityId !== null
      ? FEZ_CONSTANTS.PICKUP_FALLING_SPEED_LIMIT
      : FEZ_CONSTANTS.FALLING_SPEED_LIMIT;

  if (player.vel.y < -fallLimit) {
    player.vel.y = -fallLimit;
  }
}

export function updateDynamicEntities(state: SimState, spatial: TrileSpatialMap): void {
  const vp = state.viewpoint;
  const crateHalfWidth = 0.42;
  const crateHeight = 0.95;

  for (let i = 0; i < state.entities.length; i++) {
    const e = state.entities[i]!;
    if (!e.active || e.collected || e.carried) continue;
    if (e.type !== 'PickupCrate' && e.type !== 'HeavyCrate' && e.type !== 'Bomb') continue;

    copyVec3(e.prevPos, e.pos);

    const oldLat = getLateral(e.pos, vp);
    const oldDepth = getDepth(e.pos, vp);
    let vLat = getLateral(e.vel, vp);

    if (e.grounded) {
      vLat *= FEZ_CONSTANTS.GROUND_FRICTION;
      if (Math.abs(vLat) < 1e-4) vLat = 0;
    } else {
      vLat *= FEZ_CONSTANTS.AIR_FRICTION;
    }

    e.vel.y = Math.max(-FEZ_CONSTANTS.PICKUP_FALLING_SPEED_LIMIT, e.vel.y - GRAVITY_PER_TICK);

    const latRes = resolveLateralWalls(
      spatial,
      vp,
      oldLat,
      oldLat + vLat,
      e.pos.y,
      oldDepth,
      crateHalfWidth,
      crateHeight,
    );
    if (latRes.hitLeft || latRes.hitRight) {
      vLat = 0;
    }

    const vertRes = resolveVerticalMovement(
      spatial,
      vp,
      latRes.lat,
      e.pos.y,
      e.pos.y + e.vel.y,
      oldDepth,
      crateHalfWidth,
      crateHeight,
      false,
    );

    if (vertRes.grounded) {
      e.vel.y = 0;
      e.grounded = true;
    } else {
      if (vertRes.hitCeiling) e.vel.y = 0;
      e.grounded = false;
    }

    setLateral(e.vel, vp, vLat);
    setDepth(e.vel, vp, 0);
    copyVec3(e.pos, fromOrthoCoords(latRes.lat, vertRes.y, vertRes.depth, vp));
  }
}
