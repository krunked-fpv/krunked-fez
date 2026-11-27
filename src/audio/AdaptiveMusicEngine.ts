// ============================================================================
// krunked FEZ — Disasterpeace-Inspired Adaptive Modal Music Engine
// 11 thematic modal suites with time-of-day crossfade (Day arps/leads,
// Dusk warm Rhodes chords, Night sparse crystalline shimmer pads) and
// smooth underwater / World Map low-pass filter sweep.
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

export interface MusicSuiteDef {
  readonly id: MusicSuiteId;
  readonly title: string;
  readonly bpm: number;
  readonly rootMidi: number;
  readonly scaleSemitones: readonly number[];
  readonly chords: readonly (readonly number[])[];
  readonly arpPattern: readonly number[];
  readonly bassWave: OscillatorType;
  readonly leadWave: OscillatorType;
  readonly baseCutoffHz: number;
  readonly shimmerMix: number;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const MUSIC_SUITES: Readonly<Record<MusicSuiteId, MusicSuiteDef>> = {
  village: {
    id: 'village',
    title: 'Adventure',
    bpm: 88,
    rootMidi: 60, // C4 Lydian
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
      [4, 6, 8, 10],
      [2, 4, 6, 9],
    ],
    arpPattern: [0, 2, 4, 6, 4, 2, 7, 4],
    bassWave: 'triangle',
    leadWave: 'triangle',
    baseCutoffHz: 3600,
    shimmerMix: 0.45,
  },
  nature: {
    id: 'nature',
    title: 'Beacon',
    bpm: 78,
    rootMidi: 62, // D4 Lydian
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 2, 4, 7],
      [3, 5, 7, 9],
      [4, 6, 8, 11],
      [1, 4, 6, 8],
    ],
    arpPattern: [0, 4, 2, 6, 7, 4, 2, 1],
    bassWave: 'triangle',
    leadWave: 'sine',
    baseCutoffHz: 3900,
    shimmerMix: 0.56,
  },
  bell: {
    id: 'bell',
    title: 'Synapse',
    bpm: 68,
    rootMidi: 55, // G3 Lydian/Dorian shimmer
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 4, 6, 9],
      [2, 4, 7, 11],
      [1, 4, 6, 8],
      [0, 3, 4, 7],
    ],
    arpPattern: [0, 4, 7, 6, 4, 2, 4, 7],
    bassWave: 'sine',
    leadWave: 'sine',
    baseCutoffHz: 3400,
    shimmerMix: 0.68,
  },
  industrial: {
    id: 'industrial',
    title: 'Progress',
    bpm: 102,
    rootMidi: 57, // A3 Dorian
    scaleSemitones: [0, 2, 3, 5, 7, 9, 10],
    chords: [
      [0, 2, 4, 6],
      [3, 5, 7, 9],
      [4, 6, 8, 10],
      [1, 3, 5, 7],
    ],
    arpPattern: [0, 0, 4, 2, 6, 4, 5, 2],
    bassWave: 'sawtooth',
    leadWave: 'square',
    baseCutoffHz: 2800,
    shimmerMix: 0.34,
  },
  sewer: {
    id: 'sewer',
    title: 'Flow',
    bpm: 72,
    rootMidi: 52, // E3 Phrygian/Dorian
    scaleSemitones: [0, 1, 3, 5, 7, 8, 10],
    chords: [
      [0, 2, 4, 7],
      [1, 3, 5, 8],
      [3, 5, 7, 10],
      [2, 4, 6, 9],
    ],
    arpPattern: [0, 4, 2, 7, 1, 4, 6, 2],
    bassWave: 'triangle',
    leadWave: 'sine',
    baseCutoffHz: 2200,
    shimmerMix: 0.64,
  },
  lava: {
    id: 'lava',
    title: 'Pressure',
    bpm: 92,
    rootMidi: 50, // D3 Phrygian
    scaleSemitones: [0, 1, 3, 5, 7, 8, 10],
    chords: [
      [0, 4, 5, 7],
      [1, 4, 6, 8],
      [0, 3, 5, 7],
      [4, 6, 8, 10],
    ],
    arpPattern: [0, 1, 4, 5, 4, 1, 7, 5],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    baseCutoffHz: 2400,
    shimmerMix: 0.42,
  },
  graveyard: {
    id: 'graveyard',
    title: 'Nocturne',
    bpm: 62,
    rootMidi: 48, // C3 Aeolian
    scaleSemitones: [0, 2, 3, 5, 7, 8, 10],
    chords: [
      [0, 2, 4, 6],
      [5, 7, 9, 11],
      [3, 5, 7, 9],
      [4, 6, 8, 10],
    ],
    arpPattern: [0, 2, 6, 4, 2, 5, 4, 0],
    bassWave: 'triangle',
    leadWave: 'triangle',
    baseCutoffHz: 2100,
    shimmerMix: 0.72,
  },
  zu: {
    id: 'zu',
    title: 'Majesty',
    bpm: 66,
    rootMidi: 54, // F#3 Lydian
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 4, 6, 8],
      [2, 4, 7, 9],
      [1, 3, 5, 8],
      [4, 6, 8, 11],
    ],
    arpPattern: [0, 4, 6, 7, 4, 6, 8, 4],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    baseCutoffHz: 2900,
    shimmerMix: 0.65,
  },
  observatory: {
    id: 'observatory',
    title: 'Constellations',
    bpm: 70,
    rootMidi: 58, // Bb3 Lydian
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 2, 4, 6],
      [4, 6, 8, 11],
      [2, 5, 7, 9],
      [1, 4, 6, 9],
    ],
    arpPattern: [0, 6, 4, 7, 2, 8, 6, 4],
    bassWave: 'sine',
    leadWave: 'sine',
    baseCutoffHz: 3800,
    shimmerMix: 0.76,
  },
  clock: {
    id: 'clock',
    title: 'Sync',
    bpm: 96,
    rootMidi: 53, // F3 Dorian
    scaleSemitones: [0, 2, 3, 5, 7, 9, 10],
    chords: [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
      [2, 4, 6, 8],
      [4, 6, 8, 10],
    ],
    arpPattern: [0, 4, 2, 6, 1, 5, 3, 7],
    bassWave: 'triangle',
    leadWave: 'square',
    baseCutoffHz: 3100,
    shimmerMix: 0.46,
  },
  memory: {
    id: 'memory',
    title: 'Continuum',
    bpm: 60,
    rootMidi: 51, // Eb3 Lydian
    scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      [0, 2, 4, 7],
      [1, 4, 6, 9],
      [2, 4, 6, 11],
      [0, 4, 6, 8],
    ],
    arpPattern: [0, 4, 7, 6, 4, 7, 8, 6],
    bassWave: 'triangle',
    leadWave: 'sine',
    baseCutoffHz: 3200,
    shimmerMix: 0.8,
  },
};

