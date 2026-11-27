// ============================================================================
// krunked FEZ — Single Source of Truth Contracts
// Pure TypeScript types, enums, and verified FEZ v1.12.0.0 retail constants.
// ZERO imports from DOM, Three.js, WebGL, Audio, or Node APIs.
// ============================================================================

export type OrthoViewpoint = 'Front' | 'Right' | 'Back' | 'Left';
export type Viewpoint = OrthoViewpoint | 'Perspective' | 'FirstPerson';

export type FaceOrientation = 'Left' | 'Down' | 'Back' | 'Right' | 'Top' | 'Front';

export type CollisionType =
  | 'AllSides'
  | 'TopOnly'
  | 'None'
  | 'Immaterial'
  | 'TopNoStraightLedge';

export type LiquidType =
  | 'None'
  | 'Water'
  | 'Blood'
  | 'Lava'
  | 'Sewer'
  | 'Purple'
  | 'Green';

export type ColorSwapMode = 'None' | 'VirtualBoy' | 'Gameboy' | 'Cmyk';

export type DayPhase = 'Dawn' | 'Day' | 'Dusk' | 'Night';

export type CodeInput =
  | 'None'
  | 'Up'
  | 'Down'
  | 'Left'
  | 'Right'
  | 'SpinLeft'
  | 'SpinRight'
  | 'Jump';

export type BiomeId =
  | 'village'
  | 'nature'
  | 'industrial'
  | 'sewer'
  | 'lava'
  | 'graveyard'
  | 'zu'
  | 'memory';

export type TrileSetId =
  | 'standard'
  | 'tree'
  | 'industrial'
  | 'new_mines'
  | 'sewer'
  | 'lava'
  | 'grave'
  | 'zu'
  | 'pyramid'
  | 'xu'
  | 'cmycave'
  | 'village'
  | 'coastal'
  | 'bell'
  | 'observatory'
  | 'clock';

export type SurfaceType =
  | 'stone'
  | 'grass'
  | 'wood'
  | 'metal'
  | 'snow'
  | 'ruin'
  | 'glass'
  | 'void';

export type ActionType =
  | 'Idle'
  | 'IdleWink'
  | 'Walk'
  | 'Run'
  | 'Turn'
  | 'Jump'
  | 'Fall'
  | 'FreeFall'
  | 'Land'
  | 'Teeter'
  | 'ClimbLadder'
  | 'ClimbVine'
  | 'GrabCornerLedge'
  | 'PullUpCornerLedge'
  | 'GrabStraightLedge'
  | 'Shimmy'
  | 'PullUpStraightLedge'
  | 'DropDown'
  | 'Lift'
  | 'CarryIdle'
  | 'CarryWalk'
  | 'CarryJump'
  | 'Throw'
  | 'Swim'
  | 'TreadWater'
  | 'Suffer'
  | 'EnterDoor'
  | 'OpenChest'
  | 'CollectCube'
  | 'CollectAntiCube'
  | 'HitBell'
  | 'TurnValve'
  | 'PushPivot'
  | 'Telescope'
  | 'Jetpack'
  | 'Die'
  | 'Respawn'
  | 'Victory'
  | 'AwakenFez';

export type ActorType =
  | 'None'
  | 'CubeShard'
  | 'GoldenCube'
  | 'AntiCube'
  | 'HeartCube'
  | 'SkeletonKey'
  | 'TreasureChest'
  | 'Door'
  | 'LockedDoor'
  | 'WarpGate'
  | 'Ladder'
  | 'Vine'
  | 'PickupCrate'
  | 'HeavyCrate'
  | 'Bomb'
  | 'DestructibleWall'
  | 'Bell'
  | 'TetrominoObelisk'
  | 'WeightSwitch'
  | 'PivotPillar'
  | 'SpinBlock'
  | 'CrumbleBlock'
  | 'ValveWheel'
  | 'GeyserPlatform'
  | 'Tombstone'
  | 'Owl'
  | 'Artifact'
  | 'Telescope'
  | 'ClockHand'
  | 'CodeMachine'
  | 'TuningFork'
  | 'Bouncer'
  | 'BlackHole'
  | 'Stargate'
  | 'HeartAltar'
  | 'Villager'
  | 'Lantern'
  | 'Waterfall'
  | 'Foliage'
  | 'Signpost'
  | 'FezPedestal';

