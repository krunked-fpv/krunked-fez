// ============================================================================
// krunked FEZ — Deterministic Mulberry32 PRNG
// Pure TypeScript deterministic PRNG, zero host APIs.
// ============================================================================

export const DEFAULT_RNG_SEED = 0x5fe2a109;

export function normalizeSeed(seed: number): number {
  const s = seed >>> 0;
  return s === 0 ? DEFAULT_RNG_SEED : s;
}

export function mulberry32Step(seed: number): { nextSeed: number; value: number } {
  const nextSeed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(nextSeed ^ (nextSeed >>> 15), 1 | nextSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = (t ^ (t >>> 14)) >>> 0;
  return { nextSeed: nextSeed >>> 0, value };
}

export function nextUint32(state: { rngState: number }): number {
  const step = mulberry32Step(state.rngState);
  state.rngState = step.nextSeed;
  return step.value;
}

export function nextFloat(state: { rngState: number }): number {
  return nextUint32(state) / 4294967296;
}

export function nextRange(state: { rngState: number }, min: number, max: number): number {
  return min + nextFloat(state) * (max - min);
}

export function nextInt(
  state: { rngState: number },
  minInclusive: number,
  maxExclusive: number,
): number {
  if (maxExclusive <= minInclusive) {
    return minInclusive;
  }
  const span = maxExclusive - minInclusive;
  return minInclusive + (nextUint32(state) % span);
}
