// ============================================================================
// krunked FEZ — Pixel-Crisp FEZ UI Manager
// Implements UiController cleanly inside #ui-root:
// - Luminous Title Screen with pixel banner, rotating Golden Hexahedron,
//   3-slot Save Selector, Custom Asset Pack loader/toggle, dynamic glyph hints
// - Auto-fading Minimalist FEZ HUD + Room/DayPhase indicator + Speech Bubbles
// - Full Pause & Options Menu (FPS, 60Hz Snap, ScaleMode, ColorSwap, Audio,
//   Deadzone, Touch Mode, Haptics, Asset Pack, Live Keybinds Editor)
// - Interactive 3D World Map Overlay (#FFBE24 gold completed borders, zoom, warp)
// - Inventory / Artifacts Inspector, Observatory Telescope, and 32/64-Cube Endings
// ============================================================================

import {
  COLOR_SWAP_MODES,
  FEZ_CONSTANTS,
  type ArtifactId,
  type AssetPackMode,
  type ColorSwapMode,
  type GamepadGlyphStyle,
  type GamepadSnapshot,
  type GameScreen,
  type LevelDef,
  type RenderSettings,
  type SaveSlotSummary,
  type SimState,
  type TargetFps,
  type UiCallbacks,
  type UiController,
} from '../contracts/index.ts';
import { drawPixelText, drawZuishColumn } from '../assets/BitmapFont.ts';

interface ProjectedMapNode {
  level: LevelDef;
  sx: number;
  sy: number;
  depth: number;
  radius: number;
}

const ARTIFACT_META: Record<ArtifactId, { name: string; color: string; lore: string }> = {
  tome: {
    name: 'THE TOME',
    color: '#d93848',
    lore: 'An ancient red codex chronicling the hexahedron awakening.',
  },
  writing_cube: {
    name: 'WRITING CUBE',
    color: '#38f2ff',
    lore: 'Engraved with Zuish square glyphs read top-to-bottom, right-to-left.',
  },
  counting_cube: {
    name: 'COUNTING CUBE',
    color: '#ffbe24',
    lore: 'A numbered relic encoding the sacred four-face bell sequence.',
  },
  skull: {
    name: 'ANCIENT SKULL',
    color: '#f2ece0',
    lore: 'Echoes of an earlier visitor who wandered beyond the monoliths.',
  },
};