export type ArtifactId = 'tome' | 'writing_cube' | 'counting_cube' | 'skull';

export type GameScreen =
  | 'title'
  | 'playing'
  | 'paused'
  | 'map'
  | 'inventory'
  | 'telescope'
  | 'ending_32'
  | 'ending_64';

export type TargetFps = 30 | 60 | 120;
export type ScaleMode = 'pixel_perfect' | 'full_aspect';
export type InputDeviceKind = 'keyboard' | 'gamepad' | 'touch';
export type GamepadGlyphStyle = 'xbox' | 'playstation' | 'switch' | 'generic';
export type AssetPackMode = 'builtin' | 'custom';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB3 {
  min: Vec3;
  max: Vec3;
}

// ============================================================================
// VERIFIED RETAIL GROUND TRUTH CONSTANTS (FEZ v1.12.0.0)
// Velocity units: triles per 60 Hz tick (pos += vel each fixed tick).
// ============================================================================
export const FEZ_CONSTANTS = {
  // Brand & Persistence
  BRAND_NAME: 'krunked FEZ',
  PACKAGE_NAME: 'krunked-fez',
  SLUG: 'fez',
  SAVE_KEY: 'krunked_fez_save_v1',
  SAVE_VERSION: 1,
  SAVE_SLOTS: 3,

  // [1] World & Trixel Geometry
  TRIXELS_PER_TRILE: 16,
  TRIXEL_SIZE: 0.0625,
  PLAYER_BASE_SIZE: { x: 0.625, y: 0.9375, z: 1.0 } as Readonly<Vec3>,
  PLAYER_CARRY_LIGHT_SIZE: { x: 0.75, y: 1.75, z: 0.75 } as Readonly<Vec3>,
  PLAYER_CARRY_HEAVY_SIZE: { x: 0.75, y: 1.9375, z: 0.75 } as Readonly<Vec3>,

  // [2] Core 60 Hz Physics & Action Equations
  SIM_HZ: 60,
  SIM_DT: 1 / 60,
  TRILE_PHYSICS_SCALE: 0.15,
  GRAVITY: 3.15,
  WALK_ACCEL: 4.7,
  RUN_ACCEL: 5.875,
  SECONDS_BEFORE_RUN: 0.2,
  RUN_INPUT_THRESHOLD: 0.5,
  GROUND_FRICTION: 0.85,
  AIR_FRICTION: 0.9975,
  WATER_FRICTION: 0.925,
  SLIDING_FRICTION: 0.8,
  FALLING_SPEED_LIMIT: 0.4,
  PICKUP_FALLING_SPEED_LIMIT: 0.38,
  UP_JUMP_STRENGTH: 1.025,
  JUMP_HOLD_DURATION: 0.25,
  SIDE_JUMP_STRENGTH: 0.25,
  COYOTE_TIME: 0.1,
  JUMP_BUFFER_MS: 60,
  AIR_CONTROL: 0.15,
  FALL_MAX_HORIZ_SPEED: 5.093625,
  HUGGING_DISTANCE: 0.002,
  SIMPLE_HUGGING_DISTANCE: 0.0625,
  CLIMB_LADDER_SPEED: 0.425,
  CLIMB_VINE_SPEED: 0.475,
  VINE_SIDE_CLIMBING_FACTOR: 0.75,
  SHIMMY_SPEED: 0.15,
  DROP_DOWN_SPEED: 0.05,
  CORNER_LEDGE_THRESHOLDS: {
    vel: 0.025,
    move: 0.1,
    dist: 0.35,
    minJumpDist: 1.25,
  } as const,
  STRAIGHT_LEDGE_THRESHOLDS: {
    holdUp: true,
    minJumpDist: 1.25,
  } as const,
  SWIM_PARAMS: {
    pulseDelay: 0.5,
    buoyancy: 0.006,
    maxSubmerged: 0.5,
  } as const,
  THROW_STRENGTH: 0.08,
  BOUNCER_RESPONSE: 0.32,
  BOUNCE_VIBRATE_TIME: 0.3,
  SUFFER_PARAMS: {
    hurtTime: 1.0,
    repelStrength: 0.0625,
  } as const,
  JETPACK_THRUST: 0.15 * 1.025 * 0.075,
  FREEFALL_THRESHOLDS: {
    startTriles: 8,
    clockTowerStart: 10,
    camPanUp: 5,
    camFollowEnd: 27,
    freeFallEnd: 36,
  } as const,
  TEETER_THRESHOLD: 0.45,

  // [3] Camera, Day/Night Clock & UI Timings
  DEFAULT_VIEWABLE_WIDTH: 26.666666,
  ROTATION_TRANSITION_SEC: 0.45,
  MAX_ROTATION_QUEUE: 2,
  DEFAULT_FOV_DEG: 45,
  FIRST_PERSON_FOV_DEG: 75,
  CAMERA_NEAR: 0.25,
  CAMERA_FAR: 500,
  CAMERA_FOLLOW: {
    trilesBeforeScreenMove: 1.5,
    verticalOffset: 4.0,
    interpBase: 0.017,
  } as const,
  TIME_FACTOR_DEFAULT: 260,
  DAY_PHASE_FRACTIONS: {
    Dawn: [0.083333, 0.25] as readonly [number, number],
    Day: [0.208333, 0.833333] as readonly [number, number],
    Dusk: [0.75, 0.916667] as readonly [number, number],
    Night: [0.833333, 0.166667] as readonly [number, number],
  } as const,
  WORLD_MAP_ZOOM_CYCLE: [80, 40, 20, 10, 5] as readonly number[],
  WORLD_MAP_GOLD_COLOR: '#FFBE24',
  WORLD_MAP_LINK_THICKNESS: 0.05375,
  HUD_TIMINGS: {
    visibleSec: 3.0,
    fadeInSec: 0.25,
    fadeOutSec: 1.0,
  } as const,

  // [4] Tetromino Codes, Secrets & Content Benchmarks
  ACHIEVEMENT_CODE: [
    'SpinRight',
    'SpinRight',
    'SpinLeft',
    'SpinRight',
    'SpinRight',
    'SpinLeft',
    'SpinLeft',
    'SpinLeft',
  ] as readonly CodeInput[],
  JETPACK_CODE: ['Up', 'Up', 'Up', 'Up', 'Jump'] as readonly CodeInput[],
  MAP_CODE: [
    'SpinRight',
    'SpinRight',
    'SpinRight',
    'SpinLeft',
    'SpinRight',
    'SpinRight',
    'SpinRight',
    'SpinLeft',
  ] as readonly CodeInput[],
  TELESCOPE_CODE: 'RTLTLTRTRTLT',
  CODE_MACHINE_TIMINGS: {
    fadeOut: 0.1,
    fadeIn: 0.2,
    delay: 0.033,
    timeout: 2.0,
  } as const,
  BELL_TOWER_HITS: {
    Front: 1,
    Right: 3,
    Back: 6,
    Left: 10,
  } as Readonly<Record<OrthoViewpoint, number>>,
  COLLECTIBLE_TARGETS: {
    goldenCubes: 32,
    antiCubes: 32,
    artifacts: 4,
    heartCubes: 3,
    owls: 4,
    warpGates: 5,
    rooms: 24,
    cubeBitsPerCube: 8,
  } as const,
} as const;

