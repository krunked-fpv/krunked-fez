// ============================================================================
// krunked FEZ — Universal Baseline-Calibrated Gamepad Driver
// Supports Xbox, PlayStation, Switch, AND Tesla in-car Chromium / Linux evdev
// controllers whose triggers rest at -1.0 instead of 0.0.
// ============================================================================

import type {
  GamepadGlyphStyle,
  GamepadSnapshot,
  HapticKind,
  InputFrame,
} from '../contracts/index.ts';

export const TRIGGER_PRESS_THRESHOLD = 0.45;
export const TRIGGER_RELEASE_THRESHOLD = 0.25;
export const DEFAULT_GAMEPAD_DEADZONE = 0.18;
export const BASELINE_REFINE_SAMPLES = 12;
export const BASELINE_REFINE_MAX_DELTA = 0.08;

export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value: number;
}

export interface GamepadHapticActuatorLike {
  playEffect?: (
    type: string,
    params: {
      startDelay?: number;
      duration: number;
      weakMagnitude: number;
      strongMagnitude: number;
    },
  ) => Promise<unknown> | unknown;
}

export interface GamepadLike {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly mapping?: string;
  readonly axes: readonly number[];
  readonly buttons: readonly GamepadButtonLike[];
  readonly vibrationActuator?: GamepadHapticActuatorLike | null;
}

export interface GamepadSample extends Omit<InputFrame, 'device'> {
  hasActivity: boolean;
}

export interface GamepadDriverOptions {
  target?: EventTarget | null;
  getGamepads?: () => ArrayLike<GamepadLike | null>;
  deadzone?: number;
  hapticsEnabled?: boolean;
}

/**
 * Pure, unit-testable axis baseline calibrator.
 * - Captures initial resting axis values upon connection.
 * - Refines baselines over the first 12 samples whenever |raw - baseline| < 0.08.
 * - Normalizes Linux / DirectInput / Tesla Chromium -1.0 resting triggers cleanly to [0, 1].
 */
export class AxisBaselineCalibrator {
  private readonly refineSamples: number;
  private readonly maxDelta: number;
  private baselines: number[] = [];
  private sampleCounts: number[] = [];

  constructor(
    refineSamples: number = BASELINE_REFINE_SAMPLES,
    maxDelta: number = BASELINE_REFINE_MAX_DELTA,
  ) {
    this.refineSamples = Math.max(1, refineSamples);
    this.maxDelta = Math.max(0.001, maxDelta);
  }

  public reset(): void {
    this.baselines = [];
    this.sampleCounts = [];
  }

  public update(axes: readonly number[]): void {
    for (let i = 0; i < axes.length; i += 1) {
      const raw = Number.isFinite(axes[i]) ? axes[i] : 0;
      if (i >= this.baselines.length) {
        this.baselines.push(raw);
        this.sampleCounts.push(1);
        continue;
      }
      const count = this.sampleCounts[i];
      if (count < this.refineSamples) {
        const current = this.baselines[i];
        if (Math.abs(raw - current) < this.maxDelta) {
          const nextCount = count + 1;
          this.sampleCounts[i] = nextCount;
          this.baselines[i] = current + (raw - current) / nextCount;
        }
      }
    }
  }

  public getBaseline(axisIndex: number): number {
    return this.baselines[axisIndex] ?? 0;
  }

  public getBaselines(): number[] {
    return this.baselines.slice();
  }

  public getSampleCount(axisIndex: number): number {
    return this.sampleCounts[axisIndex] ?? 0;
  }

  public isCalibrated(): boolean {
    return this.baselines.length > 0;
  }

  public isRefined(): boolean {
    if (this.baselines.length === 0) {
      return false;
    }
    for (let i = 0; i < this.sampleCounts.length; i += 1) {
      if (this.sampleCounts[i] < this.refineSamples) {
        return false;
      }
    }
    return true;
  }

  /**
   * Normalizes a trigger raw reading given its calibrated resting baseline.
   * - If baseline < -0.5 (e.g. Linux / DirectInput / Tesla Chromium resting at -1.0),
   *   normalizes (raw - baseline) / (1.0 - baseline) into [0, 1].
   * - Otherwise normalizes (raw - baseline) / (1.0 - baseline) into [0, 1] for 0-resting triggers.
   */
  public readTrigger(raw: number, baseline: number): number {
    return AxisBaselineCalibrator.readTrigger(raw, baseline);
  }

