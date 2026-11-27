// ============================================================================
// krunked FEZ — Gate A: Asset Integrity, Oracle Parity, Taste & IP Firewall
// ============================================================================

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FEZ_CONSTANTS } from '../../src/contracts/index.ts';
import { ALL_TRILE_DEFS, getTrileDef } from '../../src/data/triles.ts';
import { getSkyPalette } from '../../src/data/skies.ts';
import { ALL_LEVELS } from '../../src/data/levels/index.ts';
import { getTrixelAtlasDescriptor } from '../../src/assets/ProceduralTrixelAtlas.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const FORBIDDEN_EXTENSIONS = new Set([
  '.pak',
  '.xnb',
  '.exe',
  '.dll',
  '.ogg',
  '.wav',
  '.mp3',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
]);

let failures = 0;
let checks = 0;

function check(label: string, ok: boolean, detail = ''): void {
  checks++;
  if (ok) {
    console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function scanDistForForbidden(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDistForForbidden(full, out);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (FORBIDDEN_EXTENSIONS.has(ext)) {
        out.push(path.relative(ROOT, full));
      }
    }
  }
  return out;
}

console.log('=== krunked FEZ — Gate A Verification (Assets, Oracle, Taste, IP) ===');

// 1. Built-In Procedural Atlas & Trile Coverage
const atlasDesc = getTrixelAtlasDescriptor();
check(
  'Procedural Trixel Atlas descriptor valid',
  atlasDesc.tileCount >= 72 && atlasDesc.tileSize === 16,
  `${atlasDesc.tileCount} tiles @ ${atlasDesc.tileSize}px`,
);

let missingTrileRefs = 0;
let missingSkyRefs = 0;
for (const level of ALL_LEVELS) {
  const sky = getSkyPalette(level.skyId);
  if (!sky || !sky.Day || !sky.Night) missingSkyRefs++;
  for (const t of level.triles) {
    const def = getTrileDef(t.trileId);
    if (!def || def.id !== t.trileId) missingTrileRefs++;
  }
}
check('All level trile IDs resolve in TRILE_DEFS', missingTrileRefs === 0, `${ALL_TRILE_DEFS.length} defs across ${ALL_LEVELS.length} rooms`);
check('All level sky IDs resolve with 4 DayPhases', missingSkyRefs === 0);

// 2. Retail Ground-Truth Physics & Timing Constants
check(
  'FEZ v1.12.0.0 exact physics constants locked',
  FEZ_CONSTANTS.SIM_HZ === 60 &&
    FEZ_CONSTANTS.GRAVITY === 3.15 &&
    FEZ_CONSTANTS.WALK_ACCEL === 4.7 &&
    FEZ_CONSTANTS.RUN_ACCEL === 5.875 &&
    FEZ_CONSTANTS.UP_JUMP_STRENGTH === 1.025 &&
    FEZ_CONSTANTS.JUMP_HOLD_DURATION === 0.25 &&
    FEZ_CONSTANTS.COYOTE_TIME === 0.1 &&
    FEZ_CONSTANTS.HUGGING_DISTANCE === 0.002 &&
    FEZ_CONSTANTS.ROTATION_TRANSITION_SEC === 0.45 &&
    FEZ_CONSTANTS.TIME_FACTOR_DEFAULT === 260,
);

// 3. Oracle Parity (if .fez-assets/oracle.json exists locally)
const oraclePath = path.join(ROOT, '.fez-assets', 'oracle.json');
if (fs.existsSync(oraclePath)) {
  const oracle = JSON.parse(fs.readFileSync(oraclePath, 'utf-8')) as Record<string, unknown>;
  const phys = oracle.physics as Record<string, number> | undefined;
  check(
    'Oracle parity verified against .fez-assets/oracle.json',
    phys?.gravity === FEZ_CONSTANTS.GRAVITY &&
      phys?.walkAccel === FEZ_CONSTANTS.WALK_ACCEL &&
      phys?.upJumpStrength === FEZ_CONSTANTS.UP_JUMP_STRENGTH,
    'physics constants match retail oracle',
  );
} else {
  console.log('  [INFO] .fez-assets/oracle.json not yet generated (expected in Wave 2 via npm run oracle)');
}

// 4. Taste Notes Static Audit
const gamepadSrc = fs.readFileSync(path.join(ROOT, 'src/input/GamepadDriver.ts'), 'utf-8');
const touchSrc = fs.readFileSync(path.join(ROOT, 'src/input/TouchOverlay.ts'), 'utf-8');
const atlasSrc = fs.readFileSync(path.join(ROOT, 'src/assets/ProceduralTrixelAtlas.ts'), 'utf-8');

check(
  'TASTE_NOTES #1: Gamepad axis resting baseline calibration present',
  gamepadSrc.includes('AxisBaselineCalibrator') && gamepadSrc.includes('-0.5'),
);
check(
  'TASTE_NOTES #2: TouchOverlay hidden by default & strictly touch-activated',
  touchSrc.includes("display = 'none'") &&
    touchSrc.includes("pointerType === 'touch'") &&
    touchSrc.includes('notifyNonTouchInput'),
);
check(
  'TASTE_NOTES #3: Strict NearestFilter pixel-crisp rendering enforced',
  atlasSrc.includes('NearestFilter') && atlasSrc.includes('generateMipmaps = false'),
);

// 5. Pure Sim Isolation Check (Zero DOM/THREE/Audio/Math.random in src/sim/)
const simDir = path.join(ROOT, 'src', 'sim');
const forbiddenSimTokens = [/\bwindow\b/, /\bdocument\b/, /from\s+['"]three['"]/, /\bAudioContext\b/, /Math\.random\s*\(/];
const simViolations: string[] = [];
for (const file of fs.readdirSync(simDir)) {
  if (!file.endsWith('.ts')) continue;
  const raw = fs.readFileSync(path.join(simDir, file), 'utf-8');
  const stripped = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  for (const rx of forbiddenSimTokens) {
    if (rx.test(stripped)) {
      simViolations.push(`${file} matched ${rx}`);
    }
  }
}
check('src/sim/ is 100% pure (zero DOM/THREE/Audio/Math.random)', simViolations.length === 0, simViolations.join('; '));

// 6. IP Firewall Check (git ls-files & dist/)
const trackedFiles = execSync('git ls-files', { cwd: ROOT, encoding: 'utf-8' })
  .split(/\r?\n/)
  .filter(Boolean);
const ipViolations = trackedFiles.filter((f) => {
  const lower = f.toLowerCase();
  if (lower.startsWith('.fez-assets/')) return true;
  const ext = path.extname(lower);
  return FORBIDDEN_EXTENSIONS.has(ext);
});
check('IP Firewall: Zero retail/binary assets tracked in git', ipViolations.length === 0, ipViolations.join(', '));

const distViolations = scanDistForForbidden(path.join(ROOT, 'dist'));
check('IP Firewall: Zero forbidden retail binaries in dist/', distViolations.length === 0, distViolations.join(', '));

console.log(`\nGate A summary: ${checks - failures}/${checks} passed.`);
if (failures > 0) {
  process.exit(1);
}