export const VIEWPOINT_ORDER: readonly OrthoViewpoint[] = [
  'Front',
  'Right',
  'Back',
  'Left',
];

export const COLLISION_TYPES: readonly CollisionType[] = [
  'AllSides',
  'TopOnly',
  'None',
  'Immaterial',
  'TopNoStraightLedge',
];

export const FACE_ORIENTATIONS: readonly FaceOrientation[] = [
  'Left',
  'Down',
  'Back',
  'Right',
  'Top',
  'Front',
];

export const LIQUID_TYPES: readonly LiquidType[] = [
  'None',
  'Water',
  'Blood',
  'Lava',
  'Sewer',
  'Purple',
  'Green',
];

export const COLOR_SWAP_MODES: readonly ColorSwapMode[] = [
  'None',
  'VirtualBoy',
  'Gameboy',
  'Cmyk',
];

export const CODE_INPUTS: readonly CodeInput[] = [
  'None',
  'Up',
  'Down',
  'Left',
  'Right',
  'SpinLeft',
  'SpinRight',
  'Jump',
];

// ============================================================================
// LEVEL, TRILE & ART OBJECT DEFINITIONS
// ============================================================================

export interface TrileDef {
  id: number;
  name: string;
  set: TrileSetId;
  collision: CollisionType;
  actorType: ActorType;
  surfaceType: SurfaceType;
  climbFaces?: readonly OrthoViewpoint[];
  emissive?: boolean;
  visualStyle:
    | 'grass_stone'
    | 'stone_block'
    | 'mossy_ruin'
    | 'village_brick'
    | 'village_timber'
    | 'roof_shingle'
    | 'wood_plank'
    | 'bridge_top'
    | 'ladder_block'
    | 'vine_stone'
    | 'gold_rune'
    | 'cyan_rune'
    | 'industrial_steel'
    | 'mine_rock'
    | 'sewer_brick'
    | 'lava_basalt'
    | 'grave_slate'
    | 'zu_monolith'
    | 'void_crystal'
    | 'bouncer_pad'
    | 'crumble_tile'
    | 'spin_tile'
    | 'destructible_brick'
    | 'water_trim';
  topColor: string;
  sideColor: string;
  accentColor: string;
}

