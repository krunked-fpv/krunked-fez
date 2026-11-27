// ============================================================================
// krunked FEZ — Pixel-Crisp FEZ UI Manager (Wave 2)
// Implements UiController cleanly inside #ui-root:
// - Luminous Title Screen with pixel banner, rotating Golden Hexahedron,
//   3-slot Save Selector, Custom Asset Pack loader/toggle, dynamic glyph hints
// - Auto-fading Minimalist FEZ HUD + Room/DayPhase indicator + Speech Bubbles
// - Full Pause & Options Menu (FPS, 60Hz Snap, ScaleMode, ColorSwap, Audio,
//   Deadzone, Touch Mode, Haptics, Asset Pack, Live Keybinds Editor)
// - Interactive 3D World Map Overlay (true 3D projected cubes, luminous links,
//   #FFBE24 gold completed borders, cyan Warp Gate rings, Treasure/Secret badges,
//   mouse/touch/keyboard/gamepad orbit, smooth zoom cycle, one-click/Enter warp)
// - Observatory Telescope Star-Blink Overlay (brass aperture vignette, real
//   RTLTLTRTRTLT warm-gold Right / cool-cyan Left binary star + ROT L/R hints)
// - Inventory / 3D Artifact Inspector (draggable rotating pixel-3D canvases
//   for tome, writing_cube, counting_cube, skull + Owl/Heart/NG+ status)
// - 32-Cube & 64-Cube Cosmic Ending Sequences (hyper-zoom hexahedron/tesseract
//   starfield, 100%/209.4% completion, credits, NG+ unlocks, CONTINUE IN NG+)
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

interface ArtifactInspectorSlot {
  id: ArtifactId;
  card: HTMLDivElement;
  canvas: HTMLCanvasElement;
  nameEl: HTMLDivElement;
  loreEl: HTMLDivElement;
  yaw: number;
  pitch: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
}

const ARTIFACT_ORDER: readonly ArtifactId[] = ['tome', 'writing_cube', 'counting_cube', 'skull'];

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

const TREASURE_ENTITY_TYPES = new Set([
  'GoldenCube',
  'CubeShard',
  'TreasureChest',
  'Artifact',
  'SkeletonKey',
]);

const SECRET_ENTITY_TYPES = new Set([
  'AntiCube',
  'HeartCube',
  'Bell',
  'TetrominoObelisk',
  'CodeMachine',
  'WeightSwitch',
  'PivotPillar',
  'ValveWheel',
  'Tombstone',
  'Telescope',
  'ClockHand',
  'TuningFork',
  'HeartAltar',
  'Owl',
  'DestructibleWall',
]);

function parseTelescopeSequence(raw: string): Array<'R' | 'L'> {
  const tokens: Array<'R' | 'L'> = [];
  let i = 0;
  while (i < raw.length) {
    const pair = raw.slice(i, i + 2).toUpperCase();
    if (pair === 'RT') {
      tokens.push('R');
      i += 2;
      continue;
    }
    if (pair === 'LT') {
      tokens.push('L');
      i += 2;
      continue;
    }
    const ch = raw[i].toUpperCase();
    if (ch === 'R' || ch === 'L') {
      tokens.push(ch);
    }
    i += 1;
  }
  return tokens.length > 0 ? tokens : ['R', 'L', 'L', 'R', 'R', 'L'];
}

const TELESCOPE_PULSES = parseTelescopeSequence(FEZ_CONSTANTS.TELESCOPE_CODE);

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

function computeCompletionPercent(state: SimState, is64Screen: boolean): string {
  const inv = state.inventory;
  const totalCubes = inv.goldenCubes + inv.antiCubes;
  // Classic FEZ 209.4% scale: 32 cubes = 100%, 64 cubes = 200%, 4 artifacts = 6%, 3 hearts = 3.4%
  const cubePct = (Math.min(64, totalCubes) / 32) * 100;
  const artPct = Math.min(4, inv.artifacts.length) * 1.5;
  const heartPct = (Math.min(3, inv.heartCubes) / 3) * 3.4;
  let pct = cubePct + artPct + heartPct;
  if (is64Screen && pct < 200) {
    pct = 209.4;
  } else if (!is64Screen && pct < 100) {
    pct = 100.0;
  }
  if (Math.abs(pct - 209.4) < 0.08) return '209.4%';
  if (Math.abs(pct - 100) < 0.08) return '100%';
  return `${pct.toFixed(1)}%`;
}

function getRoomBadgeStatus(
  level: LevelDef,
  state: SimState,
  completedSet: ReadonlySet<string>,
): { hasTreasure: boolean; hasSecret: boolean } {
  if (completedSet.has(level.id)) {
    return { hasTreasure: false, hasSecret: false };
  }
  const collected = new Set(state.inventory.collectedIds);
  const solved = new Set(state.puzzleState.solvedPuzzles);
  const owls = new Set(state.inventory.owls);

  let hasTreasure = false;
  let hasSecret = false;

  for (let i = 0; i < level.entities.length; i++) {
    const ent = level.entities[i];
    if (TREASURE_ENTITY_TYPES.has(ent.type)) {
      if (ent.type === 'TreasureChest') {
        const rid = ent.rewardId ?? `chest_reward_${ent.id}`;
        if (!collected.has(rid)) hasTreasure = true;
      } else if (!collected.has(ent.id)) {
        hasTreasure = true;
      }
    } else if (SECRET_ENTITY_TYPES.has(ent.type)) {
      if (ent.type === 'AntiCube' || ent.type === 'HeartCube') {
        if (!collected.has(ent.id)) hasSecret = true;
      } else if (ent.type === 'Owl') {
        if (ent.owlId && !owls.has(ent.owlId)) hasSecret = true;
      } else if (ent.type === 'ClockHand' && ent.clockHandKind) {
        if (!state.puzzleState.clockHandsSolved[ent.clockHandKind]) hasSecret = true;
      } else if (ent.type === 'HeartAltar') {
        if (state.puzzleState.heartAltarLit < 3) hasSecret = true;
      } else if (ent.puzzleId) {
        if (!solved.has(ent.puzzleId)) hasSecret = true;
      } else if (ent.rewardId && !collected.has(ent.rewardId)) {
        hasSecret = true;
      }
    }
  }
  return { hasTreasure, hasSecret };
}

