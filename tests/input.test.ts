// ============================================================================
// krunked FEZ — Unit Tests for Universal Input (Hard Gates #1 & #2) & Audio
// ============================================================================

import { describe, expect, it, vi } from 'vitest';
import {
  MUSIC_SUITE_IDS,
  MUSIC_SUITES,
  resolveMusicSuiteId,
} from '../src/audio/AdaptiveMusicEngine.ts';
import { AudioEngine } from '../src/audio/AudioEngine.ts';
import { ASSEMBLE_CHORD, SHARD_NOTES } from '../src/audio/ProceduralSynth.ts';
import type { LevelDef, SimEvent, SimState } from '../src/contracts/index.ts';
import {
  AxisBaselineCalibrator,
  GamepadDriver,
  applyRadialDeadzone,
  detectGamepadGlyphStyle,
  type GamepadButtonLike,
  type GamepadLike,
} from '../src/input/GamepadDriver.ts';
import { InputManager } from '../src/input/InputManager.ts';
import {
  DEFAULT_KEYBINDS,
  KeyboardDriver,
  type StorageLike,
} from '../src/input/KeyboardDriver.ts';
import {
  TouchOverlay,
  type TouchContainerLike,
} from '../src/input/TouchOverlay.ts';

function makeButtons(count = 16, overrides: Record<number, Partial<GamepadButtonLike>> = {}): GamepadButtonLike[] {
  const buttons: GamepadButtonLike[] = [];
  for (let i = 0; i < count; i += 1) {
    const ov = overrides[i];
    buttons.push({
      pressed: ov?.pressed ?? false,
      value: ov?.value ?? (ov?.pressed ? 1 : 0),
    });
  }
  return buttons;
}

class MockEventTarget extends EventTarget {
  public innerWidth = 1280;
  public innerHeight = 720;
}

function makeMockContainer(): TouchContainerLike {
  return {
    style: { display: '' },
    dataset: {},
  };
}

function makeMockStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

function dispatchPointerEvent(target: EventTarget, type: string, pointerType: string): void {
  const ev = new Event(type) as Event & { pointerType: string };
  ev.pointerType = pointerType;
  target.dispatchEvent(ev);
}

function dispatchKeyEvent(target: EventTarget, type: 'keydown' | 'keyup', code: string, repeat = false): void {
  const ev = new Event(type) as Event & { code: string; repeat: boolean };
  ev.code = code;
  ev.repeat = repeat;
  target.dispatchEvent(ev);
}

// ============================================================================
// HARD GATE #1: Tesla / Linux / DirectInput -1.0 Resting Triggers & Gamepad
// ============================================================================