export interface TrileInstance {
  x: number;
  y: number;
  z: number;
  trileId: number;
  phi: 0 | 1 | 2 | 3;
}

export type ArtObjectKind =
  | 'house'
  | 'tree'
  | 'windmill'
  | 'lighthouse'
  | 'bell_frame'
  | 'warp_gate'
  | 'obelisk'
  | 'tombstone'
  | 'pillar'
  | 'clock_tower'
  | 'orrery'
  | 'arch'
  | 'bridge_post'
  | 'lantern_post'
  | 'waterfall_column'
  | 'stargate'
  | 'heart_altar'
  | 'ruin_monolith'
  | 'pipe'
  | 'valve_stand'
  | 'crate_stack'
  | 'blackboard'
  | 'bed'
  | 'telescope_stand';

export interface ArtObjectDef {
  id: string;
  kind: ArtObjectKind;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  yaw?: number;
  color?: string;
  accent?: string;
  label?: string;
  pivotGroupId?: string;
}

export interface DoorLink {
  id: string;
  x: number;
  y: number;
  z: number;
  face: OrthoViewpoint;
  targetRoom: string;
  targetDoorId: string;
  locked?: boolean;
  requiredCubes?: number;
  isWarpGate?: boolean;
  isStargate?: boolean;
  isInvisible?: boolean;
  label?: string;
}

export interface EntityPlacement {
  id: string;
  type: ActorType;
  x: number;
  y: number;
  z: number;
  face?: OrthoViewpoint;
  puzzleId?: string;
  rewardId?: string;
  rewardKind?:
    | 'GoldenCube'
    | 'AntiCube'
    | 'CubeShard'
    | 'SkeletonKey'
    | 'Artifact'
    | 'HeartCube';
  artifactId?: ArtifactId;
  owlId?: string;
  dialogue?: readonly string[];
  codeSequence?: readonly CodeInput[];
  targetFace?: OrthoViewpoint;
  pivotGroupId?: string;
  phaseOffset?: number;
  clockHandKind?: 'second' | 'minute' | 'hour' | 'day';
}

export interface BackgroundPlaneDef {
  id: string;
  kind:
    | 'waterfall'
    | 'foliage'
    | 'flower'
    | 'vine_decal'
    | 'rune'
    | 'lantern_glow'
    | 'cloud_shadow'
    | 'window_glow'
    | 'qr_tablet'
    | 'blackboard_glyph'
    | 'lightning_platform';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  face: OrthoViewpoint;
  color: string;
  emissive?: boolean;
  animated?: boolean;
}

export interface LevelDef {
  id: string;
  name: string;
  biome: BiomeId;
  trileSet: TrileSetId;
  skyId: string;
  musicTrack: string;
  size: Vec3;
  spawn: Vec3;
  spawnViewpoint: OrthoViewpoint;
  liquidType: LiquidType;
  liquidHeight: number;
  hasRain?: boolean;
  hasLightning?: boolean;
  is2DOnly?: boolean;
  isClockTower?: boolean;
  hasWarpGate?: boolean;
  nodePos: Vec3;
  mapNeighbors: readonly string[];
  triles: readonly TrileInstance[];
  artObjects: readonly ArtObjectDef[];
  doors: readonly DoorLink[];
  entities: readonly EntityPlacement[];
  bgPlanes: readonly BackgroundPlaneDef[];
}

// ============================================================================
// RUNTIME SIMULATION STATE
// ============================================================================

