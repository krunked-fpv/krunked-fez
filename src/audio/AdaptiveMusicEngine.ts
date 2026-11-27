// ============================================================================
// krunked FEZ — Disasterpeace-Inspired Adaptive Modal Music Engine (Wave 2)
// 11 distinct modal music suites (Lydian, Dorian, Aeolian, Phrygian, Locrian)
// with authentic 5-bar / 7-bar polymetric phrase cycles over 4/4 warm
// saw/triangle chords, smooth Dawn/Day/Dusk/Night stem crossfading,
// underwater / World Map low-pass filter sweeps, and lightweight procedural
// Biome Ambient Beds (zero CPU spikes, cleanly stopped on dispose()).
// ============================================================================

import type { DayPhase, LevelDef, SimState } from '../contracts/index.ts';

export type MusicSuiteId =
  | 'village'
  | 'nature'
  | 'bell'
  | 'industrial'
  | 'sewer'
  | 'lava'
  | 'graveyard'
  | 'zu'
  | 'observatory'
  | 'clock'
  | 'memory';

export const MUSIC_SUITE_IDS: readonly MusicSuiteId[] = [
  'village',
  'nature',
  'bell',
  'industrial',
  'sewer',
  'lava',
  'graveyard',
  'zu',
  'observatory',
  'clock',
  'memory',
] as const;

export type ModalScaleName = 'Lydian' | 'Dorian' | 'Aeolian' | 'Phrygian' | 'Locrian';

export const MODAL_SCALE_NAMES: readonly ModalScaleName[] = [
  'Lydian',
  'Dorian',
  'Aeolian',
  'Phrygian',
  'Locrian',
] as const;

export type AmbientBedMode =
  | 'none'
  | 'waterfall'
  | 'rain'
  | 'industrial'
  | 'sewer'
  | 'lava'
  | 'cosmic';

export const AMBIENT_BED_MODES: readonly AmbientBedMode[] = [
  'none',
  'waterfall',
  'rain',
  'industrial',
  'sewer',
  'lava',
  'cosmic',
] as const;

export interface MusicSuiteDef {
  readonly id: MusicSuiteId;
  readonly title: string;
  readonly mode: ModalScaleName;
  readonly bpm: number;
  readonly rootMidi: number;
  readonly scaleSemitones: readonly number[];
  readonly chords: readonly (readonly number[])[];
  readonly arpPattern: readonly number[];
  readonly melodyPattern: readonly number[];
  readonly bassSteps: readonly number[];
  readonly polymeterBars: 5 | 7;
  readonly accentStepCycle: number;
  readonly bassWave: OscillatorType;
  readonly leadWave: OscillatorType;
  readonly padWave: OscillatorType;
  readonly baseCutoffHz: number;
  readonly shimmerMix: number;
  readonly ambientBed: AmbientBedMode;
}