function formatClock(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const hh = Math.floor(norm);
  const mm = Math.floor((norm - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getControlHintString(gamepad: GamepadSnapshot): string {
  if (!gamepad.connected || !gamepad.calibrated) {
    return 'MOVE: WASD/ARROWS  |  JUMP: SPACE  |  ROTATE: Q / E  |  ACT: F  |  MAP: TAB  |  PAUSE: ESC';
  }
  const style: GamepadGlyphStyle = gamepad.glyphStyle;
  if (style === 'playstation') {
    return 'WASD / L-STICK  |  JUMP: SPACE / CROSS  |  ROTATE: Q/E / L1-R1  |  ACT: F / SQ  |  MAP: TAB  |  PAUSE: ESC';
  }
  if (style === 'switch') {
    return 'WASD / L-STICK  |  JUMP: SPACE / B  |  ROTATE: Q/E / L-R  |  ACT: F / Y  |  MAP: TAB  |  PAUSE: ESC';
  }
  return 'WASD / L-STICK  |  JUMP: SPACE / A  |  ROTATE: Q/E / LB-RB  |  ACT: F / X  |  MAP: TAB  |  PAUSE: ESC';
}

export class UiManager implements UiController {
  private readonly root: HTMLElement;
  private readonly callbacks: UiCallbacks;
  private readonly styleEl: HTMLStyleElement;
  private readonly container: HTMLDivElement;

  // Screen layers
  private readonly titleLayer: HTMLDivElement;
  private readonly hudLayer: HTMLDivElement;
  private readonly pauseLayer: HTMLDivElement;
  private readonly mapLayer: HTMLDivElement;
  private readonly invLayer: HTMLDivElement;
  private readonly scopeLayer: HTMLDivElement;
  private readonly endingLayer: HTMLDivElement;

  // Hidden file input for custom pack loading
  private readonly packFileInput: HTMLInputElement;

  // Title elements
  private readonly titleBannerCanvas: HTMLCanvasElement;
  private readonly titleEmblemCanvas: HTMLCanvasElement;
  private readonly titleSlotsEl: HTMLDivElement;
  private readonly titlePackStatusEl: HTMLDivElement;
  private readonly titlePackBtnBuiltin: HTMLButtonElement;
  private readonly titlePackBtnCustom: HTMLButtonElement;
  private readonly titleHintsEl: HTMLDivElement;

  // HUD elements
  private readonly hudLeftEl: HTMLDivElement;
  private readonly hudGoldVal: HTMLSpanElement;
  private readonly hudAntiVal: HTMLSpanElement;
  private readonly hudShardVal: HTMLSpanElement;
  private readonly hudKeyVal: HTMLSpanElement;
  private readonly hudHeartVal: HTMLSpanElement;
  private readonly hudToastEl: HTMLDivElement;
  private readonly hudRoomEl: HTMLDivElement;
  private readonly hudPhaseEl: HTMLDivElement;
  private readonly hudViewEl: HTMLDivElement;
  private readonly speechBoxEl: HTMLDivElement;
  private readonly speechSpeakerEl: HTMLDivElement;
  private readonly speechTextEl: HTMLDivElement;
  private readonly fpBannerEl: HTMLDivElement;

  // Pause elements
  private readonly pauseBodyEl: HTMLDivElement;
  private readonly pausePackInfoEl: HTMLDivElement;
  private readonly pauseGamepadInfoEl: HTMLDivElement;
  private readonly keybindsListEl: HTMLDivElement;

  // Map elements
  private readonly mapCanvas: HTMLCanvasElement;
  private readonly mapInfoTitleEl: HTMLDivElement;
  private readonly mapInfoMetaEl: HTMLDivElement;
  private readonly mapWarpBtn: HTMLButtonElement;
  private readonly mapZoomLabelEl: HTMLSpanElement;

  // Inventory elements
  private readonly invGridEl: HTMLDivElement;
  private readonly invStatsEl: HTMLDivElement;

  // Telescope & Ending canvases
  private readonly scopeCanvas: HTMLCanvasElement;
  private readonly endingCanvas: HTMLCanvasElement;
  private readonly endingTitleEl: HTMLDivElement;
  private readonly endingSubEl: HTMLDivElement;

  // Interactive UI state
  private activeScreen: GameScreen | null = null;
  private animTime = 0;
  private lastSlotsKey = '';
  private lastSettingsKey = '';
  private lastPackKey = '';
  private lastHintsText = '';
  private lastInvKey = '';
  private listeningKeybindAction: string | null = null;
  private packFeedbackMsg = '';

  // Local 3D World Map interaction state
  private mapYaw = 0.65;
  private mapPitch = 0.42;
  private mapZoomIdx = 2;
  private lastSimMapYaw = 0;
  private lastSimMapPitch = 0;
  private lastSimMapZoom = 2;
  private mapDragging = false;
  private mapLastPtrX = 0;
  private mapLastPtrY = 0;
  private projectedNodes: ProjectedMapNode[] = [];
  private lastSelectedRoomId = '';
  private latestLevels: readonly LevelDef[] = [];
  private latestState: SimState | null = null;

  private readonly onWindowKeyDown: (e: KeyboardEvent) => void;

  constructor(root: HTMLElement, callbacks: UiCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = UI_STYLES;
    document.head.appendChild(this.styleEl);

    this.container = document.createElement('div');
    this.container.className = 'kf-root';
    this.root.appendChild(this.container);

    // Hidden custom pack file/folder picker
    this.packFileInput = document.createElement('input');
    this.packFileInput.type = 'file';
    this.packFileInput.multiple = true;
    this.packFileInput.style.display = 'none';
    this.packFileInput.addEventListener('change', () => {
      if (this.packFileInput.files && this.packFileInput.files.length > 0) {
        void this.handlePackFiles(this.packFileInput.files);
      }
      this.packFileInput.value = '';
    });
    this.container.appendChild(this.packFileInput);

    // ------------------------------------------------------------------------
    // 1. TITLE SCREEN LAYER
    // ------------------------------------------------------------------------
    this.titleLayer = document.createElement('div');
    this.titleLayer.className = 'kf-screen kf-title';
    this.titleLayer.innerHTML = `
      <div class="kf-title-card">
        <div class="kf-title-hero">
          <canvas class="kf-emblem-canvas" width="96" height="96"></canvas>
          <canvas class="kf-banner-canvas" width="440" height="72"></canvas>
          <div class="kf-subtitle">2.5D PERSPECTIVE-ROTATION DIORAMA</div>
        </div>
        <div class="kf-slots"></div>
        <div class="kf-pack-bar">
          <button class="kf-btn kf-btn-accent" data-act="load-pack">LOAD CUSTOM PACK</button>
          <button class="kf-btn" data-act="pack-builtin">USE BUILT-IN ART</button>
          <button class="kf-btn" data-act="pack-custom">USE CUSTOM PACK</button>
        </div>
        <div class="kf-pack-status"></div>
        <div class="kf-hints"></div>
      </div>
    `;
    this.titleBannerCanvas = this.titleLayer.querySelector('.kf-banner-canvas') as HTMLCanvasElement;
    this.titleEmblemCanvas = this.titleLayer.querySelector('.kf-emblem-canvas') as HTMLCanvasElement;
    this.titleSlotsEl = this.titleLayer.querySelector('.kf-slots') as HTMLDivElement;
    this.titlePackStatusEl = this.titleLayer.querySelector('.kf-pack-status') as HTMLDivElement;
    this.titlePackBtnBuiltin = this.titleLayer.querySelector('[data-act="pack-builtin"]') as HTMLButtonElement;
    this.titlePackBtnCustom = this.titleLayer.querySelector('[data-act="pack-custom"]') as HTMLButtonElement;
    this.titleHintsEl = this.titleLayer.querySelector('.kf-hints') as HTMLDivElement;

    this.titleLayer.querySelector('[data-act="load-pack"]')?.addEventListener('click', () => {
      this.packFileInput.click();
    });
    this.titlePackBtnBuiltin.addEventListener('click', () => {
      void this.callbacks.onTogglePackMode('builtin');
    });
    this.titlePackBtnCustom.addEventListener('click', () => {
      void this.callbacks.onTogglePackMode('custom');
    });
    this.renderTitleBanner();
    this.container.appendChild(this.titleLayer);

    // ------------------------------------------------------------------------
    // 2. MINIMALIST FEZ HUD + SPEECH BUBBLES LAYER
    // ------------------------------------------------------------------------
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'kf-hud';
    this.hudLayer.innerHTML = `
      <div class="kf-hud-left">
        <div class="kf-hud-row"><span class="kf-pip kf-pip-gold"></span><span class="kf-val" data-k="gold">0</span></div>
        <div class="kf-hud-row"><span class="kf-pip kf-pip-anti"></span><span class="kf-val" data-k="anti">0</span></div>
        <div class="kf-hud-row"><span class="kf-pip kf-pip-shard"></span><span class="kf-val" data-k="shard">0/8</span></div>
        <div class="kf-hud-row"><span class="kf-pip kf-pip-key"></span><span class="kf-val" data-k="key">0</span></div>
        <div class="kf-hud-row"><span class="kf-pip kf-pip-heart"></span><span class="kf-val" data-k="heart">0</span></div>
        <div class="kf-hud-toast"></div>
      </div>
      <div class="kf-hud-right">
        <div class="kf-room-name"></div>
        <div class="kf-room-meta">
          <span class="kf-phase"></span>
          <span class="kf-view"></span>
        </div>
      </div>
      <div class="kf-fp-banner">FIRST-PERSON VIEW — MOVE LOOK / PRESS V OR ESC TO EXIT</div>
      <div class="kf-speech">
        <div class="kf-speech-speaker"></div>
        <div class="kf-speech-text"></div>
      </div>
    `;
    this.hudLeftEl = this.hudLayer.querySelector('.kf-hud-left') as HTMLDivElement;
    this.hudGoldVal = this.hudLayer.querySelector('[data-k="gold"]') as HTMLSpanElement;
    this.hudAntiVal = this.hudLayer.querySelector('[data-k="anti"]') as HTMLSpanElement;
    this.hudShardVal = this.hudLayer.querySelector('[data-k="shard"]') as HTMLSpanElement;
    this.hudKeyVal = this.hudLayer.querySelector('[data-k="key"]') as HTMLSpanElement;
    this.hudHeartVal = this.hudLayer.querySelector('[data-k="heart"]') as HTMLSpanElement;
    this.hudToastEl = this.hudLayer.querySelector('.kf-hud-toast') as HTMLDivElement;
    this.hudRoomEl = this.hudLayer.querySelector('.kf-room-name') as HTMLDivElement;
    this.hudPhaseEl = this.hudLayer.querySelector('.kf-phase') as HTMLDivElement;
    this.hudViewEl = this.hudLayer.querySelector('.kf-view') as HTMLDivElement;
    this.speechBoxEl = this.hudLayer.querySelector('.kf-speech') as HTMLDivElement;
    this.speechSpeakerEl = this.hudLayer.querySelector('.kf-speech-speaker') as HTMLDivElement;
    this.speechTextEl = this.hudLayer.querySelector('.kf-speech-text') as HTMLDivElement;
    this.fpBannerEl = this.hudLayer.querySelector('.kf-fp-banner') as HTMLDivElement;
    this.container.appendChild(this.hudLayer);

    // ------------------------------------------------------------------------
    // 3. PAUSE & OPTIONS MENU LAYER
    // ------------------------------------------------------------------------
    this.pauseLayer = document.createElement('div');
    this.pauseLayer.className = 'kf-screen kf-modal-backdrop';
    this.pauseLayer.innerHTML = `
      <div class="kf-modal kf-pause-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">PAUSED — OPTIONS</span>
          <div class="kf-btn-row">
            <button class="kf-btn kf-btn-gold" data-act="resume">RESUME</button>
            <button class="kf-btn kf-btn-danger" data-act="quit">QUIT TO TITLE</button>
          </div>
        </div>
        <div class="kf-pause-scroll">
          <div class="kf-pause-body"></div>
          <div class="kf-section-label">ASSET PACK</div>
          <div class="kf-pack-bar">
            <button class="kf-btn kf-btn-accent" data-act="p-load-pack">LOAD CUSTOM PACK</button>
            <button class="kf-btn" data-act="p-builtin">BUILT-IN</button>
            <button class="kf-btn" data-act="p-custom">CUSTOM</button>
          </div>
          <div class="kf-pause-pack-info"></div>
          <div class="kf-section-label">CONTROLLER STATUS</div>
          <div class="kf-pause-gp-info"></div>
          <div class="kf-section-label">
            <span>KEYBINDS</span>
            <button class="kf-btn kf-btn-sm" data-act="reset-binds">RESET DEFAULTS</button>
          </div>
          <div class="kf-keybinds"></div>
        </div>
      </div>
    `;
    this.pauseBodyEl = this.pauseLayer.querySelector('.kf-pause-body') as HTMLDivElement;
    this.pausePackInfoEl = this.pauseLayer.querySelector('.kf-pause-pack-info') as HTMLDivElement;
    this.pauseGamepadInfoEl = this.pauseLayer.querySelector('.kf-pause-gp-info') as HTMLDivElement;
    this.keybindsListEl = this.pauseLayer.querySelector('.kf-keybinds') as HTMLDivElement;

    this.pauseLayer.querySelector('[data-act="resume"]')?.addEventListener('click', () => this.callbacks.onResume());
    this.pauseLayer.querySelector('[data-act="quit"]')?.addEventListener('click', () => this.callbacks.onQuitToTitle());
    this.pauseLayer.querySelector('[data-act="p-load-pack"]')?.addEventListener('click', () => this.packFileInput.click());
    this.pauseLayer.querySelector('[data-act="p-builtin"]')?.addEventListener('click', () => void this.callbacks.onTogglePackMode('builtin'));
    this.pauseLayer.querySelector('[data-act="p-custom"]')?.addEventListener('click', () => void this.callbacks.onTogglePackMode('custom'));
    this.pauseLayer.querySelector('[data-act="reset-binds"]')?.addEventListener('click', () => {
      this.listeningKeybindAction = null;
      this.callbacks.onResetKeybinds();
      this.renderKeybinds();
    });
    this.container.appendChild(this.pauseLayer);

    // ------------------------------------------------------------------------
    // 4. INTERACTIVE 3D WORLD MAP OVERLAY
    // ------------------------------------------------------------------------
    this.mapLayer = document.createElement('div');
    this.mapLayer.className = 'kf-screen kf-modal-backdrop';
    this.mapLayer.innerHTML = `
      <div class="kf-modal kf-map-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">3D WORLD MAP</span>
          <div class="kf-btn-row">
            <button class="kf-btn kf-btn-sm" data-act="zoom-out">-</button>
            <span class="kf-map-zoom">20x</span>
            <button class="kf-btn kf-btn-sm" data-act="zoom-in">+</button>
            <button class="kf-btn" data-act="close-map">CLOSE</button>
          </div>
        </div>
        <canvas class="kf-map-canvas" width="760" height="420"></canvas>
        <div class="kf-map-footer">
          <div>
            <div class="kf-map-room-title"></div>
            <div class="kf-map-room-meta">DRAG TO ORBIT • CLICK NODE TO INSPECT • GOLD BORDER = COMPLETED</div>
          </div>
          <button class="kf-btn kf-btn-gold" data-act="warp-room">WARP GATE TRAVEL</button>
        </div>
      </div>
    `;
    this.mapCanvas = this.mapLayer.querySelector('.kf-map-canvas') as HTMLCanvasElement;
    this.mapInfoTitleEl = this.mapLayer.querySelector('.kf-map-room-title') as HTMLDivElement;
    this.mapInfoMetaEl = this.mapLayer.querySelector('.kf-map-room-meta') as HTMLDivElement;
    this.mapWarpBtn = this.mapLayer.querySelector('[data-act="warp-room"]') as HTMLButtonElement;
    this.mapZoomLabelEl = this.mapLayer.querySelector('.kf-map-zoom') as HTMLSpanElement;

    this.mapLayer.querySelector('[data-act="close-map"]')?.addEventListener('click', () => this.callbacks.onCloseOverlay());
    this.mapLayer.querySelector('[data-act="zoom-in"]')?.addEventListener('click', () => {
      this.mapZoomIdx = Math.min(FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE.length - 1, this.mapZoomIdx + 1);
    });
    this.mapLayer.querySelector('[data-act="zoom-out"]')?.addEventListener('click', () => {
      this.mapZoomIdx = Math.max(0, this.mapZoomIdx - 1);
    });
    this.mapWarpBtn.addEventListener('click', () => {
      if (this.lastSelectedRoomId) {
        this.callbacks.onWarpRoom(this.lastSelectedRoomId);
      }
    });
    this.bindMapPointerEvents();
    this.container.appendChild(this.mapLayer);

    // ------------------------------------------------------------------------
    // 5. INVENTORY & ARTIFACTS INSPECTOR
    // ------------------------------------------------------------------------
    this.invLayer = document.createElement('div');
    this.invLayer.className = 'kf-screen kf-modal-backdrop';
    this.invLayer.innerHTML = `
      <div class="kf-modal kf-inv-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">RELICS & ARTIFACTS</span>
          <button class="kf-btn" data-act="close-inv">CLOSE</button>
        </div>
        <div class="kf-inv-stats"></div>
        <div class="kf-inv-grid"></div>
      </div>
    `;
    this.invStatsEl = this.invLayer.querySelector('.kf-inv-stats') as HTMLDivElement;
    this.invGridEl = this.invLayer.querySelector('.kf-inv-grid') as HTMLDivElement;
    this.invLayer.querySelector('[data-act="close-inv"]')?.addEventListener('click', () => this.callbacks.onCloseOverlay());
    this.container.appendChild(this.invLayer);

    // ------------------------------------------------------------------------
    // 6. OBSERVATORY TELESCOPE STAR-BLINK VIEW
    // ------------------------------------------------------------------------
    this.scopeLayer = document.createElement('div');
    this.scopeLayer.className = 'kf-screen kf-modal-backdrop';
    this.scopeLayer.innerHTML = `
      <div class="kf-modal kf-scope-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">OBSERVATORY TELESCOPE</span>
          <button class="kf-btn" data-act="close-scope">EXIT VIEW</button>
        </div>
        <canvas class="kf-scope-canvas" width="520" height="360"></canvas>
        <div class="kf-scope-hint">OBSERVE THE PULSING BINARY STAR CONSTELLATION</div>
      </div>
    `;
    this.scopeCanvas = this.scopeLayer.querySelector('.kf-scope-canvas') as HTMLCanvasElement;
    this.scopeLayer.querySelector('[data-act="close-scope"]')?.addEventListener('click', () => this.callbacks.onCloseOverlay());
    this.container.appendChild(this.scopeLayer);

    // ------------------------------------------------------------------------
    // 7. 32-CUBE / 64-CUBE ENDING OVERLAY
    // ------------------------------------------------------------------------
    this.endingLayer = document.createElement('div');
    this.endingLayer.className = 'kf-screen kf-modal-backdrop';
    this.endingLayer.innerHTML = `
      <div class="kf-modal kf-ending-modal">
        <canvas class="kf-ending-canvas" width="440" height="220"></canvas>
        <div class="kf-ending-title"></div>
        <div class="kf-ending-sub"></div>
        <button class="kf-btn kf-btn-gold" data-act="ending-continue">CONTINUE JOURNEY</button>
      </div>
    `;
    this.endingCanvas = this.endingLayer.querySelector('.kf-ending-canvas') as HTMLCanvasElement;
    this.endingTitleEl = this.endingLayer.querySelector('.kf-ending-title') as HTMLDivElement;
    this.endingSubEl = this.endingLayer.querySelector('.kf-ending-sub') as HTMLDivElement;
    this.endingLayer.querySelector('[data-act="ending-continue"]')?.addEventListener('click', () => {
      this.callbacks.onEndingContinue();
    });
    this.container.appendChild(this.endingLayer);

    // Live keybind capture listener
    this.onWindowKeyDown = (e: KeyboardEvent): void => {
      if (!this.listeningKeybindAction) return;
      e.preventDefault();
      e.stopPropagation();
      const action = this.listeningKeybindAction;
      this.listeningKeybindAction = null;
      if (e.code !== 'Escape') {
        this.callbacks.onSetKeybind(action, e.code);
      }
      this.renderKeybinds();
    };
    window.addEventListener('keydown', this.onWindowKeyDown, true);
  }

  private async handlePackFiles(files: FileList): Promise<void> {
    this.packFeedbackMsg = 'LOADING CUSTOM PACK...';
    this.titlePackStatusEl.textContent = this.packFeedbackMsg;
    this.pausePackInfoEl.textContent = this.packFeedbackMsg;
    try {
      const res = await this.callbacks.onLoadCustomPackFiles(files);
      this.packFeedbackMsg = res.message || (res.ok ? `LOADED ${res.count} ASSETS` : 'NO COMPATIBLE ASSETS FOUND');
    } catch {
      this.packFeedbackMsg = 'FAILED TO LOAD CUSTOM PACK';
    }
    this.lastPackKey = '';
  }

  private renderTitleBanner(): void {
    const ctx = this.titleBannerCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, this.titleBannerCanvas.width, this.titleBannerCanvas.height);
    // Decorative Zuish flanking glyphs
    drawZuishColumn(ctx, 'FEZ', 10, 12, 2, '#38f2ff');
    drawZuishColumn(ctx, 'KFK', this.titleBannerCanvas.width - 22, 12, 2, '#38f2ff');
    // Main luminous pixel title
    drawPixelText(ctx, 'KRUNKED FEZ', this.titleBannerCanvas.width / 2, 16, {
      scale: 5,
      color: '#ffdf5e',
      shadowColor: '#8c3419',
      align: 'center',
      letterSpacing: 1,
    });
  }

  private renderTitleEmblem(): void {
    const ctx = this.titleEmblemCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.titleEmblemCanvas.width;
    const h = this.titleEmblemCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle golden aura
    const cx = w * 0.5;
    const cy = h * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 2.4);
    ctx.fillStyle = `rgba(255, 190, 36, ${0.14 + pulse * 0.1})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();

    // Animated rotating 3D Golden Hexahedron cube
    const a = this.animTime * 1.1;
    const b = 0.55 + Math.sin(this.animTime * 0.7) * 0.2;
    const r = 24;
    const verts: Array<[number, number, number]> = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    ];
    const proj = verts.map(([x, y, z]) => {
      const x1 = x * Math.cos(a) - z * Math.sin(a);
      const z1 = x * Math.sin(a) + z * Math.cos(a);
      const y2 = y * Math.cos(b) - z1 * Math.sin(b);
      const z2 = y * Math.sin(b) + z1 * Math.cos(b);
      return { x: cx + x1 * r, y: cy + y2 * r, z: z2 };
    });

    const faces: Array<{ idx: [number, number, number, number]; shade: string }> = [
      { idx: [0, 1, 2, 3], shade: '#cc7c10' },
      { idx: [4, 5, 6, 7], shade: '#ffbe24' },
      { idx: [0, 1, 5, 4], shade: '#e09316' },
      { idx: [2, 3, 7, 6], shade: '#ffe66d' },
      { idx: [1, 2, 6, 5], shade: '#ffd23f' },
      { idx: [0, 3, 7, 4], shade: '#b5670c' },
    ];

    faces
      .map((f) => ({
        ...f,
        avgZ: (proj[f.idx[0]].z + proj[f.idx[1]].z + proj[f.idx[2]].z + proj[f.idx[3]].z) * 0.25,
      }))
      .sort((u, v) => u.avgZ - v.avgZ)
      .forEach((f) => {
        ctx.fillStyle = f.shade;
        ctx.strokeStyle = '#fff9c4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(proj[f.idx[0]].x, proj[f.idx[0]].y);
        for (let k = 1; k < 4; k++) ctx.lineTo(proj[f.idx[k]].x, proj[f.idx[k]].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
  }

  private bindMapPointerEvents(): void {
    this.mapCanvas.addEventListener('pointerdown', (e) => {
      this.mapDragging = true;
      this.mapLastPtrX = e.clientX;
      this.mapLastPtrY = e.clientY;
      this.mapCanvas.setPointerCapture(e.pointerId);
    });
    this.mapCanvas.addEventListener('pointermove', (e) => {
      if (!this.mapDragging) return;
      const dx = e.clientX - this.mapLastPtrX;
      const dy = e.clientY - this.mapLastPtrY;
      this.mapLastPtrX = e.clientX;
      this.mapLastPtrY = e.clientY;
      this.mapYaw += dx * 0.01;
      this.mapPitch = Math.max(-1.1, Math.min(1.1, this.mapPitch + dy * 0.01));
    });
    this.mapCanvas.addEventListener('pointerup', (e) => {
      const moved = Math.hypot(e.clientX - this.mapLastPtrX, e.clientY - this.mapLastPtrY);
      this.mapDragging = false;
      if (moved < 6) {
        const rect = this.mapCanvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.mapCanvas.width;
        const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.mapCanvas.height;
        // Pick frontmost matching node
        for (let i = this.projectedNodes.length - 1; i >= 0; i--) {
          const n = this.projectedNodes[i];
          if (Math.hypot(lx - n.sx, ly - n.sy) <= n.radius + 8) {
            this.lastSelectedRoomId = n.level.id;
            this.callbacks.onSelectMapRoom(n.level.id);
            break;
          }
        }
      }
    });
  }

  // ==========================================================================
  // MAIN FRAME UPDATE
  // ==========================================================================

  update(
    state: SimState,
    levels: readonly LevelDef[],
    settings: RenderSettings,
    slots: readonly SaveSlotSummary[],
    packStatus: { mode: AssetPackMode; customReady: boolean; loadedKeys: number },
    gamepad: GamepadSnapshot,
    dtSec: number,
  ): void {
    this.animTime += dtSec;
    this.latestLevels = levels;
    this.latestState = state;

    // 1. Switch active screen visibility ONLY on change
    if (this.activeScreen !== state.screen) {
      this.activeScreen = state.screen;
      this.listeningKeybindAction = null;
      this.titleLayer.style.display = state.screen === 'title' ? 'flex' : 'none';
      this.hudLayer.style.display = state.screen === 'playing' ? 'block' : 'none';
      this.pauseLayer.style.display = state.screen === 'paused' ? 'flex' : 'none';
      this.mapLayer.style.display = state.screen === 'map' ? 'flex' : 'none';
      this.invLayer.style.display = state.screen === 'inventory' ? 'flex' : 'none';
      this.scopeLayer.style.display = state.screen === 'telescope' ? 'flex' : 'none';
      this.endingLayer.style.display =
        state.screen === 'ending_32' || state.screen === 'ending_64' ? 'flex' : 'none';

      if (state.screen === 'paused') {
        this.lastSettingsKey = '';
        this.renderKeybinds();
      }
      if (state.screen === 'map') {
        this.lastSelectedRoomId = state.worldMap.selectedRoomId || state.roomId;
        this.mapZoomIdx = state.worldMap.zoomIndex;
        this.lastSimMapYaw = state.worldMap.yaw;
        this.lastSimMapPitch = state.worldMap.pitch;
        this.lastSimMapZoom = state.worldMap.zoomIndex;
      }
      if (state.screen === 'ending_32' || state.screen === 'ending_64') {
        const is64 = state.screen === 'ending_64';
        this.endingTitleEl.textContent = is64
          ? '64-CUBE TRANSCENDENCE — TRUE ENDING'
          : '32-CUBE HARMONY — HEXAHEDRON RESTORED';
        this.endingSubEl.textContent = is64
          ? `GOLDEN CUBES: ${state.inventory.goldenCubes}  •  ANTI-CUBES: ${state.inventory.antiCubes}  •  HEART CUBES: ${state.inventory.heartCubes}`
          : `GOLDEN CUBES: ${state.inventory.goldenCubes}  •  NEW GAME+ & FIRST-PERSON MODE UNLOCKED`;
      }
    }

    // 2. Screen-specific updates
    if (state.screen === 'title') {
      this.renderTitleEmblem();
      this.updateTitleSlots(slots);
      this.updatePackStatus(packStatus);
      const hint = getControlHintString(gamepad);
      if (hint !== this.lastHintsText) {
        this.lastHintsText = hint;
        this.titleHintsEl.textContent = hint;
      }
    } else if (state.screen === 'playing') {
      this.updateHud(state, levels);
    } else if (state.screen === 'paused') {
      this.updatePauseOptions(settings);
      this.updatePackStatus(packStatus);
      this.pauseGamepadInfoEl.textContent = gamepad.connected
        ? `${gamepad.name} [${gamepad.glyphStyle.toUpperCase()}] • ${gamepad.calibrated ? 'CALIBRATED' : 'CALIBRATING...'} • DEADZONE ${gamepad.deadzone.toFixed(2)}`
        : 'NO GAMEPAD DETECTED — CONNECT XBOX / PLAYSTATION / SWITCH / TESLA CONTROLLER';
    } else if (state.screen === 'map') {
      if (!this.mapDragging) {
        if (state.worldMap.yaw !== this.lastSimMapYaw) {
          this.mapYaw += state.worldMap.yaw - this.lastSimMapYaw;
          this.lastSimMapYaw = state.worldMap.yaw;
        }
        if (state.worldMap.pitch !== this.lastSimMapPitch) {
          this.mapPitch = Math.max(-1.1, Math.min(1.1, this.mapPitch + (state.worldMap.pitch - this.lastSimMapPitch)));
          this.lastSimMapPitch = state.worldMap.pitch;
        }
        if (state.worldMap.zoomIndex !== this.lastSimMapZoom) {
          this.mapZoomIdx = state.worldMap.zoomIndex;
          this.lastSimMapZoom = state.worldMap.zoomIndex;
        }
      }
      this.renderWorldMap(state, levels);
    } else if (state.screen === 'inventory') {
      this.updateInventory(state);
    } else if (state.screen === 'telescope') {
      this.renderTelescope(state);
    } else if (state.screen === 'ending_32' || state.screen === 'ending_64') {
      this.renderEndingCanvas(state.screen === 'ending_64');
    }
  }

  private updateTitleSlots(slots: readonly SaveSlotSummary[]): void {
    const key = slots
      .map((s) => `${s.slot}:${s.exists}:${s.roomName}:${s.goldenCubes}:${s.antiCubes}:${s.heartCubes}`)
      .join('|');
    if (key === this.lastSlotsKey) return;
    this.lastSlotsKey = key;

    this.titleSlotsEl.innerHTML = '';
    for (const s of slots) {
      const card = document.createElement('div');
      card.className = 'kf-slot-card';
      const title = document.createElement('div');
      title.className = 'kf-slot-title';
      title.textContent = `SLOT ${s.slot + 1}`;
      const meta = document.createElement('div');
      meta.className = 'kf-slot-meta';
      meta.textContent = s.exists
        ? `${s.roomName.toUpperCase()} • ${s.goldenCubes}G / ${s.antiCubes}A / ${s.heartCubes}H`
        : 'EMPTY — NEW ADVENTURE';

      const actions = document.createElement('div');
      actions.className = 'kf-slot-actions';

      const playBtn = document.createElement('button');
      playBtn.className = 'kf-btn kf-btn-gold';
      playBtn.textContent = s.exists ? 'CONTINUE' : 'START';
      playBtn.addEventListener('click', () => this.callbacks.onStartSlot(s.slot));
      actions.appendChild(playBtn);

      if (s.exists) {
        const rstBtn = document.createElement('button');
        rstBtn.className = 'kf-btn kf-btn-sm kf-btn-danger';
        rstBtn.textContent = 'RESET';
        rstBtn.addEventListener('click', () => this.callbacks.onResetSlot(s.slot));
        actions.appendChild(rstBtn);
      }

      card.append(title, meta, actions);
      this.titleSlotsEl.appendChild(card);
    }
  }

  private updatePackStatus(packStatus: { mode: AssetPackMode; customReady: boolean; loadedKeys: number }): void {
    const key = `${packStatus.mode}:${packStatus.customReady}:${packStatus.loadedKeys}:${this.packFeedbackMsg}`;
    if (key === this.lastPackKey) return;
    this.lastPackKey = key;

    const statusLine =
      this.packFeedbackMsg ||
      (packStatus.mode === 'custom'
        ? `ACTIVE: CUSTOM PACK (${packStatus.loadedKeys} OVERRIDES)`
        : packStatus.customReady
          ? `ACTIVE: BUILT-IN PROCEDURAL ART (CUSTOM READY: ${packStatus.loadedKeys})`
          : 'ACTIVE: BUILT-IN 16x16 TRIXEL ART PACK');

    this.titlePackStatusEl.textContent = statusLine;
    this.pausePackInfoEl.textContent = statusLine;

    this.titlePackBtnBuiltin.classList.toggle('kf-active', packStatus.mode === 'builtin');
    this.titlePackBtnCustom.classList.toggle('kf-active', packStatus.mode === 'custom');
    this.titlePackBtnCustom.disabled = !packStatus.customReady;

    const pBuilt = this.pauseLayer.querySelector('[data-act="p-builtin"]') as HTMLButtonElement | null;
    const pCust = this.pauseLayer.querySelector('[data-act="p-custom"]') as HTMLButtonElement | null;
    pBuilt?.classList.toggle('kf-active', packStatus.mode === 'builtin');
    pCust?.classList.toggle('kf-active', packStatus.mode === 'custom');
    if (pCust) pCust.disabled = !packStatus.customReady;
  }

  private updateHud(state: SimState, levels: readonly LevelDef[]): void {
    const hudAlpha = Math.max(0, Math.min(1, state.hud.alpha));
    this.hudLeftEl.style.opacity = hudAlpha.toFixed(3);
    this.hudGoldVal.textContent = String(state.inventory.goldenCubes);
    this.hudAntiVal.textContent = String(state.inventory.antiCubes);
    this.hudShardVal.textContent = `${state.inventory.cubeBits}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.cubeBitsPerCube}`;
    this.hudKeyVal.textContent = String(state.inventory.keys);
    this.hudHeartVal.textContent = String(state.inventory.heartCubes);
    this.hudToastEl.textContent = state.hud.lastCollectLabel || '';

    const room = levels.find((l) => l.id === state.roomId);
    this.hudRoomEl.textContent = (room?.name ?? state.roomId).toUpperCase();
    this.hudPhaseEl.textContent = `${state.timeOfDay.phase.toUpperCase()} ${formatClock(state.timeOfDay.hours)}`;
    this.hudViewEl.textContent = state.viewpoint.toUpperCase();

    this.fpBannerEl.style.display = state.firstPerson.active ? 'block' : 'none';

    // Speech Bubbles (activeSpeech takes priority, then Dot companion message)
    const activeSpeech = state.puzzleState.activeSpeech;
    if (activeSpeech && activeSpeech.lines.length > 0) {
      const idx = Math.max(0, Math.min(activeSpeech.lines.length - 1, activeSpeech.lineIndex));
      this.speechSpeakerEl.textContent = activeSpeech.speaker.toUpperCase();
      this.speechTextEl.textContent = activeSpeech.lines[idx];
      this.speechBoxEl.style.display = 'block';
    } else if (state.dot.speaking && state.dot.message) {
      this.speechSpeakerEl.textContent = 'DOT';
      this.speechTextEl.textContent = state.dot.message;
      this.speechBoxEl.style.display = 'block';
    } else {
      this.speechBoxEl.style.display = 'none';
    }
  }

  private updatePauseOptions(settings: RenderSettings): void {
    const key = JSON.stringify(settings);
    if (key === this.lastSettingsKey) return;
    this.lastSettingsKey = key;

    this.pauseBodyEl.innerHTML = '';

    const addSegRow = <T extends string | number>(
      label: string,
      options: readonly { label: string; value: T }[],
      current: T,
      onPick: (val: T) => void,
    ): void => {
      const row = document.createElement('div');
      row.className = 'kf-opt-row';
      const lbl = document.createElement('span');
      lbl.className = 'kf-opt-label';
      lbl.textContent = label;
      const grp = document.createElement('div');
      grp.className = 'kf-seg-group';
      for (const opt of options) {
        const b = document.createElement('button');
        b.className = `kf-btn kf-btn-sm ${opt.value === current ? 'kf-active' : ''}`;
        b.textContent = opt.label;
        b.addEventListener('click', () => onPick(opt.value));
        grp.appendChild(b);
      }
      row.append(lbl, grp);
      this.pauseBodyEl.appendChild(row);
    };

    const addSliderRow = (
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
      fmt: (v: number) => string,
      onChange: (v: number) => void,
    ): void => {
      const row = document.createElement('div');
      row.className = 'kf-opt-row';
      const lbl = document.createElement('span');
      lbl.className = 'kf-opt-label';
      lbl.textContent = label;
      const wrap = document.createElement('div');
      wrap.className = 'kf-slider-wrap';
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(value);
      const valEl = document.createElement('span');
      valEl.className = 'kf-slider-val';
      valEl.textContent = fmt(value);
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        valEl.textContent = fmt(v);
        onChange(v);
      });
      wrap.append(inp, valEl);
      row.append(lbl, wrap);
      this.pauseBodyEl.appendChild(row);
    };

    addSegRow<TargetFps>(
      'TARGET FPS',
      [
        { label: '30', value: 30 },
        { label: '60', value: 60 },
        { label: '120', value: 120 },
      ],
      settings.targetFps,
      (targetFps) => this.callbacks.onSettingsChange({ targetFps }),
    );

    addSegRow<string>(
      'CLASSIC 60HZ SNAP',
      [
        { label: 'OFF', value: 'off' },
        { label: 'ON', value: 'on' },
      ],
      settings.classic60HzSnap ? 'on' : 'off',
      (v) => this.callbacks.onSettingsChange({ classic60HzSnap: v === 'on' }),
    );

    addSegRow<RenderSettings['scaleMode']>(
      'SCALE MODE',
      [
        { label: 'PIXEL-PERFECT', value: 'pixel_perfect' },
        { label: 'FULL ASPECT', value: 'full_aspect' },
      ],
      settings.scaleMode,
      (scaleMode) => this.callbacks.onSettingsChange({ scaleMode }),
    );

    addSegRow<ColorSwapMode>(
      'COLORSWAP PALETTE',
      COLOR_SWAP_MODES.map((m) => ({ label: m.toUpperCase(), value: m })),
      settings.colorSwap,
      (colorSwap) => this.callbacks.onSettingsChange({ colorSwap }),
    );

    addSliderRow(
      'MASTER VOLUME',
      0,
      1,
      0.05,
      settings.masterVolume,
      (v) => `${Math.round(v * 100)}%`,
      (masterVolume) => this.callbacks.onSettingsChange({ masterVolume }),
    );
    addSliderRow(
      'MUSIC VOLUME',
      0,
      1,
      0.05,
      settings.musicVolume,
      (v) => `${Math.round(v * 100)}%`,
      (musicVolume) => this.callbacks.onSettingsChange({ musicVolume }),
    );
    addSliderRow(
      'SFX VOLUME',
      0,
      1,
      0.05,
      settings.sfxVolume,
      (v) => `${Math.round(v * 100)}%`,
      (sfxVolume) => this.callbacks.onSettingsChange({ sfxVolume }),
    );
    addSliderRow(
      'CONTROLLER DEADZONE',
      0.05,
      0.45,
      0.01,
      settings.deadzone,
      (v) => v.toFixed(2),
      (deadzone) => this.callbacks.onSettingsChange({ deadzone }),
    );

    addSegRow<'auto' | 'off'>(
      'TOUCH OVERLAY',
      [
        { label: 'AUTO', value: 'auto' },
        { label: 'OFF', value: 'off' },
      ],
      settings.touchOverlayMode,
      (touchOverlayMode) => this.callbacks.onSettingsChange({ touchOverlayMode }),
    );

    addSegRow<string>(
      'GAMEPAD HAPTICS',
      [
        { label: 'ON', value: 'on' },
        { label: 'OFF', value: 'off' },
      ],
      settings.hapticsEnabled ? 'on' : 'off',
      (v) => this.callbacks.onSettingsChange({ hapticsEnabled: v === 'on' }),
    );
  }

  private renderKeybinds(): void {
    const binds = this.callbacks.onGetKeybinds();
    this.keybindsListEl.innerHTML = '';
    for (const [action, code] of Object.entries(binds)) {
      const row = document.createElement('div');
      row.className = 'kf-bind-row';
      const lbl = document.createElement('span');
      lbl.textContent = action.replace(/([A-Z])/g, ' $1').toUpperCase();
      const btn = document.createElement('button');
      btn.className = `kf-btn kf-btn-sm ${this.listeningKeybindAction === action ? 'kf-btn-gold' : ''}`;
      btn.textContent = this.listeningKeybindAction === action ? 'PRESS KEY...' : code;
      btn.addEventListener('click', () => {
        this.listeningKeybindAction = action;
        this.renderKeybinds();
      });
      row.append(lbl, btn);
      this.keybindsListEl.appendChild(row);
    }
  }

  // ==========================================================================
  // INTERACTIVE 3D WORLD MAP RENDERER (#FFBE24 GOLD COMPLETED BORDERS)
  // ==========================================================================

  private renderWorldMap(state: SimState, levels: readonly LevelDef[]): void {
    const ctx = this.mapCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;

    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, w, h);

    // Subtle cosmic grid
    ctx.strokeStyle = 'rgba(72, 118, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const zoomVal = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE[this.mapZoomIdx] ?? 20;
    this.mapZoomLabelEl.textContent = `${zoomVal}x`;
    const scale = 340 / Math.max(5, zoomVal);

    // Compute centroid
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const l of levels) {
      cx += l.nodePos.x;
      cy += l.nodePos.y;
      cz += l.nodePos.z;
    }
    if (levels.length > 0) {
      cx /= levels.length;
      cy /= levels.length;
      cz /= levels.length;
    }

    const cosY = Math.cos(this.mapYaw);
    const sinY = Math.sin(this.mapYaw);
    const cosP = Math.cos(this.mapPitch);
    const sinP = Math.sin(this.mapPitch);

    const projectedById = new Map<string, ProjectedMapNode>();
    this.projectedNodes = [];

    for (const l of levels) {
      const dx = l.nodePos.x - cx;
      const dy = l.nodePos.y - cy;
      const dz = l.nodePos.z - cz;

      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const ry = dy * cosP - rz * sinP;
      const depth = dy * sinP + rz * cosP;

      const sx = w * 0.5 + rx * scale;
      const sy = h * 0.5 - ry * scale;
      const radius = Math.max(12, Math.min(28, 16 + scale * 0.18));
      const node: ProjectedMapNode = { level: l, sx, sy, depth, radius };
      projectedById.set(l.id, node);
      this.projectedNodes.push(node);
    }

    // Draw neighbor links first
    ctx.strokeStyle = 'rgba(180, 214, 255, 0.45)';
    ctx.lineWidth = Math.max(2, scale * FEZ_CONSTANTS.WORLD_MAP_LINK_THICKNESS * 2.5);
    for (const l of levels) {
      const a = projectedById.get(l.id);
      if (!a) continue;
      for (const nid of l.mapNeighbors) {
        const b = projectedById.get(nid);
        if (!b || l.id > nid) continue;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    // Sort back-to-front and render iconic FEZ square 3D map nodes
    this.projectedNodes.sort((a, b) => a.depth - b.depth);
    const visited = new Set(state.inventory.visitedRooms);
    const completed = new Set(state.inventory.completedRooms);
    const selectedId = this.lastSelectedRoomId || state.worldMap.selectedRoomId || state.roomId;

    for (const n of this.projectedNodes) {
      const isCur = n.level.id === state.roomId;
      const isSel = n.level.id === selectedId;
      const isComp = completed.has(n.level.id);
      const isVis = visited.has(n.level.id) || isCur;
      const sz = n.radius * 1.45;
      const half = sz * 0.5;

      // Node fill
      ctx.fillStyle = isCur
        ? '#2d5794'
        : isVis
          ? '#1a2747'
          : '#111626';
      ctx.fillRect(Math.round(n.sx - half), Math.round(n.sy - half), Math.round(sz), Math.round(sz));

      // Crisp border: #FFBE24 GOLD for completed rooms!
      ctx.strokeStyle = isComp
        ? FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR
        : isSel
          ? '#38f2ff'
          : isVis
            ? '#f4f1e8'
            : '#4a5575';
      ctx.lineWidth = isComp || isSel ? 3 : 2;
      ctx.strokeRect(Math.round(n.sx - half), Math.round(n.sy - half), Math.round(sz), Math.round(sz));

      // Warp Gate cyan diamond pip
      if (n.level.hasWarpGate) {
        ctx.fillStyle = '#38f2ff';
        ctx.fillRect(Math.round(n.sx - 3), Math.round(n.sy - 3), 6, 6);
      }

      // Current room crimson fez marker
      if (isCur) {
        ctx.fillStyle = '#e62e3d';
        ctx.fillRect(Math.round(n.sx - 4), Math.round(n.sy - half - 9), 8, 6);
      }

      // Label
      if (isVis || isSel) {
        ctx.fillStyle = isComp ? FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR : '#e8e4d8';
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(n.level.name.toUpperCase(), n.sx, n.sy + half + 14);
      }
    }

    // Selected room footer metadata
    const selLevel = levels.find((l) => l.id === selectedId) ?? levels.find((l) => l.id === state.roomId);
    if (selLevel) {
      const isComp = completed.has(selLevel.id);
      const canWarp = selLevel.id !== state.roomId && (selLevel.hasWarpGate || visited.has(selLevel.id));
      this.mapInfoTitleEl.textContent = `${selLevel.name.toUpperCase()} (${selLevel.biome.toUpperCase()})${isComp ? ' ★ COMPLETED' : ''}`;
      this.mapInfoMetaEl.textContent = selLevel.hasWarpGate
        ? 'WARP GATE ACTIVE • CLICK WARP TO FAST-TRAVEL'
        : visited.has(selLevel.id)
          ? 'VISITED ROOM • FAST-TRAVEL AVAILABLE'
          : 'EXPLORE NEIGHBORING DOORS TO DISCOVER';
      this.mapWarpBtn.disabled = !canWarp;
    }
  }

  private updateInventory(state: SimState): void {
    const inv = state.inventory;
    const key = `${inv.goldenCubes}:${inv.antiCubes}:${inv.cubeBits}:${inv.keys}:${inv.heartCubes}:${inv.owls.length}:${inv.artifacts.join(',')}`;
    if (key === this.lastInvKey) return;
    this.lastInvKey = key;

    this.invStatsEl.innerHTML = `
      <div class="kf-stat-chip">GOLDEN CUBES: <b>${inv.goldenCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.goldenCubes}</b></div>
      <div class="kf-stat-chip">ANTI-CUBES: <b>${inv.antiCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.antiCubes}</b></div>
      <div class="kf-stat-chip">SHARDS: <b>${inv.cubeBits}/8</b></div>
      <div class="kf-stat-chip">KEYS: <b>${inv.keys}</b></div>
      <div class="kf-stat-chip">OWLS: <b>${inv.owls.length}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.owls}</b></div>
      <div class="kf-stat-chip">HEART CUBES: <b>${inv.heartCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.heartCubes}</b></div>
    `;

    this.invGridEl.innerHTML = '';
    const allIds: ArtifactId[] = ['tome', 'writing_cube', 'counting_cube', 'skull'];
    for (const id of allIds) {
      const owned = inv.artifacts.includes(id);
      const meta = ARTIFACT_META[id];
      const card = document.createElement('div');
      card.className = `kf-art-card ${owned ? 'kf-owned' : 'kf-locked'}`;
      card.innerHTML = `
        <div class="kf-art-icon" style="border-color:${owned ? meta.color : '#39425c'}; background:${owned ? meta.color : '#171d2e'}"></div>
        <div class="kf-art-name">${owned ? meta.name : '??? UNKNOWN RELIC'}</div>
        <div class="kf-art-lore">${owned ? meta.lore : 'Hidden somewhere across the archipelago.'}</div>
      `;
      this.invGridEl.appendChild(card);
    }
  }

  private renderTelescope(state: SimState): void {
    const ctx = this.scopeCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.scopeCanvas.width;
    const h = this.scopeCanvas.height;
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, w, h);

    // Circular telescope aperture mask
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.44, 0, Math.PI * 2);
    ctx.clip();

    // Deep starry nebula
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, 200);
    grad.addColorStop(0, '#162854');
    grad.addColorStop(1, '#070b1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ambient constellation stars
    for (let i = 0; i < 48; i++) {
      const sx = ((i * 97 + 31) % w);
      const sy = ((i * 61 + 53) % h);
      const tw = 0.45 + 0.55 * Math.sin(this.animTime * 2.5 + i);
      ctx.fillStyle = `rgba(210, 238, 255, ${tw.toFixed(2)})`;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Pulsing binary code stars driven by FEZ_CONSTANTS.TELESCOPE_CODE
    const code = FEZ_CONSTANTS.TELESCOPE_CODE;
    const idx =
      (state.puzzleState.telescopeBlinkIndex + Math.floor(this.animTime * 1.4)) % code.length;
    const symbol = code[idx];
    const pulse = Math.sin(this.animTime * 1.4 * Math.PI) > -0.2;

    const leftBright = pulse && symbol === 'L';
    const rightBright = pulse && symbol === 'R';
    const drawStar = (x: number, y: number, lit: boolean, col: string): void => {
      ctx.fillStyle = lit ? col : 'rgba(120, 150, 200, 0.25)';
      const r = lit ? 9 : 4;
      ctx.fillRect(x - r, y - 2, r * 2, 4);
      ctx.fillRect(x - 2, y - r, 4, r * 2);
      if (lit) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - 3, y - 3, 6, 6);
      }
    };
    drawStar(w * 0.36, h * 0.48, leftBright, '#38f2ff');
    drawStar(w * 0.64, h * 0.48, rightBright, '#ffbe24');

    // Crosshair reticle
    ctx.strokeStyle = 'rgba(255, 190, 36, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    ctx.restore();

    // Brass viewport ring
    ctx.strokeStyle = '#ffbe24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.44, 0, Math.PI * 2);
    ctx.stroke();
  }

  private renderEndingCanvas(is64: boolean): void {
    const ctx = this.endingCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.endingCanvas.width;
    const h = this.endingCanvas.height;
    ctx.fillStyle = '#070a18';
    ctx.fillRect(0, 0, w, h);

    // Expanding luminous cosmic rings
    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < 6; i++) {
      const p = ((this.animTime * 0.35 + i / 6) % 1);
      const rad = 18 + p * 170;
      ctx.strokeStyle = is64
        ? `rgba(56, 242, 255, ${(1 - p) * 0.65})`
        : `rgba(255, 190, 36, ${(1 - p) * 0.65})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - rad * 0.6, cy - rad * 0.6, rad * 1.2, rad * 1.2);
    }

    // Center golden/iridescent cube symbol
    ctx.fillStyle = is64 ? '#38f2ff' : '#ffbe24';
    ctx.fillRect(cx - 22, cy - 22, 44, 44);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 22, cy - 22, 44, 44);
    if (this.latestState && this.latestLevels.length > 0) {
      drawPixelText(ctx, is64 ? '64 CUBES' : '32 CUBES', cx, cy + 44, {
        scale: 2,
        color: '#fff5b8',
        align: 'center',
      });
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onWindowKeyDown, true);
    this.container.remove();
    this.styleEl.remove();
  }
}

