// ============================================================================
// krunked FEZ — Main Application Orchestrator (GameApp)
// Fixed-step 60 Hz deterministic simulation + decoupled 30|60|120 FPS renderer,
// event bus dispatch, SaveManager persistence, DebugBridge, and F9 DebugDrawer.
// ============================================================================

import {
  FEZ_CONSTANTS,
  createEmptyInputFrame,
  type ArtifactId,
  type AssetPackMode,
  type AssetPackProvider,
  type CodeInput,
  type ColorSwapMode,
  type DebugBridge,
  type GameScreen,
  type InputFrame,
  type OrthoViewpoint,
  type RenderSettings,
  type RuntimeMetrics,
  type ScaleMode,
  type SimEvent,
  type SimState,
  type TargetFps,
  type UiCallbacks,
  type Vec3,
  type WorldProvider,
} from '../contracts/index.ts';
import { getSkyPalette } from '../data/skies.ts';
import { createWorldProvider } from '../sim/world.ts';
import { createInitialSimState, stepSim } from '../sim/step.ts';
import { formatHashHex, hashSimState } from '../sim/hash.ts';
import { queueViewRotation, snapViewpointImmediate } from '../sim/camera.ts';
import { setTimeOfDayHours } from '../sim/time.ts';
import { FezRenderer } from '../render/FezRenderer.ts';
import { InputManager } from '../input/InputManager.ts';
import { AudioEngine } from '../audio/AudioEngine.ts';
import { UiManager } from '../ui/UiManager.ts';
import { SaveManager, sanitizeSettings } from './SaveManager.ts';
import { DebugDrawer } from './DebugDrawer.ts';

export interface GameAppOptions {
  canvas: HTMLCanvasElement;
  uiRoot: HTMLElement;
  touchRoot: HTMLElement | null;
  debugRoot: HTMLElement | null;
  assetPackProvider?: AssetPackProvider | null;
}

