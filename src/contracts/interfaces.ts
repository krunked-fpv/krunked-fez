// ============================================================================
// krunked FEZ — Cross-Module Service Interfaces
// Allows parallel workers (@simcore, @worldsim, @renderer, @inputaudio, @extractor)
// to implement against exact shared contracts without merge friction.
// ============================================================================

import type {
  AABB3,
  AssetPackMode,
  CodeInput,
  GamepadSnapshot,
  InputDeviceKind,
  InputFrame,
  InventoryState,
  LevelDef,
  OrthoViewpoint,
  PuzzleState,
  RenderSettings,
  RuntimeEntity,
  SaveSlotSummary,
  SimEvent,
  SimState,
  TouchOverlaySnapshot,
  TrileDef,
  TrileInstance,
  TrileSetId,
  Vec3,
} from './index.ts';

export interface ResolvedTrile {
  instance: TrileInstance;
  def: TrileDef;
  depth: number;
}

export interface TrileSpatialMap {
  readonly bounds: AABB3;
  get(x: number, y: number, z: number): { instance: TrileInstance; def: TrileDef } | undefined;
  getColumn(vp: OrthoViewpoint, lateral: number, y: number): readonly ResolvedTrile[];
  allTriles(): readonly { instance: TrileInstance; def: TrileDef }[];
}

export interface WorldProvider {
  getLevel(roomId: string): LevelDef;
  hasLevel(roomId: string): boolean;
  getAllLevels(): readonly LevelDef[];
  getTrileDef(trileId: number): TrileDef;
  getAllTrileDefs(): readonly TrileDef[];
  buildSpatialMap(
    level: LevelDef,
    pivotAngles?: Readonly<Record<string, number>>,
    runtimeEntities?: readonly RuntimeEntity[],
  ): TrileSpatialMap;
  createInitialEntities(
    level: LevelDef,
    puzzleState: PuzzleState,
    inventory: InventoryState,
  ): RuntimeEntity[];
  updateWorldTick(state: SimState, level: LevelDef, input: InputFrame): void;
  tryInteract(state: SimState, level: LevelDef, input: InputFrame): boolean;
  recordCodeInput(state: SimState, level: LevelDef, code: CodeInput): void;
  transitionToRoom(
    state: SimState,
    targetRoomId: string,
    targetDoorId?: string,
    overrideSpawn?: Vec3,
  ): boolean;
  isRoomCompleted(state: SimState, roomId: string): boolean;
}

export interface AssetPackProvider {
  getMode(): AssetPackMode;
  isCustomAvailable(): boolean;
  setMode(mode: AssetPackMode): Promise<boolean>;
  loadCustomFiles(files: FileList | File[]): Promise<{ ok: boolean; count: number; message: string }>;
  getCustomTextureCanvas(logicalKey: string): HTMLCanvasElement | null;
  getTrileSetTexture?(setId: TrileSetId): HTMLCanvasElement | null;
  getCustomAudioUrl(logicalKey: string): string | null;
  getLoadedKeyCount(): number;
  onChange(cb: () => void): () => void;
}

export type HapticKind = 'light' | 'medium' | 'heavy' | 'rotate' | 'collect';

export interface InputController {
  sampleFrame(dtSec: number): InputFrame;
  setDeadzone(deadzone: number): void;
  setTouchMode(mode: 'auto' | 'off'): void;
  setHapticsEnabled(enabled: boolean): void;
  triggerHaptic(kind: HapticKind): void;
  getTouchSnapshot(): TouchOverlaySnapshot;
  getGamepadSnapshot(): GamepadSnapshot;
  getActiveDevice(): InputDeviceKind;
  getKeybinds(): Record<string, string>;
  setKeybind(action: string, code: string): void;
  resetKeybinds(): void;
  dispose(): void;
}

export interface AudioController {
  unlock(): void;
  setVolumes(master: number, music: number, sfx: number): void;
  update(state: SimState, level: LevelDef, dtSec: number): void;
  handleEvents(events: readonly SimEvent[], state: SimState): void;
  setCustomAudioResolver(resolver: ((key: string) => string | null) | null): void;
  dispose(): void;
}

export interface RendererController {
  loadLevel(level: LevelDef, state: SimState): void;
  render(
    state: SimState,
    level: LevelDef,
    interpAlpha: number,
    settings: RenderSettings,
    dtSec: number,
  ): void;
  handleEvents(events: readonly SimEvent[], state: SimState): void;
  resize(width: number, height: number): void;
  getDrawCalls(): number;
  setAssetPackProvider(provider: AssetPackProvider | null): void;
  dispose(): void;
}

export interface UiCallbacks {
  onStartSlot(slot: 0 | 1 | 2): void;
  onResetSlot(slot: 0 | 1 | 2): void;
  onResume(): void;
  onQuitToTitle(): void;
  onSettingsChange(patch: Partial<RenderSettings>): void;
  onWarpRoom(roomId: string): void;
  onSelectMapRoom(roomId: string): void;
  onLoadCustomPackFiles(files: FileList | File[]): Promise<{ ok: boolean; count: number; message: string }>;
  onTogglePackMode(mode: AssetPackMode): Promise<boolean>;
  onGetKeybinds(): Record<string, string>;
  onSetKeybind(action: string, code: string): void;
  onResetKeybinds(): void;
  onCloseOverlay(): void;
  onEndingContinue(): void;
}

export interface UiController {
  update(
    state: SimState,
    levels: readonly LevelDef[],
    settings: RenderSettings,
    slots: readonly SaveSlotSummary[],
    packStatus: { mode: AssetPackMode; customReady: boolean; loadedKeys: number },
    gamepad: GamepadSnapshot,
    dtSec: number,
  ): void;
  dispose(): void;
}