export interface RuntimeEntity {
  id: string;
  type: ActorType;
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  homePos: Vec3;
  face: OrthoViewpoint;
  active: boolean;
  collected: boolean;
  opened: boolean;
  carried: boolean;
  grounded: boolean;
  timer: number;
  stateValue: number;
  puzzleId?: string;
  rewardId?: string;
  rewardKind?: EntityPlacement['rewardKind'];
  artifactId?: ArtifactId;
  owlId?: string;
  dialogue?: readonly string[];
  codeSequence?: readonly CodeInput[];
  targetFace?: OrthoViewpoint;
  pivotGroupId?: string;
  phaseOffset: number;
  clockHandKind?: 'second' | 'minute' | 'hour' | 'day';
}

export interface PlayerState {
  pos: Vec3;
  prevPos: Vec3;
  vel: Vec3;
  facing: 1 | -1;
  action: ActionType;
  prevAction: ActionType;
  actionTimer: number;
  animFrame: number;
  grounded: boolean;
  groundSurface: SurfaceType;
  inBackground: boolean;
  onWater: boolean;
  submergedRatio: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHoldTimer: number;
  jumpStartY: number;
  runTimer: number;
  fallStartY: number;
  lastSafePos: Vec3;
  lastSafeViewpoint: OrthoViewpoint;
  carryingEntityId: string | null;
  carryingHeavy: boolean;
  hurtTimer: number;
  invulnerableTimer: number;
  jetpackUnlocked: boolean;
  jetpackActive: boolean;
  fezAwakened: boolean;
  climbTargetPos: Vec3 | null;
  ledgePos: Vec3 | null;
  ledgeFace: OrthoViewpoint | null;
  dropDownTimer: number;
  teeterDir: -1 | 0 | 1;
  doorCooldown: number;
  stepAccum: number;
  swimPulseTimer: number;
}

export interface ViewRotationState {
  active: boolean;
  fromViewpoint: OrthoViewpoint;
  toViewpoint: OrthoViewpoint;
  fromYaw: number;
  toYaw: number;
  currentYaw: number;
  progress: number;
  direction: -1 | 0 | 1;
  queue: Array<-1 | 1>;
}

export interface FirstPersonState {
  active: boolean;
  yaw: number;
  pitch: number;
}

export interface CameraState {
  center: Vec3;
  prevCenter: Vec3;
  viewableWidth: number;
  zoom: number;
  shakeTimer: number;
  shakeIntensity: number;
  panOffset: Vec2;
}

export interface TimeOfDayState {
  hours: number; // 0..24, default 12.0
  dayFraction: number; // 0..1
  phase: DayPhase;
  timeFactor: number; // default 260
  frozen: boolean;
}

export interface PuzzleState {
  solvedPuzzles: string[];
  unlockedDoors: string[];
  bellHits: Record<OrthoViewpoint, number>;
  codeBuffer: CodeInput[];
  codeTimeout: number;
  sewerWaterOffset: number;
  pivotAngles: Record<string, number>; // quarter-turns 0..3
  tombstoneFaces: Record<string, OrthoViewpoint>;
  cryptProgress: number;
  clockHandsSolved: Record<'second' | 'minute' | 'hour' | 'day', boolean>;
  telescopeBlinkIndex: number;
  telescopeProgress: number;
  heartAltarLit: number;
  gameWideCodesSolved: string[];
  lightningFlash: number;
  activeSpeech: {
    speaker: string;
    lines: string[];
    lineIndex: number;
    timer: number;
  } | null;
}

export interface InventoryState {
  goldenCubes: number;
  cubeBits: number;
  antiCubes: number;
  keys: number;
  artifacts: ArtifactId[];
  heartCubes: number;
  owls: string[];
  collectedIds: string[];
  visitedRooms: string[];
  completedRooms: string[];
  ngPlusUnlocked: boolean;
  ending32Seen: boolean;
  ending64Seen: boolean;
}

export interface WorldMapState {
  selectedRoomId: string;
  zoomIndex: number;
  yaw: number;
  pitch: number;
}

export interface DotCompanionState {
  pos: Vec3;
  prevPos: Vec3;
  orbitAngle: number;
  speaking: boolean;
  message: string;
  messageTimer: number;
}

export interface HudState {
  visibilityTimer: number;
  alpha: number;
  lastCollectLabel: string;
}

// ============================================================================
// INPUT FRAME & TYPED EVENT BUS
// ============================================================================