function drawProjected3DBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hx: number,
  hy: number,
  hz: number,
  yaw: number,
  pitch: number,
  shades: { top: string; front: string; right: string; back: string; left: string; bottom: string },
  strokeColor: string,
  lineWidth = 1.5,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
): void {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const raw: Array<[number, number, number]> = [
    [-hx, -hy, -hz],
    [hx, -hy, -hz],
    [hx, hy, -hz],
    [-hx, hy, -hz],
    [-hx, -hy, hz],
    [hx, -hy, hz],
    [hx, hy, hz],
    [-hx, hy, hz],
  ];

  const proj = raw.map(([vx, vy, vz]) => {
    const x0 = vx + offsetX;
    const y0 = vy + offsetY;
    const z0 = vz + offsetZ;
    const x1 = x0 * cosY - z0 * sinY;
    const z1 = x0 * sinY + z0 * cosY;
    const y2 = y0 * cosP - z1 * sinP;
    const z2 = y0 * sinP + z1 * cosP;
    return { x: cx + x1, y: cy - y2, z: z2 };
  });

  const faces: Array<{ idx: [number, number, number, number]; shade: string }> = [
    { idx: [0, 1, 2, 3], shade: shades.back },
    { idx: [4, 5, 6, 7], shade: shades.front },
    { idx: [0, 1, 5, 4], shade: shades.bottom },
    { idx: [3, 2, 6, 7], shade: shades.top },
    { idx: [1, 2, 6, 5], shade: shades.right },
    { idx: [0, 3, 7, 4], shade: shades.left },
  ];

  const sorted = faces
    .map((f) => ({
      idx: f.idx,
      shade: f.shade,
      avgZ: (proj[f.idx[0]].z + proj[f.idx[1]].z + proj[f.idx[2]].z + proj[f.idx[3]].z) * 0.25,
    }))
    .sort((a, b) => a.avgZ - b.avgZ);

  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeColor;
  for (let i = 0; i < sorted.length; i++) {
    const f = sorted[i];
    if (i < 3) continue; // Only paint the 3 front-facing faces for crisp orthographic 3D box!
    ctx.fillStyle = f.shade;
    ctx.beginPath();
    ctx.moveTo(proj[f.idx[0]].x, proj[f.idx[0]].y);
    ctx.lineTo(proj[f.idx[1]].x, proj[f.idx[1]].y);
    ctx.lineTo(proj[f.idx[2]].x, proj[f.idx[2]].y);
    ctx.lineTo(proj[f.idx[3]].x, proj[f.idx[3]].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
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

  // Inventory / 3D Artifact Inspector elements
  private readonly invGridEl: HTMLDivElement;
  private readonly invStatsEl: HTMLDivElement;
  private readonly invNgStatusEl: HTMLDivElement;
  private readonly artifactSlots: ArtifactInspectorSlot[] = [];

  // Telescope elements
  private readonly scopeCanvas: HTMLCanvasElement;
  private readonly scopeRotLeftEl: HTMLDivElement;
  private readonly scopeRotRightEl: HTMLDivElement;
  private readonly scopeCadenceEl: HTMLDivElement;

  // Ending elements
  private readonly endingCanvas: HTMLCanvasElement;
  private readonly endingTitleEl: HTMLDivElement;
  private readonly endingPctEl: HTMLDivElement;
  private readonly endingSubEl: HTMLDivElement;
  private readonly endingNgEl: HTMLDivElement;
  private readonly endingCreditsEl: HTMLDivElement;

  // Interactive UI state
  private activeScreen: GameScreen | null = null;
  private animTime = 0;
  private lastSlotsKey = '';
  private lastSettingsKey = '';
  private lastPackKey = '';
  private lastHintsText = '';
  private lastInvKey = '';
  private lastScopeCadenceKey = '';
  private listeningKeybindAction: string | null = null;
  private packFeedbackMsg = '';

  // Local 3D World Map interaction state
  private mapYaw = 0.65;
  private mapPitch = 0.42;
  private mapZoomIdx = 2;
  private mapZoomCurrent = 20;
  private lastSimMapYaw = 0;
  private lastSimMapPitch = 0;
  private lastSimMapZoom = 2;
  private mapDragging = false;
  private mapLastPtrX = 0;
  private mapLastPtrY = 0;
  private mapDragTotalDist = 0;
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
            <button class="kf-btn kf-btn-sm" data-act="map-reset">RESET VIEW</button>
            <button class="kf-btn kf-btn-sm" data-act="zoom-out">-</button>
            <span class="kf-map-zoom">20x</span>
            <button class="kf-btn kf-btn-sm" data-act="zoom-in">+</button>
            <button class="kf-btn" data-act="close-map">CLOSE</button>
          </div>
        </div>
        <canvas class="kf-map-canvas" width="780" height="440"></canvas>
        <div class="kf-map-legend">
          <span><i class="kf-leg-dot kf-leg-gold"></i>COMPLETED</span>
          <span><i class="kf-leg-dot kf-leg-vis"></i>VISITED</span>
          <span><i class="kf-leg-dot kf-leg-dim"></i>UNDISCOVERED</span>
          <span><i class="kf-leg-dot kf-leg-warp"></i>WARP GATE</span>
          <span><i class="kf-leg-dot kf-leg-tr"></i>TREASURE</span>
          <span><i class="kf-leg-dot kf-leg-sec"></i>SECRET</span>
        </div>
        <div class="kf-map-footer">
          <div>
            <div class="kf-map-room-title"></div>
            <div class="kf-map-room-meta">DRAG / WASD ORBIT • +/- ZOOM • Q/E CYCLE • ENTER / CLICK WARP</div>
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
    this.mapLayer.querySelector('[data-act="map-reset"]')?.addEventListener('click', () => {
      this.mapYaw = 0.65;
      this.mapPitch = 0.42;
      this.mapZoomIdx = 2;
    });
    this.mapLayer.querySelector('[data-act="zoom-in"]')?.addEventListener('click', () => {
      this.stepMapZoom(1);
    });
    this.mapLayer.querySelector('[data-act="zoom-out"]')?.addEventListener('click', () => {
      this.stepMapZoom(-1);
    });
    this.mapWarpBtn.addEventListener('click', () => {
      this.tryWarpSelectedRoom();
    });
    this.bindMapPointerEvents();
    this.container.appendChild(this.mapLayer);

    // ------------------------------------------------------------------------
    // 5. INVENTORY & 3D ARTIFACT INSPECTOR
    // ------------------------------------------------------------------------
    this.invLayer = document.createElement('div');
    this.invLayer.className = 'kf-screen kf-modal-backdrop';
    this.invLayer.innerHTML = `
      <div class="kf-modal kf-inv-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">RELICS & 3D ARTIFACT INSPECTOR</span>
          <button class="kf-btn" data-act="close-inv">CLOSE</button>
        </div>
        <div class="kf-inv-stats"></div>
        <div class="kf-inv-ng"></div>
        <div class="kf-inv-grid"></div>
      </div>
    `;
    this.invStatsEl = this.invLayer.querySelector('.kf-inv-stats') as HTMLDivElement;
    this.invNgStatusEl = this.invLayer.querySelector('.kf-inv-ng') as HTMLDivElement;
    this.invGridEl = this.invLayer.querySelector('.kf-inv-grid') as HTMLDivElement;
    this.invLayer.querySelector('[data-act="close-inv"]')?.addEventListener('click', () => this.callbacks.onCloseOverlay());
    this.buildArtifactInspectorCards();
    this.container.appendChild(this.invLayer);

    // ------------------------------------------------------------------------
    // 6. OBSERVATORY TELESCOPE STAR-BLINK OVERLAY
    // ------------------------------------------------------------------------
    this.scopeLayer = document.createElement('div');
    this.scopeLayer.className = 'kf-screen kf-modal-backdrop';
    this.scopeLayer.innerHTML = `
      <div class="kf-modal kf-scope-modal">
        <div class="kf-modal-header">
          <span class="kf-modal-title">OBSERVATORY TELESCOPE</span>
          <button class="kf-btn" data-act="close-scope">CLOSE</button>
        </div>
        <canvas class="kf-scope-canvas" width="520" height="360"></canvas>
        <div class="kf-scope-controls">
          <div class="kf-scope-pill kf-scope-rot-l">ROT L (Q / LT)</div>
          <div class="kf-scope-cadence"></div>
          <div class="kf-scope-pill kf-scope-rot-r">ROT R (E / RT)</div>
        </div>
        <div class="kf-scope-hint">BINARY STAR SIGNAL: COOL CYAN LEFT = ROT L • WARM GOLD RIGHT = ROT R</div>
      </div>
    `;
    this.scopeCanvas = this.scopeLayer.querySelector('.kf-scope-canvas') as HTMLCanvasElement;
    this.scopeRotLeftEl = this.scopeLayer.querySelector('.kf-scope-rot-l') as HTMLDivElement;
    this.scopeRotRightEl = this.scopeLayer.querySelector('.kf-scope-rot-r') as HTMLDivElement;
    this.scopeCadenceEl = this.scopeLayer.querySelector('.kf-scope-cadence') as HTMLDivElement;
    this.scopeLayer.querySelector('[data-act="close-scope"]')?.addEventListener('click', () => this.callbacks.onCloseOverlay());
    this.container.appendChild(this.scopeLayer);

    // ------------------------------------------------------------------------
    // 7. 32-CUBE / 64-CUBE COSMIC ENDING SEQUENCE OVERLAY
    // ------------------------------------------------------------------------
    this.endingLayer = document.createElement('div');
    this.endingLayer.className = 'kf-screen kf-modal-backdrop';
    this.endingLayer.innerHTML = `
      <div class="kf-modal kf-ending-modal">
        <canvas class="kf-ending-canvas" width="560" height="280"></canvas>
        <div class="kf-ending-title"></div>
        <div class="kf-ending-pct"></div>
        <div class="kf-ending-sub"></div>
        <div class="kf-ending-ng"></div>
        <div class="kf-ending-credits"></div>
        <button class="kf-btn kf-btn-gold" data-act="ending-continue">CONTINUE IN NG+</button>
      </div>
    `;
    this.endingCanvas = this.endingLayer.querySelector('.kf-ending-canvas') as HTMLCanvasElement;
    this.endingTitleEl = this.endingLayer.querySelector('.kf-ending-title') as HTMLDivElement;
    this.endingPctEl = this.endingLayer.querySelector('.kf-ending-pct') as HTMLDivElement;
    this.endingSubEl = this.endingLayer.querySelector('.kf-ending-sub') as HTMLDivElement;
    this.endingNgEl = this.endingLayer.querySelector('.kf-ending-ng') as HTMLDivElement;
    this.endingCreditsEl = this.endingLayer.querySelector('.kf-ending-credits') as HTMLDivElement;
    this.endingLayer.querySelector('[data-act="ending-continue"]')?.addEventListener('click', () => {
      this.callbacks.onEndingContinue();
    });
    this.container.appendChild(this.endingLayer);

    // Live keybind capture + Map/Telescope interactive keyboard controls
    this.onWindowKeyDown = (e: KeyboardEvent): void => {
      if (this.listeningKeybindAction) {
        e.preventDefault();
        e.stopPropagation();
        const action = this.listeningKeybindAction;
        this.listeningKeybindAction = null;
        if (e.code !== 'Escape') {
          this.callbacks.onSetKeybind(action, e.code);
        }
        this.renderKeybinds();
        return;
      }

      if (this.activeScreen === 'map') {
        if (e.code === 'Equal' || e.code === 'NumpadAdd') {
          e.preventDefault();
          this.stepMapZoom(1);
        } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          this.stepMapZoom(-1);
        } else if (e.code === 'KeyQ' || e.code === 'BracketLeft') {
          e.preventDefault();
          this.cycleSelectedMapRoom(-1);
        } else if (e.code === 'KeyE' || e.code === 'BracketRight') {
          e.preventDefault();
          this.cycleSelectedMapRoom(1);
        } else if (e.code === 'Enter' || e.code === 'KeyF') {
          e.preventDefault();
          this.tryWarpSelectedRoom();
        }
      } else if (this.activeScreen === 'telescope') {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.callbacks.onCloseOverlay();
        }
      }
    };
    window.addEventListener('keydown', this.onWindowKeyDown, true);
  }

  private stepMapZoom(delta: number): void {
    const maxIdx = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE.length - 1;
    this.mapZoomIdx = Math.max(0, Math.min(maxIdx, this.mapZoomIdx + delta));
  }

  private cycleSelectedMapRoom(dir: -1 | 1): void {
    if (!this.latestState || this.latestLevels.length === 0) return;
    const visited = new Set(this.latestState.inventory.visitedRooms);
    visited.add(this.latestState.roomId);
    const pool = this.latestLevels.filter((l) => visited.has(l.id));
    if (pool.length === 0) return;
    const curId = this.lastSelectedRoomId || this.latestState.roomId;
    const idx = Math.max(0, pool.findIndex((l) => l.id === curId));
    const next = pool[(idx + dir + pool.length) % pool.length];
    if (next) {
      this.lastSelectedRoomId = next.id;
      this.callbacks.onSelectMapRoom(next.id);
    }
  }

  private canWarpToNode(target: LevelDef, state: SimState, levels: readonly LevelDef[]): boolean {
    if (target.id === state.roomId) return false;
    const visited = new Set(state.inventory.visitedRooms);
    if (!visited.has(target.id)) return false;
    const currentLevel = levels.find((l) => l.id === state.roomId);
    const standingAtWarpGate =
      Boolean(currentLevel?.hasWarpGate) ||
      state.entities.some((e) => e.type === 'WarpGate' && e.active);
    return Boolean(target.hasWarpGate) || standingAtWarpGate;
  }

  private tryWarpSelectedRoom(): void {
    if (!this.latestState || !this.lastSelectedRoomId) return;
    const target = this.latestLevels.find((l) => l.id === this.lastSelectedRoomId);
    if (!target) return;
    if (this.canWarpToNode(target, this.latestState, this.latestLevels)) {
      this.callbacks.onWarpRoom(target.id);
    }
  }

  private buildArtifactInspectorCards(): void {
    this.invGridEl.innerHTML = '';
    this.artifactSlots.length = 0;

    for (let i = 0; i < ARTIFACT_ORDER.length; i++) {
      const id = ARTIFACT_ORDER[i];
      const card = document.createElement('div');
      card.className = 'kf-art-card kf-locked';
      const canvas = document.createElement('canvas');
      canvas.className = 'kf-art-canvas';
      canvas.width = 136;
      canvas.height = 104;
      const nameEl = document.createElement('div');
      nameEl.className = 'kf-art-name';
      const loreEl = document.createElement('div');
      loreEl.className = 'kf-art-lore';
      const hintEl = document.createElement('div');
      hintEl.className = 'kf-art-drag-hint';
      hintEl.textContent = 'DRAG TO ROTATE 3D RELIC';

      card.append(canvas, nameEl, loreEl, hintEl);
      this.invGridEl.appendChild(card);

      const slot: ArtifactInspectorSlot = {
        id,
        card,
        canvas,
        nameEl,
        loreEl,
        yaw: 0.55 + i * 0.7,
        pitch: 0.35,
        dragging: false,
        lastX: 0,
        lastY: 0,
      };

      canvas.addEventListener('pointerdown', (e) => {
        slot.dragging = true;
        slot.lastX = e.clientX;
        slot.lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!slot.dragging) return;
        const dx = e.clientX - slot.lastX;
        const dy = e.clientY - slot.lastY;
        slot.lastX = e.clientX;
        slot.lastY = e.clientY;
        slot.yaw += dx * 0.018;
        slot.pitch = Math.max(-1.1, Math.min(1.1, slot.pitch + dy * 0.015));
      });
      canvas.addEventListener('pointerup', () => {
        slot.dragging = false;
      });
      canvas.addEventListener('pointercancel', () => {
        slot.dragging = false;
      });

      this.artifactSlots.push(slot);
    }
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
    drawZuishColumn(ctx, 'FEZ', 10, 12, 2, '#38f2ff');
    drawZuishColumn(ctx, 'KFK', this.titleBannerCanvas.width - 22, 12, 2, '#38f2ff');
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

    const cx = w * 0.5;
    const cy = h * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 2.4);
    ctx.fillStyle = `rgba(255, 190, 36, ${0.14 + pulse * 0.1})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();

    drawProjected3DBox(
      ctx,
      cx,
      cy,
      24,
      24,
      24,
      this.animTime * 1.1,
      0.55 + Math.sin(this.animTime * 0.7) * 0.2,
      {
        top: '#ffe66d',
        front: '#ffbe24',
        right: '#ffd23f',
        back: '#cc7c10',
        left: '#b5670c',
        bottom: '#e09316',
      },
      '#fff9c4',
      2,
    );
  }

  private bindMapPointerEvents(): void {
    this.mapCanvas.addEventListener('pointerdown', (e) => {
      this.mapDragging = true;
      this.mapLastPtrX = e.clientX;
      this.mapLastPtrY = e.clientY;
      this.mapDragTotalDist = 0;
      this.mapCanvas.setPointerCapture(e.pointerId);
    });
    this.mapCanvas.addEventListener('pointermove', (e) => {
      if (!this.mapDragging) return;
      const dx = e.clientX - this.mapLastPtrX;
      const dy = e.clientY - this.mapLastPtrY;
      this.mapLastPtrX = e.clientX;
      this.mapLastPtrY = e.clientY;
      this.mapDragTotalDist += Math.hypot(dx, dy);
      this.mapYaw += dx * 0.011;
      this.mapPitch = Math.max(-1.15, Math.min(1.15, this.mapPitch + dy * 0.01));
    });
    this.mapCanvas.addEventListener('pointerup', (e) => {
      const wasClick = this.mapDragTotalDist < 7;
      this.mapDragging = false;
      if (!wasClick) return;

      const rect = this.mapCanvas.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.mapCanvas.width;
      const ly = ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.mapCanvas.height;

      // Pick frontmost matching 3D node cube
      for (let i = this.projectedNodes.length - 1; i >= 0; i--) {
        const n = this.projectedNodes[i];
        if (Math.hypot(lx - n.sx, ly - n.sy) <= n.radius + 10) {
          this.lastSelectedRoomId = n.level.id;
          this.callbacks.onSelectMapRoom(n.level.id);
          if (
            this.latestState &&
            this.canWarpToNode(n.level, this.latestState, this.latestLevels)
          ) {
            this.callbacks.onWarpRoom(n.level.id);
          }
          break;
        }
      }
    });
    this.mapCanvas.addEventListener('pointercancel', () => {
      this.mapDragging = false;
    });
    this.mapCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.stepMapZoom(e.deltaY < 0 ? 1 : -1);
      },
      { passive: false },
    );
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
        this.mapZoomIdx = Math.max(
          0,
          Math.min(FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE.length - 1, state.worldMap.zoomIndex),
        );
        this.mapZoomCurrent = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE[this.mapZoomIdx] ?? 20;
        this.lastSimMapYaw = state.worldMap.yaw;
        this.lastSimMapPitch = state.worldMap.pitch;
        this.lastSimMapZoom = state.worldMap.zoomIndex;
      }
      if (state.screen === 'inventory') {
        this.lastInvKey = '';
      }
      if (state.screen === 'ending_32' || state.screen === 'ending_64') {
        const is64 = state.screen === 'ending_64';
        const pctStr = computeCompletionPercent(state, is64);
        this.endingTitleEl.textContent = is64
          ? '64-CUBE TRANSCENDENCE — TRUE COSMIC ENDING'
          : '32-CUBE HARMONY — HEXAHEDRON RESTORED';
        this.endingPctEl.textContent = `COMPLETION: ${pctStr}`;
        this.endingSubEl.textContent =
          `GOLDEN CUBES: ${state.inventory.goldenCubes}/32  •  ANTI-CUBES: ${state.inventory.antiCubes}/32  •  ARTIFACTS: ${state.inventory.artifacts.length}/4  •  HEARTS: ${state.inventory.heartCubes}/3`;
        this.endingNgEl.textContent =
          'NEW GAME+ UNLOCKED: FIRST-PERSON 75° VIEW (V)  •  JETPACK FLIGHT  •  COLORSWAP FILTERS (VIRTUALBOY / GAMEBOY / CMYK)';
        this.endingCreditsEl.textContent =
          'KRUNKED FEZ  •  KRUNKED FOUNDRY  •  24-ROOM TRIXEL DIORAMA ENGINE  •  ADAPTIVE MODAL AUDIO  •  THANK YOU FOR EXPLORING EVERY DIMENSION';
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
          let dy = ((state.worldMap.yaw - this.lastSimMapYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (dy < -Math.PI) dy += Math.PI * 2;
          this.mapYaw += dy;
          this.lastSimMapYaw = state.worldMap.yaw;
        }
        if (state.worldMap.pitch !== this.lastSimMapPitch) {
          this.mapPitch = Math.max(
            -1.15,
            Math.min(1.15, this.mapPitch + (state.worldMap.pitch - this.lastSimMapPitch)),
          );
          this.lastSimMapPitch = state.worldMap.pitch;
        }
        if (state.worldMap.zoomIndex !== this.lastSimMapZoom) {
          this.mapZoomIdx = Math.max(
            0,
            Math.min(FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE.length - 1, state.worldMap.zoomIndex),
          );
          this.lastSimMapZoom = state.worldMap.zoomIndex;
        }
      }
      const targetZoom = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE[this.mapZoomIdx] ?? 20;
      this.mapZoomCurrent += (targetZoom - this.mapZoomCurrent) * Math.min(1, dtSec * 12);
      this.renderWorldMap(state, levels);
    } else if (state.screen === 'inventory') {
      this.updateInventory(state, dtSec);
    } else if (state.screen === 'telescope') {
      this.renderTelescope(state);
    } else if (state.screen === 'ending_32' || state.screen === 'ending_64') {
      this.renderEndingCanvas(state, state.screen === 'ending_64');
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
  // INTERACTIVE 3D WORLD MAP RENDERER (3D Cubes, Luminous Links, Badges, Warp)
  // ==========================================================================

  private renderWorldMap(state: SimState, levels: readonly LevelDef[]): void {
    const ctx = this.mapCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;

    // Deep cosmic backdrop with subtle starfield
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 30, w * 0.5, h * 0.5, w * 0.6);
    bg.addColorStop(0, '#101936');
    bg.addColorStop(1, '#070a16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cosmic grid
    ctx.strokeStyle = 'rgba(72, 118, 184, 0.13)';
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

    const zoomTarget = FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE[this.mapZoomIdx] ?? 20;
    this.mapZoomLabelEl.textContent = `${zoomTarget}x`;
    const scale = 360 / Math.max(4.5, this.mapZoomCurrent);

    // Compute centroid around visited/all rooms (bias gently toward selected room when zoomed closely)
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

    const selectedId = this.lastSelectedRoomId || state.worldMap.selectedRoomId || state.roomId;
    const focusLvl = levels.find((l) => l.id === selectedId) ?? levels.find((l) => l.id === state.roomId);
    if (focusLvl && this.mapZoomCurrent < 25) {
      const focusWeight = Math.max(0, Math.min(0.85, (25 - this.mapZoomCurrent) / 20));
      cx = cx * (1 - focusWeight) + focusLvl.nodePos.x * focusWeight;
      cy = cy * (1 - focusWeight) + focusLvl.nodePos.y * focusWeight;
      cz = cz * (1 - focusWeight) + focusLvl.nodePos.z * focusWeight;
    }

    const cosY = Math.cos(this.mapYaw);
    const sinY = Math.sin(this.mapYaw);
    const cosP = Math.cos(this.mapPitch);
    const sinP = Math.sin(this.mapPitch);

    const visited = new Set(state.inventory.visitedRooms);
    visited.add(state.roomId);
    const completed = new Set(state.inventory.completedRooms);

    // Determine undiscovered neighbors of visited rooms
    const neighborOfVisited = new Set<string>();
    for (const l of levels) {
      if (visited.has(l.id)) {
        for (const nid of l.mapNeighbors) {
          if (!visited.has(nid)) neighborOfVisited.add(nid);
        }
      }
    }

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
      const radius = Math.max(10, Math.min(26, 12 + scale * 0.19));
      const node: ProjectedMapNode = { level: l, sx, sy, depth, radius };
      projectedById.set(l.id, node);
      this.projectedNodes.push(node);
    }

    // Draw luminous 3D links using WORLD_MAP_LINK_THICKNESS aesthetic
    const baseLinkW = Math.max(1.8, Math.min(6, scale * FEZ_CONSTANTS.WORLD_MAP_LINK_THICKNESS * 2.8));
    for (const l of levels) {
      const a = projectedById.get(l.id);
      if (!a) continue;
      for (const nid of l.mapNeighbors) {
        const b = projectedById.get(nid);
        if (!b || l.id > nid) continue;
        const bothVis = visited.has(l.id) && visited.has(nid);
        const eitherVis = visited.has(l.id) || visited.has(nid);

        // Soft luminous outer beam
        ctx.strokeStyle = bothVis
          ? 'rgba(130, 215, 255, 0.32)'
          : eitherVis
            ? 'rgba(90, 120, 195, 0.24)'
            : 'rgba(55, 70, 118, 0.14)';
        ctx.lineWidth = baseLinkW * 2.1;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        // Crisp inner core line
        ctx.strokeStyle = bothVis
          ? 'rgba(218, 240, 255, 0.85)'
          : eitherVis
            ? 'rgba(128, 152, 212, 0.48)'
            : 'rgba(72, 86, 134, 0.28)';
        ctx.lineWidth = Math.max(1.2, baseLinkW * 0.72);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    // Painter's sort back-to-front and render crisp 3D node cubes!
    this.projectedNodes.sort((a, b) => a.depth - b.depth);

    for (const n of this.projectedNodes) {
      const isCur = n.level.id === state.roomId;
      const isSel = n.level.id === selectedId;
      const isComp = completed.has(n.level.id);
      const isVis = visited.has(n.level.id);
      const isNeighbor = neighborOfVisited.has(n.level.id);

      const cubeHalf = n.radius * (isVis ? 0.66 : isNeighbor ? 0.54 : 0.42);

      // Glowing gold halo for completed rooms
      if (isComp) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 190, 36, 0.38)';
        ctx.lineWidth = 4;
        ctx.strokeRect(
          Math.round(n.sx - n.radius * 0.92),
          Math.round(n.sy - n.radius * 0.92),
          Math.round(n.radius * 1.84),
          Math.round(n.radius * 1.84),
        );
        ctx.restore();
      }

      // Cyan Warp Gate halo ring around rooms with Warp Gates
      if (n.level.hasWarpGate && (isVis || isNeighbor)) {
        const ringR = n.radius * 1.12 + Math.sin(this.animTime * 3.5) * 1.8;
        ctx.strokeStyle = isVis ? '#38f2ff' : 'rgba(56, 242, 255, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Projected 3D cube with distinct top/side/front shading
      const shades = isCur
        ? {
            top: '#4e89db',
            front: '#3466ad',
            right: '#274f8a',
            back: '#203d6e',
            left: '#24477d',
            bottom: '#1c3763',
          }
        : isVis
          ? {
              top: '#2e4478',
              front: '#20315c',
              right: '#19264a',
              back: '#141e3b',
              left: '#182445',
              bottom: '#121b33',
            }
          : isNeighbor
            ? {
                top: '#23294d',
                front: '#191e3b',
                right: '#141830',
                back: '#101326',
                left: '#13172e',
                bottom: '#0e1124',
              }
            : {
                top: '#171b33',
                front: '#111529',
                right: '#0e1121',
                back: '#0b0d1c',
                left: '#0d1020',
                bottom: '#090b17',
              };

      const borderCol = isComp
        ? FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR
        : isVis
          ? '#f4f1e8'
          : isNeighbor
            ? '#4f5e96'
            : '#2c3559';

      drawProjected3DBox(
        ctx,
        n.sx,
        n.sy,
        cubeHalf,
        cubeHalf,
        cubeHalf,
        this.mapYaw,
        this.mapPitch,
        shades,
        borderCol,
        isComp ? 2.6 : isVis ? 1.8 : 1.3,
      );

      // Animated selection brackets
      if (isSel) {
        const b = Math.round(n.radius * 1.05 + Math.sin(this.animTime * 5) * 1.5);
        const arm = 6;
        ctx.strokeStyle = '#38f2ff';
        ctx.lineWidth = 2;
        const corners: Array<[number, number, number, number]> = [
          [-1, -1, 1, 1],
          [1, -1, -1, 1],
          [1, 1, -1, -1],
          [-1, 1, 1, -1],
        ];
        for (const [cxDir, cyDir, ax, ay] of corners) {
          const px = Math.round(n.sx + cxDir * b);
          const py = Math.round(n.sy + cyDir * b);
          ctx.beginPath();
          ctx.moveTo(px + ax * arm, py);
          ctx.lineTo(px, py);
          ctx.lineTo(px, py + ay * arm);
          ctx.stroke();
        }
      }

      // Small pixel badges showing uncollected Treasure / unsolved Secrets for visited rooms
      if (isVis) {
        const { hasTreasure, hasSecret } = getRoomBadgeStatus(n.level, state, completed);
        let badgeX = Math.round(n.sx + n.radius * 0.72);
        const badgeY = Math.round(n.sy - n.radius * 0.85);
        if (hasTreasure) {
          ctx.fillStyle = '#141118';
          ctx.fillRect(badgeX - 1, badgeY - 1, 9, 9);
          ctx.fillStyle = '#ffbe24';
          ctx.fillRect(badgeX, badgeY, 7, 7);
          ctx.fillStyle = '#fff5b8';
          ctx.fillRect(badgeX + 2, badgeY + 2, 3, 3);
          badgeX += 11;
        }
        if (hasSecret) {
          ctx.fillStyle = '#0c182e';
          ctx.fillRect(badgeX - 1, badgeY - 1, 9, 9);
          ctx.fillStyle = '#38f2ff';
          ctx.fillRect(badgeX + 2, badgeY, 3, 2);
          ctx.fillRect(badgeX + 4, badgeY + 2, 2, 2);
          ctx.fillRect(badgeX + 2, badgeY + 3, 2, 2);
          ctx.fillRect(badgeX + 2, badgeY + 6, 2, 1);
        }
      }

      // Current room crimson Fez icon marker
      if (isCur) {
        const fy = Math.round(n.sy - n.radius - 11 + Math.sin(this.animTime * 4.5) * 1.5);
        ctx.fillStyle = '#e62e3d';
        ctx.fillRect(Math.round(n.sx - 5), fy, 10, 7);
        ctx.fillStyle = '#ffdf5e';
        ctx.fillRect(Math.round(n.sx + 5), fy + 2, 2, 4);
      }

      // Room label
      if (isVis || isSel) {
        ctx.fillStyle = isComp
          ? FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR
          : isSel
            ? '#8ef5ff'
            : '#e8e4d8';
        ctx.font = 'bold 10px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          isVis ? n.level.name.toUpperCase() : '??? UNDISCOVERED',
          n.sx,
          n.sy + n.radius + 13,
        );
      }
    }

    // Selected room footer metadata + warp button state
    const selLevel = levels.find((l) => l.id === selectedId) ?? levels.find((l) => l.id === state.roomId);
    if (selLevel) {
      const isVis = visited.has(selLevel.id);
      const isComp = completed.has(selLevel.id);
      const canWarp = this.canWarpToNode(selLevel, state, levels);
      const badges = isVis ? getRoomBadgeStatus(selLevel, state, completed) : { hasTreasure: false, hasSecret: false };
      const statusBits: string[] = [];
      if (isComp) statusBits.push('★ COMPLETED');
      if (badges.hasTreasure) statusBits.push('TREASURE REMAINING');
      if (badges.hasSecret) statusBits.push('SECRET UNSOLVED');

      this.mapInfoTitleEl.textContent = isVis
        ? `${selLevel.name.toUpperCase()} (${selLevel.biome.toUpperCase()})${statusBits.length ? ' • ' + statusBits.join(' • ') : ''}`
        : 'UNDISCOVERED ROOM';

      this.mapInfoMetaEl.textContent = canWarp
        ? selLevel.hasWarpGate
          ? 'WARP GATE LINKED • CLICK NODE OR PRESS ENTER TO WARP'
          : 'STANDING AT WARP GATE • CLICK NODE OR PRESS ENTER TO FAST-TRAVEL'
        : selLevel.id === state.roomId
          ? 'CURRENT LOCATION • DRAG/WASD TO ORBIT • +/- TO ZOOM'
          : isVis
            ? 'VISIT A WARP GATE NODE TO WARP HERE DIRECTLY'
            : 'EXPLORE CONNECTED DOORS TO DISCOVER THIS ROOM';
      this.mapWarpBtn.disabled = !canWarp;
    }
  }

  // ==========================================================================
  // INVENTORY & INTERACTIVE 3D ARTIFACT INSPECTOR
  // ==========================================================================

  private updateInventory(state: SimState, dtSec: number): void {
    const inv = state.inventory;
    const key = `${inv.goldenCubes}:${inv.antiCubes}:${inv.cubeBits}:${inv.keys}:${inv.heartCubes}:${inv.owls.length}:${inv.ngPlusUnlocked}:${inv.artifacts.join(',')}`;
    if (key !== this.lastInvKey) {
      this.lastInvKey = key;

      this.invStatsEl.innerHTML = `
        <div class="kf-stat-chip">GOLDEN CUBES: <b>${inv.goldenCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.goldenCubes}</b></div>
        <div class="kf-stat-chip">ANTI-CUBES: <b>${inv.antiCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.antiCubes}</b></div>
        <div class="kf-stat-chip">SHARDS: <b>${inv.cubeBits}/8</b></div>
        <div class="kf-stat-chip">KEYS: <b>${inv.keys}</b></div>
        <div class="kf-stat-chip">OWLS: <b>${inv.owls.length}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.owls}</b></div>
        <div class="kf-stat-chip">HEART CUBES: <b>${inv.heartCubes}/${FEZ_CONSTANTS.COLLECTIBLE_TARGETS.heartCubes}</b></div>
      `;

      this.invNgStatusEl.className = `kf-inv-ng ${inv.ngPlusUnlocked ? 'kf-ng-ready' : ''}`;
      this.invNgStatusEl.textContent = inv.ngPlusUnlocked
        ? 'NEW GAME+ UNLOCKED — FIRST-PERSON 75° (V) • JETPACK • COLORSWAP FILTERS ACTIVE'
        : `NEW GAME+ LOCKED — COLLECT 32 CUBES (${inv.goldenCubes + inv.antiCubes}/32) TO RESTORE THE HEXAHEDRON`;

      for (const slot of this.artifactSlots) {
        const owned = inv.artifacts.includes(slot.id);
        const meta = ARTIFACT_META[slot.id];
        slot.card.className = `kf-art-card ${owned ? 'kf-owned' : 'kf-locked'}`;
        slot.nameEl.textContent = owned ? meta.name : '??? UNKNOWN RELIC';
        slot.loreEl.textContent = owned ? meta.lore : 'Hidden somewhere across the 24-room archipelago.';
      }
    }

    // Animate & render every 3D Artifact preview canvas every frame!
    for (let i = 0; i < this.artifactSlots.length; i++) {
      const slot = this.artifactSlots[i];
      if (!slot.dragging) {
        slot.yaw += dtSec * (0.85 + i * 0.08);
      }
      const owned = inv.artifacts.includes(slot.id);
      this.renderArtifact3DPreview(slot, owned);
    }
  }

  private renderArtifact3DPreview(slot: ArtifactInspectorSlot, owned: boolean): void {
    const ctx = slot.canvas.getContext('2d');
    if (!ctx) return;
    const w = slot.canvas.width;
    const h = slot.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.52;

    ctx.fillStyle = '#090f24';
    ctx.fillRect(0, 0, w, h);

    // Subtle pedestal grid aura
    ctx.strokeStyle = owned ? 'rgba(255, 190, 36, 0.22)' : 'rgba(72, 95, 150, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.82, 34, 10, 0, 0, Math.PI * 2);
    ctx.stroke();

    const bob = Math.sin(this.animTime * 2.6 + slot.yaw * 0.2) * 3;
    if (!owned) {
      // Mysterious rotating wireframe cube for uncollected artifact
      drawProjected3DBox(
        ctx,
        cx,
        cy + bob,
        18,
        18,
        18,
        slot.yaw,
        slot.pitch,
        {
          top: 'rgba(28,38,72,0.45)',
          front: 'rgba(20,28,56,0.45)',
          right: 'rgba(16,22,46,0.45)',
          back: 'rgba(14,18,38,0.45)',
          left: 'rgba(16,22,46,0.45)',
          bottom: 'rgba(12,16,32,0.45)',
        },
        '#4c6094',
        1.5,
      );
      drawPixelText(ctx, '?', cx, cy - 7 + bob, { scale: 2, color: '#6b80b8', align: 'center' });
      return;
    }

    if (slot.id === 'tome') {
      // Crimson leather-bound 3D codex with golden spine & cream pages
      drawProjected3DBox(
        ctx,
        cx,
        cy + bob,
        18,
        24,
        7,
        slot.yaw,
        slot.pitch,
        {
          top: '#f5ecd4',
          front: '#d93848',
          right: '#f2e4c2',
          back: '#9c202e',
          left: '#ffbe24',
          bottom: '#dfd0ab',
        },
        '#ffe082',
        1.6,
      );
      // Golden emblem inset on cover
      drawProjected3DBox(
        ctx,
        cx,
        cy + bob,
        7,
        7,
        8.2,
        slot.yaw,
        slot.pitch,
        {
          top: '#fff2a6',
          front: '#ffbe24',
          right: '#e09b18',
          back: '#b8760e',
          left: '#c98614',
          bottom: '#c98614',
        },
        '#fff9cc',
        1.2,
      );
    } else if (slot.id === 'writing_cube') {
      // Luminous cyan-etched Zuish monolith cube
      drawProjected3DBox(
        ctx,
        cx,
        cy + bob,
        21,
        21,
        21,
        slot.yaw,
        slot.pitch,
        {
          top: '#2e5d8a',
          front: '#1e3e66',
          right: '#173154',
          back: '#122642',
          left: '#152b4a',
          bottom: '#102038',
        },
        '#38f2ff',
        2,
      );
      drawZuishColumn(ctx, 'Z', cx - 5, cy - 6 + bob, 2, '#6ef7ff');
    } else if (slot.id === 'counting_cube') {
      // Gleaming golden numbered resonance cube
      drawProjected3DBox(
        ctx,
        cx,
        cy + bob,
        21,
        21,
        21,
        slot.yaw,
        slot.pitch,
        {
          top: '#ffe66d',
          front: '#ffbe24',
          right: '#e6a017',
          back: '#b8760e',
          left: '#c98614',
          bottom: '#a6680a',
        },
        '#fff8c4',
        1.8,
      );
      // Dot-tally pips on center
      ctx.fillStyle = '#5c3108';
      ctx.fillRect(Math.round(cx - 5), Math.round(cy - 5 + bob), 3, 3);
      ctx.fillRect(Math.round(cx + 2), Math.round(cy - 5 + bob), 3, 3);
      ctx.fillRect(Math.round(cx - 1), Math.round(cy + 2 + bob), 3, 3);
    } else {
      // Ancient Skull: sculpted ivory pixel-voxel cranium + jaw block
      drawProjected3DBox(
        ctx,
        cx,
        cy + 14 + bob,
        12,
        8,
        12,
        slot.yaw,
        slot.pitch,
        {
          top: '#e3dac8',
          front: '#dcd2be',
          right: '#c4b9a3',
          back: '#a89d87',
          left: '#b8ad97',
          bottom: '#9c917b',
        },
        '#fffaf0',
        1.4,
      );
      drawProjected3DBox(
        ctx,
        cx,
        cy - 4 + bob,
        19,
        16,
        17,
        slot.yaw,
        slot.pitch,
        {
          top: '#fffcf2',
          front: '#f2ece0',
          right: '#dad2c2',
          back: '#b5ad9c',
          left: '#cbc3b2',
          bottom: '#c2b9a8',
        },
        '#ffffff',
        1.6,
      );
      // Dark eye sockets when facing viewer
      if (Math.cos(slot.yaw) > -0.25) {
        const eyeOffX = Math.sin(slot.yaw) * 7;
        ctx.fillStyle = '#181426';
        ctx.fillRect(Math.round(cx - 8 + eyeOffX), Math.round(cy - 6 + bob), 5, 5);
        ctx.fillRect(Math.round(cx + 3 + eyeOffX), Math.round(cy - 6 + bob), 5, 5);
        ctx.fillRect(Math.round(cx - 1 + eyeOffX), Math.round(cy + 1 + bob), 3, 3);
      }
    }
  }

  // ==========================================================================
  // OBSERVATORY TELESCOPE OVERLAY (REAL FEZ TELESCOPE_CODE BINARY STAR)
  // ==========================================================================

  private renderTelescope(state: SimState): void {
    const ctx = this.scopeCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.scopeCanvas.width;
    const h = this.scopeCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const apertureR = Math.min(w, h) * 0.43;

    // Dark brass housing backdrop
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, w, h);

    // Circular telescope aperture mask
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, apertureR, 0, Math.PI * 2);
    ctx.clip();

    // Deep starry pixel night sky gradient
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, apertureR * 1.05);
    grad.addColorStop(0, '#142652');
    grad.addColorStop(0.65, '#09122e');
    grad.addColorStop(1, '#040712');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ambient twinkling pixel stars & distant constellation
    for (let i = 0; i < 72; i++) {
      const sx = (i * 97 + 31) % w;
      const sy = (i * 61 + 53) % h;
      const tw = 0.35 + 0.65 * Math.sin(this.animTime * (1.8 + (i % 5) * 0.5) + i * 1.3);
      ctx.fillStyle = i % 7 === 0
        ? `rgba(255, 224, 150, ${tw.toFixed(2)})`
        : `rgba(198, 232, 255, ${tw.toFixed(2)})`;
      const sz = i % 9 === 0 ? 3 : 2;
      ctx.fillRect(sx, sy, sz, sz);
    }

    // Subtle pixel crescent moon near upper-left of field
    const moonX = cx - apertureR * 0.52;
    const moonY = cy - apertureR * 0.44;
    ctx.fillStyle = 'rgba(230, 242, 255, 0.55)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09122e';
    ctx.beginPath();
    ctx.arc(moonX + 5, moonY - 2, 10, 0, Math.PI * 2);
    ctx.fill();

    // Binary Star Sequence driven by real FEZ TELESCOPE_CODE ('RTLTLTRTRTLT' -> RT, LT, LT, RT, RT, LT)
    // Plus a 2-beat dark pause at the end so the player cleanly reads start/repeat!
    const totalSlots = TELESCOPE_PULSES.length + 2;
    const beatRate = 1.25; // beats per second
    const phasePos = (this.animTime * beatRate + state.puzzleState.telescopeBlinkIndex) % totalSlots;
    const slotIdx = Math.floor(phasePos);
    const slotFrac = phasePos - slotIdx;
    const isFlashOn = slotIdx < TELESCOPE_PULSES.length && slotFrac < 0.64;
    const activeDir: 'R' | 'L' | null = isFlashOn ? TELESCOPE_PULSES[slotIdx] : null;
    const flashEnv = isFlashOn ? Math.sin((slotFrac / 0.64) * Math.PI) : 0;

    // Draw the binary star pair in the center crosshair
    const leftStarX = cx - 44;
    const rightStarX = cx + 44;
    const starY = cy;

    // Faint orbital bridge connecting the binary pair
    ctx.strokeStyle = 'rgba(130, 178, 235, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftStarX, starY);
    ctx.lineTo(rightStarX, starY);
    ctx.stroke();

    const drawBinaryStar = (
      x: number,
      y: number,
      lit: boolean,
      intensity: number,
      coreHex: string,
      glowRgba: string,
    ): void => {
      if (lit && intensity > 0.05) {
        const haloR = 16 + intensity * 38;
        const halo = ctx.createRadialGradient(x, y, 2, x, y, haloR);
        halo.addColorStop(0, glowRgba);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
      const spike = lit ? Math.round(10 + intensity * 18) : 5;
      const thick = lit ? 4 : 2;
      ctx.fillStyle = lit ? coreHex : 'rgba(135, 165, 215, 0.34)';
      ctx.fillRect(Math.round(x - spike), Math.round(y - thick * 0.5), spike * 2, thick);
      ctx.fillRect(Math.round(x - thick * 0.5), Math.round(y - spike), thick, spike * 2);
      if (lit) {
        // Diagonal diffraction glints
        const d = Math.round(spike * 0.55);
        ctx.fillRect(Math.round(x - d), Math.round(y - d), 3, 3);
        ctx.fillRect(Math.round(x + d - 3), Math.round(y - d), 3, 3);
        ctx.fillRect(Math.round(x - d), Math.round(y + d - 3), 3, 3);
        ctx.fillRect(Math.round(x + d - 3), Math.round(y + d - 3), 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x - 4), Math.round(y - 4), 8, 8);
      }
    };

    // Cool cyan Left pulse vs Warm gold Right pulse
    drawBinaryStar(
      leftStarX,
      starY,
      activeDir === 'L',
      flashEnv,
      '#38f2ff',
      `rgba(56, 242, 255, ${(0.72 * flashEnv).toFixed(2)})`,
    );
    drawBinaryStar(
      rightStarX,
      starY,
      activeDir === 'R',
      flashEnv,
      '#ffbe24',
      `rgba(255, 190, 36, ${(0.78 * flashEnv).toFixed(2)})`,
    );

    // Astronomical brass crosshair & concentric reticle
    ctx.strokeStyle = 'rgba(255, 190, 36, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - apertureR);
    ctx.lineTo(cx, cy + apertureR);
    ctx.moveTo(cx - apertureR, cy);
    ctx.lineTo(cx + apertureR, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, apertureR * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    // Soft optical inner edge vignette
    const vig = ctx.createRadialGradient(cx, cy, apertureR * 0.72, cx, cy, apertureR);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(3,5,12,0.82)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();

    // Sculpted circular brass telescope bezel with rivets & degree ticks
    ctx.strokeStyle = '#6e4a14';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, apertureR + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffbe24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, apertureR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffe994';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, apertureR + 8, 0, Math.PI * 2);
    ctx.stroke();

    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2;
      const rx = cx + Math.cos(a) * (apertureR + 4);
      const ry = cy + Math.sin(a) * (apertureR + 4);
      ctx.fillStyle = t % 3 === 0 ? '#fff2b0' : '#c9881c';
      ctx.fillRect(Math.round(rx - 2), Math.round(ry - 2), 4, 4);
    }

    // Update live ROT L / ROT R hint pills & sequence cadence pips (only mutate DOM on beat change)
    const cadenceKey = `${slotIdx}:${isFlashOn ? activeDir : 'off'}`;
    if (cadenceKey !== this.lastScopeCadenceKey) {
      this.lastScopeCadenceKey = cadenceKey;
      this.scopeRotLeftEl.classList.toggle('kf-pulse-cyan', activeDir === 'L');
      this.scopeRotRightEl.classList.toggle('kf-pulse-gold', activeDir === 'R');

      let pipsHtml = '';
      for (let i = 0; i < TELESCOPE_PULSES.length; i++) {
        const sym = TELESCOPE_PULSES[i];
        const active = i === slotIdx && isFlashOn;
        const cls = active
          ? sym === 'R'
            ? 'kf-pip-r-on'
            : 'kf-pip-l-on'
          : 'kf-pip-off';
        pipsHtml += `<span class="kf-scope-pip ${cls}">${sym}</span>`;
      }
      this.scopeCadenceEl.innerHTML = pipsHtml;
    }
  }

  // ==========================================================================
  // 32-CUBE & 64-CUBE COSMIC ENDING CANVAS (HYPER-ZOOM HEXAHEDRON / TESSERACT)
  // ==========================================================================

  private renderEndingCanvas(state: SimState, is64: boolean): void {
    const ctx = this.endingCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.endingCanvas.width;
    const h = this.endingCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.48;

    // Deep cosmic nebula void
    const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.56);
    bg.addColorStop(0, is64 ? '#1d144a' : '#261b0b');
    bg.addColorStop(0.55, '#090d24');
    bg.addColorStop(1, '#04050d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 1. Hyper-zoom radial warp starfield (110 stars streaking outward!)
    for (let i = 0; i < 110; i++) {
      const angle = ((i * 137.508) * Math.PI) / 180;
      const speed = 0.42 + (i % 7) * 0.08;
      const z = ((this.animTime * speed + (i * 0.137)) % 1);
      const r0 = 8 + z * z * (w * 0.58);
      const r1 = r0 + 4 + z * 22;
      const x0 = cx + Math.cos(angle) * r0;
      const y0 = cy + Math.sin(angle) * r0 * 0.72;
      const x1 = cx + Math.cos(angle) * r1;
      const y1 = cy + Math.sin(angle) * r1 * 0.72;
      const col = is64
        ? i % 3 === 0
          ? '#38f2ff'
          : i % 3 === 1
            ? '#ff66e0'
            : '#ffdf5e'
        : i % 2 === 0
          ? '#ffdf5e'
          : '#ffffff';
      ctx.strokeStyle = col;
      ctx.globalAlpha = Math.min(1, z * 1.4);
      ctx.lineWidth = z > 0.65 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 2. Hyper-zoom geometric tunnel frames expanding past camera
    for (let i = 0; i < 7; i++) {
      const p = (this.animTime * 0.42 + i / 7) % 1;
      const rad = 16 + p * p * 230;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.animTime * (is64 ? 0.35 : 0.18) + i * 0.25);
      ctx.strokeStyle = is64
        ? `rgba(56, 242, 255, ${((1 - p) * 0.72).toFixed(2)})`
        : `rgba(255, 190, 36, ${((1 - p) * 0.72).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-rad * 0.65, -rad * 0.65, rad * 1.3, rad * 1.3);
      ctx.restore();
    }

    // 3. Centerpiece: 4D Rotating Tesseract (64-Cube) OR 3D Golden Hexahedron Cluster (32-Cube)
    if (is64) {
      // Full 16-vertex 4D Hypercube projected 4D -> 3D -> 2D!
      const t = this.animTime;
      const aXW = t * 0.85;
      const aYZ = t * 0.62;
      const aXZ = t * 0.5;
      const cosXW = Math.cos(aXW);
      const sinXW = Math.sin(aXW);
      const cosYZ = Math.cos(aYZ);
      const sinYZ = Math.sin(aYZ);
      const cosXZ = Math.cos(aXZ);
      const sinXZ = Math.sin(aXZ);

      const verts: Array<{ x: number; y: number; w: number }> = [];
      for (let m = 0; m < 16; m++) {
        let x = (m & 1) ? 1 : -1;
        let y = (m & 2) ? 1 : -1;
        let z = (m & 4) ? 1 : -1;
        let ww = (m & 8) ? 1 : -1;

        // XW rotation
        const nx = x * cosXW - ww * sinXW;
        const nw = x * sinXW + ww * cosXW;
        x = nx;
        ww = nw;
        // YZ rotation
        const ny = y * cosYZ - z * sinYZ;
        const nz = y * sinYZ + z * cosYZ;
        y = ny;
        z = nz;
        // XZ rotation
        const rx = x * cosXZ - z * sinXZ;
        const rz = x * sinXZ + z * cosXZ;
        x = rx;
        z = rz;

        const persp4 = 2.4 / (3.4 - ww);
        const persp3 = 115 / (4.2 - z * persp4);
        verts.push({
          x: cx + x * persp4 * persp3,
          y: cy - y * persp4 * persp3,
          w: ww,
        });
      }

      for (let i = 0; i < 16; i++) {
        for (let b = 0; b < 4; b++) {
          const j = i ^ (1 << b);
          if (j <= i) continue;
          const v0 = verts[i];
          const v1 = verts[j];
          ctx.strokeStyle = b === 3 ? '#ff5ce6' : b === 2 ? '#38f2ff' : '#ffdf5e';
          ctx.lineWidth = b === 3 ? 2.4 : 1.8;
          ctx.beginPath();
          ctx.moveTo(v0.x, v0.y);
          ctx.lineTo(v1.x, v1.y);
          ctx.stroke();
        }
      }
      // Radiant prism core
      drawProjected3DBox(
        ctx,
        cx,
        cy,
        15,
        15,
        15,
        -t * 1.4,
        t * 0.9,
        {
          top: '#8ef5ff',
          front: '#38f2ff',
          right: '#ff6be6',
          back: '#4c5cff',
          left: '#ffbe24',
          bottom: '#2a38a8',
        },
        '#ffffff',
        1.8,
      );
    } else {
      // 32-Cube Golden Hexahedron assembled from 8 orbiting golden sub-cubes!
      const spread = 15 + Math.sin(this.animTime * 1.8) * 3.5;
      const yaw = this.animTime * 0.95;
      const pitch = 0.55 + Math.sin(this.animTime * 0.7) * 0.22;
      const subs: Array<[number, number, number]> = [];
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            subs.push([sx * spread, sy * spread, sz * spread]);
          }
        }
      }
      // Depth-sort sub-cubes cleanly
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      subs
        .map(([ox, oy, oz]) => {
          const rz = ox * sinY + oz * cosY;
          const depth = oy * sinP + rz * cosP;
          return { ox, oy, oz, depth };
        })
        .sort((a, b) => a.depth - b.depth)
        .forEach(({ ox, oy, oz }) => {
          drawProjected3DBox(
            ctx,
            cx,
            cy,
            11,
            11,
            11,
            yaw,
            pitch,
            {
              top: '#fff08a',
              front: '#ffbe24',
              right: '#e89d14',
              back: '#b56e0c',
              left: '#cc8210',
              bottom: '#9c5a08',
            },
            '#fffad1',
            1.4,
            ox,
            oy,
            oz,
          );
        });
    }

    // Pixel banner overlay at bottom of ending canvas
    const pct = computeCompletionPercent(state, is64);
    drawPixelText(ctx, is64 ? `64 CUBES  ${pct}` : `32 CUBES  ${pct}`, cx, h - 26, {
      scale: 2,
      color: is64 ? '#8ef5ff' : '#ffdf5e',
      shadowColor: '#090d1f',
      align: 'center',
    });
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
  background: rgba(7, 10, 22, 0.80);
}
.kf-modal {
  background: rgba(11, 16, 32, 0.96);
  border: 3px solid #ffbe24;
  box-shadow: 0 0 0 3px #14192b, 0 18px 48px rgba(0, 0, 0, 0.72);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  max-height: 93vh;
  overflow-y: auto;
}
.kf-pause-modal { width: min(620px, 95vw); }
.kf-map-modal { width: min(840px, 96vw); }
.kf-inv-modal { width: min(720px, 95vw); }
.kf-scope-modal { width: min(580px, 95vw); align-items: center; }
.kf-ending-modal { width: min(620px, 95vw); align-items: center; text-align: center; }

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
.kf-map-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 10px;
  color: #b7c8e8;
  justify-content: center;
}
.kf-map-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.kf-leg-dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border: 2px solid transparent;
}
.kf-leg-gold { border-color: #ffbe24; background: #263866; }
.kf-leg-vis { border-color: #f4f1e8; background: #20315c; }
.kf-leg-dim { border-color: #4f5e96; background: #141830; }
.kf-leg-warp { border-color: #38f2ff; border-radius: 50%; }
.kf-leg-tr { background: #ffbe24; }
.kf-leg-sec { background: #38f2ff; }
.kf-map-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.kf-map-room-title { font-size: 13px; font-weight: 700; color: #ffdf5e; }
.kf-map-room-meta { font-size: 11px; color: #9fc5e8; }
.kf-map-zoom { font-size: 12px; color: #8ee8ff; min-width: 36px; text-align: center; }

/* INVENTORY & 3D ARTIFACT INSPECTOR */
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
.kf-inv-ng {
  font-size: 11px;
  font-weight: 700;
  color: #9bb4de;
  background: rgba(18, 25, 48, 0.85);
  border: 1px solid #3f5282;
  padding: 7px 10px;
  text-align: center;
}
.kf-inv-ng.kf-ng-ready {
  color: #ffdf5e;
  border-color: #ffbe24;
  background: rgba(54, 40, 14, 0.55);
}
.kf-inv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 560px) {
  .kf-inv-grid { grid-template-columns: 1fr; }
}
.kf-art-card {
  background: rgba(16, 23, 44, 0.92);
  border: 2px solid #3b4f7d;
  padding: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
}
.kf-art-card.kf-owned { border-color: #ffbe24; }
.kf-art-canvas {
  width: 136px;
  height: 104px;
  border: 1px solid #2e406b;
  cursor: grab;
  touch-action: none;
}
.kf-art-canvas:active { cursor: grabbing; }
.kf-art-name { font-size: 12px; font-weight: 700; color: #f7f3e8; }
.kf-art-lore { font-size: 11px; color: #b7c6e3; line-height: 1.35; }
.kf-art-drag-hint { font-size: 9px; color: #6e88bd; letter-spacing: 0.08em; }

/* TELESCOPE & ENDING */
.kf-scope-canvas, .kf-ending-canvas {
  width: 100%;
  max-width: 560px;
  height: auto;
  border: 2px solid #3c5282;
}
.kf-scope-controls {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.kf-scope-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 6px 12px;
  border: 2px solid #415585;
  background: rgba(16, 24, 48, 0.9);
  color: #9fb5db;
  transition: background 0.08s ease, border-color 0.08s ease, color 0.08s ease;
}
.kf-scope-pill.kf-pulse-cyan {
  border-color: #38f2ff;
  background: rgba(24, 110, 138, 0.72);
  color: #ffffff;
  box-shadow: 0 0 12px rgba(56, 242, 255, 0.65);
}
.kf-scope-pill.kf-pulse-gold {
  border-color: #ffbe24;
  background: rgba(145, 96, 16, 0.75);
  color: #fffbe0;
  box-shadow: 0 0 12px rgba(255, 190, 36, 0.7);
}
.kf-scope-cadence {
  display: flex;
  gap: 5px;
  align-items: center;
}
.kf-scope-pip {
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid #384a75;
  background: #10172b;
  color: #5d73a3;
}
.kf-scope-pip.kf-pip-l-on {
  border-color: #38f2ff;
  background: #38f2ff;
  color: #081226;
}
.kf-scope-pip.kf-pip-r-on {
  border-color: #ffbe24;
  background: #ffbe24;
  color: #1c1205;
}
.kf-scope-hint { font-size: 11px; color: #8ee8ff; text-align: center; }

.kf-ending-title { font-size: 16px; font-weight: 700; color: #ffdf5e; }
.kf-ending-pct {
  font-size: 18px;
  font-weight: 700;
  color: #38f2ff;
  letter-spacing: 0.12em;
}
.kf-ending-sub { font-size: 12px; color: #dbe6fa; }
.kf-ending-ng {
  font-size: 11px;
  font-weight: 700;
  color: #ffdf5e;
  background: rgba(58, 42, 12, 0.55);
  border: 2px solid #ffbe24;
  padding: 7px 12px;
}
.kf-ending-credits {
  font-size: 10px;
  color: #93accf;
  line-height: 1.45;
  letter-spacing: 0.08em;
}
`;