export function resolveMusicSuiteId(
  level: Pick<LevelDef, 'musicTrack' | 'biome' | 'trileSet' | 'id'>,
): MusicSuiteId {
  const candidates = [
    (level.musicTrack ?? '').toLowerCase(),
    (level.id ?? '').toLowerCase(),
    (level.trileSet ?? '').toLowerCase(),
    (level.biome ?? '').toLowerCase(),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    for (const suiteId of MUSIC_SUITE_IDS) {
      if (raw === suiteId || raw.includes(suiteId)) {
        return suiteId;
      }
    }
    if (raw.includes('grave')) return 'graveyard';
    if (raw.includes('tree') || raw.includes('coastal')) return 'nature';
    if (raw.includes('mine')) return 'industrial';
    if (raw.includes('pyramid') || raw.includes('xu')) return 'zu';
    if (raw.includes('cmy') || raw.includes('void')) return 'memory';
  }
  return 'village';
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
      return { dayBright: 1.0, duskRhodes: 0.25, nightShimmer: 0.15, cutoffMult: 1.15 };
    case 'Dawn':
      return { dayBright: 0.65, duskRhodes: 0.65, nightShimmer: 0.45, cutoffMult: 0.88 };
    case 'Dusk':
      return { dayBright: 0.28, duskRhodes: 1.0, nightShimmer: 0.55, cutoffMult: 0.68 };
    case 'Night':
      return { dayBright: 0.08, duskRhodes: 0.35, nightShimmer: 1.0, cutoffMult: 0.5 };
  }
}

function degreeToMidi(suite: MusicSuiteDef, degree: number, octaveShift = 0): number {
  const len = suite.scaleSemitones.length;
  const wrapped = ((degree % len) + len) % len;
  const oct = Math.floor(degree / len) + octaveShift;
  return suite.rootMidi + oct * 12 + suite.scaleSemitones[wrapped];
}

