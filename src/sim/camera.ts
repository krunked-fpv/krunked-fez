// ============================================================================
// krunked FEZ — Orthographic Rotation Spline, Camera Follow & First-Person Look
// ============================================================================

import {
  FEZ_CONSTANTS,
  type CameraState,
  type FirstPersonState,
  type InputFrame,
  type LevelDef,
  type OrthoViewpoint,
  type SimState,
  type Vec3,
  type ViewRotationState,
} from '../contracts/index.ts';
import {
  clamp,
  copyVec3,
  DEG_TO_RAD,
  easeInOutCubic,
  fromOrthoCoords,
  getDepth,
  getLateral,
  HALF_PI,
  lerp,
  rotateViewpoint,
  viewpointToYaw,
} from './math3d.ts';

const FP_MAX_ANGLE_RAD = FEZ_CONSTANTS.FIRST_PERSON_FOV_DEG * DEG_TO_RAD;
const FP_LOOK_SPEED = 2.1; // rad/s
const PAN_MAX_TRILES = 3.0;

export function createInitialViewRotation(vp: OrthoViewpoint): ViewRotationState {
  const yaw = viewpointToYaw(vp);
  return {
    active: false,
    fromViewpoint: vp,
    toViewpoint: vp,
    fromYaw: yaw,
    toYaw: yaw,
    currentYaw: yaw,
    progress: 0,
    direction: 0,
    queue: [],
  };
}

export function createInitialFirstPerson(vp: OrthoViewpoint): FirstPersonState {
  return {
    active: false,
    yaw: viewpointToYaw(vp),
    pitch: 0,
  };
}

export function createInitialCamera(spawn: Readonly<Vec3>): CameraState {
  const center: Vec3 = {
    x: spawn.x,
    y: spawn.y + FEZ_CONSTANTS.CAMERA_FOLLOW.verticalOffset,
    z: spawn.z,
  };
  return {
    center: { ...center },
    prevCenter: { ...center },
    viewableWidth: FEZ_CONSTANTS.DEFAULT_VIEWABLE_WIDTH,
    zoom: 1,
    shakeTimer: 0,
    shakeIntensity: 0,
    panOffset: { x: 0, y: 0 },
  };
}

function beginRotationTransition(state: SimState, dir: -1 | 1): void {
  const vr = state.viewRotation;
  const fromVp = state.viewpoint;
  const toVp = rotateViewpoint(fromVp, dir);
  const fromYaw = viewpointToYaw(fromVp);

  vr.active = true;
  vr.fromViewpoint = fromVp;
  vr.toViewpoint = toVp;
  vr.fromYaw = fromYaw;
  vr.toYaw = fromYaw + dir * HALF_PI;
  vr.currentYaw = fromYaw;
  vr.progress = 0;
  vr.direction = dir;

  recomputeTargetViewpoint(state);
  state.events.push({
    type: 'rotate_start',
    from: fromVp,
    to: toVp,
    direction: dir,
  });
}

function recomputeTargetViewpoint(state: SimState): void {
  const vr = state.viewRotation;
  let vp: OrthoViewpoint = vr.active ? vr.toViewpoint : state.viewpoint;
  for (let i = 0; i < vr.queue.length; i++) {
    vp = rotateViewpoint(vp, vr.queue[i]!);
  }
  state.targetViewpoint = vp;
}

export function queueViewRotation(state: SimState, level: LevelDef, dir: -1 | 1): boolean {
  if (level.is2DOnly || state.firstPerson.active) {
    return false;
  }
  const vr = state.viewRotation;
  if (!vr.active) {
    beginRotationTransition(state, dir);
    return true;
  }
  if (vr.queue.length >= FEZ_CONSTANTS.MAX_ROTATION_QUEUE) {
    return false;
  }
  vr.queue.push(dir);
  recomputeTargetViewpoint(state);
  return true;
}

export function snapViewpointImmediate(state: SimState, vp: OrthoViewpoint): void {
  const yaw = viewpointToYaw(vp);
  state.viewpoint = vp;
  state.targetViewpoint = vp;
  const vr = state.viewRotation;
  vr.active = false;
  vr.fromViewpoint = vp;
  vr.toViewpoint = vp;
  vr.fromYaw = yaw;
  vr.toYaw = yaw;
  vr.currentYaw = yaw;
  vr.progress = 0;
  vr.direction = 0;
  vr.queue.length = 0;
}

export function updateViewRotation(state: SimState, dt: number): boolean {
  const vr = state.viewRotation;
  if (!vr.active) {
    return false;
  }

  vr.progress = Math.min(1, vr.progress + dt / FEZ_CONSTANTS.ROTATION_TRANSITION_SEC);
  const eased = easeInOutCubic(vr.progress);
  vr.currentYaw = lerp(vr.fromYaw, vr.toYaw, eased);

  if (vr.progress >= 1 - 1e-6) {
    state.viewpoint = vr.toViewpoint;
    const settledYaw = viewpointToYaw(state.viewpoint);
    vr.active = false;
    vr.fromViewpoint = state.viewpoint;
    vr.toViewpoint = state.viewpoint;
    vr.fromYaw = settledYaw;
    vr.toYaw = settledYaw;
    vr.currentYaw = settledYaw;
    vr.progress = 0;
    vr.direction = 0;

    state.events.push({
      type: 'rotate_complete',
      viewpoint: state.viewpoint,
    });

    if (vr.queue.length > 0) {
      const nextDir = vr.queue.shift()!;
      beginRotationTransition(state, nextDir);
    } else {
      state.targetViewpoint = state.viewpoint;
    }
    return true;
  }

  return false;
}