  public static readTrigger(raw: number, baseline: number): number {
    if (!Number.isFinite(raw)) {
      return 0;
    }
    const safeBaseline = Number.isFinite(baseline) ? baseline : 0;

    if (safeBaseline < -0.5) {
      const span = 1.0 - safeBaseline;
      if (span <= 1e-6) {
        return 0;
      }
      const norm = (raw - safeBaseline) / span;
      if (norm <= 0.03) {
        return 0;
      }
      return norm >= 1 ? 1 : norm;
    }

    if (safeBaseline > 0.5) {
      // Rare inverted axis resting at +1.0 and pulling down to -1.0
      const span = safeBaseline + 1.0;
      if (span <= 1e-6) {
        return 0;
      }
      const norm = (safeBaseline - raw) / span;
      if (norm <= 0.03) {
        return 0;
      }
      return norm >= 1 ? 1 : norm;
    }

    const span = Math.max(1e-6, 1.0 - safeBaseline);
    const norm = (raw - safeBaseline) / span;
    if (norm <= 0.03) {
      return 0;
    }
    return norm >= 1 ? 1 : norm;
  }

  /**
   * Reads a centered stick axis relative to its calibrated baseline.
   * If an axis has a trigger-like baseline (|baseline| > 0.5), returns 0 so
   * resting -1.0 triggers never leak into stick movement or look drift.
   */
  public readStickAxis(axisIndex: number, raw: number): number {
    if (!Number.isFinite(raw)) {
      return 0;
    }
    const baseline = this.getBaseline(axisIndex);
    if (Math.abs(baseline) > 0.5) {
      return 0;
    }
    const centered = raw - baseline;
    if (centered < -1) return -1;
    if (centered > 1) return 1;
    return centered;
  }
}

export class TriggerHysteresis {
  private held = false;
  private readonly pressThreshold: number;
  private readonly releaseThreshold: number;

  constructor(
    pressThreshold: number = TRIGGER_PRESS_THRESHOLD,
    releaseThreshold: number = TRIGGER_RELEASE_THRESHOLD,
  ) {
    this.pressThreshold = pressThreshold;
    this.releaseThreshold = releaseThreshold;
  }

  public update(normalized: number): { held: boolean; pressed: boolean } {
    const prev = this.held;
    if (!this.held && normalized >= this.pressThreshold) {
      this.held = true;
    } else if (this.held && normalized <= this.releaseThreshold) {
      this.held = false;
    }
    return { held: this.held, pressed: this.held && !prev };
  }

  public isHeld(): boolean {
    return this.held;
  }

  public reset(): void {
    this.held = false;
  }
}

export function applyRadialDeadzone(
  x: number,
  y: number,
  deadzone: number = DEFAULT_GAMEPAD_DEADZONE,
): { x: number; y: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const dz = Math.max(0, Math.min(0.95, Number.isFinite(deadzone) ? deadzone : DEFAULT_GAMEPAD_DEADZONE));
  const mag = Math.hypot(safeX, safeY);
  if (mag <= dz || mag <= 1e-6) {
    return { x: 0, y: 0 };
  }
  const clampedMag = Math.min(1, mag);
  const rescaled = (clampedMag - dz) / (1 - dz);
  return {
    x: (safeX / mag) * rescaled,
    y: (safeY / mag) * rescaled,
  };
}

export function detectGamepadGlyphStyle(id: string): GamepadGlyphStyle {
  const lower = (id ?? '').toLowerCase();
  if (
    lower.includes('playstation') ||
    lower.includes('dualshock') ||
    lower.includes('dualsense') ||
    lower.includes('ps3') ||
    lower.includes('ps4') ||
    lower.includes('ps5') ||
    lower.includes('054c') ||
    lower.includes('wireless controller')
  ) {
    return 'playstation';
  }
  if (
    lower.includes('nintendo') ||
    lower.includes('switch') ||
    lower.includes('joy-con') ||
    lower.includes('joycon') ||
    lower.includes('pro controller') ||
    lower.includes('057e')
  ) {
    return 'switch';
  }
  if (
    lower.includes('xbox') ||
    lower.includes('xinput') ||
    lower.includes('x-box') ||
    lower.includes('microsoft') ||
    lower.includes('045e') ||
    lower.includes('0e6f') ||
    lower.includes('24c6')
  ) {
    return 'xbox';
  }
  return 'generic';
}

