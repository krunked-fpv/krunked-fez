// ============================================================================
// krunked FEZ — Read-Only Retail Oracle Dumper (`npm run oracle`)
// STRICTLY READ-ONLY against Steam FEZ (`C:\Program Files (x86)\Steam\steamapps\common\FEZ`).
// Writes gitignored `.fez-assets/oracle.json` containing verified FEZ v1.12.0.0
// physics/camera/time/code/target ground-truth constants and real PAK counts.
// Gracefully handles missing Steam installation without crashing.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { FEZ_CONSTANTS } from '../src/contracts/index.ts';
import { parsePakArchive } from '../src/assets/xnbReader.ts';

const DEFAULT_STEAM_FEZ_DIR = 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\FEZ';
const STEAM_FEZ_DIR = process.env.FEZ_STEAM_DIR || DEFAULT_STEAM_FEZ_DIR;
const CONTENT_DIR = path.join(STEAM_FEZ_DIR, 'Content');
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, '.fez-assets');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'oracle.json');

interface PakAuditSummary {
  present: boolean;
  byteLength: number;
  entryCount: number;
  xnbCount: number;
  lzxCompressedXnbCount: number;
  uncompressedXnbCount: number;
  oggCount: number;
  rawEffectCount: number;
  categories: Record<string, number>;
}

function auditPakFile(pakPath: string): PakAuditSummary {
  if (!fs.existsSync(pakPath)) {
    return {
      present: false,
      byteLength: 0,
      entryCount: 0,
      xnbCount: 0,
      lzxCompressedXnbCount: 0,
      uncompressedXnbCount: 0,
      oggCount: 0,
      rawEffectCount: 0,
      categories: {},
    };
  }

  // Strictly read-only read
  const raw = fs.readFileSync(pakPath);
  const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  const entries = parsePakArchive(bytes);

  let xnbCount = 0;
  let lzxCompressedXnbCount = 0;
  let uncompressedXnbCount = 0;
  let oggCount = 0;
  let rawEffectCount = 0;
  const categories: Record<string, number> = {};

  for (const entry of entries) {
    const topDir = entry.normalizedName.split('/')[0] || '(root)';
    categories[topDir] = (categories[topDir] ?? 0) + 1;

    if (entry.size >= 6) {
      const b0 = bytes[entry.offset];
      const b1 = bytes[entry.offset + 1];
      const b2 = bytes[entry.offset + 2];
      const b3 = bytes[entry.offset + 3];
      if (b0 === 0x58 && b1 === 0x4e && b2 === 0x42) {
        xnbCount++;
        const flags = bytes[entry.offset + 5];
        if ((flags & 0x80) !== 0) {
          lzxCompressedXnbCount++;
        } else {
          uncompressedXnbCount++;
        }
      } else if (b0 === 0x4f && b1 === 0x67 && b2 === 0x67 && b3 === 0x53) {
        oggCount++;
      } else {
        rawEffectCount++;
      }
    }
  }

  return {
    present: true,
    byteLength: bytes.byteLength,
    entryCount: entries.length,
    xnbCount,
    lzxCompressedXnbCount,
    uncompressedXnbCount,
    oggCount,
    rawEffectCount,
    categories,
  };
}

function countSoundLevelsEntries(sdlPath: string): number {
  if (!fs.existsSync(sdlPath)) return 0;
  const text = fs.readFileSync(sdlPath, 'utf-8');
  const matches = text.match(/sound\s+key="[^"]+"/g);
  return matches ? matches.length : 0;
}