export function updateFirstPerson(state: SimState, input: InputFrame, dt: number): void {
  const fp = state.firstPerson;
  if (input.firstPersonPressed && !state.viewRotation.active) {
    if (fp.active) {
      fp.active = false;
      fp.pitch = 0;
      fp.yaw = viewpointToYaw(state.viewpoint);
      return;
    }
    if (state.player.grounded && state.player.action !== 'Suffer') {
      fp.active = true;
      fp.yaw = viewpointToYaw(state.viewpoint);
      fp.pitch = 0;
      return;
    }
  }

  if (!fp.active) {
    return;
  }

  const baseYaw = viewpointToYaw(state.viewpoint);
  const yawInput = Math.abs(input.lookX) > 0.05 ? input.lookX : input.moveX;
  const pitchInput = Math.abs(input.lookY) > 0.05 ? input.lookY : input.moveY;

  const relYaw = clamp(fp.yaw - baseYaw - yawInput * FP_LOOK_SPEED * dt, -FP_MAX_ANGLE_RAD, FP_MAX_ANGLE_RAD);
  fp.yaw = baseYaw + relYaw;
  fp.pitch = clamp(fp.pitch + pitchInput * FP_LOOK_SPEED * dt, -FP_MAX_ANGLE_RAD, FP_MAX_ANGLE_RAD);
}

export function updateCamera(state: SimState, input: InputFrame, dt: number): void {
  const cam = state.camera;
  const player = state.player;
  const vp = state.viewpoint;

  copyVec3(cam.prevCenter, cam.center);

  if (cam.shakeTimer > 0) {
    cam.shakeTimer = Math.max(0, cam.shakeTimer - dt);
    if (cam.shakeTimer <= 0) {
      cam.shakeIntensity = 0;
    }
  }

  // Right-stick look pan when in orthographic gameplay
  if (!state.firstPerson.active) {
    const targetPanX = clamp(input.lookX, -1, 1) * PAN_MAX_TRILES;
    const targetPanY = clamp(input.lookY, -1, 1) * PAN_MAX_TRILES;
    const panAlpha = 1 - Math.exp(-8 * dt);
    cam.panOffset.x = lerp(cam.panOffset.x, targetPanX, panAlpha);
    cam.panOffset.y = lerp(cam.panOffset.y, targetPanY, panAlpha);
    if (Math.abs(cam.panOffset.x) < 1e-4) cam.panOffset.x = 0;
    if (Math.abs(cam.panOffset.y) < 1e-4) cam.panOffset.y = 0;
  } else {
    cam.panOffset.x = 0;
    cam.panOffset.y = 0;
  }

  const { trilesBeforeScreenMove, verticalOffset, interpBase } = FEZ_CONSTANTS.CAMERA_FOLLOW;
  const alpha = 1 - Math.pow(interpBase, dt);

  const playerLat = getLateral(player.pos, vp);
  const playerDepth = getDepth(player.pos, vp);
  const camLat = getLateral(cam.center, vp);
  const camDepth = getDepth(cam.center, vp);

  // Horizontal deadzone: camera only tracks when player moves beyond trilesBeforeScreenMove
  let desiredLat = camLat;
  const deltaLat = playerLat - camLat;
  if (Math.abs(deltaLat) > trilesBeforeScreenMove) {
    desiredLat = playerLat - Math.sign(deltaLat) * trilesBeforeScreenMove;
  }

  // Vertical target with FEZ free-fall camera pan-up / follow-end limits
  const fallDist = player.grounded ? 0 : Math.max(0, player.fallStartY - player.pos.y);
  let desiredY = player.pos.y + verticalOffset;
  if (fallDist >= FEZ_CONSTANTS.FREEFALL_THRESHOLDS.camFollowEnd) {
    desiredY = cam.center.y;
  } else if (fallDist >= FEZ_CONSTANTS.FREEFALL_THRESHOLDS.camPanUp) {
    const panProgress = clamp(
      (fallDist - FEZ_CONSTANTS.FREEFALL_THRESHOLDS.camPanUp) /
        (FEZ_CONSTANTS.FREEFALL_THRESHOLDS.camFollowEnd - FEZ_CONSTANTS.FREEFALL_THRESHOLDS.camPanUp),
      0,
      1,
    );
    desiredY = player.pos.y + verticalOffset - panProgress * 2.5;
  }

  const nextLat = lerp(camLat, desiredLat, alpha);
  const nextY = lerp(cam.center.y, desiredY, alpha);
  const nextDepth = lerp(camDepth, playerDepth, alpha);

  const nextCenter = fromOrthoCoords(nextLat, nextY, nextDepth, vp);
  copyVec3(cam.center, nextCenter);
}