describe('Hard Gate #1: AxisBaselineCalibrator & Tesla -1.0 Resting Triggers', () => {
  it('calibrates resting baselines over first 12 samples when delta < 0.08 and ignores large spikes', () => {
    const cal = new AxisBaselineCalibrator();
    expect(cal.isCalibrated()).toBe(false);

    // 12 resting samples with minor analog jitter around -1.0 and 0.0
    for (let i = 0; i < 12; i += 1) {
      const jitter = (i % 2 === 0 ? 0.01 : -0.01) * 0.5;
      cal.update([jitter, -jitter, -1.0 + Math.abs(jitter), 0, 0, -1.0 + Math.abs(jitter)]);
    }

    expect(cal.isCalibrated()).toBe(true);
    expect(cal.isRefined()).toBe(true);
    expect(cal.getBaseline(2)).toBeCloseTo(-0.995, 2);
    expect(cal.getBaseline(5)).toBeCloseTo(-0.995, 2);

    // Trigger normalization maps resting -1.0 -> 0.0, +0.5 -> 0.75, +1.0 -> 1.0
    expect(cal.readTrigger(-1.0, -1.0)).toBe(0);
    expect(cal.readTrigger(-0.98, -1.0)).toBe(0); // noise floor
    expect(cal.readTrigger(0.5, -1.0)).toBeCloseTo(0.75, 4);
    expect(cal.readTrigger(1.0, -1.0)).toBe(1);

    // Outlier spike during calibration must NOT corrupt baseline
    const calSpike = new AxisBaselineCalibrator();
    calSpike.update([0, 0, -1.0]);
    calSpike.update([0, 0, 0.8]); // delta = 1.8 >= 0.08, must be ignored
    expect(calSpike.getBaseline(2)).toBe(-1.0);
    expect(calSpike.getSampleCount(2)).toBe(1);
  });

  it('produces ZERO false spins over 60 frames on Tesla axes 2/5 resting at -1.0, then fires rotateLeft/Right cleanly when pulled to +0.5 and released', () => {
    let axes = [0, 0, -1.0, 0, 0, -1.0];
    const pad: GamepadLike = {
      id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd) Tesla',
      index: 0,
      connected: true,
      mapping: '',
      get axes() {
        return axes;
      },
      buttons: makeButtons(16),
    };

    const driver = new GamepadDriver({
      target: null,
      getGamepads: () => [pad],
    });

    // 60 resting frames with realistic analog jitter around -1.0
    for (let frame = 0; frame < 60; frame += 1) {
      const jitter = (frame % 3) * 0.008;
      axes = [0.02, -0.01, -1.0 + jitter, 0.01, -0.02, -1.0 + jitter];
      const sample = driver.sampleFrame(1 / 60);
      expect(sample.rotateLeftPressed).toBe(false);
      expect(sample.rotateRightPressed).toBe(false);
      expect(sample.lookX).toBe(0);
      expect(sample.lookY).toBe(0);
      expect(sample.hasActivity).toBe(false);
    }

    const snap = driver.getSnapshot();
    expect(snap.connected).toBe(true);
    expect(snap.calibrated).toBe(true);
    expect(snap.axisBaselines[2]).toBeLessThan(-0.95);
    expect(snap.axisBaselines[5]).toBeLessThan(-0.95);

    // Pull Left Trigger (axis 2) to +0.5 -> normalized ~0.75 >= 0.45 -> fires rotateLeftPressed once
    axes = [0, 0, 0.5, 0, 0, -1.0];
    const pullLeft1 = driver.sampleFrame(1 / 60);
    expect(pullLeft1.rotateLeftPressed).toBe(true);
    expect(pullLeft1.rotateRightPressed).toBe(false);
    expect(pullLeft1.hasActivity).toBe(true);

    // Hold at +0.5 -> edge-triggered rotateLeftPressed must be false
    const holdLeft = driver.sampleFrame(1 / 60);
    expect(holdLeft.rotateLeftPressed).toBe(false);

    // Partial ease to raw -0.35 (normalized ~0.325 > releaseThreshold 0.25) -> stays held, no chatter
    axes = [0, 0, -0.35, 0, 0, -1.0];
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(false);

    // Release back to -1.0 (normalized 0.0 <= 0.25) -> disarms cleanly
    axes = [0, 0, -1.0, 0, 0, -1.0];
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(false);

    // Second pull on axis 2 -> fires rotateLeftPressed cleanly again
    axes = [0, 0, 0.5, 0, 0, -1.0];
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(true);

    // Release axis 2, pull Right Trigger (axis 5) to +0.5 -> fires rotateRightPressed cleanly
    axes = [0, 0, -1.0, 0, 0, 0.5];
    const pullRight = driver.sampleFrame(1 / 60);
    expect(pullRight.rotateRightPressed).toBe(true);
    expect(pullRight.rotateLeftPressed).toBe(false);

    // Hold axis 5 -> edge cleared
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(false);

    // Release axis 5 -> zero spins
    axes = [0, 0, -1.0, 0, 0, -1.0];
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(false);

    driver.dispose();
  });

  it('produces ZERO false spins over 60 frames on Tesla axes 4/5 resting at -1.0, then fires rotateLeft/Right cleanly when pulled to +0.5 and released', () => {
    let axes = [0, 0, 0, 0, -1.0, -1.0];
    const pad: GamepadLike = {
      id: 'Wireless Controller (Vendor: 054c Product: 0ce6)',
      index: 0,
      connected: true,
      mapping: '',
      get axes() {
        return axes;
      },
      buttons: makeButtons(16),
    };

    const driver = new GamepadDriver({
      target: null,
      getGamepads: () => [pad],
    });

    for (let frame = 0; frame < 60; frame += 1) {
      const jitter = (frame % 2) * 0.006;
      axes = [0, 0, 0, 0, -1.0 + jitter, -1.0 + jitter];
      const sample = driver.sampleFrame(1 / 60);
      expect(sample.rotateLeftPressed).toBe(false);
      expect(sample.rotateRightPressed).toBe(false);
      expect(sample.hasActivity).toBe(false);
    }

    expect(driver.getSnapshot().glyphStyle).toBe('playstation');
    expect(driver.getSnapshot().axisBaselines[4]).toBeLessThan(-0.95);
    expect(driver.getSnapshot().axisBaselines[5]).toBeLessThan(-0.95);

    // Pull axis 4 to +0.5 -> rotateLeftPressed
    axes = [0, 0, 0, 0, 0.5, -1.0];
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(true);
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(false);

    // Release axis 4 and pull axis 5 to +0.5 -> rotateRightPressed
    axes = [0, 0, 0, 0, -1.0, 0.5];
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(true);
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(false);

    // Release both -> clean re-arm
    axes = [0, 0, 0, 0, -1.0, -1.0];
    expect(driver.sampleFrame(1 / 60).hasActivity).toBe(false);

    driver.dispose();
  });

  it('supports standard buttons[6]/buttons[7] triggers, LB/RB bumpers, glyph detection, and guarded haptics', () => {
    const playEffect = vi.fn().mockResolvedValue('complete');
    let buttons = makeButtons(16);
    const pad: GamepadLike = {
      id: 'Nintendo Switch Pro Controller (Vendor: 057e Product: 2009)',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      get buttons() {
        return buttons;
      },
      vibrationActuator: { playEffect },
    };

    const driver = new GamepadDriver({
      target: null,
      getGamepads: () => [pad],
    });

    // Resting frame
    expect(driver.sampleFrame(1 / 60).hasActivity).toBe(false);
    expect(driver.getSnapshot().glyphStyle).toBe('switch');

    // LB (buttons[4]) & RB (buttons[5])
    buttons = makeButtons(16, { 4: { pressed: true, value: 1 } });
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(true);
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(false);

    buttons = makeButtons(16, { 5: { pressed: true, value: 1 } });
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(true);

    // Analog triggers buttons[6] / buttons[7]
    buttons = makeButtons(16, { 6: { pressed: false, value: 0.6 } });
    expect(driver.sampleFrame(1 / 60).rotateLeftPressed).toBe(true);
    buttons = makeButtons(16, { 7: { pressed: false, value: 0.7 } });
    expect(driver.sampleFrame(1 / 60).rotateRightPressed).toBe(true);

    // Haptics
    driver.triggerHaptic('collect');
    expect(playEffect).toHaveBeenCalledWith(
      'dual-rumble',
      expect.objectContaining({ duration: 120 }),
    );
    driver.setHapticsEnabled(false);
    driver.triggerHaptic('heavy');
    expect(playEffect).toHaveBeenCalledTimes(1);

    // Glyph detection across controller families
    expect(detectGamepadGlyphStyle('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
    expect(detectGamepadGlyphStyle('Sony DualSense Wireless Controller (054c)')).toBe('playstation');
    expect(detectGamepadGlyphStyle('Joy-Con (L+R) 057e')).toBe('switch');
    expect(detectGamepadGlyphStyle('Generic USB Gamepad')).toBe('generic');

    driver.dispose();
  });
});

// ============================================================================
// HARD GATE #2: TouchOverlay Strict Touch-Only Visibility & Auto-Hide
// ============================================================================

describe('Hard Gate #2: TouchOverlay Strict Visibility & Device Auto-Hiding', () => {
  it('starts strictly hidden, ignores mouse events, appears ONLY on touchstart/touch pointerdown, and hides immediately on keyboard/gamepad', () => {
    const win = new MockEventTarget();
    const container = makeMockContainer();
    const overlay = new TouchOverlay(container, { windowTarget: win });

    // Initial state MUST be strictly hidden
    expect(overlay.visible).toBe(false);
    expect(overlay.getSnapshot().visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(container.dataset.visible).toBe('false');

    // Mouse / pen events MUST NEVER reveal the touch overlay
    win.dispatchEvent(new Event('mousemove'));
    win.dispatchEvent(new Event('mousedown'));
    win.dispatchEvent(new Event('click'));
    dispatchPointerEvent(win, 'pointerdown', 'mouse');
    dispatchPointerEvent(win, 'pointerdown', 'pen');

    expect(overlay.visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(container.dataset.visible).toBe('false');

    // Synthetic touchstart reveals overlay immediately
    win.dispatchEvent(new Event('touchstart'));
    expect(overlay.visible).toBe(true);
    expect(overlay.getSnapshot().visible).toBe(true);
    expect(container.style.display).toBe('block');
    expect(container.dataset.visible).toBe('true');

    // Keyboard input hides overlay immediately
    overlay.notifyNonTouchInput('keyboard');
    expect(overlay.visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(container.dataset.visible).toBe('false');

    // Synthetic pointerdown with pointerType === 'touch' reveals overlay immediately
    dispatchPointerEvent(win, 'pointerdown', 'touch');
    expect(overlay.visible).toBe(true);
    expect(container.style.display).toBe('block');
    expect(container.dataset.visible).toBe('true');

    // Gamepad input hides overlay immediately
    overlay.notifyNonTouchInput('gamepad');
    expect(overlay.visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(container.dataset.visible).toBe('false');

    // Mode 'off' blocks touch activation completely
    overlay.setMode('off');
    win.dispatchEvent(new Event('touchstart'));
    dispatchPointerEvent(win, 'pointerdown', 'touch');
    expect(overlay.visible).toBe(false);
    expect(container.style.display).toBe('none');

    overlay.dispose();
  });

  it('tracks multi-touch pointerIds independently and adapts portrait vs landscape layout', () => {
    const win = new MockEventTarget();
    win.innerWidth = 390;
    win.innerHeight = 844;
    const container = makeMockContainer();
    const overlay = new TouchOverlay(container, { windowTarget: win });

    expect(overlay.getSnapshot().layout).toBe('portrait');
    expect(container.dataset.layout).toBe('portrait');

    // Resize to Tesla landscape (1280x720)
    win.innerWidth = 1280;
    win.innerHeight = 720;
    win.dispatchEvent(new Event('resize'));
    expect(overlay.getSnapshot().layout).toBe('landscape');
    expect(container.dataset.layout).toBe('landscape');

    // Activate via touch and hold simultaneous multi-touch inputs
    win.dispatchEvent(new Event('touchstart'));
    overlay.setVirtualStick(0.8, 0.2);
    overlay.pressButtonPointer('jump', 101);
    overlay.pressButtonPointer('rotateRight', 202);

    const frame1 = overlay.sampleFrame();
    expect(frame1.moveX).toBeCloseTo(0.8, 3);
    expect(frame1.jumpHeld).toBe(true);
    expect(frame1.jumpPressed).toBe(true);
    expect(frame1.rotateRightPressed).toBe(true);

    // Release rotateRight pointer while keeping jump pointer held
    overlay.releaseButtonPointer('rotateRight', 202);
    const frame2 = overlay.sampleFrame();
    expect(frame2.jumpHeld).toBe(true);
    expect(frame2.jumpPressed).toBe(false);
    expect(frame2.rotateRightPressed).toBe(false);

    overlay.dispose();
  });

  it('InputManager auto-hides TouchOverlay on keyboard or active gamepad input, while resting Tesla -1.0 triggers keep touch active', () => {
    const win = new MockEventTarget();
    const container = makeMockContainer();
    let padAxes = [0, 0, -1.0, 0, 0, -1.0];
    let padButtons = makeButtons(16);

    const pad: GamepadLike = {
      id: 'Xbox Tesla Gamepad (045e)',
      index: 0,
      connected: true,
      mapping: '',
      get axes() {
        return padAxes;
      },
      get buttons() {
        return padButtons;
      },
    };

    const manager = new InputManager(container, {
      keyboard: { target: win, storage: null },
      gamepad: { target: win, getGamepads: () => [pad] },
      touch: { windowTarget: win },
    });

    // Starts hidden
    expect(manager.getTouchSnapshot().visible).toBe(false);
    expect(container.style.display).toBe('none');

    // Touch activates overlay
    win.dispatchEvent(new Event('touchstart'));
    expect(manager.getTouchSnapshot().visible).toBe(true);
    expect(manager.getActiveDevice()).toBe('touch');

    // Resting Tesla -1.0 gamepad does NOT hide touch overlay
    for (let i = 0; i < 15; i += 1) {
      const f = manager.sampleFrame(1 / 60);
      expect(f.rotateLeftPressed).toBe(false);
      expect(f.rotateRightPressed).toBe(false);
    }
    expect(manager.getTouchSnapshot().visible).toBe(true);

    // Pressing a keyboard key immediately hides TouchOverlay
    dispatchKeyEvent(win, 'keydown', 'Space');
    expect(manager.getTouchSnapshot().visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(manager.getActiveDevice()).toBe('keyboard');
    const kbFrame = manager.sampleFrame(1 / 60);
    expect(kbFrame.jumpPressed).toBe(true);
    expect(kbFrame.device).toBe('keyboard');
    dispatchKeyEvent(win, 'keyup', 'Space');
    manager.sampleFrame(1 / 60);

    // Touch activates overlay again
    dispatchPointerEvent(win, 'pointerdown', 'touch');
    expect(manager.getTouchSnapshot().visible).toBe(true);

    // Active gamepad button press immediately hides TouchOverlay
    padButtons = makeButtons(16, { 0: { pressed: true, value: 1 } });
    const gpFrame = manager.sampleFrame(1 / 60);
    expect(gpFrame.jumpPressed).toBe(true);
    expect(gpFrame.device).toBe('gamepad');
    expect(manager.getTouchSnapshot().visible).toBe(false);
    expect(container.style.display).toBe('none');
    expect(manager.getActiveDevice()).toBe('gamepad');

    // Unused helper keeps TS happy
    padAxes = [0, 0, -1.0, 0, 0, -1.0];
    expect(padAxes[2]).toBe(-1.0);

    manager.dispose();
  });
});

// ============================================================================
// Radial Deadzone & Keybind Remapping
// ============================================================================

describe('Radial Deadzone & Keyboard Keybind Remapping', () => {
  it('applies radial deadzone smoothly with edge rescaling and unit-circle clamping', () => {
    // Inside default 0.18 deadzone
    expect(applyRadialDeadzone(0.1, 0.1, 0.18)).toEqual({ x: 0, y: 0 });
    expect(applyRadialDeadzone(0.18, 0, 0.18)).toEqual({ x: 0, y: 0 });

    // Midpoint (0.59 - 0.18) / (1 - 0.18) = 0.5
    const mid = applyRadialDeadzone(0.59, 0, 0.18);
    expect(mid.x).toBeCloseTo(0.5, 4);
    expect(mid.y).toBe(0);

    // Full deflection
    expect(applyRadialDeadzone(1, 0, 0.18)).toEqual({ x: 1, y: 0 });

    // Diagonal beyond unit circle clamps to magnitude 1.0
    const diag = applyRadialDeadzone(1, 1, 0.18);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 5);

    // Higher custom deadzone suppresses 0.25 deflection
    expect(applyRadialDeadzone(0.25, 0, 0.35)).toEqual({ x: 0, y: 0 });
    expect(applyRadialDeadzone(0.675, 0, 0.35).x).toBeCloseTo(0.5, 4);
  });

  it('supports default primary/secondary keybinds, edge-triggered presses, remapping, localStorage persistence, and reset', () => {
    const win = new MockEventTarget();
    const storage = makeMockStorage();
    const kb = new KeyboardDriver({ target: win, storage });

    // Default keybinds match contract
    expect(kb.getKeybinds()).toEqual(DEFAULT_KEYBINDS);

    // Secondary key (KeyA -> moveLeft, KeyZ -> jump, KeyM -> map) & edge clearing
    dispatchKeyEvent(win, 'keydown', 'KeyA');
    dispatchKeyEvent(win, 'keydown', 'KeyZ');
    dispatchKeyEvent(win, 'keydown', 'KeyQ');
    dispatchKeyEvent(win, 'keydown', 'KeyM');
    const f1 = kb.sampleFrame();
    expect(f1.moveX).toBe(-1);
    expect(f1.jumpHeld).toBe(true);
    expect(f1.jumpPressed).toBe(true);
    expect(f1.rotateLeftPressed).toBe(true);
    expect(f1.mapPressed).toBe(true);

    // Next frame while still held: jumpHeld stays true, all *Pressed cleared
    const f2 = kb.sampleFrame();
    expect(f2.moveX).toBe(-1);
    expect(f2.jumpHeld).toBe(true);
    expect(f2.jumpPressed).toBe(false);
    expect(f2.rotateLeftPressed).toBe(false);
    expect(f2.mapPressed).toBe(false);

    // Remap jump from Space -> KeyJ
    kb.setKeybind('jump', 'KeyJ');
    expect(kb.getKeybinds().jump).toBe('KeyJ');

    // Old primary Space no longer triggers jump
    dispatchKeyEvent(win, 'keydown', 'Space');
    expect(kb.sampleFrame().jumpPressed).toBe(false);
    dispatchKeyEvent(win, 'keyup', 'Space');

    // New primary KeyJ triggers jump
    dispatchKeyEvent(win, 'keydown', 'KeyJ');
    expect(kb.sampleFrame().jumpPressed).toBe(true);
    dispatchKeyEvent(win, 'keyup', 'KeyJ');

    // Persistence verified in a freshly constructed KeyboardDriver
    const kbReloaded = new KeyboardDriver({ target: null, storage });
    expect(kbReloaded.getKeybinds().jump).toBe('KeyJ');

    // Reset restores defaults and clears storage
    kbReloaded.resetKeybinds();
    expect(kbReloaded.getKeybinds()).toEqual(DEFAULT_KEYBINDS);

    kb.dispose();
    kbReloaded.dispose();
  });
});

// ============================================================================
// Headless Audio Engine & Music Suite Contract Checks
// ============================================================================

describe('AudioEngine Headless Safety & Disasterpeace Suite Contracts', () => {
  it('exports 8 ascending SHARD_NOTES, ASSEMBLE_CHORD, and all 11 modal music suites', () => {
    expect(SHARD_NOTES).toHaveLength(8);
    for (let i = 1; i < SHARD_NOTES.length; i += 1) {
      expect(SHARD_NOTES[i]).toBeGreaterThan(SHARD_NOTES[i - 1]);
    }
    expect(ASSEMBLE_CHORD.length).toBeGreaterThanOrEqual(6);

    const expectedSuites = [
      'village',
      'nature',
      'bell',
      'industrial',
      'sewer',
      'lava',
      'graveyard',
      'zu',
      'observatory',
      'clock',
      'memory',
    ] as const;
    expect(MUSIC_SUITE_IDS).toEqual(expectedSuites);
    for (const id of expectedSuites) {
      expect(MUSIC_SUITES[id]).toBeDefined();
      expect(MUSIC_SUITES[id].chords.length).toBeGreaterThanOrEqual(4);
      expect(
        resolveMusicSuiteId({
          id,
          musicTrack: id,
          biome: 'village',
          trileSet: 'standard',
        }),
      ).toBe(id);
    }
  });

  it('safely operates as a zero-throw no-op in headless Node environments without AudioContext', () => {
    const audio = new AudioEngine();
    audio.unlock();
    audio.setVolumes(0.8, 0.7, 0.9);
    audio.setCustomAudioResolver((key) => (key === 'sfx/jump' ? '/fez-assets/jump.wav' : null));

    const mockLevel = {
      id: 'villageville_3d',
      musicTrack: 'village',
      biome: 'village',
      trileSet: 'village',
    } as LevelDef;

    const mockState = {
      screen: 'playing',
      player: { submergedRatio: 0 },
      timeOfDay: { phase: 'Day', dayFraction: 0.5 },
    } as SimState;

    const sampleEvents: SimEvent[] = [
      { type: 'rotate_start', from: 'Front', to: 'Right', direction: 1 },
      { type: 'jump', pos: { x: 0, y: 0, z: 0 }, fromClimb: false },
      { type: 'footstep', pos: { x: 0, y: 0, z: 0 }, surface: 'grass', running: true },
      { type: 'collect_bit', pos: { x: 0, y: 0, z: 0 }, bits: 8, assembledCube: true },
      { type: 'bell_hit', face: 'Front', hitsOnFace: 1, pos: { x: 0, y: 0, z: 0 } },
      { type: 'fez_awaken', pos: { x: 0, y: 0, z: 0 } },
    ];

    expect(() => audio.update(mockState, mockLevel, 1 / 60)).not.toThrow();
    expect(() => audio.handleEvents(sampleEvents, mockState)).not.toThrow();
    audio.setCustomAudioResolver(null);
    expect(() => audio.dispose()).not.toThrow();
  });

  it('drives ProceduralSynth and AdaptiveMusicEngine cleanly with a mock AudioContext (LPF sweep + all SFX events)', () => {
    const createParam = (initial = 0) => ({
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });

    const filters: Array<{ type: string; frequency: ReturnType<typeof createParam>; Q: ReturnType<typeof createParam> }> = [];

    class MockAudioContext {
      public state: AudioContextState = 'running';
      public currentTime = 1.0;
      public sampleRate = 44100;
      public destination = { connect: vi.fn(), disconnect: vi.fn() };
      public resume = vi.fn().mockResolvedValue(undefined);
      public close = vi.fn().mockResolvedValue(undefined);

      public createGain() {
        return { gain: createParam(1), connect: vi.fn(), disconnect: vi.fn() };
      }
      public createDynamicsCompressor() {
        return {
          threshold: createParam(-10),
          knee: createParam(16),
          ratio: createParam(6),
          attack: createParam(0.004),
          release: createParam(0.14),
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
      }
      public createDelay() {
        return { delayTime: createParam(0.2), connect: vi.fn(), disconnect: vi.fn() };
      }
      public createBiquadFilter() {
        const node = {
          type: 'lowpass',
          frequency: createParam(2400),
          Q: createParam(1),
          gain: createParam(0),
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        filters.push(node);
        return node;
      }
      public createOscillator() {
        const osc = {
          type: 'triangle',
          frequency: createParam(440),
          detune: createParam(0),
          onended: null as (() => void) | null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(() => {
            osc.onended?.();
          }),
        };
        return osc;
      }
      public createChannelMerger() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      public createStereoPanner() {
        return { pan: createParam(0), connect: vi.fn(), disconnect: vi.fn() };
      }
      public createBuffer(_channels: number, length: number) {
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      }
      public createBufferSource() {
        const src = {
          buffer: null as unknown,
          loop: false,
          onended: null as (() => void) | null,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(() => {
            src.onended?.();
          }),
        };
        return src;
      }
    }

    const g = globalThis as unknown as { AudioContext?: unknown };
    const prevAudioCtx = g.AudioContext;
    g.AudioContext = MockAudioContext;

    try {
      const audio = new AudioEngine();
      audio.unlock();
      audio.setVolumes(0.9, 0.8, 0.85);

      const level = {
        id: 'bell_tower',
        musicTrack: 'bell',
        biome: 'nature',
        trileSet: 'bell',
      } as LevelDef;

      const playingState = {
        screen: 'playing',
        player: { submergedRatio: 0 },
        timeOfDay: { phase: 'Day', dayFraction: 0.5 },
      } as SimState;

      // Step enough time to trigger generative beats
      for (let i = 0; i < 30; i += 1) {
        audio.update(playingState, level, 0.05);
      }

      // Underwater + World Map smooth low-pass sweep
      const underwaterState = {
        screen: 'playing',
        player: { submergedRatio: 0.8 },
        timeOfDay: { phase: 'Night', dayFraction: 0.95 },
      } as SimState;
      audio.update(underwaterState, level, 0.05);

      const mapState = {
        screen: 'map',
        player: { submergedRatio: 0 },
        timeOfDay: { phase: 'Dusk', dayFraction: 0.82 },
      } as SimState;
      audio.update(mapState, level, 0.05);

      // Verify music low-pass filter received underwater (410 Hz) and map (700 Hz) targets
      const allCutoffTargets = filters.flatMap((f) =>
        f.frequency.setTargetAtTime.mock.calls.map((c: unknown[]) => c[0]),
      );
      expect(allCutoffTargets).toContain(410);
      expect(allCutoffTargets).toContain(700);

      const allEvents: SimEvent[] = [
        { type: 'rotate_start', from: 'Front', to: 'Right', direction: 1 },
        { type: 'rotate_complete', viewpoint: 'Right' },
        { type: 'jump', pos: { x: 0, y: 0, z: 0 }, fromClimb: false },
        { type: 'land', pos: { x: 0, y: 0, z: 0 }, impactSpeed: 0.25, surface: 'stone' },
        { type: 'footstep', pos: { x: 0, y: 0, z: 0 }, surface: 'wood', running: true },
        { type: 'grab_ledge', pos: { x: 0, y: 0, z: 0 }, kind: 'corner' },
        { type: 'climb_step', pos: { x: 0, y: 0, z: 0 }, kind: 'ladder' },
        { type: 'lift_crate', pos: { x: 0, y: 0, z: 0 }, heavy: false },
        { type: 'throw_crate', pos: { x: 0, y: 0, z: 0 }, heavy: true },
        { type: 'collect_bit', pos: { x: 0, y: 0, z: 0 }, bits: 8, assembledCube: true },
        { type: 'collect_cube', pos: { x: 0, y: 0, z: 0 }, total: 1 },
        { type: 'collect_anticube', pos: { x: 0, y: 0, z: 0 }, total: 1 },
        { type: 'bell_hit', face: 'Back', hitsOnFace: 6, pos: { x: 0, y: 0, z: 0 } },
        { type: 'code_input', input: 'SpinRight', bufferLength: 3 },
        { type: 'puzzle_solved', puzzleId: 'bell', pos: { x: 0, y: 0, z: 0 }, label: 'Bell' },
        { type: 'door_enter', fromRoom: 'villageville_3d', toRoom: 'nature_hub', isWarpGate: true },
        { type: 'splash', pos: { x: 0, y: 0, z: 0 }, liquid: 'Water', entering: true },
        { type: 'open_chest', pos: { x: 0, y: 0, z: 0 }, rewardKind: 'GoldenCube' },
        { type: 'fez_awaken', pos: { x: 0, y: 0, z: 0 } },
        { type: 'dot_speak', speaker: 'Dot', text: 'Hello Gomez!' },
        { type: 'suffer', pos: { x: 0, y: 0, z: 0 }, reason: 'lava' },
        { type: 'respawn', pos: { x: 0, y: 0, z: 0 } },
      ];
      expect(() => audio.handleEvents(allEvents, playingState)).not.toThrow();

      audio.dispose();
    } finally {
      g.AudioContext = prevAudioCtx;
    }
  });
});