const HAPTIC_PROFILES: Readonly<
  Record<HapticKind, { duration: number; strongMagnitude: number; weakMagnitude: number }>
> = {
  light: { duration: 40, strongMagnitude: 0.12, weakMagnitude: 0.25 },
  medium: { duration: 90, strongMagnitude: 0.35, weakMagnitude: 0.5 },
  heavy: { duration: 180, strongMagnitude: 0.75, weakMagnitude: 0.85 },
  rotate: { duration: 65, strongMagnitude: 0.22, weakMagnitude: 0.38 },
  collect: { duration: 120, strongMagnitude: 0.4, weakMagnitude: 0.7 },
};

function defaultGetGamepads(): ArrayLike<GamepadLike | null> {
  if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
    try {
      return navigator.getGamepads() as unknown as ArrayLike<GamepadLike | null>;
    } catch {
      return [];
    }
  }
  return [];
}

function readButtonPressed(buttons: readonly GamepadButtonLike[], index: number): boolean {
  const btn = buttons[index];
  if (!btn) return false;
  return Boolean(btn.pressed) || (Number.isFinite(btn.value) && btn.value >= 0.5);
}

function readButtonValue(buttons: readonly GamepadButtonLike[], index: number): number {
  const btn = buttons[index];
  if (!btn) return 0;
  if (Number.isFinite(btn.value)) {
    return btn.value;
  }
  return btn.pressed ? 1 : 0;
}

export class GamepadDriver {
  private readonly target: EventTarget | null;
  private readonly getGamepadsFn: () => ArrayLike<GamepadLike | null>;
  private deadzone: number;
  private hapticsEnabled: boolean;

  private activePadKey: string | null = null;
  private activePadIndex: number = -1;
  private activePadName = '';
  private activeGlyphStyle: GamepadGlyphStyle = 'generic';
  private connected = false;

  private readonly axisCalibrator = new AxisBaselineCalibrator();
  private readonly triggerButtonCalibrator = new AxisBaselineCalibrator();
  private readonly ltHysteresis = new TriggerHysteresis();
  private readonly rtHysteresis = new TriggerHysteresis();

  private prevJump = false;
  private prevAction = false;
  private prevLB = false;
  private prevRB = false;
  private prevMap = false;
  private prevInventory = false;
  private prevFirstPerson = false;
  private prevPause = false;

  private disposed = false;
  private readonly boundConnected: EventListener;
  private readonly boundDisconnected: EventListener;

  constructor(options: GamepadDriverOptions = {}) {
    this.target =
      options.target !== undefined
        ? options.target
        : typeof window !== 'undefined'
          ? window
          : null;
    this.getGamepadsFn = options.getGamepads ?? defaultGetGamepads;
    this.deadzone = this.clampDeadzone(options.deadzone ?? DEFAULT_GAMEPAD_DEADZONE);
    this.hapticsEnabled = options.hapticsEnabled ?? true;

    this.boundConnected = (e: Event) => {
      const gp = (e as { gamepad?: GamepadLike }).gamepad;
      if (gp && gp.connected) {
        this.bindGamepad(gp);
      }
    };
    this.boundDisconnected = (e: Event) => {
      const gp = (e as { gamepad?: GamepadLike }).gamepad;
      if (!gp || gp.index === this.activePadIndex) {
        this.clearGamepad();
      }
    };

    if (this.target) {
      this.target.addEventListener('gamepadconnected', this.boundConnected);
      this.target.addEventListener('gamepaddisconnected', this.boundDisconnected);
    }
  }

  private clampDeadzone(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_GAMEPAD_DEADZONE;
    return Math.max(0.02, Math.min(0.85, value));
  }