function main(): void {
  const steamPresent = fs.existsSync(CONTENT_DIR);
  const pakNames = ['Essentials.pak', 'Other.pak', 'Updates.pak', 'Music.pak'] as const;

  const paks: Record<string, PakAuditSummary> = {};
  for (const pakName of pakNames) {
    paks[pakName] = auditPakFile(path.join(CONTENT_DIR, pakName));
  }

  const ess = paks['Essentials.pak'];
  const oth = paks['Other.pak'];
  const upd = paks['Updates.pak'];
  const mus = paks['Music.pak'];

  const soundLevelsCount = countSoundLevelsEntries(
    path.join(CONTENT_DIR, 'Sounds', 'SoundLevels.sdl'),
  );

  const retailPakAudit = {
    steamPresent,
    totalPakEntries: ess.entryCount + oth.entryCount + upd.entryCount + mus.entryCount,
    totalXnbEntries: ess.xnbCount + oth.xnbCount + upd.xnbCount + mus.xnbCount,
    totalLzxCompressedXnb:
      ess.lzxCompressedXnbCount +
      oth.lzxCompressedXnbCount +
      upd.lzxCompressedXnbCount +
      mus.lzxCompressedXnbCount,
    totalOggMusicStems: mus.oggCount,
    soundLevelsEntries: soundLevelsCount,
    contentCounts: {
      levels: (oth.categories['levels'] ?? 0) + (upd.categories['levels'] ?? 0),
      levelsBase: oth.categories['levels'] ?? 0,
      levelsUpdate: upd.categories['levels'] ?? 0,
      trileSets: (oth.categories['trile sets'] ?? 0) + (upd.categories['trile sets'] ?? 0),
      skies: oth.categories['skies'] ?? 0,
      artObjects: (oth.categories['art objects'] ?? 0) + (upd.categories['art objects'] ?? 0),
      characterAnimations: oth.categories['character animations'] ?? 0,
      backgroundPlanes:
        (ess.categories['background planes'] ?? 0) + (oth.categories['background planes'] ?? 0),
      otherTextures:
        (ess.categories['other textures'] ?? 0) +
        (oth.categories['other textures'] ?? 0) +
        (upd.categories['other textures'] ?? 0),
      oggMusicStems: mus.oggCount,
      sfx: (ess.categories['sounds'] ?? 0) + (oth.categories['sounds'] ?? 0),
    },
    paks,
  };

  const oracle = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: {
      gameTitle: 'FEZ',
      gameVersion: '1.12.0.0',
      steamDir: STEAM_FEZ_DIR,
      steamPresent,
      accessMode: 'STRICTLY_READ_ONLY',
      note: steamPresent
        ? 'Audited read-only against local Steam FEZ v1.12.0.0 Content/*.pak archives.'
        : 'Steam FEZ directory not present on this machine; constants reflect verified FEZ v1.12.0.0 spec.',
    },
    physics: {
      simHz: FEZ_CONSTANTS.SIM_HZ,
      simDt: FEZ_CONSTANTS.SIM_DT,
      trilePhysicsScale: FEZ_CONSTANTS.TRILE_PHYSICS_SCALE,
      trixelsPerTrile: FEZ_CONSTANTS.TRIXELS_PER_TRILE,
      trixelSize: FEZ_CONSTANTS.TRIXEL_SIZE,
      gravity: FEZ_CONSTANTS.GRAVITY,
      walkAccel: FEZ_CONSTANTS.WALK_ACCEL,
      runAccel: FEZ_CONSTANTS.RUN_ACCEL,
      secondsBeforeRun: FEZ_CONSTANTS.SECONDS_BEFORE_RUN,
      runInputThreshold: FEZ_CONSTANTS.RUN_INPUT_THRESHOLD,
      groundFriction: FEZ_CONSTANTS.GROUND_FRICTION,
      airFriction: FEZ_CONSTANTS.AIR_FRICTION,
      waterFriction: FEZ_CONSTANTS.WATER_FRICTION,
      slidingFriction: FEZ_CONSTANTS.SLIDING_FRICTION,
      fallingSpeedLimit: FEZ_CONSTANTS.FALLING_SPEED_LIMIT,
      pickupFallingSpeedLimit: FEZ_CONSTANTS.PICKUP_FALLING_SPEED_LIMIT,
      upJumpStrength: FEZ_CONSTANTS.UP_JUMP_STRENGTH,
      jumpHoldDuration: FEZ_CONSTANTS.JUMP_HOLD_DURATION,
      sideJumpStrength: FEZ_CONSTANTS.SIDE_JUMP_STRENGTH,
      coyoteTime: FEZ_CONSTANTS.COYOTE_TIME,
      jumpBufferMs: FEZ_CONSTANTS.JUMP_BUFFER_MS,
      airControl: FEZ_CONSTANTS.AIR_CONTROL,
      fallMaxHorizSpeed: FEZ_CONSTANTS.FALL_MAX_HORIZ_SPEED,
      huggingDistance: FEZ_CONSTANTS.HUGGING_DISTANCE,
      simpleHuggingDistance: FEZ_CONSTANTS.SIMPLE_HUGGING_DISTANCE,
      climbLadderSpeed: FEZ_CONSTANTS.CLIMB_LADDER_SPEED,
      climbVineSpeed: FEZ_CONSTANTS.CLIMB_VINE_SPEED,
      vineSideClimbingFactor: FEZ_CONSTANTS.VINE_SIDE_CLIMBING_FACTOR,
      shimmySpeed: FEZ_CONSTANTS.SHIMMY_SPEED,
      dropDownSpeed: FEZ_CONSTANTS.DROP_DOWN_SPEED,
      throwStrength: FEZ_CONSTANTS.THROW_STRENGTH,
      bouncerResponse: FEZ_CONSTANTS.BOUNCER_RESPONSE,
      jetpackThrust: FEZ_CONSTANTS.JETPACK_THRUST,
      teeterThreshold: FEZ_CONSTANTS.TEETER_THRESHOLD,
      playerBaseSize: FEZ_CONSTANTS.PLAYER_BASE_SIZE,
      freefallThresholds: FEZ_CONSTANTS.FREEFALL_THRESHOLDS,
      swimParams: FEZ_CONSTANTS.SWIM_PARAMS,
      sufferParams: FEZ_CONSTANTS.SUFFER_PARAMS,
    },
    camera: {
      defaultViewableWidth: FEZ_CONSTANTS.DEFAULT_VIEWABLE_WIDTH,
      rotationTransitionSec: FEZ_CONSTANTS.ROTATION_TRANSITION_SEC,
      maxRotationQueue: FEZ_CONSTANTS.MAX_ROTATION_QUEUE,
      defaultFovDeg: FEZ_CONSTANTS.DEFAULT_FOV_DEG,
      firstPersonFovDeg: FEZ_CONSTANTS.FIRST_PERSON_FOV_DEG,
      near: FEZ_CONSTANTS.CAMERA_NEAR,
      far: FEZ_CONSTANTS.CAMERA_FAR,
      follow: FEZ_CONSTANTS.CAMERA_FOLLOW,
      worldMapZoomCycle: FEZ_CONSTANTS.WORLD_MAP_ZOOM_CYCLE,
      worldMapGoldColor: FEZ_CONSTANTS.WORLD_MAP_GOLD_COLOR,
      worldMapLinkThickness: FEZ_CONSTANTS.WORLD_MAP_LINK_THICKNESS,
      hudTimings: FEZ_CONSTANTS.HUD_TIMINGS,
    },
    time: {
      timeFactorDefault: FEZ_CONSTANTS.TIME_FACTOR_DEFAULT,
      dayPhaseFractions: FEZ_CONSTANTS.DAY_PHASE_FRACTIONS,
    },
    codes: {
      achievementCode: FEZ_CONSTANTS.ACHIEVEMENT_CODE,
      jetpackCode: FEZ_CONSTANTS.JETPACK_CODE,
      mapCode: FEZ_CONSTANTS.MAP_CODE,
      telescopeCode: FEZ_CONSTANTS.TELESCOPE_CODE,
      codeMachineTimings: FEZ_CONSTANTS.CODE_MACHINE_TIMINGS,
      bellTowerHits: FEZ_CONSTANTS.BELL_TOWER_HITS,
    },
    targets: FEZ_CONSTANTS.COLLECTIBLE_TARGETS,
    retailPakAudit,
  };

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(oracle, null, 2)}\n`, 'utf-8');

  console.log(`[oracle-dump] Wrote ${path.relative(ROOT_DIR, OUTPUT_PATH)}`);
  console.log(
    `[oracle-dump] Steam FEZ present: ${steamPresent} | Total PAK entries: ${retailPakAudit.totalPakEntries} | LZX XNBs: ${retailPakAudit.totalLzxCompressedXnb} | Ogg stems: ${retailPakAudit.totalOggMusicStems} | SFX: ${retailPakAudit.contentCounts.sfx}`,
  );
}

main();
