// ============================================================================
// krunked FEZ — Day/Night Cycle, HUD Auto-Fade & Dot Companion Orbit
// ============================================================================

import {
  FEZ_CONSTANTS,
  type DayPhase,
  type DotCompanionState,
  type HudState,
  type OrthoViewpoint,
  type PlayerState,
  type TimeOfDayState,
} from '../contracts/index.ts';
import {
  clamp,
  copyVec3,
  fromOrthoCoords,
  getDepth,
  getLateral,
  lerpVec3,
  TWO_PI,
} from './math3d.ts';

export function createInitialTimeOfDay(): TimeOfDayState {
  return {
    hours: 12.0,
    dayFraction: 0.5,
    phase: 'Day',
    timeFactor: FEZ_CONSTANTS.TIME_FACTOR_DEFAULT,
    frozen: false,
  };
}

export function normalizeDayFraction(dayFraction: number): number {
  const f = dayFraction % 1;
  return f < 0 ? f + 1 : f;
}

export function isInDayPhase(dayFraction: number, phase: DayPhase): boolean {
  const f = normalizeDayFraction(dayFraction);
  const [start, end] = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS[phase];
  if (start <= end) {
    return f >= start && f <= end;
  }
  // Wrapping interval (Night: 0.833333 .. 0.166667)
  return f >= start || f <= end;
}

export function getDayPhaseContribution(dayFraction: number, phase: DayPhase): number {
  const f = normalizeDayFraction(dayFraction);
  const [start, end] = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS[phase];
  let span: number;
  let rel: number;
  if (start <= end) {
    if (f < start || f > end) return 0;
    span = end - start;
    rel = (f - start) / span;
  } else {
    if (f < start && f > end) return 0;
    span = 1 - start + end;
    rel = (f >= start ? f - start : 1 - start + f) / span;
  }
  return Math.sin(clamp(rel, 0, 1) * Math.PI);
}

export function getDayPhase(dayFraction: number): DayPhase {
  const f = normalizeDayFraction(dayFraction);
  const dawnStart = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Dawn[0];
  const dawnEnd = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Dawn[1];
  const duskStart = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Dusk[0];
  const duskEnd = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Dusk[1];
  const nightStart = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Night[0];
  const nightEnd = FEZ_CONSTANTS.DAY_PHASE_FRACTIONS.Night[1];

  // Exact symmetric crossover points derived from FEZ DAY_PHASE_FRACTIONS:
  // Dawn: [0.125 .. 0.25) (3:00-6:00), Day: [0.25 .. 0.75) (6:00-18:00),
  // Dusk: [0.75 .. 0.875) (18:00-21:00), Night: [0.875 .. 1) U [0 .. 0.125) (21:00-3:00)
  const dawnCrossover = (dawnStart + nightEnd) * 0.5;
  const nightCrossover = (nightStart + duskEnd) * 0.5;

  if (f >= dawnCrossover && f < dawnEnd) {
    return 'Dawn';
  }
  if (f >= dawnEnd && f < duskStart) {
    return 'Day';
  }
  if (f >= duskStart && f < nightCrossover) {
    return 'Dusk';
  }
  return 'Night';
}

export function setTimeOfDayHours(
  timeOfDay: TimeOfDayState,
  hours: number,
  frozen?: boolean,
): void {
  const wrapped = ((hours % 24) + 24) % 24;
  timeOfDay.hours = wrapped;
  timeOfDay.dayFraction = wrapped / 24;
  timeOfDay.phase = getDayPhase(timeOfDay.dayFraction);
  if (frozen !== undefined) {
    timeOfDay.frozen = frozen;
  }
}

export function updateTimeOfDay(timeOfDay: TimeOfDayState, dt: number): void {
  if (!timeOfDay.frozen) {
    const deltaHours = (dt * timeOfDay.timeFactor) / 3600;
    const wrapped = (((timeOfDay.hours + deltaHours) % 24) + 24) % 24;
    timeOfDay.hours = wrapped;
  }
  timeOfDay.dayFraction = normalizeDayFraction(timeOfDay.hours / 24);
  timeOfDay.phase = getDayPhase(timeOfDay.dayFraction);
}

export function createInitialHudState(): HudState {
  return {
    visibilityTimer: FEZ_CONSTANTS.HUD_TIMINGS.visibleSec,
    alpha: 1,
    lastCollectLabel: '',
  };
}

export function triggerHudReveal(hud: HudState, label?: string): void {
  hud.visibilityTimer = FEZ_CONSTANTS.HUD_TIMINGS.visibleSec;
  if (label !== undefined) {
    hud.lastCollectLabel = label;
  }
}

export function updateHud(hud: HudState, dt: number): void {
  const { fadeInSec, fadeOutSec } = FEZ_CONSTANTS.HUD_TIMINGS;
  if (hud.visibilityTimer > 0) {
    hud.visibilityTimer = Math.max(0, hud.visibilityTimer - dt);
    hud.alpha = Math.min(1, hud.alpha + dt / fadeInSec);
  } else if (hud.alpha > 0) {
    hud.alpha = Math.max(0, hud.alpha - dt / fadeOutSec);
  }
}

export function createInitialDotState(spawnPos: Readonly<{ x: number; y: number; z: number }>): DotCompanionState {
  const initial = { x: spawnPos.x - 1.1, y: spawnPos.y + 1.5, z: spawnPos.z + 0.35 };
  return {
    pos: { ...initial },
    prevPos: { ...initial },
    orbitAngle: 0,
    speaking: false,
    message: '',
    messageTimer: 0,
  };
}

export function updateDotCompanion(
  dot: DotCompanionState,
  player: Readonly<PlayerState>,
  viewpoint: OrthoViewpoint,
  dt: number,
): void {
  copyVec3(dot.prevPos, dot.pos);
  dot.orbitAngle = (dot.orbitAngle + dt * 1.8) % TWO_PI;

  const pLat = getLateral(player.pos, viewpoint);
  const pDepth = getDepth(player.pos, viewpoint);

  const targetLat = pLat - player.facing * 1.15 + Math.cos(dot.orbitAngle) * 0.22;
  const targetY = player.pos.y + 1.55 + Math.sin(dot.orbitAngle * 1.5) * 0.24;
  const targetDepth = pDepth + 0.35 + Math.sin(dot.orbitAngle) * 0.18;

  const target = fromOrthoCoords(targetLat, targetY, targetDepth, viewpoint);
  const followAlpha = 1 - Math.exp(-6.5 * dt);
  const nextPos = lerpVec3(dot.pos, target, followAlpha);
  copyVec3(dot.pos, nextPos);

  if (dot.messageTimer > 0) {
    dot.messageTimer = Math.max(0, dot.messageTimer - dt);
    if (dot.messageTimer <= 0) {
      dot.speaking = false;
      dot.message = '';
    }
  }
}