  private bindGamepad(gp: GamepadLike): void {
    const key = `${gp.index}:${gp.id}`;
    if (this.activePadKey === key && this.connected) {
      return;
    }
    this.activePadKey = key;
    this.activePadIndex = gp.index;
    this.activePadName = gp.id;
    this.activeGlyphStyle = detectGamepadGlyphStyle(gp.id);
    this.connected = true;

    this.axisCalibrator.reset();
    this.triggerButtonCalibrator.reset();
    this.ltHysteresis.reset();
    this.rtHysteresis.reset();
    this.resetPrevButtons();

    if (gp.axes.length > 0) {
      this.axisCalibrator.update(gp.axes);
    }
    this.updateTriggerButtonBaselines(gp.buttons);
  }

  private clearGamepad(): void {
    this.activePadKey = null;
    this.activePadIndex = -1;
    this.activePadName = '';
    this.activeGlyphStyle = 'generic';
    this.connected = false;
    this.axisCalibrator.reset();
    this.triggerButtonCalibrator.reset();
    this.ltHysteresis.reset();
    this.rtHysteresis.reset();
    this.resetPrevButtons();
  }

  private resetPrevButtons(): void {
    this.prevJump = false;
    this.prevAction = false;
    this.prevLB = false;
    this.prevRB = false;
    this.prevMap = false;
    this.prevInventory = false;
    this.prevFirstPerson = false;
    this.prevPause = false;
  }

  private updateTriggerButtonBaselines(buttons: readonly GamepadButtonLike[]): void {
    const rawLT = readButtonValue(buttons, 6);
    const rawRT = readButtonValue(buttons, 7);
    // Avoid mistaking a held digital trigger (1.0) on first sample for a resting baseline
    const safeLT = !this.triggerButtonCalibrator.isCalibrated() && rawLT > 0.35 ? 0 : rawLT;
    const safeRT = !this.triggerButtonCalibrator.isCalibrated() && rawRT > 0.35 ? 0 : rawRT;
    this.triggerButtonCalibrator.update([safeLT, safeRT]);
  }

  private findActiveGamepad(): GamepadLike | null {
    const pads = this.getGamepadsFn();
    if (!pads || pads.length === 0) {
      return null;
    }
    if (this.activePadIndex >= 0 && this.activePadIndex < pads.length) {
      const existing = pads[this.activePadIndex];
      if (existing && existing.connected) {
        return existing;
      }
    }
    for (let i = 0; i < pads.length; i += 1) {
      const pad = pads[i];
      if (pad && pad.connected) {
        return pad;
      }
    }
    return null;
  }

  private emptySample(): GamepadSample {
    return {
      moveX: 0,
      moveY: 0,
      lookX: 0,
      lookY: 0,
      jumpHeld: false,
      jumpPressed: false,
      actionHeld: false,
      actionPressed: false,
      rotateLeftPressed: false,
      rotateRightPressed: false,
      mapPressed: false,
      inventoryPressed: false,
      firstPersonPressed: false,
      pausePressed: false,
      zoomInPressed: false,
      zoomOutPressed: false,
      hasActivity: false,
    };
  }

