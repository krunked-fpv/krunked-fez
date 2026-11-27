import { describe, expect, it } from 'vitest';
import { SaveManager, type StorageLike } from '../src/app/SaveManager.ts';
import { FEZ_CONSTANTS, createDefaultRenderSettings, type SimState } from '../src/contracts/index.ts';

class MockStorage implements StorageLike {
  public data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

function makeStubSimState(): SimState {
  return {
    tick: 120,
    rngState: 123456,
    screen: 'playing',
    roomId: 'nature_hub',
    viewpoint: 'Right',
    targetViewpoint: 'Right',
    viewRotation: {
      active: false,
      fromViewpoint: 'Right',
      toViewpoint: 'Right',
      fromYaw: Math.PI / 2,
      toYaw: Math.PI / 2,
      currentYaw: Math.PI / 2,
      progress: 1,
      direction: 0,
      queue: [],
    },
    firstPerson: { active: false, yaw: 0, pitch: 0 },
    player: {
      pos: { x: 4, y: 5, z: 6 },
      prevPos: { x: 4, y: 5, z: 6 },
      vel: { x: 0, y: 0, z: 0 },
      facing: 1,
      action: 'Idle',
      prevAction: 'Idle',
      actionTimer: 0,
      animFrame: 0,
      grounded: true,
      groundSurface: 'grass',
      inBackground: false,
      onWater: false,
      submergedRatio: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpHoldTimer: 0,
      jumpStartY: 5,
      runTimer: 0,
      fallStartY: 5,
      lastSafePos: { x: 4, y: 5, z: 6 },
      lastSafeViewpoint: 'Right',
      carryingEntityId: null,
      carryingHeavy: false,
      hurtTimer: 0,
      invulnerableTimer: 0,
      jetpackUnlocked: true,
      jetpackActive: false,
      fezAwakened: true,
      climbTargetPos: null,
      ledgePos: null,
      ledgeFace: null,
      dropDownTimer: 0,
      teeterDir: 0,
      doorCooldown: 0,
      stepAccum: 0,
      swimPulseTimer: 0,
    },
    camera: {
      center: { x: 4, y: 9, z: 6 },
      prevCenter: { x: 4, y: 9, z: 6 },
      viewableWidth: FEZ_CONSTANTS.DEFAULT_VIEWABLE_WIDTH,
      zoom: 1,
      shakeTimer: 0,
      shakeIntensity: 0,
      panOffset: { x: 0, y: 0 },
    },
    timeOfDay: {
      hours: 15.5,
      dayFraction: 15.5 / 24,
      phase: 'Day',
      timeFactor: FEZ_CONSTANTS.TIME_FACTOR_DEFAULT,
      frozen: false,
    },
    entities: [],
    puzzleState: {
      solvedPuzzles: ['bell_tower_bell'],
      unlockedDoors: ['door_1'],
      bellHits: { Front: 1, Right: 3, Back: 6, Left: 10 },
      codeBuffer: [],
      codeTimeout: 0,
      sewerWaterOffset: -2,
      pivotAngles: { p1: 2 },
      tombstoneFaces: { t1: 'Back' },
      cryptProgress: 1,
      clockHandsSolved: { second: true, minute: false, hour: false, day: false },
      telescopeBlinkIndex: 0,
      telescopeProgress: 0,
      heartAltarLit: 1,
      gameWideCodesSolved: ['jetpack'],
      lightningFlash: 0,
      activeSpeech: null,
    },
    inventory: {
      goldenCubes: 5,
      cubeBits: 3,
      antiCubes: 4,
      keys: 2,
      artifacts: ['tome'],
      heartCubes: 1,
      owls: ['owl_lighthouse'],
      collectedIds: ['cube_1'],
      visitedRooms: ['villageville_3d', 'nature_hub'],
      completedRooms: ['villageville_3d'],
      ngPlusUnlocked: false,
      ending32Seen: false,
      ending64Seen: false,
    },
    worldMap: { selectedRoomId: 'nature_hub', zoomIndex: 2, yaw: 0.6, pitch: 0.45 },
    hud: { visibilityTimer: 0, alpha: 0, lastCollectLabel: '' },
    dot: {
      pos: { x: 5, y: 6, z: 6 },
      prevPos: { x: 5, y: 6, z: 6 },
      orbitAngle: 0,
      speaking: false,
      message: '',
      messageTimer: 0,
    },
    events: [],
    lastStateHash: 0,
    endingTimer: 0,
  };
}

describe('SaveManager', () => {
  it('persists and restores 3 slots with schema validation', () => {
    const storage = new MockStorage();
    const mgr = new SaveManager(storage);
    const state = makeStubSimState();
    const settings = { ...createDefaultRenderSettings(), targetFps: 60 as const, colorSwap: 'Gameboy' as const };

    mgr.saveSlot(1, state, settings);
    const reloaded = new SaveManager(storage);
    const slot1 = reloaded.loadSlot(1);

    expect(slot1).not.toBeNull();
    expect(slot1?.roomId).toBe('nature_hub');
    expect(slot1?.inventory.goldenCubes).toBe(5);
    expect(slot1?.inventory.antiCubes).toBe(4);
    expect(slot1?.puzzleState.bellHits.Left).toBe(10);
    expect(reloaded.getSettings().targetFps).toBe(60);
    expect(reloaded.getSettings().colorSwap).toBe('Gameboy');
    expect(reloaded.loadSlot(0)).toBeNull();
  });

  it('recovers cleanly from corrupted JSON without throwing', () => {
    const storage = new MockStorage();
    storage.setItem(FEZ_CONSTANTS.SAVE_KEY, '{corrupted_json!!!');

    const mgr = new SaveManager(storage);
    expect(mgr.recoveredFromCorruption).toBe(true);
    expect(mgr.loadSlot(0)).toBeNull();
    expect(mgr.getSettings().targetFps).toBe(120);
  });
});
