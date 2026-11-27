// ============================================================================
// krunked FEZ — Schema-Validated 3-Slot SaveManager with Corruption Recovery
// ============================================================================

import {
  FEZ_CONSTANTS,
  createDefaultRenderSettings,
  type InventoryState,
  type OrthoViewpoint,
  type PuzzleState,
  type RenderSettings,
  type SaveData,
  type SaveSlotSummary,
  type SimState,
} from '../contracts/index.ts';

interface SaveStoreEnvelope {
  version: number;
  settings: RenderSettings;
  slots: Record<'0' | '1' | '2', SaveData | null>;
}

const VALID_VIEWPOINTS: ReadonlySet<string> = new Set(['Front', 'Right', 'Back', 'Left']);
const VALID_FPS: ReadonlySet<number> = new Set([30, 60, 120]);
const VALID_SCALE_MODES: ReadonlySet<string> = new Set(['pixel_perfect', 'full_aspect']);
const VALID_COLOR_SWAPS: ReadonlySet<string> = new Set(['None', 'VirtualBoy', 'Gameboy', 'Cmyk']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

function sanitizeStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return Array.from(new Set(v.filter((item): item is string => typeof item === 'string')));
}

export function sanitizeSettings(raw: unknown): RenderSettings {
  const def = createDefaultRenderSettings();
  if (!isRecord(raw)) return def;

  const targetFps = VALID_FPS.has(raw.targetFps as number)
    ? (raw.targetFps as RenderSettings['targetFps'])
    : def.targetFps;
  const scaleMode = VALID_SCALE_MODES.has(raw.scaleMode as string)
    ? (raw.scaleMode as RenderSettings['scaleMode'])
    : def.scaleMode;
  const colorSwap = VALID_COLOR_SWAPS.has(raw.colorSwap as string)
    ? (raw.colorSwap as RenderSettings['colorSwap'])
    : def.colorSwap;

  return {
    targetFps,
    classic60HzSnap: typeof raw.classic60HzSnap === 'boolean' ? raw.classic60HzSnap : def.classic60HzSnap,
    scaleMode,
    colorSwap,
    masterVolume: clampNum(raw.masterVolume, 0, 1, def.masterVolume),
    musicVolume: clampNum(raw.musicVolume, 0, 1, def.musicVolume),
    sfxVolume: clampNum(raw.sfxVolume, 0, 1, def.sfxVolume),
    deadzone: clampNum(raw.deadzone, 0.05, 0.5, def.deadzone),
    touchOverlayMode: raw.touchOverlayMode === 'off' ? 'off' : 'auto',
    assetPackMode: raw.assetPackMode === 'custom' ? 'custom' : 'builtin',
    hapticsEnabled: typeof raw.hapticsEnabled === 'boolean' ? raw.hapticsEnabled : def.hapticsEnabled,
  };
}

function sanitizeInventory(raw: unknown): InventoryState {
  if (!isRecord(raw)) {
    return {
      goldenCubes: 0,
      cubeBits: 0,
      antiCubes: 0,
      keys: 0,
      artifacts: [],
      heartCubes: 0,
      owls: [],
      collectedIds: [],
      visitedRooms: [],
      completedRooms: [],
      ngPlusUnlocked: false,
      ending32Seen: false,
      ending64Seen: false,
    };
  }
  const validArtifacts = new Set(['tome', 'writing_cube', 'counting_cube', 'skull']);
  const artifacts = sanitizeStringArray(raw.artifacts).filter((a) =>
    validArtifacts.has(a),
  ) as InventoryState['artifacts'];

  return {
    goldenCubes: Math.floor(clampNum(raw.goldenCubes, 0, 64, 0)),
    cubeBits: Math.floor(clampNum(raw.cubeBits, 0, 7, 0)),
    antiCubes: Math.floor(clampNum(raw.antiCubes, 0, 64, 0)),
    keys: Math.floor(clampNum(raw.keys, 0, 32, 0)),
    artifacts,
    heartCubes: Math.floor(clampNum(raw.heartCubes, 0, 3, 0)),
    owls: sanitizeStringArray(raw.owls),
    collectedIds: sanitizeStringArray(raw.collectedIds),
    visitedRooms: sanitizeStringArray(raw.visitedRooms),
    completedRooms: sanitizeStringArray(raw.completedRooms),
    ngPlusUnlocked: raw.ngPlusUnlocked === true,
    ending32Seen: raw.ending32Seen === true,
    ending64Seen: raw.ending64Seen === true,
  };
}