  public sampleFrame(_dtSec: number = 1 / 60): GamepadSample {
    if (this.disposed) {
      return this.emptySample();
    }
    const gp = this.findActiveGamepad();
    if (!gp) {
      if (this.connected) {
        this.clearGamepad();
      }
      return this.emptySample();
    }

    const key = `${gp.index}:${gp.id}`;
    if (this.activePadKey !== key) {
      this.bindGamepad(gp);
    } else {
      if (gp.axes.length > 0) {
        this.axisCalibrator.update(gp.axes);
      }
      this.updateTriggerButtonBaselines(gp.buttons);
    }

    const axes = gp.axes;
    const buttons = gp.buttons;

    // Detect Linux/DirectInput/Tesla trigger-axis layouts cleanly:
    // Layout 2/5: axes[2] & axes[5] rest at -1.0; Right Stick is axes[3], axes[4].
    // Layout 4/5: axes[4] & axes[5] rest at -1.0 (or exist as 6-axis triggers); Right Stick is axes[2], axes[3].
    const base2 = this.axisCalibrator.getBaseline(2);
    const base4 = this.axisCalibrator.getBaseline(4);
    const base5 = this.axisCalibrator.getBaseline(5);

    const isAxis25TriggerLayout = axes.length >= 6 && base2 < -0.5 && base5 < -0.5;
    const isAxis45TriggerLayout =
      !isAxis25TriggerLayout && axes.length >= 6 && (base4 < -0.5 || base5 < -0.5);
    const hasExtraZeroTriggers =
      !isAxis25TriggerLayout &&
      !isAxis45TriggerLayout &&
      axes.length >= 6 &&
      gp.mapping !== 'standard';

    // Left stick (axes 0, 1) — invert Y so pushing UP produces +1
    const rawLX = axes.length > 0 ? this.axisCalibrator.readStickAxis(0, axes[0]) : 0;
    const rawLY = axes.length > 1 ? -this.axisCalibrator.readStickAxis(1, axes[1]) : 0;
    const leftStick = applyRadialDeadzone(rawLX, rawLY, this.deadzone);

    // Right stick (axes 3, 4 on 2/5 layout; axes 2, 3 otherwise)
    const rxIdx = isAxis25TriggerLayout ? 3 : 2;
    const ryIdx = isAxis25TriggerLayout ? 4 : 3;
    const rawRX = axes.length > rxIdx ? this.axisCalibrator.readStickAxis(rxIdx, axes[rxIdx]) : 0;
    const rawRY = axes.length > ryIdx ? -this.axisCalibrator.readStickAxis(ryIdx, axes[ryIdx]) : 0;
    const rightStick = applyRadialDeadzone(rawRX, rawRY, this.deadzone);

    // D-pad buttons (standard indices 12=Up, 13=Down, 14=Left, 15=Right)
    const dpadUp = readButtonPressed(buttons, 12);
    const dpadDown = readButtonPressed(buttons, 13);
    const dpadLeft = readButtonPressed(buttons, 14);
    const dpadRight = readButtonPressed(buttons, 15);
    let dpadX = (dpadRight ? 1 : 0) - (dpadLeft ? 1 : 0);
    let dpadY = (dpadUp ? 1 : 0) - (dpadDown ? 1 : 0);

    // Optional Linux hat axes [6, 7] when resting near 0
    if (dpadX === 0 && dpadY === 0 && axes.length >= 8) {
      const hatX = this.axisCalibrator.readStickAxis(6, axes[6]);
      const hatY = -this.axisCalibrator.readStickAxis(7, axes[7]);
      if (Math.abs(hatX) >= 0.5) dpadX = hatX > 0 ? 1 : -1;
      if (Math.abs(hatY) >= 0.5) dpadY = hatY > 0 ? 1 : -1;
    }

    const moveX = dpadX !== 0 ? dpadX : leftStick.x;
    const moveY = dpadY !== 0 ? dpadY : leftStick.y;

    // Triggers (normalized to [0, 1] with baseline calibration + hysteresis)
    const btnLTNorm = this.triggerButtonCalibrator.readTrigger(
      readButtonValue(buttons, 6),
      this.triggerButtonCalibrator.getBaseline(0),
    );
    const btnRTNorm = this.triggerButtonCalibrator.readTrigger(
      readButtonValue(buttons, 7),
      this.triggerButtonCalibrator.getBaseline(1),
    );

    let axisLTNorm = 0;
    let axisRTNorm = 0;
    if (isAxis25TriggerLayout) {
      axisLTNorm = this.axisCalibrator.readTrigger(axes[2], base2);
      axisRTNorm = this.axisCalibrator.readTrigger(axes[5], base5);
    } else if (isAxis45TriggerLayout || hasExtraZeroTriggers) {
      axisLTNorm = this.axisCalibrator.readTrigger(axes[4], base4);
      axisRTNorm = this.axisCalibrator.readTrigger(axes[5], base5);
    } else {
      // Handle single asymmetric -1.0 trigger on axis 2, 4, or 5
      if (axes.length > 2 && base2 < -0.5) {
        axisLTNorm = Math.max(axisLTNorm, this.axisCalibrator.readTrigger(axes[2], base2));
      }
      if (axes.length > 4 && base4 < -0.5) {
        axisLTNorm = Math.max(axisLTNorm, this.axisCalibrator.readTrigger(axes[4], base4));
      }
      if (axes.length > 5 && base5 < -0.5) {
        axisRTNorm = Math.max(axisRTNorm, this.axisCalibrator.readTrigger(axes[5], base5));
      }
    }

    const ltValue = Math.max(btnLTNorm, axisLTNorm);
    const rtValue = Math.max(btnRTNorm, axisRTNorm);
    const ltState = this.ltHysteresis.update(ltValue);
    const rtState = this.rtHysteresis.update(rtValue);

    // Bumpers LB/RB (buttons 4 / 5) with edge detection
    const lbHeld = readButtonPressed(buttons, 4);
    const rbHeld = readButtonPressed(buttons, 5);
    const lbPressed = lbHeld && !this.prevLB;
    const rbPressed = rbHeld && !this.prevRB;
    this.prevLB = lbHeld;
    this.prevRB = rbHeld;

    const rotateLeftPressed = ltState.pressed || lbPressed;
    const rotateRightPressed = rtState.pressed || rbPressed;

    // Face & system buttons
    const jumpHeld = readButtonPressed(buttons, 0);
    const actionHeld = readButtonPressed(buttons, 2) || readButtonPressed(buttons, 1);
    const mapHeld = readButtonPressed(buttons, 8);
    const inventoryHeld = readButtonPressed(buttons, 3);
    const firstPersonHeld = readButtonPressed(buttons, 10) || readButtonPressed(buttons, 11);
    const pauseHeld = readButtonPressed(buttons, 9);

    const jumpPressed = jumpHeld && !this.prevJump;
    const actionPressed = actionHeld && !this.prevAction;
    const mapPressed = mapHeld && !this.prevMap;
    const inventoryPressed = inventoryHeld && !this.prevInventory;
    const firstPersonPressed = firstPersonHeld && !this.prevFirstPerson;
    const pausePressed = pauseHeld && !this.prevPause;

    this.prevJump = jumpHeld;
    this.prevAction = actionHeld;
    this.prevMap = mapHeld;
    this.prevInventory = inventoryHeld;
    this.prevFirstPerson = firstPersonHeld;
    this.prevPause = pauseHeld;

    const hasActivity =
      Math.abs(moveX) > 0 ||
      Math.abs(moveY) > 0 ||
      Math.abs(rightStick.x) > 0 ||
      Math.abs(rightStick.y) > 0 ||
      jumpHeld ||
      actionHeld ||
      lbHeld ||
      rbHeld ||
      ltState.held ||
      rtState.held ||
      mapHeld ||
      inventoryHeld ||
      firstPersonHeld ||
      pauseHeld;

    return {
      moveX,
      moveY,
      lookX: rightStick.x,
      lookY: rightStick.y,
      jumpHeld,
      jumpPressed,
      actionHeld,
      actionPressed,
      rotateLeftPressed,
      rotateRightPressed,
      mapPressed,
      inventoryPressed,
      firstPersonPressed,
      pausePressed,
      zoomInPressed: false,
      zoomOutPressed: false,
      hasActivity,
    };
  }