export class AdaptiveMusicEngine {
  private readonly ctx: AudioContext;
  private readonly masterBus: GainNode;
  private readonly duckGain: GainNode;
  private readonly musicFilter: BiquadFilterNode;
  private readonly dryBus: GainNode;
  private readonly shimmerSend: GainNode;
  private readonly chorusLfo: OscillatorNode;

  private currentSuiteId: MusicSuiteId = 'village';
  private stepAccumSec = 0;
  private stepIndex = 0;
  private chordIndex = 0;
  private activeVoices = 0;
  private readonly maxVoices = 20;

  // Smoothed time-of-day crossfade weights
  private smoothDayBright = 1.0;
  private smoothDuskRhodes = 0.25;
  private smoothNightShimmer = 0.15;
  private smoothCutoffMult = 1.1;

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
  }

  public getCurrentSuiteId(): MusicSuiteId {
    return this.currentSuiteId;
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
    if (nextSuite !== this.currentSuiteId) {
      this.currentSuiteId = nextSuite;
      this.stepAccumSec = 0;
      this.stepIndex = 0;
      this.chordIndex = 0;
    }

    const suite = MUSIC_SUITES[this.currentSuiteId];
    const targetPhase = getPhaseWeights(state.timeOfDay.phase);
    const blend = Math.min(1, clampedDt * 1.4);
    this.smoothDayBright += (targetPhase.dayBright - this.smoothDayBright) * blend;
    this.smoothDuskRhodes += (targetPhase.duskRhodes - this.smoothDuskRhodes) * blend;
    this.smoothNightShimmer += (targetPhase.nightShimmer - this.smoothNightShimmer) * blend;
    this.smoothCutoffMult += (targetPhase.cutoffMult - this.smoothCutoffMult) * blend;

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

    const now = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(Math.max(260, Math.min(8000, targetCutoff)), now, 0.18);
    this.shimmerSend.gain.setTargetAtTime(
      Math.min(0.9, suite.shimmerMix + this.smoothNightShimmer * 0.28),
      now,
      0.3,
    );

    if (this.externalDucked || state.screen === 'paused') {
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

  private triggerStep(suite: MusicSuiteDef, stepDur: number): void {
    const stepInBar = this.stepIndex % 16;
    if (stepInBar === 0) {
      this.chordIndex = Math.floor(this.stepIndex / 16) % suite.chords.length;
    }

    const chord = suite.chords[this.chordIndex];

    // 1. Downbeat warm pad / Rhodes chord bloom (every 16 eighth notes = 2 bars)
    if (stepInBar === 0) {
      this.playChordBloom(suite, chord, stepDur * 14);
    }

    // 2. Dusk Rhodes mid-bar warm chord touch (beat 3)
    if (stepInBar === 8 && this.smoothDuskRhodes > 0.35) {
      this.playRhodesStab(suite, chord, stepDur * 6, this.smoothDuskRhodes * 0.065);
    }

    // 3. Soft pulsing warm bass foundation on beats 1 and 5 (and clock/industrial pulse)
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
      const bassDeg = stepInBar === 10 ? chord[Math.min(2, chord.length - 1)] : chord[0];
      const bassMidi = degreeToMidi(suite, bassDeg, -1);
      const bassGain = 0.08 * (0.45 + 0.55 * (1 - this.smoothNightShimmer * 0.5));
      this.playMusicVoice({
        freq: midiToHz(bassMidi),
        wave: suite.bassWave,
        detune: 4.5,
        gain: bassGain,
        attack: 0.04,
        release: stepDur * 3.8,
        cutoff: 780 + this.smoothDayBright * 420,
        pan: 0,
        shimmer: 0.2,
      });
    }

    // 4. Day bright arpeggios & retro leads (fades gracefully at Dusk/Night)
    if (this.smoothDayBright > 0.14) {
      const arpDeg = suite.arpPattern[this.stepIndex % suite.arpPattern.length];
      const shouldPlayArp =
        suite.id === 'clock' || suite.id === 'industrial'
          ? true
          : this.stepIndex % 2 === 0 || this.smoothDayBright > 0.72;
      if (shouldPlayArp) {
        const arpMidi = degreeToMidi(suite, arpDeg + chord[0], 1);
        const pan = ((this.stepIndex % 4) - 1.5) * 0.22;
        this.playMusicVoice({
          freq: midiToHz(arpMidi),
          wave: suite.leadWave,
          detune: 6,
          gain: 0.058 * this.smoothDayBright,
          attack: 0.01,
          release: stepDur * 1.9,
          cutoff: 2600 + this.smoothDayBright * 1800,
          pan,
          shimmer: 0.45,
        });
      }

      // Expressive occasional high melody phrase during bright Day
      if (this.smoothDayBright > 0.6 && (stepInBar === 2 || stepInBar === 7 || stepInBar === 12)) {
        const melDeg = chord[(this.stepIndex + this.chordIndex) % chord.length];
        const melMidi = degreeToMidi(suite, melDeg, 2);
        this.playMusicVoice({
          freq: midiToHz(melMidi),
          wave: 'triangle',
          detune: 7,
          gain: 0.052 * this.smoothDayBright,
          attack: 0.025,
          release: stepDur * 3.2,
          cutoff: 3800,
          pan: stepInBar === 7 ? -0.35 : 0.35,
          shimmer: 0.62,
        });
      }
    }

    // 5. Night sparse crystalline shimmer overtones
    if (this.smoothNightShimmer > 0.25 && (stepInBar === 4 || stepInBar === 11)) {
      const starDeg = chord[(this.chordIndex + (stepInBar === 4 ? 2 : 3)) % chord.length];
      const starMidi = degreeToMidi(suite, starDeg, 2);
      this.playMusicVoice({
        freq: midiToHz(starMidi),
        wave: 'sine',
        detune: 3,
        gain: 0.048 * this.smoothNightShimmer,
        attack: 0.08,
        release: stepDur * 7.5,
        cutoff: 4400,
        pan: stepInBar === 4 ? 0.48 : -0.48,
        shimmer: 0.88,
      });
    }

    this.stepIndex += 1;
  }

  private playChordBloom(suite: MusicSuiteDef, chord: readonly number[], durSec: number): void {
    const padGain = 0.036 + this.smoothNightShimmer * 0.022 + this.smoothDuskRhodes * 0.018;
    const attack = 0.32 + this.smoothNightShimmer * 0.45;
    for (let i = 0; i < chord.length; i += 1) {
      const midi = degreeToMidi(suite, chord[i], i === chord.length - 1 ? 1 : 0);
      const pan = -0.45 + (i / Math.max(1, chord.length - 1)) * 0.9;
      this.playMusicVoice({
        freq: midiToHz(midi),
        wave: this.smoothDuskRhodes > 0.6 ? 'sine' : 'triangle',
        detune: 8.5,
        gain: padGain,
        attack,
        release: durSec,
        cutoff: 1650 + this.smoothDayBright * 1000,
        pan,
        shimmer: 0.65 + this.smoothNightShimmer * 0.25,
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
        detune: 4,
        gain,
        attack: 0.014,
        release: durSec,
        cutoff: 2100,
        pan: (i - 1) * 0.3,
        shimmer: 0.55,
      });
    }
  }

  private playMusicVoice(opts: {
    freq: number;
    wave: OscillatorType;
    detune: number;
    gain: number;
    attack: number;
    release: number;
    cutoff: number;
    pan: number;
    shimmer: number;
  }): void {
    if (this.disposed || this.activeVoices >= this.maxVoices) {
      return;
    }
    this.activeVoices += 1;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const attack = Math.max(0.008, opts.attack);
    const release = Math.max(0.08, opts.release);
    const end = now + attack + release;
    const stopAt = end + 0.04;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = opts.wave;
    oscB.type = opts.wave === 'square' ? 'triangle' : opts.wave;

    const safeFreq = Math.max(24, opts.freq);
    oscA.frequency.setValueAtTime(safeFreq, now);
    oscB.frequency.setValueAtTime(safeFreq, now);
    oscA.detune.setValueAtTime(-opts.detune, now);
    oscB.detune.setValueAtTime(opts.detune, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(180, opts.cutoff), now);
    filter.Q.value = 0.7;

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

    out.connect(this.dryBus);
    if (opts.shimmer > 0.05) {
      const send = ctx.createGain();
      send.gain.value = Math.min(1, opts.shimmer);
      out.connect(send);
      send.connect(this.shimmerSend);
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
      // Ignore
    }
    this.chorusLfo.disconnect();
    this.dryBus.disconnect();
    this.shimmerSend.disconnect();
    this.musicFilter.disconnect();
    this.masterBus.disconnect();
    this.duckGain.disconnect();
  }
}