function sanitizeSaveData(raw: unknown, slot: 0 | 1 | 2): SaveData | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.roomId !== 'string' || raw.roomId.length === 0) return null;

  const vp: OrthoViewpoint = VALID_VIEWPOINTS.has(raw.viewpoint as string)
    ? (raw.viewpoint as OrthoViewpoint)
    : 'Front';

  const posRaw = isRecord(raw.playerPos) ? raw.playerPos : {};
  const playerPos = {
    x: clampNum(posRaw.x, -500, 500, 0),
    y: clampNum(posRaw.y, -500, 500, 2),
    z: clampNum(posRaw.z, -500, 500, 0),
  };

  const psRaw = isRecord(raw.puzzleState) ? raw.puzzleState : {};
  const bellRaw = isRecord(psRaw.bellHits) ? psRaw.bellHits : {};
  const clockRaw = isRecord(psRaw.clockHandsSolved) ? psRaw.clockHandsSolved : {};

  const pivotAngles: Record<string, number> = {};
  if (isRecord(psRaw.pivotAngles)) {
    for (const [k, v] of Object.entries(psRaw.pivotAngles)) {
      pivotAngles[k] = ((Math.floor(clampNum(v, -16, 16, 0)) % 4) + 4) % 4;
    }
  }

  const tombstoneFaces: Record<string, OrthoViewpoint> = {};
  if (isRecord(psRaw.tombstoneFaces)) {
    for (const [k, v] of Object.entries(psRaw.tombstoneFaces)) {
      if (VALID_VIEWPOINTS.has(v as string)) {
        tombstoneFaces[k] = v as OrthoViewpoint;
      }
    }
  }

  return {
    version: FEZ_CONSTANTS.SAVE_VERSION,
    slot,
    updatedAt: clampNum(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    roomId: raw.roomId,
    viewpoint: vp,
    playerPos,
    fezAwakened: raw.fezAwakened === true,
    jetpackUnlocked: raw.jetpackUnlocked === true,
    timeOfDayHours: clampNum(raw.timeOfDayHours, 0, 24, 12),
    inventory: sanitizeInventory(raw.inventory),
    puzzleState: {
      solvedPuzzles: sanitizeStringArray(psRaw.solvedPuzzles),
      unlockedDoors: sanitizeStringArray(psRaw.unlockedDoors),
      bellHits: {
        Front: Math.floor(clampNum(bellRaw.Front, 0, 99, 0)),
        Right: Math.floor(clampNum(bellRaw.Right, 0, 99, 0)),
        Back: Math.floor(clampNum(bellRaw.Back, 0, 99, 0)),
        Left: Math.floor(clampNum(bellRaw.Left, 0, 99, 0)),
      },
      sewerWaterOffset: clampNum(psRaw.sewerWaterOffset, -20, 20, 0),
      pivotAngles,
      tombstoneFaces,
      cryptProgress: Math.floor(clampNum(psRaw.cryptProgress, 0, 16, 0)),
      clockHandsSolved: {
        second: clockRaw.second === true,
        minute: clockRaw.minute === true,
        hour: clockRaw.hour === true,
        day: clockRaw.day === true,
      },
      telescopeBlinkIndex: Math.floor(clampNum(psRaw.telescopeBlinkIndex, 0, 128, 0)),
      telescopeProgress: Math.floor(clampNum(psRaw.telescopeProgress, 0, 128, 0)),
      heartAltarLit: Math.floor(clampNum(psRaw.heartAltarLit, 0, 3, 0)),
      gameWideCodesSolved: sanitizeStringArray(psRaw.gameWideCodesSolved),
    },
    settings: sanitizeSettings(raw.settings),
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

export class SaveManager {
  private readonly storage: StorageLike;
  private readonly key: string;
  private envelope: SaveStoreEnvelope;
  public recoveredFromCorruption = false;

  constructor(storage?: StorageLike, key: string = FEZ_CONSTANTS.SAVE_KEY) {
    this.storage = storage ?? SaveManager.resolveDefaultStorage();
    this.key = key;
    this.envelope = this.readEnvelope();
  }

  private static resolveDefaultStorage(): StorageLike {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // Fallback to in-memory storage if blocked
    }
    return new MemoryStorage();
  }

  private createEmptyEnvelope(): SaveStoreEnvelope {
    return {
      version: FEZ_CONSTANTS.SAVE_VERSION,
      settings: createDefaultRenderSettings(),
      slots: { '0': null, '1': null, '2': null },
    };
  }

  private readEnvelope(): SaveStoreEnvelope {
    const rawStr = this.storage.getItem(this.key);
    if (!rawStr) {
      return this.createEmptyEnvelope();
    }
    try {
      const parsed: unknown = JSON.parse(rawStr);
      if (!isRecord(parsed)) {
        this.recoveredFromCorruption = true;
        return this.createEmptyEnvelope();
      }
      const rawSlots = isRecord(parsed.slots) ? parsed.slots : {};
      const envelope: SaveStoreEnvelope = {
        version: FEZ_CONSTANTS.SAVE_VERSION,
        settings: sanitizeSettings(parsed.settings),
        slots: {
          '0': sanitizeSaveData(rawSlots['0'], 0),
          '1': sanitizeSaveData(rawSlots['1'], 1),
          '2': sanitizeSaveData(rawSlots['2'], 2),
        },
      };
      return envelope;
    } catch {
      this.recoveredFromCorruption = true;
      const fresh = this.createEmptyEnvelope();
      this.persistEnvelope(fresh);
      return fresh;
    }
  }

  private persistEnvelope(env: SaveStoreEnvelope = this.envelope): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(env));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  public getSettings(): RenderSettings {
    return { ...this.envelope.settings };
  }

  public saveSettings(settings: RenderSettings): void {
    this.envelope.settings = sanitizeSettings(settings);
    this.persistEnvelope();
  }

  public loadSlot(slot: 0 | 1 | 2): SaveData | null {
    const data = this.envelope.slots[String(slot) as '0' | '1' | '2'];
    return data ? structuredClone(data) : null;
  }

  public saveSlot(slot: 0 | 1 | 2, state: SimState, settings: RenderSettings): SaveData {
    const { activeSpeech: _s, codeBuffer: _cb, codeTimeout: _ct, lightningFlash: _lf, ...persistPuzzle } =
      state.puzzleState;
    const data: SaveData = {
      version: FEZ_CONSTANTS.SAVE_VERSION,
      slot,
      updatedAt: Date.now(),
      roomId: state.roomId,
      viewpoint: state.viewpoint,
      playerPos: { ...state.player.lastSafePos },
      fezAwakened: state.player.fezAwakened,
      jetpackUnlocked: state.player.jetpackUnlocked,
      timeOfDayHours: state.timeOfDay.hours,
      inventory: structuredClone(state.inventory),
      puzzleState: structuredClone(persistPuzzle),
      settings: sanitizeSettings(settings),
    };
    this.envelope.slots[String(slot) as '0' | '1' | '2'] = data;
    this.envelope.settings = data.settings;
    this.persistEnvelope();
    return data;
  }

  public resetSlot(slot: 0 | 1 | 2): void {
    this.envelope.slots[String(slot) as '0' | '1' | '2'] = null;
    this.persistEnvelope();
  }

  public resetAll(): void {
    this.envelope = this.createEmptyEnvelope();
    this.persistEnvelope();
  }

  public getSlotSummaries(resolveRoomName: (roomId: string) => string): SaveSlotSummary[] {
    const slots: Array<0 | 1 | 2> = [0, 1, 2];
    return slots.map((slot) => {
      const data = this.envelope.slots[String(slot) as '0' | '1' | '2'];
      if (!data) {
        return {
          slot,
          exists: false,
          roomId: '',
          roomName: 'NEW JOURNEY',
          goldenCubes: 0,
          antiCubes: 0,
          heartCubes: 0,
          updatedAt: 0,
        };
      }
      return {
        slot,
        exists: true,
        roomId: data.roomId,
        roomName: resolveRoomName(data.roomId),
        goldenCubes: data.inventory.goldenCubes,
        antiCubes: data.inventory.antiCubes,
        heartCubes: data.inventory.heartCubes,
        updatedAt: data.updatedAt,
      };
    });
  }

  public static applySaveToSimState(state: SimState, save: SaveData): void {
    state.viewpoint = save.viewpoint;
    state.targetViewpoint = save.viewpoint;
    state.player.pos = { ...save.playerPos };
    state.player.prevPos = { ...save.playerPos };
    state.player.lastSafePos = { ...save.playerPos };
    state.player.lastSafeViewpoint = save.viewpoint;
    state.player.fezAwakened = save.fezAwakened;
    state.player.jetpackUnlocked = save.jetpackUnlocked;
    state.timeOfDay.hours = save.timeOfDayHours;
    state.inventory = structuredClone(save.inventory);
    const nextPuzzle: PuzzleState = {
      ...structuredClone(save.puzzleState),
      codeBuffer: [],
      codeTimeout: 0,
      lightningFlash: 0,
      activeSpeech: null,
    };
    state.puzzleState = nextPuzzle;
  }
}