  public setDeadzone(deadzone: number): void {
    this.deadzone = this.clampDeadzone(deadzone);
  }

  public getDeadzone(): number {
    return this.deadzone;
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = Boolean(enabled);
  }

  public triggerHaptic(kind: HapticKind): void {
    if (!this.hapticsEnabled || this.disposed) {
      return;
    }
    const gp = this.findActiveGamepad();
    const actuator = gp?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== 'function') {
      return;
    }
    const profile = HAPTIC_PROFILES[kind] ?? HAPTIC_PROFILES.light;
    try {
      const result = actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: profile.duration,
        strongMagnitude: profile.strongMagnitude,
        weakMagnitude: profile.weakMagnitude,
      });
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        void (result as Promise<unknown>).catch(() => {});
      }
    } catch {
      // Safely ignore unsupported haptic backends
    }
  }

  public getSnapshot(): GamepadSnapshot {
    return {
      connected: this.connected,
      name: this.activePadName,
      glyphStyle: this.activeGlyphStyle,
      calibrated: this.axisCalibrator.isCalibrated(),
      axisBaselines: this.axisCalibrator.getBaselines(),
      deadzone: this.deadzone,
    };
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.clearGamepad();
    if (this.target) {
      this.target.removeEventListener('gamepadconnected', this.boundConnected);
      this.target.removeEventListener('gamepaddisconnected', this.boundDisconnected);
    }
  }
}