const SCALE_INTERVALS: Readonly<Record<ModalScaleName, readonly number[]>> = {
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Aeolian: [0, 2, 3, 5, 7, 8, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Locrian: [0, 1, 3, 5, 6, 8, 10],
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const MUSIC_SUITES: Readonly<Record<MusicSuiteId, MusicSuiteDef>> = {
  village: {
    id: 'village',
    title: 'Adventure',
    mode: 'Lydian',
    bpm: 88,
    rootMidi: 60, // C4 Lydian — sunlit nostalgic home island
    scaleSemitones: SCALE_INTERVALS.Lydian,
    chords: [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
      [4, 6, 8, 10],
      [2, 4, 6, 9],
    ],
    // 5-step polymetric arp drifts naturally across 4/4 (16-step) chord bars
    arpPattern: [0, 2, 4, 6, 7],
    melodyPattern: [4, 6, 7, 9, 7, 4, 2],
    bassSteps: [0, 6, 10],
    polymeterBars: 5,
    accentStepCycle: 5,
    bassWave: 'triangle',
    leadWave: 'triangle',
    padWave: 'sawtooth',
    baseCutoffHz: 3650,
    shimmerMix: 0.46,
    ambientBed: 'none',
  },
  nature: {
    id: 'nature',
    title: 'Beacon',
    mode: 'Lydian',
    bpm: 78,
    rootMidi: 62, // D4 Lydian — breezy coastal lagoon & waterfall cliff
    scaleSemitones: SCALE_INTERVALS.Lydian,
    chords: [
      [0, 2, 4, 7],
      [3, 5, 7, 9],
      [4, 6, 8, 11],
      [1, 4, 6, 8],
    ],
    // 7-step polymetric arpeggio over 4/4 warm pads
    arpPattern: [0, 4, 2, 6, 7, 4, 1],
    melodyPattern: [7, 6, 4, 2, 4, 6, 9],
    bassSteps: [0, 6, 12],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'triangle',
    leadWave: 'sine',
    padWave: 'triangle',
    baseCutoffHz: 3900,
    shimmerMix: 0.56,
    ambientBed: 'waterfall',
  },
  bell: {
    id: 'bell',
    title: 'Synapse',
    mode: 'Lydian',
    bpm: 68,
    rootMidi: 55, // G3 Lydian — sacred sky-tower bell resonance
    scaleSemitones: SCALE_INTERVALS.Lydian,
    chords: [
      [0, 4, 6, 9],
      [2, 4, 7, 11],
      [1, 4, 6, 8],
      [0, 3, 4, 7],
    ],
    arpPattern: [0, 4, 7, 6, 4, 2, 9],
    melodyPattern: [0, 4, 7, 11, 9],
    bassSteps: [0, 8, 12],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'sine',
    leadWave: 'sine',
    padWave: 'triangle',
    baseCutoffHz: 3450,
    shimmerMix: 0.7,
    ambientBed: 'none',
  },
  industrial: {
    id: 'industrial',
    title: 'Progress',
    mode: 'Dorian',
    bpm: 102,
    rootMidi: 57, // A3 Dorian — rhythmic windmill gears & stone pivots
    scaleSemitones: SCALE_INTERVALS.Dorian,
    chords: [
      [0, 2, 4, 6],
      [3, 5, 7, 9],
      [4, 6, 8, 10],
      [1, 3, 5, 7],
    ],
    // 5-step mechanical syncopation over driving 4/4 sawtooth chords
    arpPattern: [0, 0, 4, 2, 6],
    melodyPattern: [0, 2, 5, 4, 6, 7, 4],
    bassSteps: [0, 3, 6, 10, 14],
    polymeterBars: 5,
    accentStepCycle: 5,
    bassWave: 'sawtooth',
    leadWave: 'square',
    padWave: 'sawtooth',
    baseCutoffHz: 2850,
    shimmerMix: 0.34,
    ambientBed: 'industrial',
  },
  sewer: {
    id: 'sewer',
    title: 'Flow',
    mode: 'Phrygian',
    bpm: 72,
    rootMidi: 52, // E3 Phrygian — echoing subterranean water cisterns
    scaleSemitones: SCALE_INTERVALS.Phrygian,
    chords: [
      [0, 2, 4, 7],
      [1, 3, 5, 8],
      [3, 5, 7, 10],
      [2, 4, 6, 9],
    ],
    arpPattern: [0, 4, 1, 7, 2, 4, 6],
    melodyPattern: [7, 5, 4, 1, 0],
    bassSteps: [0, 7, 10],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'triangle',
    leadWave: 'sine',
    padWave: 'triangle',
    baseCutoffHz: 2250,
    shimmerMix: 0.66,
    ambientBed: 'sewer',
  },
  lava: {
    id: 'lava',
    title: 'Pressure',
    mode: 'Locrian',
    bpm: 92,
    rootMidi: 50, // D3 Locrian — volcanic tritone tension & tectonic weight
    scaleSemitones: SCALE_INTERVALS.Locrian,
    chords: [
      [0, 3, 5, 7],
      [1, 4, 6, 8],
      [0, 3, 6, 10],
      [4, 6, 8, 10],
    ],
    // 5-bar / 5-step Locrian pulse accentuating b2 and b5 magma tension
    arpPattern: [0, 1, 4, 5, 3],
    melodyPattern: [0, 4, 3, 1, 5, 4, 0],
    bassSteps: [0, 4, 7, 11, 14],
    polymeterBars: 5,
    accentStepCycle: 5,
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    padWave: 'sawtooth',
    baseCutoffHz: 2350,
    shimmerMix: 0.42,
    ambientBed: 'lava',
  },
  graveyard: {
    id: 'graveyard',
    title: 'Nocturne',
    mode: 'Aeolian',
    bpm: 62,
    rootMidi: 48, // C3 Aeolian — rain-swept gothic twilight sanctuary
    scaleSemitones: SCALE_INTERVALS.Aeolian,
    chords: [
      [0, 2, 4, 6],
      [5, 7, 9, 11],
      [3, 5, 7, 9],
      [4, 6, 8, 10],
    ],
    arpPattern: [0, 2, 6, 4, 5, 2, 0],
    melodyPattern: [4, 5, 4, 2, 0],
    bassSteps: [0, 8],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'triangle',
    leadWave: 'triangle',
    padWave: 'triangle',
    baseCutoffHz: 2100,
    shimmerMix: 0.74,
    ambientBed: 'rain',
  },
  zu: {
    id: 'zu',
    title: 'Majesty',
    mode: 'Aeolian',
    bpm: 66,
    rootMidi: 54, // F#3 Aeolian — solemn ancient alien metropolis
    scaleSemitones: SCALE_INTERVALS.Aeolian,
    chords: [
      [0, 4, 6, 8],
      [5, 7, 9, 11],
      [2, 4, 6, 9],
      [3, 5, 7, 10],
    ],
    arpPattern: [0, 4, 6, 7, 5],
    melodyPattern: [7, 6, 4, 2, 4, 5, 7],
    bassSteps: [0, 6, 12],
    polymeterBars: 5,
    accentStepCycle: 5,
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    padWave: 'sawtooth',
    baseCutoffHz: 2900,
    shimmerMix: 0.66,
    ambientBed: 'cosmic',
  },
  observatory: {
    id: 'observatory',
    title: 'Constellations',
    mode: 'Lydian',
    bpm: 70,
    rootMidi: 58, // Bb3 Lydian — crystalline starfield telescope chamber
    scaleSemitones: SCALE_INTERVALS.Lydian,
    chords: [
      [0, 2, 4, 6],
      [4, 6, 8, 11],
      [2, 5, 7, 9],
      [1, 4, 6, 9],
    ],
    arpPattern: [0, 6, 4, 7, 2, 8, 4],
    melodyPattern: [6, 7, 9, 11, 7],
    bassSteps: [0, 8, 14],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'sine',
    leadWave: 'sine',
    padWave: 'triangle',
    baseCutoffHz: 3850,
    shimmerMix: 0.78,
    ambientBed: 'cosmic',
  },
  clock: {
    id: 'clock',
    title: 'Sync',
    mode: 'Dorian',
    bpm: 96,
    rootMidi: 53, // F3 Dorian — precision polymetric escapement
    scaleSemitones: SCALE_INTERVALS.Dorian,
    chords: [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
      [2, 4, 6, 8],
      [4, 6, 8, 10],
    ],
    // 5-step ticking arpeggio phased against 7-bar metric accents & 4/4 bass
    arpPattern: [0, 4, 2, 6, 5],
    melodyPattern: [0, 2, 4, 7, 6, 4, 2],
    bassSteps: [0, 4, 8, 12],
    polymeterBars: 7,
    accentStepCycle: 5,
    bassWave: 'triangle',
    leadWave: 'square',
    padWave: 'sawtooth',
    baseCutoffHz: 3150,
    shimmerMix: 0.48,
    ambientBed: 'industrial',
  },
  memory: {
    id: 'memory',
    title: 'Continuum',
    mode: 'Lydian',
    bpm: 60,
    rootMidi: 51, // Eb3 Lydian — transcendent void core & hexahedron cosmos
    scaleSemitones: SCALE_INTERVALS.Lydian,
    chords: [
      [0, 2, 4, 7],
      [1, 4, 6, 9],
      [2, 4, 6, 11],
      [0, 4, 6, 8],
    ],
    arpPattern: [0, 4, 7, 6, 9, 7, 4],
    melodyPattern: [7, 9, 11, 7, 6],
    bassSteps: [0, 10],
    polymeterBars: 7,
    accentStepCycle: 7,
    bassWave: 'triangle',
    leadWave: 'sine',
    padWave: 'sawtooth',
    baseCutoffHz: 3250,
    shimmerMix: 0.82,
    ambientBed: 'cosmic',
  },
};

const TRACK_ALIASES: ReadonlyArray<readonly [string, MusicSuiteId]> = [
  // Disasterpeace soundtrack titles
  ['adventure', 'village'],
  ['beacon', 'nature'],
  ['synapse', 'bell'],
  ['progress', 'industrial'],
  ['flow', 'sewer'],
  ['pressure', 'lava'],
  ['nocturne', 'graveyard'],
  ['majesty', 'zu'],
  ['constellations', 'observatory'],
  ['sync', 'clock'],
  ['continuum', 'memory'],
  // Specific 24-room IDs, sub-areas & trileSets (ordered to avoid substring collisions, e.g. lighthouse before house)
  ['lighthouse', 'nature'],
  ['waterfall', 'nature'],
  ['water_tower', 'nature'],
  ['coastal', 'nature'],
  ['forest', 'nature'],
  ['gomez', 'village'],
  ['boileroom', 'village'],
  ['boiler', 'village'],
  ['school', 'village'],
  ['house', 'village'],
  ['home', 'village'],
  ['pivot', 'industrial'],
  ['spinning', 'industrial'],
  ['windmill', 'industrial'],
  ['mine', 'industrial'],
  ['geyser', 'sewer'],
  ['magma', 'lava'],
  ['volcano', 'lava'],
  ['mausoleum', 'graveyard'],
  ['crypt', 'graveyard'],
  ['owl', 'graveyard'],
  ['grave', 'graveyard'],
  ['telescope', 'observatory'],
  ['orrery', 'observatory'],
  ['star', 'observatory'],
  ['pyramid', 'zu'],
  ['ruins', 'zu'],
  ['xu', 'zu'],
  ['cmy', 'memory'],
  ['void', 'memory'],
  ['stargate', 'memory'],
  ['heart', 'memory'],
  ['core', 'memory'],
  ['tree', 'nature'],
];

export function resolveMusicSuiteId(
  level: Pick<LevelDef, 'musicTrack' | 'biome' | 'trileSet' | 'id'>,
): MusicSuiteId {
  const candidates = [
    (level.musicTrack ?? '').toLowerCase().trim(),
    (level.id ?? '').toLowerCase().trim(),
    (level.trileSet ?? '').toLowerCase().trim(),
    (level.biome ?? '').toLowerCase().trim(),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    // 1. Exact or direct substring match against canonical 11 suite IDs
    for (const suiteId of MUSIC_SUITE_IDS) {
      if (raw === suiteId || raw.includes(suiteId)) {
        return suiteId;
      }
    }
    // 2. Room, biome, trileSet, or suite title alias match
    for (const [token, suiteId] of TRACK_ALIASES) {
      if (raw === token || raw.includes(token)) {
        return suiteId;
      }
    }
  }
  return 'village';
}

export function resolveAmbientBedMode(
  level: Pick<LevelDef, 'id' | 'musicTrack' | 'biome' | 'trileSet'> & {
    hasRain?: boolean;
    liquidType?: LevelDef['liquidType'];
  },
): AmbientBedMode {
  if (level.hasRain) {
    return 'rain';
  }
  const idLower = (level.id ?? '').toLowerCase();
  const trackLower = (level.musicTrack ?? '').toLowerCase();
  if (idLower.includes('waterfall') || trackLower.includes('waterfall')) {
    return 'waterfall';
  }
  if (level.liquidType === 'Lava') {
    return 'lava';
  }
  const suiteId = resolveMusicSuiteId(level);
  const suiteBed = MUSIC_SUITES[suiteId].ambientBed;
  // Graveyard rain bed only plays in rooms where level.hasRain is enabled
  if (suiteBed === 'rain') {
    return 'none';
  }
  return suiteBed;
}

interface PhaseWeights {
  dayBright: number;
  duskRhodes: number;
  nightShimmer: number;
  cutoffMult: number;
}

function getPhaseWeights(phase: DayPhase): PhaseWeights {
  switch (phase) {
    case 'Day':
      return { dayBright: 1.0, duskRhodes: 0.22, nightShimmer: 0.12, cutoffMult: 1.15 };
    case 'Dawn':
      return { dayBright: 0.62, duskRhodes: 0.68, nightShimmer: 0.42, cutoffMult: 0.88 };
    case 'Dusk':
      return { dayBright: 0.24, duskRhodes: 1.0, nightShimmer: 0.54, cutoffMult: 0.68 };
    case 'Night':
      return { dayBright: 0.06, duskRhodes: 0.32, nightShimmer: 1.0, cutoffMult: 0.5 };
  }
}

function degreeToMidi(suite: MusicSuiteDef, degree: number, octaveShift = 0): number {
  const len = suite.scaleSemitones.length;
  const wrapped = ((degree % len) + len) % len;
  const oct = Math.floor(degree / len) + octaveShift;
  return suite.rootMidi + oct * 12 + suite.scaleSemitones[wrapped];
}

interface AmbientBedNodes {
  readonly masterGain: GainNode;
  readonly noiseSource: AudioBufferSourceNode;
  readonly slowLfo: OscillatorNode;
  readonly pulseLfo: OscillatorNode;
  readonly industrialOscA: OscillatorNode;
  readonly industrialOscB: OscillatorNode;
  readonly lavaSubOsc: OscillatorNode;
  readonly cosmicOscA: OscillatorNode;
  readonly cosmicOscB: OscillatorNode;
  readonly cosmicFilter: BiquadFilterNode;
  readonly bedGains: Readonly<Record<Exclude<AmbientBedMode, 'none'>, GainNode>>;
  readonly stoppableSources: ReadonlyArray<{ stop: () => void; disconnect: () => void }>;
  readonly disconnectables: readonly AudioNode[];
}

export class AdaptiveMusicEngine {
  private readonly ctx: AudioContext;
  private readonly masterBus: GainNode;
  private readonly duckGain: GainNode;
  private readonly musicFilter: BiquadFilterNode;
  private readonly dryBus: GainNode;
  private readonly shimmerSend: GainNode;
  private readonly chorusLfo: OscillatorNode;

  // Dedicated smooth Dawn/Day/Dusk/Night stem buses
  private readonly padStemBus: GainNode;
  private readonly dayLeadStemBus: GainNode;
  private readonly duskRhodesStemBus: GainNode;
  private readonly nightShimmerStemBus: GainNode;

  // Lightweight procedural Biome Ambient Beds
  private readonly ambient: AmbientBedNodes;
  private currentAmbientBed: AmbientBedMode = 'none';
  private ambientDetailTimer = 0;
  private ambientDetailStep = 0;

  private currentSuiteId: MusicSuiteId = 'village';
  private stepAccumSec = 0;
  private stepIndex = 0;
  private chordIndex = 0;
  private activeVoices = 0;
  private readonly maxVoices = 22;

  // Smoothed time-of-day crossfade weights
  private smoothDayBright = 1.0;
  private smoothDuskRhodes = 0.22;
  private smoothNightShimmer = 0.12;
  private smoothCutoffMult = 1.12;

  private externalDucked = false;
  private disposed = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = 1.0;

    this.masterBus = ctx.createGain();
    this.masterBus.gain.value = 0.82;

    // Underwater & World Map smooth low-pass filter sweep lives here
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 3600;
    this.musicFilter.Q.value = 0.85;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.78;

    this.shimmerSend = ctx.createGain();
    this.shimmerSend.gain.value = 0.52;

    // Dedicated crossfade stem buses feeding dryBus
    this.padStemBus = ctx.createGain();
    this.padStemBus.gain.value = 1.0;
    this.dayLeadStemBus = ctx.createGain();
    this.dayLeadStemBus.gain.value = 1.0;
    this.duskRhodesStemBus = ctx.createGain();
    this.duskRhodesStemBus.gain.value = 0.25;
    this.nightShimmerStemBus = ctx.createGain();
    this.nightShimmerStemBus.gain.value = 0.15;

    this.padStemBus.connect(this.dryBus);
    this.dayLeadStemBus.connect(this.dryBus);
    this.duskRhodesStemBus.connect(this.dryBus);
    this.nightShimmerStemBus.connect(this.dryBus);

    // Warm stereo chorus + feedback shimmer delay for lush Disasterpeace atmosphere
    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.value = 0.31;
    delayR.delayTime.value = 0.43;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.44;
    fbR.gain.value = 0.42;

    const dampL = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampL.frequency.value = 2600;
    const dampR = ctx.createBiquadFilter();
    dampR.type = 'lowpass';
    dampR.frequency.value = 2400;

    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = 0.32;
    const lfoL = ctx.createGain();
    const lfoR = ctx.createGain();
    lfoL.gain.value = 0.0028;
    lfoR.gain.value = -0.0028;
    this.chorusLfo.connect(lfoL);
    this.chorusLfo.connect(lfoR);
    lfoL.connect(delayL.delayTime);
    lfoR.connect(delayR.delayTime);
    this.chorusLfo.start();

    const merger = ctx.createChannelMerger(2);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.55;

    this.shimmerSend.connect(delayL);
    this.shimmerSend.connect(delayR);
    delayL.connect(dampL);
    dampL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(dampR);
    dampR.connect(fbR);
    fbR.connect(delayL);

    dampL.connect(merger, 0, 0);
    dampR.connect(merger, 0, 1);
    merger.connect(wetGain);

    this.dryBus.connect(this.musicFilter);
    wetGain.connect(this.musicFilter);
    this.musicFilter.connect(this.masterBus);
    this.masterBus.connect(this.duckGain);
    this.duckGain.connect(destination);

    // Lightweight persistent procedural Biome Ambient Beds
    this.ambient = this.createAmbientBeds();
  }

  private createSeamlessPinkNoiseBuffer(): AudioBuffer {
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(2048, Math.floor(sampleRate * 2.0));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Deterministic seeded Voss-like filtered pink/white noise
    let seed = 0x2f6e2b1d;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      b3 = 0.85 * b3 + white * 0.08;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + white * 0.22) * 0.55));
    }

    // Smooth crossfade at loop seam so looping never clicks
    const seamSamples = Math.min(256, Math.floor(length * 0.05));
    for (let i = 0; i < seamSamples; i += 1) {
      const t = i / seamSamples;
      const tailIdx = length - seamSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }

    return buffer;
  }

  private createAmbientBeds(): AmbientBedNodes {
    const ctx = this.ctx;
    const disconnectables: AudioNode[] = [];

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;
    masterGain.connect(this.musicFilter);
    disconnectables.push(masterGain);

    // Shared seamless looping pink/white noise source
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.createSeamlessPinkNoiseBuffer();
    noiseSource.loop = true;

    // Two lightweight shared LFOs for gentle organic movement
    const slowLfo = ctx.createOscillator();
    slowLfo.type = 'sine';
    slowLfo.frequency.value = 0.16;

    const pulseLfo = ctx.createOscillator();
    pulseLfo.type = 'sine';
    pulseLfo.frequency.value = 1.7; // ~102 BPM gentle turbine / gear pulse

    // 1. Waterfall / Nature mist breeze
    const wfFilter = ctx.createBiquadFilter();
    wfFilter.type = 'bandpass';
    wfFilter.frequency.value = 920;
    wfFilter.Q.value = 0.65;
    const wfLfoDepth = ctx.createGain();
    wfLfoDepth.gain.value = 240;
    slowLfo.connect(wfLfoDepth);
    wfLfoDepth.connect(wfFilter.frequency);
    const wfGain = ctx.createGain();
    wfGain.gain.value = 0.0001;
    noiseSource.connect(wfFilter);
    wfFilter.connect(wfGain);
    wfGain.connect(masterGain);
    disconnectables.push(wfFilter, wfLfoDepth, wfGain);

    // 2. Graveyard pattering rain bed (active when level.hasRain)
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2350;
    rainFilter.Q.value = 0.62;
    const rainLfoDepth = ctx.createGain();
    rainLfoDepth.gain.value = 310;
    slowLfo.connect(rainLfoDepth);
    rainLfoDepth.connect(rainFilter.frequency);
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    noiseSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    disconnectables.push(rainFilter, rainLfoDepth, rainGain);

    // 3. Industrial warm low rhythmic turbine / gear hum
    const industrialOscA = ctx.createOscillator();
    industrialOscA.type = 'triangle';
    industrialOscA.frequency.value = 55; // A1
    const industrialOscB = ctx.createOscillator();
    industrialOscB.type = 'sine';
    industrialOscB.frequency.value = 110.25; // Warm slightly detuned octave
    const indFilter = ctx.createBiquadFilter();
    indFilter.type = 'lowpass';
    indFilter.frequency.value = 230;
    indFilter.Q.value = 1.4;
    const indPulseGain = ctx.createGain();
    indPulseGain.gain.value = 0.72;
    const indPulseDepth = ctx.createGain();
    indPulseDepth.gain.value = 0.24;
    pulseLfo.connect(indPulseDepth);
    indPulseDepth.connect(indPulseGain.gain);
    const indGain = ctx.createGain();
    indGain.gain.value = 0.0001;
    industrialOscA.connect(indFilter);
    industrialOscB.connect(indFilter);
    indFilter.connect(indPulseGain);
    indPulseGain.connect(indGain);
    indGain.connect(masterGain);
    disconnectables.push(indFilter, indPulseGain, indPulseDepth, indGain);

    // 4. Sewer resonant cavern air bed (paired with periodic echoing water-drips)
    const sewerFilter = ctx.createBiquadFilter();
    sewerFilter.type = 'bandpass';
    sewerFilter.frequency.value = 340;
    sewerFilter.Q.value = 2.4;
    const sewerGain = ctx.createGain();
    sewerGain.gain.value = 0.0001;
    noiseSource.connect(sewerFilter);
    sewerFilter.connect(sewerGain);
    sewerGain.connect(masterGain);
    disconnectables.push(sewerFilter, sewerGain);

    // 5. Lava deep glowing magma rumble
    const lavaFilter = ctx.createBiquadFilter();
    lavaFilter.type = 'lowpass';
    lavaFilter.frequency.value = 135;
    lavaFilter.Q.value = 1.9;
    const lavaLfoDepth = ctx.createGain();
    lavaLfoDepth.gain.value = 42;
    slowLfo.connect(lavaLfoDepth);
    lavaLfoDepth.connect(lavaFilter.frequency);
    const lavaSubOsc = ctx.createOscillator();
    lavaSubOsc.type = 'sine';
    lavaSubOsc.frequency.value = 46.25; // Deep molten F#1/D rumble
    const lavaSubGain = ctx.createGain();
    lavaSubGain.gain.value = 0.32;
    const lavaGain = ctx.createGain();
    lavaGain.gain.value = 0.0001;
    noiseSource.connect(lavaFilter);
    lavaFilter.connect(lavaGain);
    lavaSubOsc.connect(lavaSubGain);
    lavaSubGain.connect(lavaGain);
    lavaGain.connect(masterGain);
    disconnectables.push(lavaFilter, lavaLfoDepth, lavaSubGain, lavaGain);

    // 6. Memory / Observatory ethereal cosmic harmonic drone
    const cosmicOscA = ctx.createOscillator();
    cosmicOscA.type = 'sine';
    cosmicOscA.frequency.value = midiToHz(51 - 12); // Eb2
    const cosmicOscB = ctx.createOscillator();
    cosmicOscB.type = 'triangle';
    cosmicOscB.frequency.value = midiToHz(51 - 5); // Bb2 perfect fifth
    const cosmicFilter = ctx.createBiquadFilter();
    cosmicFilter.type = 'lowpass';
    cosmicFilter.frequency.value = 540;
    cosmicFilter.Q.value = 1.6;
    const cosmicLfoDepth = ctx.createGain();
    cosmicLfoDepth.gain.value = 160;
    slowLfo.connect(cosmicLfoDepth);
    cosmicLfoDepth.connect(cosmicFilter.frequency);
    const cosmicGain = ctx.createGain();
    cosmicGain.gain.value = 0.0001;
    const cosmicShimmer = ctx.createGain();
    cosmicShimmer.gain.value = 0.5;
    cosmicOscA.connect(cosmicFilter);
    cosmicOscB.connect(cosmicFilter);
    cosmicFilter.connect(cosmicGain);
    cosmicGain.connect(masterGain);
    cosmicGain.connect(cosmicShimmer);
    cosmicShimmer.connect(this.shimmerSend);
    disconnectables.push(cosmicFilter, cosmicLfoDepth, cosmicGain, cosmicShimmer);

    const stoppableSources = [
      noiseSource,
      slowLfo,
      pulseLfo,
      industrialOscA,
      industrialOscB,
      lavaSubOsc,
      cosmicOscA,
      cosmicOscB,
    ];

    for (const src of stoppableSources) {
      src.start();
    }

    return {
      masterGain,
      noiseSource,
      slowLfo,
      pulseLfo,
      industrialOscA,
      industrialOscB,
      lavaSubOsc,
      cosmicOscA,
      cosmicOscB,
      cosmicFilter,
      bedGains: {
        waterfall: wfGain,
        rain: rainGain,
        industrial: indGain,
        sewer: sewerGain,
        lava: lavaGain,
        cosmic: cosmicGain,
      },
      stoppableSources,
      disconnectables,
    };
  }

  public getCurrentSuiteId(): MusicSuiteId {
    return this.currentSuiteId;
  }

  public getCurrentAmbientBed(): AmbientBedMode {
    return this.currentAmbientBed;
  }

  public setExternalDucking(ducked: boolean): void {
    if (this.disposed || this.externalDucked === ducked) {
      return;
    }
    this.externalDucked = ducked;
    const now = this.ctx.currentTime;
    this.duckGain.gain.setTargetAtTime(ducked ? 0.0001 : 1.0, now, 0.25);
  }

  public update(state: SimState, level: LevelDef, dtSec: number): void {
    if (this.disposed || this.ctx.state !== 'running') {
      return;
    }
    const clampedDt = Math.max(0, Math.min(0.1, dtSec));
    const nextSuite = resolveMusicSuiteId(level);
    const now = this.ctx.currentTime;

    if (nextSuite !== this.currentSuiteId) {
      this.currentSuiteId = nextSuite;
      this.stepAccumSec = 0;
      this.stepIndex = 0;
      this.chordIndex = 0;
      this.retuneAmbientDrones(MUSIC_SUITES[nextSuite], now);
    }

    const suite = MUSIC_SUITES[this.currentSuiteId];
    const targetPhase = getPhaseWeights(state.timeOfDay.phase);
    const blend = Math.min(1, clampedDt * 1.4);
    this.smoothDayBright += (targetPhase.dayBright - this.smoothDayBright) * blend;
    this.smoothDuskRhodes += (targetPhase.duskRhodes - this.smoothDuskRhodes) * blend;
    this.smoothNightShimmer += (targetPhase.nightShimmer - this.smoothNightShimmer) * blend;
    this.smoothCutoffMult += (targetPhase.cutoffMult - this.smoothCutoffMult) * blend;

    // Smoothly crossfade Dawn / Day / Dusk / Night stem buses
    this.dayLeadStemBus.gain.setTargetAtTime(
      Math.max(0.001, this.smoothDayBright),
      now,
      0.35,
    );
    this.duskRhodesStemBus.gain.setTargetAtTime(
      Math.max(0.001, this.smoothDuskRhodes),
      now,
      0.35,
    );
    this.nightShimmerStemBus.gain.setTargetAtTime(
      Math.max(0.001, this.smoothNightShimmer),
      now,
      0.4,
    );
    this.padStemBus.gain.setTargetAtTime(
      0.78 + this.smoothDuskRhodes * 0.16 + this.smoothNightShimmer * 0.12,
      now,
      0.35,
    );

    // Underwater & World Map smooth low-pass filter sweep
    const underwater = state.player.submergedRatio > 0.12;
    const onMap = state.screen === 'map';
    const paused = state.screen === 'paused';

    let targetCutoff = suite.baseCutoffHz * this.smoothCutoffMult;
    if (underwater) {
      targetCutoff = 410;
    } else if (onMap) {
      targetCutoff = 700;
    } else if (paused) {
      targetCutoff = 920;
    }

    this.musicFilter.frequency.setTargetAtTime(
      Math.max(260, Math.min(8000, targetCutoff)),
      now,
      0.18,
    );
    this.shimmerSend.gain.setTargetAtTime(
      Math.min(0.92, suite.shimmerMix + this.smoothNightShimmer * 0.28),
      now,
      0.3,
    );

    // Update Biome Ambient Beds smoothly
    const nextBed = resolveAmbientBedMode(level);
    this.updateAmbientBeds(nextBed, level, paused, clampedDt, now);

    if (this.externalDucked || paused) {
      return;
    }

    // Advance eighth-note generative step clock
    const eighthSec = 60 / suite.bpm / 2;
    this.stepAccumSec += clampedDt;
    while (this.stepAccumSec >= eighthSec) {
      this.stepAccumSec -= eighthSec;
      this.triggerStep(suite, eighthSec);
    }
  }

  private retuneAmbientDrones(suite: MusicSuiteDef, now: number): void {
    const cosmicRootHz = midiToHz(suite.rootMidi - 12);
    const cosmicFifthHz = midiToHz(suite.rootMidi - 5);
    this.ambient.cosmicOscA.frequency.setTargetAtTime(Math.max(36, cosmicRootHz), now, 0.4);
    this.ambient.cosmicOscB.frequency.setTargetAtTime(Math.max(54, cosmicFifthHz), now, 0.4);

    // Align turbine pulse subtly to suite tempo for industrial/clock rooms
    const pulseHz = Math.max(1.1, Math.min(2.4, suite.bpm / 60));
    this.ambient.pulseLfo.frequency.setTargetAtTime(pulseHz, now, 0.4);
  }

  private updateAmbientBeds(
    nextBed: AmbientBedMode,
    level: LevelDef,
    paused: boolean,
    dtSec: number,
    now: number,
  ): void {
    if (nextBed !== this.currentAmbientBed) {
      this.currentAmbientBed = nextBed;
      this.ambientDetailTimer = 0.4;
      this.retuneAmbientDrones(MUSIC_SUITES[this.currentSuiteId], now);
    }

    const isWaterfallRoom = (level.id ?? '').toLowerCase().includes('waterfall');
    const targetLevels: Readonly<Record<Exclude<AmbientBedMode, 'none'>, number>> = {
      waterfall: isWaterfallRoom ? 0.085 : 0.055,
      rain: 0.072,
      industrial: 0.068,
      sewer: 0.048,
      lava: 0.115,
      cosmic: 0.058,
    };

    const keys: Array<Exclude<AmbientBedMode, 'none'>> = [
      'waterfall',
      'rain',
      'industrial',
      'sewer',
      'lava',
      'cosmic',
    ];
    for (let i = 0; i < keys.length; i += 1) {
      const mode = keys[i];
      const gain = mode === nextBed ? targetLevels[mode] : 0.0001;
      this.ambient.bedGains[mode].gain.setTargetAtTime(gain, now, 0.55);
    }

    this.ambient.masterGain.gain.setTargetAtTime(
      paused || this.externalDucked ? 0.16 : 0.85,
      now,
      0.35,
    );

    // Sparse, lightweight procedural micro-details for Sewer drips & Rain patter
    if (paused || this.externalDucked || (nextBed !== 'sewer' && nextBed !== 'rain')) {
      return;
    }

    this.ambientDetailTimer -= dtSec;
    if (this.ambientDetailTimer <= 0) {
      this.ambientDetailStep += 1;
      if (nextBed === 'sewer') {
        this.triggerSewerWaterDrip(this.ambientDetailStep);
        // Deterministic organic interval between 1.35s and 2.55s
        this.ambientDetailTimer = 1.35 + ((this.ambientDetailStep * 37) % 12) * 0.1;
      } else if (nextBed === 'rain') {
        this.triggerRainPatterDrop(this.ambientDetailStep);
        // Gentle patter droplets every 0.32s .. 0.62s
        this.ambientDetailTimer = 0.32 + ((this.ambientDetailStep * 29) % 7) * 0.045;
      }
    }
  }

  private triggerSewerWaterDrip(seedStep: number): void {
    if (this.disposed || this.activeVoices >= this.maxVoices - 4) {
      return;
    }
    const baseFreqs = [880, 1046.5, 1174.66, 987.77, 1318.51];
    const startHz = baseFreqs[seedStep % baseFreqs.length];
    const pan = (((seedStep * 53) % 11) / 5 - 1) * 0.65;
    this.playMusicVoice({
      freq: startHz,
      endFreq: startHz * 1.42,
      wave: 'sine',
      detune: 2,
      gain: 0.032,
      attack: 0.005,
      release: 0.11,
      cutoff: 2600,
      pan,
      shimmer: 0.86,
      bus: this.dryBus,
    });
  }

  private triggerRainPatterDrop(seedStep: number): void {
    if (this.disposed || this.activeVoices >= this.maxVoices - 4) {
      return;
    }
    const freq = 2200 + ((seedStep * 173) % 1400);
    const pan = (((seedStep * 41) % 9) / 4 - 1) * 0.72;
    this.playMusicVoice({
      freq,
      endFreq: freq * 0.72,
      wave: 'sine',
      detune: 1.5,
      gain: 0.016,
      attack: 0.004,
      release: 0.045,
      cutoff: 3800,
      pan,
      shimmer: 0.42,
      bus: this.dryBus,
    });
  }

  private triggerStep(suite: MusicSuiteDef, stepDur: number): void {
    const stepInBar = this.stepIndex % 16; // 16 eighth-notes = 2 bars of 4/4
    if (stepInBar === 0) {
      this.chordIndex = Math.floor(this.stepIndex / 16) % suite.chords.length;
    }

    const chord = suite.chords[this.chordIndex];

    // Polymetric phrase accent: 5-bar (40-step) or 7-bar (56-step) cycle phasing over 4/4!
    const polyBarSteps = suite.polymeterBars * 8;
    const isPolymeterDownbeat = this.stepIndex % polyBarSteps === 0;
    const isPolymeterAccent = this.stepIndex % suite.accentStepCycle === 0;

    // 1. Downbeat warm saw/triangle pad bloom (every 16 eighth notes = 2 bars of 4/4)
    if (stepInBar === 0) {
      this.playChordBloom(suite, chord, stepDur * 14.5);
    }

    // 2. Dusk mellow filtered Rhodes/triangle chords (beats 2.5 & 3 + polymetric warmth)
    if (this.smoothDuskRhodes > 0.25 && (stepInBar === 8 || (stepInBar === 14 && isPolymeterAccent))) {
      this.playRhodesStab(suite, chord, stepDur * 6.5, 0.068);
    }

    // 3. Soft pulsing warm bass foundation on suite-specific rhythmic grid
    if (suite.bassSteps.includes(stepInBar)) {
      const bassDeg = stepInBar >= 10 ? chord[Math.min(2, chord.length - 1)] : chord[0];
      const bassMidi = degreeToMidi(suite, bassDeg, -1);
      const bassGain =
        (isPolymeterDownbeat ? 0.092 : 0.076) * (0.5 + 0.5 * (1 - this.smoothNightShimmer * 0.45));
      this.playMusicVoice({
        freq: midiToHz(bassMidi),
        wave: suite.bassWave,
        detune: 4.5,
        gain: bassGain,
        attack: 0.035,
        release: stepDur * 3.8,
        cutoff: 760 + this.smoothDayBright * 440,
        pan: 0,
        shimmer: 0.2,
        bus: this.padStemBus,
      });
    }

    // 4. Day lush warm leads & polymetric arpeggios (crossfaded via dayLeadStemBus)
    if (this.smoothDayBright > 0.1) {
      const arpDeg = suite.arpPattern[this.stepIndex % suite.arpPattern.length];
      const shouldPlayArp =
        suite.id === 'clock' || suite.id === 'industrial' || suite.id === 'lava'
          ? true
          : isPolymeterAccent || this.stepIndex % 2 === 0 || this.smoothDayBright > 0.72;

      if (shouldPlayArp) {
        const octShift = isPolymeterDownbeat ? 2 : 1;
        const arpMidi = degreeToMidi(suite, arpDeg + chord[0], octShift);
        const pan = (((this.stepIndex % suite.accentStepCycle) / Math.max(1, suite.accentStepCycle - 1)) * 2 - 1) * 0.45;
        this.playMusicVoice({
          freq: midiToHz(arpMidi),
          wave: suite.leadWave,
          detune: isPolymeterAccent ? 7.5 : 5.5,
          gain: isPolymeterAccent ? 0.066 : 0.05,
          attack: 0.01,
          release: stepDur * (isPolymeterAccent ? 2.4 : 1.85),
          cutoff: 2450 + this.smoothDayBright * 1850 + (isPolymeterAccent ? 450 : 0),
          pan,
          shimmer: isPolymeterAccent ? 0.56 : 0.42,
          bus: this.dayLeadStemBus,
        });
      }

      // Expressive polymetric high lead melody phrase during bright Day / Dawn
      const melodyIndex = Math.floor(this.stepIndex / suite.accentStepCycle) % suite.melodyPattern.length;
      if (this.smoothDayBright > 0.5 && isPolymeterAccent && (stepInBar % 3 !== 1 || isPolymeterDownbeat)) {
        const melDeg = suite.melodyPattern[melodyIndex];
        const melMidi = degreeToMidi(suite, melDeg, 2);
        this.playMusicVoice({
          freq: midiToHz(melMidi),
          wave: 'triangle',
          detune: 7,
          gain: 0.054,
          attack: 0.024,
          release: stepDur * 3.6,
          cutoff: 3800,
          pan: melodyIndex % 2 === 0 ? 0.34 : -0.34,
          shimmer: 0.64,
          bus: this.dayLeadStemBus,
        });
      }
    }

    // 5. Night crystalline sparse shimmer chimes (crossfaded via nightShimmerStemBus)
    if (this.smoothNightShimmer > 0.2 && (stepInBar === 4 || stepInBar === 11 || isPolymeterDownbeat)) {
      const chimeIdx = (this.chordIndex + (stepInBar === 4 ? 2 : stepInBar === 11 ? 3 : 1)) % chord.length;
      const starDeg = chord[chimeIdx];
      const starMidi = degreeToMidi(suite, starDeg, isPolymeterDownbeat ? 3 : 2);
      this.playMusicVoice({
        freq: midiToHz(starMidi),
        wave: 'sine',
        detune: 3,
        gain: isPolymeterDownbeat ? 0.052 : 0.044,
        attack: 0.065,
        release: stepDur * 8.0,
        cutoff: 4600,
        pan: stepInBar === 4 ? 0.5 : -0.5,
        shimmer: 0.9,
        bus: this.nightShimmerStemBus,
      });
    }

    this.stepIndex += 1;
  }

  private playChordBloom(suite: MusicSuiteDef, chord: readonly number[], durSec: number): void {
    const padGain = 0.036 + this.smoothNightShimmer * 0.018 + this.smoothDuskRhodes * 0.016;
    const attack = 0.32 + this.smoothNightShimmer * 0.42;
    const wave: OscillatorType = this.smoothDuskRhodes > 0.62 ? 'triangle' : suite.padWave;
    for (let i = 0; i < chord.length; i += 1) {
      const midi = degreeToMidi(suite, chord[i], i === chord.length - 1 ? 1 : 0);
      const pan = -0.45 + (i / Math.max(1, chord.length - 1)) * 0.9;
      this.playMusicVoice({
        freq: midiToHz(midi),
        wave,
        detune: 8.5,
        gain: padGain,
        attack,
        release: durSec,
        cutoff: 1550 + this.smoothDayBright * 1050,
        pan,
        shimmer: 0.65 + this.smoothNightShimmer * 0.24,
        bus: this.padStemBus,
      });
    }
  }

  private playRhodesStab(
    suite: MusicSuiteDef,
    chord: readonly number[],
    durSec: number,
    gain: number,
  ): void {
    for (let i = 0; i < Math.min(3, chord.length); i += 1) {
      const midi = degreeToMidi(suite, chord[i], 1);
      this.playMusicVoice({
        freq: midiToHz(midi),
        wave: 'sine',
        detune: 3.5,
        gain,
        attack: 0.014,
        release: durSec,
        cutoff: 2050,
        pan: (i - 1) * 0.32,
        shimmer: 0.58,
        bus: this.duskRhodesStemBus,
      });
    }
  }

  private playMusicVoice(opts: {
    freq: number;
    endFreq?: number;
    wave: OscillatorType;
    detune: number;
    gain: number;
    attack: number;
    release: number;
    cutoff: number;
    pan: number;
    shimmer: number;
    bus?: GainNode;
  }): void {
    if (this.disposed || this.activeVoices >= this.maxVoices) {
      return;
    }
    this.activeVoices += 1;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const attack = Math.max(0.005, opts.attack);
    const release = Math.max(0.04, opts.release);
    const end = now + attack + release;
    const stopAt = end + 0.04;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = opts.wave;
    oscB.type = opts.wave === 'square' || opts.wave === 'sawtooth' ? 'triangle' : opts.wave;

    const safeFreq = Math.max(24, opts.freq);
    oscA.frequency.setValueAtTime(safeFreq, now);
    oscB.frequency.setValueAtTime(safeFreq, now);
    if (opts.endFreq !== undefined && opts.endFreq > 24) {
      oscA.frequency.exponentialRampToValueAtTime(opts.endFreq, end);
      oscB.frequency.exponentialRampToValueAtTime(opts.endFreq, end);
    }
    oscA.detune.setValueAtTime(-opts.detune, now);
    oscB.detune.setValueAtTime(opts.detune, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(180, opts.cutoff), now);
    filter.Q.value = 0.72;

    const env = ctx.createGain();
    const peak = Math.max(0.001, Math.min(0.22, opts.gain));
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.gain.linearRampToValueAtTime(0, stopAt);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);

    let out: AudioNode = env;
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      env.connect(panner);
      out = panner;
    }

    const targetBus = opts.bus ?? this.dryBus;
    out.connect(targetBus);

    let sendNode: GainNode | null = null;
    if (opts.shimmer > 0.05) {
      sendNode = ctx.createGain();
      sendNode.gain.value = Math.min(1, opts.shimmer);
      out.connect(sendNode);
      sendNode.connect(this.shimmerSend);
    }

    oscA.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      oscA.disconnect();
      oscB.disconnect();
      filter.disconnect();
      env.disconnect();
      if (out !== env) {
        out.disconnect();
      }
      sendNode?.disconnect();
    };

    oscA.start(now);
    oscB.start(now);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    try {
      this.chorusLfo.stop();
    } catch {
      // Ignore already stopped
    }
    this.chorusLfo.disconnect();

    // Cleanly stop and disconnect all persistent Biome Ambient Bed sources & nodes
    for (const src of this.ambient.stoppableSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
      src.disconnect();
    }
    for (const node of this.ambient.disconnectables) {
      node.disconnect();
    }

    this.padStemBus.disconnect();
    this.dayLeadStemBus.disconnect();
    this.duskRhodesStemBus.disconnect();
    this.nightShimmerStemBus.disconnect();
    this.dryBus.disconnect();
    this.shimmerSend.disconnect();
    this.musicFilter.disconnect();
    this.masterBus.disconnect();
    this.duckGain.disconnect();
  }
}
