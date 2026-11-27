// ============================================================================
// krunked FEZ — Unified InputManager
// Orchestrates KeyboardDriver, baseline-calibrated GamepadDriver, and strictly
// touch-activated TouchOverlay behind the shared InputController contract.
// ============================================================================

import type {
  GamepadSnapshot,
  HapticKind,
  InputController,
  InputDeviceKind,
  InputFrame,
  TouchOverlaySnapshot,
} from '../contracts/index.ts';
import { GamepadDriver, type GamepadDriverOptions } from './GamepadDriver.ts';
import { KeyboardDriver, type KeyboardDriverOptions } from './KeyboardDriver.ts';
import {
  TouchOverlay,
  type TouchContainerLike,
  type TouchOverlayOptions,
} from './TouchOverlay.ts';

export interface InputManagerOptions {
  keyboard?: Omit<KeyboardDriverOptions, 'onActivity'>;
  gamepad?: GamepadDriverOptions;
  touch?: Omit<TouchOverlayOptions, 'onTouchActivate'>;
}

function pickDominantAxis(a: number, b: number, c: number): number {
  let best = a;
  if (Math.abs(b) > Math.abs(best)) best = b;
  if (Math.abs(c) > Math.abs(best)) best = c;
  if (best < -1) return -1;
  if (best > 1) return 1;
  return best;
}

export class InputManager implements InputController {
  public readonly keyboard: KeyboardDriver;
  public readonly gamepad: GamepadDriver;
  public readonly touch: TouchOverlay;

  private activeDevice: InputDeviceKind = 'keyboard';
  private disposed = false;

  constructor(touchRoot: TouchContainerLike | null, options: InputManagerOptions = {}) {
    this.touch = new TouchOverlay(touchRoot, {
      ...options.touch,
      onTouchActivate: () => {
        this.activeDevice = 'touch';
      },
    });

    this.keyboard = new KeyboardDriver({
      ...options.keyboard,
      onActivity: () => {
        this.activeDevice = 'keyboard';
        this.touch.notifyNonTouchInput('keyboard');
      },
    });

    this.gamepad = new GamepadDriver(options.gamepad);
  }

  public sampleFrame(dtSec: number): InputFrame {
    const kb = this.keyboard.sampleFrame();
    const gp = this.gamepad.sampleFrame(dtSec);

    if (kb.hasActivity) {
      this.activeDevice = 'keyboard';
      this.touch.notifyNonTouchInput('keyboard');
    } else if (gp.hasActivity) {
      this.activeDevice = 'gamepad';
      this.touch.notifyNonTouchInput('gamepad');
    }

    const tc = this.touch.sampleFrame();
    if (!kb.hasActivity && !gp.hasActivity && tc.hasActivity) {
      this.activeDevice = 'touch';
    }

    const moveX = pickDominantAxis(kb.moveX, gp.moveX, tc.moveX);
    const moveY = pickDominantAxis(kb.moveY, gp.moveY, tc.moveY);
    const lookX = pickDominantAxis(kb.lookX, gp.lookX, tc.lookX);
    const lookY = pickDominantAxis(kb.lookY, gp.lookY, tc.lookY);

    return {
      moveX,
      moveY,
      lookX,
      lookY,
      jumpHeld: kb.jumpHeld || gp.jumpHeld || tc.jumpHeld,
      jumpPressed: kb.jumpPressed || gp.jumpPressed || tc.jumpPressed,
      actionHeld: kb.actionHeld || gp.actionHeld || tc.actionHeld,
      actionPressed: kb.actionPressed || gp.actionPressed || tc.actionPressed,
      rotateLeftPressed: kb.rotateLeftPressed || gp.rotateLeftPressed || tc.rotateLeftPressed,
      rotateRightPressed: kb.rotateRightPressed || gp.rotateRightPressed || tc.rotateRightPressed,
      mapPressed: kb.mapPressed || gp.mapPressed || tc.mapPressed,
      inventoryPressed: kb.inventoryPressed || gp.inventoryPressed || tc.inventoryPressed,
      firstPersonPressed: kb.firstPersonPressed || gp.firstPersonPressed || tc.firstPersonPressed,
      pausePressed: kb.pausePressed || gp.pausePressed || tc.pausePressed,
      zoomInPressed: kb.zoomInPressed || gp.zoomInPressed || tc.zoomInPressed,
      zoomOutPressed: kb.zoomOutPressed || gp.zoomOutPressed || tc.zoomOutPressed,
      device: this.activeDevice,
    };
  }

  public setDeadzone(deadzone: number): void {
    this.gamepad.setDeadzone(deadzone);
  }

  public setTouchMode(mode: 'auto' | 'off'): void {
    this.touch.setMode(mode);
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.gamepad.setHapticsEnabled(enabled);
  }

  public triggerHaptic(kind: HapticKind): void {
    this.gamepad.triggerHaptic(kind);
  }

  public getTouchSnapshot(): TouchOverlaySnapshot {
    const snap = this.touch.getSnapshot();
    return {
      ...snap,
      activeDevice: this.activeDevice,
    };
  }

  public getGamepadSnapshot(): GamepadSnapshot {
    return this.gamepad.getSnapshot();
  }

  public getActiveDevice(): InputDeviceKind {
    return this.activeDevice;
  }

  public getKeybinds(): Record<string, string> {
    return this.keyboard.getKeybinds();
  }

  public setKeybind(action: string, code: string): void {
    this.keyboard.setKeybind(action, code);
  }

  public resetKeybinds(): void {
    this.keyboard.resetKeybinds();
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.keyboard.dispose();
    this.gamepad.dispose();
    this.touch.dispose();
  }
}