export interface InputFrame {
  moveX: number; // -1..1
  moveY: number; // -1..1
  lookX: number; // -1..1
  lookY: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  actionHeld: boolean;
  actionPressed: boolean;
  rotateLeftPressed: boolean;
  rotateRightPressed: boolean;
  mapPressed: boolean;
  inventoryPressed: boolean;
  firstPersonPressed: boolean;
  pausePressed: boolean;
  zoomInPressed: boolean;
  zoomOutPressed: boolean;
  device: InputDeviceKind;
}

export function createEmptyInputFrame(device: InputDeviceKind = 'keyboard'): InputFrame {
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
    device,
  };
}

export type SimEvent =
  | { type: 'rotate_start'; from: OrthoViewpoint; to: OrthoViewpoint; direction: -1 | 1 }
  | { type: 'rotate_complete'; viewpoint: OrthoViewpoint }
  | { type: 'jump'; pos: Vec3; fromClimb: boolean }
  | { type: 'land'; pos: Vec3; impactSpeed: number; surface: SurfaceType }
  | { type: 'footstep'; pos: Vec3; surface: SurfaceType; running: boolean }
  | { type: 'grab_ledge'; pos: Vec3; kind: 'corner' | 'straight' }
  | { type: 'pull_up'; pos: Vec3 }
  | { type: 'climb_step'; pos: Vec3; kind: 'ladder' | 'vine' }
  | { type: 'lift_crate'; pos: Vec3; heavy: boolean }
  | { type: 'throw_crate'; pos: Vec3; heavy: boolean }
  | { type: 'collect_bit'; pos: Vec3; bits: number; assembledCube: boolean }
  | { type: 'collect_cube'; pos: Vec3; total: number }
  | { type: 'collect_anticube'; pos: Vec3; total: number; puzzleId?: string }
  | { type: 'collect_key'; pos: Vec3; total: number }
  | { type: 'collect_artifact'; pos: Vec3; artifactId: ArtifactId }
  | { type: 'collect_heart'; pos: Vec3; total: number }
  | { type: 'find_owl'; pos: Vec3; owlId: string; total: number }
  | { type: 'open_chest'; pos: Vec3; rewardKind: string }
  | { type: 'code_input'; input: CodeInput; bufferLength: number }
  | { type: 'puzzle_solved'; puzzleId: string; pos: Vec3; label: string }
  | { type: 'bell_hit'; face: OrthoViewpoint; hitsOnFace: number; pos: Vec3 }
  | { type: 'valve_turn'; pos: Vec3; newWaterOffset: number }
  | { type: 'pivot_turn'; pivotGroupId: string; angleSteps: number; pos: Vec3 }
  | { type: 'bomb_explode'; pos: Vec3 }
  | { type: 'bouncer_launch'; pos: Vec3 }
  | { type: 'door_enter'; fromRoom: string; toRoom: string; isWarpGate: boolean }
  | { type: 'door_locked'; pos: Vec3; requiredCubes?: number; needsKey?: boolean }
  | { type: 'splash'; pos: Vec3; liquid: LiquidType; entering: boolean }
  | { type: 'suffer'; pos: Vec3; reason: string }
  | { type: 'freefall_start'; pos: Vec3 }
  | { type: 'respawn'; pos: Vec3 }
  | { type: 'fez_awaken'; pos: Vec3 }
  | { type: 'dot_speak'; speaker: string; text: string }
  | { type: 'jetpack_unlock'; pos: Vec3 }
  | { type: 'ending_trigger'; kind: '32' | '64' }
  | { type: 'screen_change'; from: GameScreen; to: GameScreen }
  | { type: 'lightning_strike'; intensity: number };

export interface SimState {
  tick: number;
  rngState: number;
  screen: GameScreen;
  roomId: string;
  viewpoint: OrthoViewpoint;
  targetViewpoint: OrthoViewpoint;
  viewRotation: ViewRotationState;
  firstPerson: FirstPersonState;
  player: PlayerState;
  camera: CameraState;
  timeOfDay: TimeOfDayState;
  entities: RuntimeEntity[];
  puzzleState: PuzzleState;
  inventory: InventoryState;
  worldMap: WorldMapState;
  hud: HudState;
  dot: DotCompanionState;
  events: SimEvent[];
  lastStateHash: number;
  endingTimer: number;
}

// ============================================================================
// SETTINGS, PERSISTENCE & DEBUG BRIDGE
// ============================================================================