// ============================================================================
// SCOPED PIXEL-CRISP FEZ UI STYLESHEET
// ============================================================================

const UI_STYLES = /* css */ `
.kf-root {
  position: fixed;
  inset: 0;
  pointer-events: none;
  font-family: 'Courier New', Courier, monospace;
  color: #f4f1e8;
  letter-spacing: 0.04em;
}
.kf-root canvas {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
}
.kf-screen {
  position: fixed;
  inset: 0;
  display: none;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right))
    max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
}
.kf-title {
  background: radial-gradient(circle at 50% 35%, rgba(28, 44, 92, 0.72), rgba(7, 10, 22, 0.90));
}
.kf-title-card {
  width: min(680px, 96vw);
  max-height: 94vh;
  overflow-y: auto;
  background: rgba(11, 16, 32, 0.92);
  border: 3px solid #ffbe24;
  box-shadow: 0 0 0 3px #14192b, 0 18px 48px rgba(0, 0, 0, 0.65);
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}
.kf-title-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.kf-banner-canvas {
  width: min(440px, 84vw);
  height: auto;
}
.kf-subtitle {
  font-size: 12px;
  color: #8ee8ff;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.kf-slots {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 640px) {
  .kf-slots { grid-template-columns: 1fr; }
}
.kf-slot-card {
  background: rgba(20, 29, 54, 0.88);
  border: 2px solid #496094;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kf-slot-title {
  font-size: 14px;
  font-weight: 700;
  color: #ffde59;
}
.kf-slot-meta {
  font-size: 11px;
  color: #c8d3eb;
  min-height: 28px;
}
.kf-slot-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.kf-pack-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.kf-pack-status, .kf-pause-pack-info, .kf-pause-gp-info {
  font-size: 11px;
  color: #9dc8e8;
  text-align: center;
}
.kf-hints {
  font-size: 11px;
  color: #b7c2db;
  text-align: center;
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  padding-top: 10px;
  width: 100%;
}
.kf-btn {
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  color: #f4f1e8;
  background: #1c2848;
  border: 2px solid #5972ab;
  padding: 7px 12px;
  letter-spacing: 0.06em;
  transition: transform 0.08s ease, border-color 0.1s ease, background 0.1s ease;
}
.kf-btn:hover:not(:disabled) {
  border-color: #ffbe24;
  background: #283966;
}
.kf-btn:active:not(:disabled) {
  transform: translateY(1px);
}
.kf-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.kf-btn-sm { padding: 4px 8px; font-size: 11px; }
.kf-btn-gold {
  background: #d98f16;
  border-color: #ffe37a;
  color: #141118;
}
.kf-btn-gold:hover:not(:disabled) {
  background: #ffbe24;
  border-color: #ffffff;
}
.kf-btn-accent {
  background: #185773;
  border-color: #38f2ff;
}
.kf-btn-danger {
  background: #591c28;
  border-color: #d94156;
}
.kf-btn.kf-active {
  background: #ffbe24;
  border-color: #fff6b8;
  color: #13111c;
}

/* HUD */
.kf-hud {
  position: fixed;
  inset: 0;
  display: none;
  pointer-events: none;
}
.kf-hud-left {
  position: fixed;
  top: max(14px, env(safe-area-inset-top));
  left: max(14px, env(safe-area-inset-left));
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: rgba(10, 14, 28, 0.72);
  border: 2px solid rgba(255, 190, 36, 0.55);
  padding: 8px 12px;
  transition: opacity 0.12s linear;
}
.kf-hud-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}
.kf-pip {
  width: 12px;
  height: 12px;
  display: inline-block;
  border: 2px solid #ffffff;
}
.kf-pip-gold { background: #ffbe24; }
.kf-pip-anti { background: #38f2ff; border-color: #4b5eff; }
.kf-pip-shard { background: #ffe46b; width: 9px; height: 9px; margin: 1.5px; }
.kf-pip-key { background: #f2c44e; border-radius: 50%; }
.kf-pip-heart { background: #ff2b63; }
.kf-hud-toast {
  font-size: 11px;
  color: #ffdf5e;
  font-weight: 700;
}
.kf-hud-right {
  position: fixed;
  top: max(14px, env(safe-area-inset-top));
  right: max(14px, env(safe-area-inset-right));
  text-align: right;
  background: rgba(10, 14, 28, 0.62);
  border: 2px solid rgba(142, 232, 255, 0.35);
  padding: 6px 12px;
}
.kf-room-name {
  font-size: 13px;
  font-weight: 700;
  color: #f7f3e8;
}
.kf-room-meta {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  font-size: 11px;
  color: #93d8f8;
  margin-top: 2px;
}
.kf-fp-banner {
  display: none;
  position: fixed;
  top: max(14px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  background: rgba(10, 14, 28, 0.8);
  border: 2px solid #38f2ff;
  padding: 5px 12px;
  font-size: 11px;
  color: #8ef5ff;
}
.kf-speech {
  display: none;
  position: fixed;
  bottom: max(22px, env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: min(560px, 90vw);
  background: rgba(11, 15, 30, 0.94);
  border: 3px solid #f4f1e8;
  box-shadow: 0 0 0 3px #14192b;
  padding: 12px 16px;
}
.kf-speech-speaker {
  font-size: 11px;
  font-weight: 700;
  color: #38f2ff;
  margin-bottom: 4px;
}
.kf-speech-text {
  font-size: 14px;
  line-height: 1.45;
  color: #fffdf5;
}

/* MODALS */
.kf-modal-backdrop {
  background: rgba(7, 10, 22, 0.78);
}
.kf-modal {
  background: rgba(11, 16, 32, 0.96);
  border: 3px solid #ffbe24;
  box-shadow: 0 0 0 3px #14192b, 0 18px 48px rgba(0, 0, 0, 0.7);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 92vh;
}
.kf-pause-modal { width: min(620px, 95vw); }
.kf-map-modal { width: min(820px, 96vw); }
.kf-inv-modal { width: min(640px, 95vw); }
.kf-scope-modal { width: min(560px, 95vw); align-items: center; }
.kf-ending-modal { width: min(520px, 95vw); align-items: center; text-align: center; }

.kf-modal-header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 2px solid rgba(255, 190, 36, 0.35);
  padding-bottom: 8px;
}
.kf-modal-title {
  font-size: 15px;
  font-weight: 700;
  color: #ffdf5e;
}
.kf-btn-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.kf-pause-scroll {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}
.kf-pause-body { display: flex; flex-direction: column; gap: 8px; }
.kf-opt-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.kf-opt-label { font-size: 12px; font-weight: 700; color: #dbe5f7; }
.kf-seg-group { display: flex; gap: 4px; flex-wrap: wrap; }
.kf-slider-wrap { display: flex; align-items: center; gap: 8px; }
.kf-slider-val { font-size: 12px; width: 42px; text-align: right; color: #ffde59; }
.kf-section-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: #8ee8ff;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  padding-top: 8px;
}
.kf-keybinds {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
@media (max-width: 560px) {
  .kf-keybinds { grid-template-columns: 1fr; }
}
.kf-bind-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  background: rgba(20, 29, 54, 0.7);
  padding: 5px 8px;
  border: 1px solid #354773;
}

/* WORLD MAP */
.kf-map-canvas {
  width: 100%;
  height: auto;
  border: 2px solid #364b7a;
  cursor: grab;
  touch-action: none;
}
.kf-map-canvas:active { cursor: grabbing; }
.kf-map-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.kf-map-room-title { font-size: 14px; font-weight: 700; color: #ffdf5e; }
.kf-map-room-meta { font-size: 11px; color: #9fc5e8; }
.kf-map-zoom { font-size: 12px; color: #8ee8ff; min-width: 34px; text-align: center; }

/* INVENTORY */
.kf-inv-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.kf-stat-chip {
  font-size: 11px;
  background: rgba(24, 34, 64, 0.9);
  border: 1px solid #4d679e;
  padding: 5px 9px;
}
.kf-stat-chip b { color: #ffdf5e; }
.kf-inv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 540px) {
  .kf-inv-grid { grid-template-columns: 1fr; }
}
.kf-art-card {
  background: rgba(18, 26, 48, 0.9);
  border: 2px solid #3b4f7d;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.kf-art-card.kf-owned { border-color: #ffbe24; }
.kf-art-icon { width: 22px; height: 22px; border: 2px solid; }
.kf-art-name { font-size: 12px; font-weight: 700; color: #f7f3e8; }
.kf-art-lore { font-size: 11px; color: #b7c6e3; line-height: 1.35; }

/* TELESCOPE & ENDING */
.kf-scope-canvas, .kf-ending-canvas {
  width: 100%;
  max-width: 520px;
  height: auto;
  border: 2px solid #3c5282;
}
.kf-scope-hint { font-size: 11px; color: #8ee8ff; }
.kf-ending-title { font-size: 16px; font-weight: 700; color: #ffdf5e; }
.kf-ending-sub { font-size: 12px; color: #c7d6f2; }
`;