export class GameApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly world: WorldProvider;
  private readonly saveManager: SaveManager;
  private readonly input: InputManager;
  private readonly audio: AudioEngine;
  private readonly renderer: FezRenderer;
  private readonly ui: UiManager;
  private readonly debugDrawer: DebugDrawer | null;
  private assetPackProvider: AssetPackProvider | null = null;

  private state: SimState;
  private settings: RenderSettings;
  private activeSlot: 0 | 1 | 2 = 0;
  private loadedRoomId = '';

  private rafId = 0;
  private running = false;
  private lastPerfMs = 0;
  private simAccumulator = 0;
  private renderAccumulator = 0;
  private measuredFps = 60;
  private fpsFrameCount = 0;
  private fpsWindowMs = 0;
  private autoSaveCooldown = 0;
  private injectedInput: Partial<InputFrame> | null = null;

  private readonly onResize: () => void;

  constructor(opts: GameAppOptions) {
    this.canvas = opts.canvas;
    this.world = createWorldProvider();
    this.saveManager = new SaveManager();
    this.settings = this.saveManager.getSettings();

    this.state = createInitialSimState(this.world, this.resolveInitialRoomId(), 0x2026fe2);
    this.state.screen = 'title';

    this.input = new InputManager(opts.touchRoot);
    this.input.setDeadzone(this.settings.deadzone);
    this.input.setTouchMode(this.settings.touchOverlayMode);
    this.input.setHapticsEnabled(this.settings.hapticsEnabled);

    this.audio = new AudioEngine();
    this.audio.setVolumes(
      this.settings.masterVolume,
      this.settings.musicVolume,
      this.settings.sfxVolume,
    );

    this.renderer = new FezRenderer(
      this.canvas,
      (id) => this.world.getTrileDef(id),
      (skyId) => getSkyPalette(skyId),
    );
    this.renderer.resize(window.innerWidth, window.innerHeight);

    if (opts.assetPackProvider) {
      this.attachAssetPackProvider(opts.assetPackProvider);
    }

    const uiCallbacks: UiCallbacks = {
      onStartSlot: (slot) => this.startGameSlot(slot),
      onResetSlot: (slot) => this.saveManager.resetSlot(slot),
      onResume: () => this.setScreen('playing'),
      onQuitToTitle: () => {
        this.persistCurrentSlot();
        this.setScreen('title');
      },
      onSettingsChange: (patch) => this.applySettingsPatch(patch),
      onWarpRoom: (roomId) => {
        if (this.warpRoom(roomId)) {
          this.setScreen('playing');
        }
      },
      onSelectMapRoom: (roomId) => {
        if (this.world.hasLevel(roomId)) {
          this.state.worldMap.selectedRoomId = roomId;
        }
      },
      onLoadCustomPackFiles: async (files) => {
        if (!this.assetPackProvider) {
          return { ok: false, count: 0, message: 'Custom Pack loader initializes in Wave 2.' };
        }
        const res = await this.assetPackProvider.loadCustomFiles(files);
        if (res.ok) {
          await this.setPackMode('custom');
        }
        return res;
      },
      onTogglePackMode: (mode) => this.setPackMode(mode),
      onGetKeybinds: () => this.input.getKeybinds(),
      onSetKeybind: (action, code) => this.input.setKeybind(action, code),
      onResetKeybinds: () => this.input.resetKeybinds(),
      onCloseOverlay: () => this.setScreen('playing'),
      onEndingContinue: () => {
        this.state.inventory.ngPlusUnlocked = true;
        this.state.player.jetpackUnlocked = true;
        this.persistCurrentSlot();
        this.setScreen('playing');
      },
    };

    this.ui = new UiManager(opts.uiRoot, uiCallbacks);

    this.syncRoomMesh(true);

    const bridge = this.createDebugBridge();
    window.__KRUNKED_DEBUG__ = bridge;
    this.debugDrawer = opts.debugRoot ? new DebugDrawer(opts.debugRoot, bridge) : null;

    this.onResize = () => {
      this.renderer.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', this.onResize);
  }

  private resolveInitialRoomId(): string {
    if (this.world.hasLevel('villageville_3d')) return 'villageville_3d';
    return this.world.getAllLevels()[0]?.id ?? 'villageville_3d';
  }

  public attachAssetPackProvider(provider: AssetPackProvider): void {
    this.assetPackProvider = provider;
    this.renderer.setAssetPackProvider(provider);
    this.audio.setCustomAudioResolver((key) =>
      provider.getMode() === 'custom' ? provider.getCustomAudioUrl(key) : null,
    );
    provider.onChange(() => {
      this.syncRoomMesh(true);
    });
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastPerfMs = performance.now();
    this.fpsWindowMs = this.lastPerfMs;
    this.rafId = requestAnimationFrame(this.frameLoop);
  }

  private readonly frameLoop = (nowMs: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frameLoop);

    const rawDt = Math.max(0, Math.min(0.1, (nowMs - this.lastPerfMs) / 1000));
    this.lastPerfMs = nowMs;

    this.simAccumulator += rawDt;
    let ticksThisFrame = 0;
    const maxCatchupTicks = 5;

    while (this.simAccumulator >= FEZ_CONSTANTS.SIM_DT && ticksThisFrame < maxCatchupTicks) {
      this.simAccumulator -= FEZ_CONSTANTS.SIM_DT;
      ticksThisFrame++;
      this.runOneSimTick(this.sampleEffectiveInput(FEZ_CONSTANTS.SIM_DT));
    }

    if (this.simAccumulator > FEZ_CONSTANTS.SIM_DT * 3) {
      this.simAccumulator = 0;
    }

    if (this.autoSaveCooldown > 0) {
      this.autoSaveCooldown = Math.max(0, this.autoSaveCooldown - rawDt);
    }

    // Decoupled targetFps frame pacing (30 | 60 | 120)
    const minRenderInterval = 1 / this.settings.targetFps;
    this.renderAccumulator += rawDt;
    if (this.settings.targetFps >= 120 || this.renderAccumulator >= minRenderInterval * 0.92) {
      const renderDt = this.renderAccumulator;
      this.renderAccumulator = this.settings.targetFps >= 120 ? 0 : this.renderAccumulator % minRenderInterval;

      const interpAlpha = this.settings.classic60HzSnap
        ? 1.0
        : Math.max(0, Math.min(1, this.simAccumulator / FEZ_CONSTANTS.SIM_DT));

      const level = this.world.getLevel(this.state.roomId);
      this.renderer.render(this.state, level, interpAlpha, this.settings, renderDt);
      this.audio.update(this.state, level, renderDt);

      const slots = this.saveManager.getSlotSummaries((id) =>
        this.world.hasLevel(id) ? this.world.getLevel(id).name : id,
      );
      this.ui.update(
        this.state,
        this.world.getAllLevels(),
        this.settings,
        slots,
        this.getAssetStatus(),
        this.input.getGamepadSnapshot(),
        renderDt,
      );
      this.debugDrawer?.update();

      // Measured FPS counter
      this.fpsFrameCount++;
      const elapsed = nowMs - this.fpsWindowMs;
      if (elapsed >= 500) {
        this.measuredFps = (this.fpsFrameCount * 1000) / elapsed;
        this.fpsFrameCount = 0;
        this.fpsWindowMs = nowMs;
      }
    }
  };

  private sampleEffectiveInput(dtSec: number): InputFrame {
    const live = this.input.sampleFrame(dtSec);
    if (!this.injectedInput) {
      return live;
    }
    return {
      ...live,
      ...this.injectedInput,
    };
  }

  private runOneSimTick(input: InputFrame): void {
    // Allow title screen ambient camera orbit & time shimmer without moving player
    if (this.state.screen === 'title') {
      if (input.actionPressed || input.jumpPressed) {
        this.audio.unlock();
      }
      this.state.tick++;
      this.state.viewRotation.currentYaw =
        (this.state.viewRotation.currentYaw + FEZ_CONSTANTS.SIM_DT * 0.14) % (Math.PI * 2);
      return;
    }

    const prevRoomId = this.state.roomId;
    stepSim(this.state, input, this.world);

    const events = this.state.events.slice();
    this.state.events.length = 0;

    if (this.state.roomId !== prevRoomId) {
      this.syncRoomMesh(true);
      this.persistCurrentSlot();
    }

    this.dispatchEvents(events);
  }

  private dispatchEvents(events: readonly SimEvent[]): void {
    if (events.length === 0) return;

    this.renderer.handleEvents(events, this.state);
    this.audio.handleEvents(events, this.state);

    let shouldRebuildGeometry = false;
    let shouldSave = false;

    for (const ev of events) {
      switch (ev.type) {
        case 'rotate_start':
          this.input.triggerHaptic('rotate');
          break;
        case 'jump':
          this.input.triggerHaptic('light');
          break;
        case 'land':
          if (ev.impactSpeed > 0.24) {
            this.input.triggerHaptic('medium');
          }
          break;
        case 'collect_bit':
        case 'collect_cube':
        case 'collect_anticube':
        case 'collect_key':
        case 'collect_artifact':
        case 'collect_heart':
        case 'find_owl':
        case 'puzzle_solved':
        case 'fez_awaken':
          this.input.triggerHaptic('collect');
          shouldSave = true;
          break;
        case 'bell_hit':
        case 'bouncer_launch':
        case 'suffer':
          this.input.triggerHaptic('heavy');
          break;
        case 'pivot_turn':
        case 'bomb_explode':
          this.input.triggerHaptic('heavy');
          shouldRebuildGeometry = true;
          shouldSave = true;
          break;
        case 'door_enter':
          shouldSave = true;
          break;
        default:
          break;
      }
    }

    if (shouldRebuildGeometry) {
      this.syncRoomMesh(true);
    }
    if (shouldSave && this.autoSaveCooldown <= 0) {
      this.persistCurrentSlot();
      this.autoSaveCooldown = 1.5;
    }
  }

  private syncRoomMesh(force = false): void {
    if (!force && this.loadedRoomId === this.state.roomId) return;
    const level = this.world.getLevel(this.state.roomId);
    this.renderer.loadLevel(level, this.state);
    this.loadedRoomId = this.state.roomId;
  }

  public startGameSlot(slot: 0 | 1 | 2): void {
    this.audio.unlock();
    this.activeSlot = slot;
    const saved = this.saveManager.loadSlot(slot);
    const startRoom =
      saved && this.world.hasLevel(saved.roomId) ? saved.roomId : this.resolveInitialRoomId();

    this.state = createInitialSimState(this.world, startRoom, 0x2026fe2 + slot * 97);
    if (saved) {
      SaveManager.applySaveToSimState(this.state, saved);
      this.world.transitionToRoom(this.state, startRoom, undefined, saved.playerPos);
      snapViewpointImmediate(this.state, saved.viewpoint);
    } else {
      // Fresh start immediately grants standard 3D Fez gameplay feel once pedestal touched (or active immediately in villageville_3d)
      this.state.player.fezAwakened = startRoom !== 'gomez_house_2d';
    }

    this.state.screen = 'playing';
    this.syncRoomMesh(true);
    this.persistCurrentSlot();
  }

  private persistCurrentSlot(): void {
    if (this.state.screen === 'title') return;
    this.saveManager.saveSlot(this.activeSlot, this.state, this.settings);
  }

  private setScreen(screen: GameScreen): void {
    if (this.state.screen === screen) return;
    const from = this.state.screen;
    this.state.screen = screen;
    if (screen === 'map') {
      this.state.worldMap.selectedRoomId = this.state.roomId;
    }
    if (screen === 'title') {
      // Reset view yaw cleanly for title diorama backdrop
      this.state.viewRotation.active = false;
    } else if (from === 'title') {
      snapViewpointImmediate(this.state, this.state.viewpoint);
    }
  }

  private applySettingsPatch(patch: Partial<RenderSettings>): void {
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    this.saveManager.saveSettings(this.settings);
    this.input.setDeadzone(this.settings.deadzone);
    this.input.setTouchMode(this.settings.touchOverlayMode);
    this.input.setHapticsEnabled(this.settings.hapticsEnabled);
    this.audio.setVolumes(
      this.settings.masterVolume,
      this.settings.musicVolume,
      this.settings.sfxVolume,
    );
  }

  private warpRoom(roomId: string, spawn?: Vec3): boolean {
    if (!this.world.hasLevel(roomId)) return false;
    const ok = this.world.transitionToRoom(this.state, roomId, undefined, spawn);
    if (ok) {
      snapViewpointImmediate(this.state, this.state.viewpoint);
      this.syncRoomMesh(true);
      this.state.lastStateHash = hashSimState(this.state);
      this.persistCurrentSlot();
    }
    return ok;
  }

  private async setPackMode(mode: AssetPackMode): Promise<boolean> {
    if (!this.assetPackProvider) {
      if (mode === 'builtin') {
        this.applySettingsPatch({ assetPackMode: 'builtin' });
        return true;
      }
      return false;
    }
    const ok = await this.assetPackProvider.setMode(mode);
    if (ok) {
      this.applySettingsPatch({ assetPackMode: mode });
      this.syncRoomMesh(true);
    }
    return ok;
  }

  private getAssetStatus(): { mode: AssetPackMode; customReady: boolean; loadedKeys: number } {
    if (!this.assetPackProvider) {
      return { mode: 'builtin', customReady: false, loadedKeys: 107 };
    }
    return {
      mode: this.assetPackProvider.getMode(),
      customReady: this.assetPackProvider.isCustomAvailable(),
      loadedKeys: this.assetPackProvider.getLoadedKeyCount(),
    };
  }

  private createDebugBridge(): DebugBridge {
    return {
      getState: () => this.state,
      getMetrics: (): RuntimeMetrics => ({
        fps: this.measuredFps,
        targetFps: this.settings.targetFps,
        simHz: FEZ_CONSTANTS.SIM_HZ,
        tick: this.state.tick,
        roomId: this.state.roomId,
        viewpoint: this.state.viewpoint,
        playerAction: this.state.player.action,
        playerPos: { ...this.state.player.pos },
        inBackground: this.state.player.inBackground,
        grounded: this.state.player.grounded,
        timeOfDayHours: this.state.timeOfDay.hours,
        dayPhase: this.state.timeOfDay.phase,
        stateHash: formatHashHex(this.state.lastStateHash),
        activeDevice: this.input.getActiveDevice(),
        assetPackMode: this.getAssetStatus().mode,
        customPackAvailable: this.getAssetStatus().customReady,
        drawCalls: this.renderer.getDrawCalls(),
      }),
      stepTicks: (count: number, inputOverride?: Partial<InputFrame>) => {
        const clamped = Math.max(0, Math.min(3600, Math.floor(count)));
        const base = createEmptyInputFrame('keyboard');
        const merged: InputFrame = { ...base, ...(inputOverride ?? {}) };
        for (let i = 0; i < clamped; i++) {
          const frame: InputFrame =
            i === 0
              ? merged
              : {
                  ...merged,
                  jumpPressed: false,
                  actionPressed: false,
                  rotateLeftPressed: false,
                  rotateRightPressed: false,
                  mapPressed: false,
                  inventoryPressed: false,
                  firstPersonPressed: false,
                  pausePressed: false,
                  zoomInPressed: false,
                  zoomOutPressed: false,
                };
          this.runOneSimTick(frame);
        }
        return this.state;
      },
      setInput: (input) => {
        this.injectedInput = input;
      },
      startGame: (slot: 0 | 1 | 2 = 0) => {
        this.startGameSlot(slot);
      },
      warpRoom: (roomId: string, spawn?: Vec3) => {
        if (this.state.screen === 'title') {
          this.startGameSlot(this.activeSlot);
        }
        return this.warpRoom(roomId, spawn);
      },
      setViewpoint: (vp: OrthoViewpoint) => {
        snapViewpointImmediate(this.state, vp);
        this.state.lastStateHash = hashSimState(this.state);
      },
      rotateWorld: (dir: -1 | 1) => {
        const level = this.world.getLevel(this.state.roomId);
        queueViewRotation(this.state, level, dir);
      },
      setTimeOfDay: (hours: number, freeze = true) => {
        setTimeOfDayHours(this.state.timeOfDay, hours, freeze);
      },
      grantResources: (opts: {
        goldenCubes?: number;
        cubeBits?: number;
        antiCubes?: number;
        keys?: number;
        artifacts?: ArtifactId[];
        heartCubes?: number;
        owls?: string[];
      }) => {
        const inv = this.state.inventory;
        if (opts.goldenCubes !== undefined) {
          inv.goldenCubes = Math.min(32, inv.goldenCubes + opts.goldenCubes);
        }
        if (opts.cubeBits !== undefined) {
          inv.cubeBits += opts.cubeBits;
          while (inv.cubeBits >= FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube) {
            inv.cubeBits -= FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube;
            inv.goldenCubes = Math.min(32, inv.goldenCubes + 1);
          }
        }
        if (opts.antiCubes !== undefined) {
          inv.antiCubes = Math.min(32, inv.antiCubes + opts.antiCubes);
        }
        if (opts.keys !== undefined) {
          inv.keys = Math.min(32, inv.keys + opts.keys);
        }
        if (opts.artifacts) {
          for (const a of opts.artifacts) {
            if (!inv.artifacts.includes(a)) inv.artifacts.push(a);
          }
        }
        if (opts.heartCubes !== undefined) {
          inv.heartCubes = Math.min(3, inv.heartCubes + opts.heartCubes);
        }
        if (opts.owls) {
          for (const o of opts.owls) {
            if (!inv.owls.includes(o)) inv.owls.push(o);
          }
        }
        this.state.hud.visibilityTimer = FEZ_CONSTANTS.HUD_TIMINGS.visibleSec;
        this.state.hud.alpha = 1;
        this.persistCurrentSlot();
      },
      toggleJetpack: (enabled?: boolean) => {
        this.state.player.jetpackUnlocked = enabled ?? !this.state.player.jetpackUnlocked;
      },
      toggleFirstPerson: (enabled?: boolean) => {
        this.state.firstPerson.active = enabled ?? !this.state.firstPerson.active;
      },
      setColorSwap: (mode: ColorSwapMode) => {
        this.applySettingsPatch({ colorSwap: mode });
      },
      setTargetFps: (fps: TargetFps) => {
        this.applySettingsPatch({ targetFps: fps });
      },
      setClassicSnap: (enabled: boolean) => {
        this.applySettingsPatch({ classic60HzSnap: enabled });
      },
      setScaleMode: (mode: ScaleMode) => {
        this.applySettingsPatch({ scaleMode: mode });
      },
      setPackMode: (mode: AssetPackMode) => this.setPackMode(mode),
      openScreen: (screen: GameScreen) => {
        this.setScreen(screen);
      },
      triggerCodeInput: (seq: CodeInput[]) => {
        const level = this.world.getLevel(this.state.roomId);
        for (const c of seq) {
          this.world.recordCodeInput(this.state, level, c);
        }
        const events = this.state.events.slice();
        this.state.events.length = 0;
        this.dispatchEvents(events);
      },
      triggerEnding: (kind: '32' | '64') => {
        if (kind === '32') {
          this.state.inventory.ending32Seen = true;
          this.state.inventory.ngPlusUnlocked = true;
          this.state.screen = 'ending_32';
        } else {
          this.state.inventory.ending64Seen = true;
          this.state.inventory.ngPlusUnlocked = true;
          this.state.screen = 'ending_64';
        }
        this.state.endingTimer = 0;
      },
      getHash: () => formatHashHex(this.state.lastStateHash),
      resetSave: (slot?: 0 | 1 | 2) => {
        if (slot !== undefined) {
          this.saveManager.resetSlot(slot);
        } else {
          this.saveManager.resetAll();
        }
      },
      getTouchState: () => this.input.getTouchSnapshot(),
      getGamepadState: () => this.input.getGamepadSnapshot(),
      getRoomIds: () => this.world.getAllLevels().map((l) => l.id),
      getAssetStatus: () => this.getAssetStatus(),
    };
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.debugDrawer?.dispose();
    this.ui.dispose();
    this.renderer.dispose();
    this.audio.dispose();
    this.input.dispose();
  }
}