export interface RenderSettings {
  targetFps: TargetFps;
  classic60HzSnap: boolean;
  scaleMode: ScaleMode;
  colorSwap: ColorSwapMode;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  deadzone: number;
  touchOverlayMode: 'auto' | 'off';
  assetPackMode: AssetPackMode;
  hapticsEnabled: boolean;
}

export function createDefaultRenderSettings(): RenderSettings {
  return {
    targetFps: 120,
    classic60HzSnap: false,
    scaleMode: 'full_aspect',
    colorSwap: 'None',
    masterVolume: 0.85,
    musicVolume: 0.72,
    sfxVolume: 0.88,
    deadzone: 0.18,
    touchOverlayMode: 'auto',
    assetPackMode: 'builtin',
    hapticsEnabled: true,
  };
}

export interface SaveSlotSummary {
  slot: 0 | 1 | 2;
  exists: boolean;
  roomId: string;
  roomName: string;
  goldenCubes: number;
  antiCubes: number;
  heartCubes: number;
  updatedAt: number;
}

export interface SaveData {
  version: number;
  slot: 0 | 1 | 2;
  updatedAt: number;
  roomId: string;
  viewpoint: OrthoViewpoint;
  playerPos: Vec3;
  fezAwakened: boolean;
  jetpackUnlocked: boolean;
  timeOfDayHours: number;
  inventory: InventoryState;
  puzzleState: Omit<PuzzleState, 'activeSpeech' | 'codeBuffer' | 'codeTimeout' | 'lightningFlash'>;
  settings: RenderSettings;
}

export interface RuntimeMetrics {
  fps: number;
  targetFps: TargetFps;
  simHz: number;
  tick: number;
  roomId: string;
  viewpoint: OrthoViewpoint;
  playerAction: ActionType;
  playerPos: Vec3;
  inBackground: boolean;
  grounded: boolean;
  timeOfDayHours: number;
  dayPhase: DayPhase;
  stateHash: string;
  activeDevice: InputDeviceKind;
  assetPackMode: AssetPackMode;
  customPackAvailable: boolean;
  drawCalls: number;
}

export interface TouchOverlaySnapshot {
  visible: boolean;
  mode: 'auto' | 'off';
  activeDevice: InputDeviceKind;
  layout: 'portrait' | 'landscape';
}

export interface GamepadSnapshot {
  connected: boolean;
  name: string;
  glyphStyle: GamepadGlyphStyle;
  calibrated: boolean;
  axisBaselines: number[];
  deadzone: number;
}

export interface DebugBridge {
  getState(): SimState;
  getMetrics(): RuntimeMetrics;
  stepTicks(count: number, input?: Partial<InputFrame>): SimState;
  setInput(input: Partial<InputFrame> | null): void;
  startGame(slot?: 0 | 1 | 2): void;
  warpRoom(roomId: string, spawn?: Vec3): boolean;
  setViewpoint(vp: OrthoViewpoint): void;
  rotateWorld(dir: -1 | 1): void;
  setTimeOfDay(hours: number, freeze?: boolean): void;
  grantResources(opts: {
    goldenCubes?: number;
    cubeBits?: number;
    antiCubes?: number;
    keys?: number;
    artifacts?: ArtifactId[];
    heartCubes?: number;
    owls?: string[];
  }): void;
  toggleJetpack(enabled?: boolean): void;
  toggleFirstPerson(enabled?: boolean): void;
  setColorSwap(mode: ColorSwapMode): void;
  setTargetFps(fps: TargetFps): void;
  setClassicSnap(enabled: boolean): void;
  setScaleMode(mode: ScaleMode): void;
  setPackMode(mode: AssetPackMode): Promise<boolean>;
  openScreen(screen: GameScreen): void;
  triggerCodeInput(seq: CodeInput[]): void;
  triggerEnding(kind: '32' | '64'): void;
  getHash(): string;
  resetSave(slot?: 0 | 1 | 2): void;
  getTouchState(): TouchOverlaySnapshot;
  getGamepadState(): GamepadSnapshot;
  getRoomIds(): string[];
  getAssetStatus(): { mode: AssetPackMode; customReady: boolean; loadedKeys: number };
}

export * from './interfaces.ts';

declare global {
  interface Window {
    __KRUNKED_DEBUG__?: DebugBridge;
  }
}
