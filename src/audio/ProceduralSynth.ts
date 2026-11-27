// ============================================================================
// krunked FEZ — Disasterpeace-Inspired Procedural Web Audio Polysynth & SFX
// Warm stereo-detuned triangle/saw/pulse voices, warm LPF, stereo chorus +
// algorithmic feedback shimmer delay, full Wave 2 puzzle SFX library,
// strict polyphony cap, and per-SFX micro-cooldowns.
// ============================================================================

import type {
  ArtifactId,
  CodeInput,
  LiquidType,
  OrthoViewpoint,
  SimEvent,
  SurfaceType,
} from '../contracts/index.ts';

/**
 * Harmonic Lydian / pentatonic rising chime per collected Cube Shard (bits 1..8).
 * C5, D5, E5, F#5, G5, A5, B5, D6 — classic shimmering FEZ Lydian ascent.
 */
export const SHARD_NOTES: readonly number[] = [
  523.25, // 1: C5
  587.33, // 2: D5
  659.25, // 3: E5
  739.99, // 4: F#5 (Lydian #4 shimmer)
  783.99, // 5: G5
  880.0, // 6: A5
  987.77, // 7: B5
  1174.66, // 8: D6
] as const;

/**
 * Triumphant Cmaj9#11 shimmer arpeggio on Golden Cube assembly.
 */
export const ASSEMBLE_CHORD: readonly number[] = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
  987.77, // B5
  1174.66, // D6
  1479.98, // F#6
  1567.98, // G6
  2093.0, // C7
] as const;

/**
 * Luminous major-9th crystalline arpeggio chord for Heart Cube collection.
 */
export const HEART_CHORD: readonly number[] = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
  987.77, // B5
  1174.66, // D6 (maj9 shimmer)
  1567.98, // G6
  1975.53, // B6
] as const;

/**
 * Grand ascending hexahedron cosmic fanfare chord for 32/64-Cube endings.
 */
export const ENDING_FANFARE_CHORD: readonly number[] = [
  130.81, // C3
  196.0, // G3
  261.63, // C4
  329.63, // E4
  392.0, // G4
  493.88, // B4
  587.33, // D5
  739.99, // F#5 (Lydian hexahedron brilliance)
  1046.5, // C6
] as const;

/**
 * Haunting two-note woody Owl hoot pitches (G5 -> E5).
 */
export const OWL_HOOT_NOTES: readonly [number, number] = [783.99, 659.25] as const;

const ANTICUBE_CHORD: readonly number[] = [
  440.0, // A4
  523.25, // C5
  622.25, // Eb5
  783.99, // G5
  987.77, // B5
  1318.51, // E6
] as const;

const ARTIFACT_CHIME_ROOTS: Readonly<Record<ArtifactId, readonly number[]>> = {
  tome: [369.99, 554.37, 622.25, 830.61, 1108.73], // F#4 ancient quartal/Lydian shimmer
  writing_cube: [392.0, 587.33, 659.25, 880.0, 1174.66], // G4 Zu rune harmonics
  counting_cube: [440.0, 659.25, 739.99, 987.77, 1318.51], // A4 crystalline math partials
  skull: [329.63, 493.88, 587.33, 783.99, 987.77], // E4 solemn tomb chime
};

const CODE_INPUT_FREQS: Readonly<Record<CodeInput, number>> = {
  None: 440.0,
  Up: 783.99,
  Down: 523.25,
  Left: 587.33,
  Right: 659.25,
  SpinLeft: 493.88,
  SpinRight: 739.99,
  Jump: 880.0,
};

const BELL_FACE_BASE_HZ: Readonly<Record<OrthoViewpoint, number>> = {
  Front: 261.63,
  Right: 293.66,
  Back: 329.63,
  Left: 392.0,
};

export const SFX_COOLDOWNS_SEC: Readonly<Record<SimEvent['type'], number>> = {
  rotate_start: 0.07,
  rotate_complete: 0.06,
  jump: 0.045,
  land: 0.055,
  footstep: 0.055,
  grab_ledge: 0.06,
  pull_up: 0.07,
  climb_step: 0.065,
  lift_crate: 0.08,
  throw_crate: 0.08,
  collect_bit: 0.035,
  collect_cube: 0.18,
  collect_anticube: 0.18,
  collect_key: 0.09,
  collect_artifact: 0.2,
  collect_heart: 0.2,
  find_owl: 0.25,
  open_chest: 0.15,
  code_input: 0.035,
  puzzle_solved: 0.2,
  bell_hit: 0.09,
  valve_turn: 0.14,
  pivot_turn: 0.16,
  bomb_explode: 0.14,
  bouncer_launch: 0.09,
  door_enter: 0.12,
  door_locked: 0.12,
  splash: 0.08,
  suffer: 0.15,
  freefall_start: 0.2,
  respawn: 0.18,
  fez_awaken: 0.4,
  dot_speak: 0.05,
  jetpack_unlock: 0.3,
  ending_trigger: 0.5,
  screen_change: 0.04,
  lightning_strike: 0.25,
};

export const MAX_ACTIVE_VOICES = 24;

export interface PolysynthVoiceOptions {
  freq: number;
  endFreq?: number;
  wave?: OscillatorType;
  secondWave?: OscillatorType;
  detuneCents?: number;
  gain?: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  hold?: number;
  filterHz?: number;
  filterEndHz?: number;
  filterQ?: number;
  pan?: number;
  endPan?: number;
  shimmerSend?: number;
  delaySec?: number;
}

export class ProceduralSynth {
  private readonly ctx: AudioContext;
  private readonly outputNode: GainNode;
  private readonly limiter: DynamicsCompressorNode;
  private readonly dryBus: GainNode;
  private readonly shimmerSend: GainNode;
  private readonly chorusLfo: OscillatorNode;
  private readonly noiseBuffer: AudioBuffer;

  private activeVoices = 0;
  private readonly lastTriggerTime = new Map<string, number>();
  private disposed = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    // Gentle master limiter preventing clipping or pops on dense SFX stacks
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -10;
    this.limiter.knee.value = 16;
    this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.14;

    this.outputNode = ctx.createGain();
    this.outputNode.gain.value = 1.0;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 0.92;

    // Warm stereo chorus + algorithmic feedback shimmer delay bus
    this.shimmerSend = ctx.createGain();
    this.shimmerSend.gain.value = 0.42;

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.19;
    delayR.delayTime.value = 0.27;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.36;
    fbR.gain.value = 0.34;

    const dampL = ctx.createBiquadFilter();
    dampL.type = 'lowpass';
    dampL.frequency.value = 3400;

    const dampR = ctx.createBiquadFilter();
    dampR.type = 'lowpass';
    dampR.frequency.value = 3200;

    const sparkle = ctx.createBiquadFilter();
    sparkle.type = 'highshelf';
    sparkle.frequency.value = 2400;
    sparkle.gain.value = 3.5;

    // Subtle stereo chorus modulation on the delay lines
    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = 0.48;
    const chorusDepthL = ctx.createGain();
    const chorusDepthR = ctx.createGain();
    chorusDepthL.gain.value = 0.0022;
    chorusDepthR.gain.value = -0.0022;
    this.chorusLfo.connect(chorusDepthL);
    this.chorusLfo.connect(chorusDepthR);
    chorusDepthL.connect(delayL.delayTime);
    chorusDepthR.connect(delayR.delayTime);
    this.chorusLfo.start();

    const wetMerger = ctx.createChannelMerger(2);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.45;

    this.shimmerSend.connect(delayL);
    this.shimmerSend.connect(delayR);

    // Cross-fed stereo feedback loop for dreamy spacious tails
    delayL.connect(dampL);
    dampL.connect(fbL);
    fbL.connect(delayR);

    delayR.connect(dampR);
    dampR.connect(fbR);
    fbR.connect(delayL);

    dampL.connect(wetMerger, 0, 0);
    dampR.connect(wetMerger, 0, 1);
    wetMerger.connect(sparkle);
    sparkle.connect(wetGain);

    this.dryBus.connect(this.limiter);
    wetGain.connect(this.limiter);
    this.limiter.connect(this.outputNode);
    this.outputNode.connect(destination);

    this.noiseBuffer = this.createNoiseBuffer();
  }

  public getActiveVoiceCount(): number {
    return this.activeVoices;
  }

  private createNoiseBuffer(): AudioBuffer {
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(1024, Math.floor(sampleRate * 1.4));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic seeded noise (pink-tinted white noise)
    let seed = 0x5f3759df;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.35) * 0.7));
    }
    return buffer;
  }

  private canTrigger(key: SimEvent['type']): boolean {
    if (this.disposed) return false;
    const cooldown = SFX_COOLDOWNS_SEC[key] ?? 0.03;
    const now = this.ctx.currentTime;
    const prev = this.lastTriggerTime.get(key) ?? -10;
    if (now >= prev && now - prev < cooldown) {
      return false;
    }
    this.lastTriggerTime.set(key, now);
    return true;
  }

  private reserveVoice(): boolean {
    if (this.disposed || this.activeVoices >= MAX_ACTIVE_VOICES) {
      return false;
    }
    this.activeVoices += 1;
    return true;
  }

  private releaseVoice(): void {
    this.activeVoices = Math.max(0, this.activeVoices - 1);
  }

  /**
   * Gentle polyphony headroom attenuation so dense cascades stay lush & clean.
   */
  private headroomScale(): number {
    if (this.activeVoices <= 10) {
      return 1.0;
    }
    return Math.max(0.55, 1.0 - (this.activeVoices - 10) * 0.032);
  }

  private createPanner(pan: number): StereoPannerNode | null {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      return p;
    }
    return null;
  }

  /**
   * Plays a warm stereo-detuned Disasterpeace polysynth voice with warm LPF
   * and click-free ADSR envelope.
   */
  public playVoice(opts: PolysynthVoiceOptions): void {
    if (!this.reserveVoice()) {
      return;
    }
    const ctx = this.ctx;
    const start = ctx.currentTime + Math.max(0, opts.delaySec ?? 0);
    const attack = Math.max(0.004, opts.attack ?? 0.012);
    const decay = Math.max(0.01, opts.decay ?? 0.1);
    const hold = Math.max(0, opts.hold ?? 0.04);
    const release = Math.max(0.02, opts.release ?? 0.16);
    const rawGain = Math.max(0.001, Math.min(0.42, opts.gain ?? 0.16));
    const peakGain = Math.max(0.001, rawGain * this.headroomScale());
    const sustainLevel = Math.max(0.0005, peakGain * (opts.sustain ?? 0.55));
    const totalDur = attack + decay + hold + release;
    const stopAt = start + totalDur + 0.03;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = opts.wave ?? 'triangle';
    oscB.type =
      opts.secondWave ?? (opts.wave === 'sawtooth' ? 'triangle' : opts.wave ?? 'triangle');

    const detune = opts.detuneCents ?? 6.5;
    oscA.detune.setValueAtTime(-detune, start);
    oscB.detune.setValueAtTime(detune, start);

    const f0 = Math.max(20, opts.freq);
    oscA.frequency.setValueAtTime(f0, start);
    oscB.frequency.setValueAtTime(f0, start);
    if (opts.endFreq !== undefined && opts.endFreq > 20) {
      const glideEnd = start + Math.max(0.02, attack + decay + hold);
      oscA.frequency.exponentialRampToValueAtTime(opts.endFreq, glideEnd);
      oscB.frequency.exponentialRampToValueAtTime(opts.endFreq, glideEnd);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = opts.filterQ ?? 1.1;
    const fHz = Math.max(120, opts.filterHz ?? 2600);
    filter.frequency.setValueAtTime(fHz, start);
    if (opts.filterEndHz !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(120, opts.filterEndHz),
        start + totalDur,
      );
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + attack);
    env.gain.exponentialRampToValueAtTime(sustainLevel, start + attack + decay);
    env.gain.setValueAtTime(sustainLevel, start + attack + decay + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, start + totalDur);
    env.gain.linearRampToValueAtTime(0, stopAt);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);

    const panner = this.createPanner(opts.pan ?? 0);
    if (panner && opts.endPan !== undefined) {
      panner.pan.linearRampToValueAtTime(
        Math.max(-1, Math.min(1, opts.endPan)),
        start + Math.max(0.04, totalDur * 0.85),
      );
    }

    const finalOut: AudioNode = panner ? (env.connect(panner), panner) : env;
    finalOut.connect(this.dryBus);

    let sendNode: GainNode | null = null;
    const shimmerAmt = opts.shimmerSend ?? 0.25;
    if (shimmerAmt > 0.01) {
      sendNode = ctx.createGain();
      sendNode.gain.value = Math.min(1, shimmerAmt);
      finalOut.connect(sendNode);
      sendNode.connect(this.shimmerSend);
    }

    oscA.onended = () => {
      this.releaseVoice();
      oscA.disconnect();
      oscB.disconnect();
      filter.disconnect();
      env.disconnect();
      panner?.disconnect();
      sendNode?.disconnect();
    };

    oscA.start(start);
    oscB.start(start);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
  }

  private playNoiseBurst(opts: {
    duration: number;
    gain: number;
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    attackSec?: number;
    panStart?: number;
    panEnd?: number;
    shimmerSend?: number;
    delaySec?: number;
  }): void {
    if (!this.reserveVoice()) {
      return;
    }
    const ctx = this.ctx;
    const start = ctx.currentTime + Math.max(0, opts.delaySec ?? 0);
    const dur = Math.max(0.025, opts.duration);
    const stopAt = start + dur + 0.02;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.value = opts.q ?? 1.2;
    filter.frequency.setValueAtTime(Math.max(80, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, opts.freqEnd), start + dur);
    }

    const env = ctx.createGain();
    const peak = Math.max(0.001, Math.min(0.38, opts.gain) * this.headroomScale());
    const attack = Math.max(0.003, Math.min(dur * 0.35, opts.attackSec ?? Math.min(0.015, dur * 0.2)));
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    env.gain.linearRampToValueAtTime(0, stopAt);

    src.connect(filter);
    filter.connect(env);

    const panner = this.createPanner(opts.panStart ?? 0);
    if (panner && opts.panEnd !== undefined) {
      panner.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, opts.panEnd)), start + dur);
    }

    const out: AudioNode = panner ? (env.connect(panner), panner) : env;
    out.connect(this.dryBus);

    let sendNode: GainNode | null = null;
    if ((opts.shimmerSend ?? 0) > 0.01) {
      sendNode = ctx.createGain();
      sendNode.gain.value = Math.min(1, opts.shimmerSend ?? 0);
      out.connect(sendNode);
      sendNode.connect(this.shimmerSend);
    }

    src.onended = () => {
      this.releaseVoice();
      src.disconnect();
      filter.disconnect();
      env.disconnect();
      panner?.disconnect();
      sendNode?.disconnect();
    };

    src.start(start);
    src.stop(stopAt);
  }

  private playBellFM(face: OrthoViewpoint, hitsOnFace: number): void {
    const baseHz = BELL_FACE_BASE_HZ[face] ?? 261.63;
    const harmonicRatios = [1.0, 2.0, 2.756, 4.07, 5.404];
    const gains = [0.2, 0.11, 0.08, 0.055, 0.035];
    const decays = [1.55, 1.15, 0.85, 0.55, 0.35];
    const pitchLift = 1 + Math.min(6, hitsOnFace) * 0.008;

    // FM metallic strike transient
    if (this.reserveVoice()) {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const env = ctx.createGain();

      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(baseHz * pitchLift, now);
      mod.frequency.setValueAtTime(baseHz * pitchLift * 2.756, now);

      modGain.gain.setValueAtTime(baseHz * 2.4, now);
      modGain.gain.exponentialRampToValueAtTime(8, now + 0.55);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.22 * this.headroomScale(), now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      env.gain.linearRampToValueAtTime(0, now + 1.84);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(env);
      env.connect(this.dryBus);

      const send = ctx.createGain();
      send.gain.value = 0.72;
      env.connect(send);
      send.connect(this.shimmerSend);

      carrier.onended = () => {
        this.releaseVoice();
        carrier.disconnect();
        mod.disconnect();
        modGain.disconnect();
        env.disconnect();
        send.disconnect();
      };

      carrier.start(now);
      mod.start(now);
      carrier.stop(now + 1.85);
      mod.stop(now + 1.85);
    }

    // Lush inharmonic bell partials
    for (let i = 0; i < harmonicRatios.length; i += 1) {
      this.playVoice({
        freq: baseHz * pitchLift * harmonicRatios[i],
        wave: 'sine',
        secondWave: 'triangle',
        detuneCents: 3 + i * 2,
        gain: gains[i],
        attack: 0.005,
        decay: decays[i] * 0.4,
        sustain: 0.2,
        hold: 0.02,
        release: decays[i] * 0.65,
        filterHz: 4800,
        pan: (i % 2 === 0 ? -1 : 1) * 0.22,
        shimmerSend: 0.65,
      });
    }
  }

  private playFootstep(surface: SurfaceType, running: boolean): void {
    const scale = running ? 1.18 : 0.92;
    switch (surface) {
      case 'grass':
        this.playNoiseBurst({
          duration: 0.055,
          gain: 0.075 * scale,
          filterType: 'bandpass',
          freqStart: running ? 1500 : 1200,
          freqEnd: 700,
          q: 1.4,
        });
        break;
      case 'wood':
        this.playVoice({
          freq: running ? 185 : 155,
          endFreq: 92,
          wave: 'triangle',
          detuneCents: 4,
          gain: 0.1 * scale,
          attack: 0.004,
          decay: 0.035,
          sustain: 0.05,
          hold: 0,
          release: 0.03,
          filterHz: 680,
          shimmerSend: 0.06,
        });
        break;
      case 'metal':
        this.playVoice({
          freq: running ? 640 : 540,
          endFreq: 480,
          wave: 'square',
          secondWave: 'triangle',
          detuneCents: 11,
          gain: 0.065 * scale,
          attack: 0.003,
          decay: 0.045,
          sustain: 0.1,
          hold: 0,
          release: 0.055,
          filterHz: 2200,
          shimmerSend: 0.18,
        });
        break;
      case 'glass':
        this.playVoice({
          freq: 1480,
          wave: 'sine',
          secondWave: 'triangle',
          detuneCents: 4,
          gain: 0.055 * scale,
          attack: 0.003,
          decay: 0.04,
          sustain: 0.1,
          hold: 0,
          release: 0.05,
          filterHz: 3600,
          shimmerSend: 0.35,
        });
        break;
      case 'snow':
        this.playNoiseBurst({
          duration: 0.075,
          gain: 0.08 * scale,
          filterType: 'highpass',
          freqStart: 2200,
          freqEnd: 1400,
          q: 0.8,
        });
        break;
      case 'void':
        this.playVoice({
          freq: 440,
          endFreq: 523.25,
          wave: 'sine',
          gain: 0.05 * scale,
          attack: 0.008,
          decay: 0.06,
          sustain: 0.15,
          hold: 0,
          release: 0.08,
          filterHz: 1800,
          shimmerSend: 0.55,
        });
        break;
      case 'stone':
      case 'ruin':
      default:
        this.playNoiseBurst({
          duration: 0.042,
          gain: 0.08 * scale,
          filterType: 'bandpass',
          freqStart: running ? 1100 : 880,
          freqEnd: 460,
          q: 2.0,
        });
        this.playVoice({
          freq: 135,
          endFreq: 75,
          wave: 'triangle',
          gain: 0.06 * scale,
          attack: 0.003,
          decay: 0.025,
          sustain: 0.05,
          hold: 0,
          release: 0.02,
          filterHz: 420,
          shimmerSend: 0.04,
        });
        break;
    }
  }

  private playAssembleChord(triumphant: boolean): void {
    const notes = triumphant ? ASSEMBLE_CHORD : ANTICUBE_CHORD;
    const stepSec = triumphant ? 0.068 : 0.082;
    for (let i = 0; i < notes.length; i += 1) {
      const pan = -0.45 + (i / Math.max(1, notes.length - 1)) * 0.9;
      this.playVoice({
        freq: notes[i],
        wave: triumphant ? 'triangle' : 'sawtooth',
        secondWave: 'sine',
        detuneCents: 7,
        gain: 0.11,
        attack: 0.012,
        decay: 0.22,
        sustain: 0.42,
        hold: 0.12,
        release: 0.65,
        filterHz: triumphant ? 4400 : 2800,
        filterEndHz: 1400,
        pan,
        shimmerSend: 0.72,
        delaySec: i * stepSec,
      });
    }
    // Warm foundational bass swell
    this.playVoice({
      freq: triumphant ? 130.81 : 110.0, // C3 or A2
      wave: 'triangle',
      secondWave: 'sawtooth',
      detuneCents: 5,
      gain: 0.135,
      attack: 0.06,
      decay: 0.4,
      sustain: 0.5,
      hold: 0.35,
      release: 0.9,
      filterHz: 900,
      shimmerSend: 0.35,
    });
  }

  private playSplash(liquid: LiquidType, entering: boolean): void {
    const isLava = liquid === 'Lava';
    this.playNoiseBurst({
      duration: isLava ? 0.34 : 0.22,
      gain: isLava ? 0.16 : 0.13,
      filterType: 'bandpass',
      freqStart: entering ? 1600 : 900,
      freqEnd: isLava ? 320 : entering ? 480 : 1850,
      q: 1.5,
      shimmerSend: 0.28,
    });
    if (!isLava) {
      const base = entering ? 380 : 480;
      this.playVoice({
        freq: base,
        endFreq: entering ? base * 0.62 : base * 1.48,
        wave: 'sine',
        gain: 0.09,
        attack: 0.008,
        decay: 0.08,
        sustain: 0.1,
        hold: 0,
        release: 0.09,
        filterHz: 1800,
        shimmerSend: 0.3,
      });
    }
  }

  private playValveTurn(newWaterOffset: number): void {
    // 1. Metallic creak (two staggered resonant friction tones)
    const creakBase = newWaterOffset < 0 ? 350 : 390;
    this.playVoice({
      freq: creakBase,
      endFreq: creakBase * 1.38,
      wave: 'sawtooth',
      secondWave: 'square',
      detuneCents: 16,
      gain: 0.085,
      attack: 0.015,
      decay: 0.11,
      sustain: 0.22,
      hold: 0.05,
      release: 0.12,
      filterHz: 1650,
      filterEndHz: 920,
      filterQ: 4.5,
      pan: -0.22,
      shimmerSend: 0.28,
    });
    this.playVoice({
      freq: creakBase * 1.72,
      endFreq: creakBase * 1.45,
      wave: 'square',
      secondWave: 'triangle',
      detuneCents: 13,
      gain: 0.068,
      attack: 0.012,
      decay: 0.1,
      sustain: 0.15,
      hold: 0.03,
      release: 0.14,
      filterHz: 2100,
      filterEndHz: 1100,
      filterQ: 4.0,
      pan: 0.18,
      shimmerSend: 0.34,
      delaySec: 0.095,
    });

    // 2. Hydraulic water rush sweep
    const draining = newWaterOffset < 0;
    this.playNoiseBurst({
      duration: 0.56,
      gain: 0.15,
      filterType: 'bandpass',
      freqStart: draining ? 1450 : 420,
      freqEnd: draining ? 380 : 1520,
      q: 1.7,
      attackSec: 0.06,
      panStart: -0.35,
      panEnd: 0.35,
      shimmerSend: 0.52,
      delaySec: 0.08,
    });
    // Low hydraulic pressure thrum
    this.playVoice({
      freq: draining ? 112 : 84,
      endFreq: draining ? 68 : 122,
      wave: 'triangle',
      secondWave: 'sine',
      detuneCents: 5,
      gain: 0.12,
      attack: 0.04,
      decay: 0.2,
      sustain: 0.35,
      hold: 0.12,
      release: 0.26,
      filterHz: 420,
      shimmerSend: 0.26,
      delaySec: 0.06,
    });
  }

  private playPivotTurn(angleSteps: number): void {
    // 1. Deep resonant stone monolith rotation grind
    const stepShift = 1 + ((angleSteps % 4 + 4) % 4) * 0.04;
    this.playVoice({
      freq: 66 * stepShift,
      endFreq: 54 * stepShift,
      wave: 'sawtooth',
      secondWave: 'triangle',
      detuneCents: 14,
      gain: 0.16,
      attack: 0.035,
      decay: 0.2,
      sustain: 0.42,
      hold: 0.16,
      release: 0.28,
      filterHz: 340,
      filterEndHz: 210,
      filterQ: 2.2,
      shimmerSend: 0.24,
    });

    // 2. Stone-on-stone abrasive rotation scrape
    this.playNoiseBurst({
      duration: 0.42,
      gain: 0.135,
      filterType: 'bandpass',
      freqStart: 540,
      freqEnd: 240,
      q: 2.5,
      attackSec: 0.03,
      panStart: -0.25,
      panEnd: 0.25,
      shimmerSend: 0.28,
    });

    // 3. Heavy stone detent lock-in thud
    this.playVoice({
      freq: 142,
      endFreq: 58,
      wave: 'triangle',
      secondWave: 'sine',
      detuneCents: 4,
      gain: 0.14,
      attack: 0.005,
      decay: 0.09,
      sustain: 0.12,
      hold: 0.01,
      release: 0.12,
      filterHz: 480,
      shimmerSend: 0.22,
      delaySec: 0.28,
    });
  }

  private playBombExplode(): void {
    // 1. Punchy retro low-end sub boom
    this.playVoice({
      freq: 142,
      endFreq: 28,
      wave: 'triangle',
      secondWave: 'sine',
      detuneCents: 4,
      gain: 0.25,
      attack: 0.004,
      decay: 0.24,
      sustain: 0.12,
      hold: 0.02,
      release: 0.26,
      filterHz: 380,
      filterEndHz: 120,
      shimmerSend: 0.14,
    });

    // 2. Retro square/saw blast punch body
    this.playVoice({
      freq: 98,
      endFreq: 38,
      wave: 'sawtooth',
      secondWave: 'square',
      detuneCents: 18,
      gain: 0.14,
      attack: 0.004,
      decay: 0.16,
      sustain: 0.1,
      hold: 0.01,
      release: 0.18,
      filterHz: 1150,
      filterEndHz: 180,
      filterQ: 1.5,
      shimmerSend: 0.18,
    });

    // 3. Main explosion roar + staggered filtered crackle decay
    this.playNoiseBurst({
      duration: 0.54,
      gain: 0.21,
      filterType: 'lowpass',
      freqStart: 1900,
      freqEnd: 140,
      q: 1.0,
      attackSec: 0.004,
      shimmerSend: 0.25,
    });
    this.playNoiseBurst({
      duration: 0.24,
      gain: 0.11,
      filterType: 'bandpass',
      freqStart: 2900,
      freqEnd: 920,
      q: 2.3,
      panStart: -0.4,
      panEnd: 0.35,
      shimmerSend: 0.2,
      delaySec: 0.075,
    });
    this.playNoiseBurst({
      duration: 0.2,
      gain: 0.085,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 780,
      q: 2.6,
      panStart: 0.38,
      panEnd: -0.28,
      shimmerSend: 0.24,
      delaySec: 0.17,
    });
  }

  private playLightningStrike(intensity: number): void {
    const scale = Math.max(0.45, Math.min(1.2, intensity || 0.85));

    // 1. Sharp high-voltage electric crack
    this.playNoiseBurst({
      duration: 0.09,
      gain: 0.21 * scale,
      filterType: 'highpass',
      freqStart: 3800,
      freqEnd: 1100,
      q: 0.9,
      attackSec: 0.003,
      panStart: -0.3,
      panEnd: 0.3,
      shimmerSend: 0.3,
    });
    this.playVoice({
      freq: 1850,
      endFreq: 210,
      wave: 'sawtooth',
      secondWave: 'square',
      detuneCents: 22,
      gain: 0.11 * scale,
      attack: 0.003,
      decay: 0.038,
      sustain: 0.05,
      hold: 0,
      release: 0.045,
      filterHz: 4800,
      filterEndHz: 520,
      shimmerSend: 0.28,
    });

    // 2. Secondary branch crackle
    this.playNoiseBurst({
      duration: 0.16,
      gain: 0.14 * scale,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 640,
      q: 1.5,
      panStart: 0.35,
      panEnd: -0.25,
      shimmerSend: 0.38,
      delaySec: 0.055,
    });

    // 3. Rolling low-pass thunder tail
    this.playNoiseBurst({
      duration: 1.15,
      gain: Math.min(0.24, 0.19 * scale),
      filterType: 'lowpass',
      freqStart: 640,
      freqEnd: 92,
      q: 1.2,
      attackSec: 0.05,
      panStart: -0.45,
      panEnd: 0.45,
      shimmerSend: 0.52,
      delaySec: 0.06,
    });
    this.playVoice({
      freq: 74,
      endFreq: 32,
      wave: 'triangle',
      secondWave: 'sawtooth',
      detuneCents: 10,
      gain: 0.14 * scale,
      attack: 0.06,
      decay: 0.42,
      sustain: 0.25,
      hold: 0.18,
      release: 0.5,
      filterHz: 190,
      filterEndHz: 120,
      shimmerSend: 0.32,
      delaySec: 0.07,
    });
  }

  private playOwlHoot(): void {
    const [g5, e5] = OWL_HOOT_NOTES; // G5 (783.99 Hz) -> E5 (659.25 Hz)

    // Soft breathy woody onset puff
    this.playNoiseBurst({
      duration: 0.055,
      gain: 0.042,
      filterType: 'bandpass',
      freqStart: 1550,
      freqEnd: 1100,
      q: 3.2,
      shimmerSend: 0.45,
    });

    // Note 1: G5 haunting woody hoot
    this.playVoice({
      freq: g5,
      endFreq: g5 * 0.985,
      wave: 'sine',
      secondWave: 'triangle',
      detuneCents: 4,
      gain: 0.13,
      attack: 0.028,
      decay: 0.11,
      sustain: 0.42,
      hold: 0.07,
      release: 0.28,
      filterHz: 1450,
      filterQ: 1.8,
      pan: -0.18,
      shimmerSend: 0.78,
    });

    // Note 2: E5 sustained haunting descending hoot with shimmering stereo echo
    this.playVoice({
      freq: e5,
      endFreq: e5 * 0.982,
      wave: 'sine',
      secondWave: 'triangle',
      detuneCents: 5,
      gain: 0.125,
      attack: 0.032,
      decay: 0.16,
      sustain: 0.38,
      hold: 0.11,
      release: 0.48,
      filterHz: 1320,
      filterQ: 1.9,
      pan: 0.2,
      shimmerSend: 0.86,
      delaySec: 0.24,
    });
  }

  private playCollectHeart(): void {
    // Luminous major-9th crystalline arpeggio chord
    for (let i = 0; i < HEART_CHORD.length; i += 1) {
      const freq = HEART_CHORD[i];
      const pan = -0.55 + (i / Math.max(1, HEART_CHORD.length - 1)) * 1.1;
      this.playVoice({
        freq,
        wave: 'sine',
        secondWave: 'triangle',
        detuneCents: 5.5,
        gain: 0.105,
        attack: 0.012,
        decay: 0.24,
        sustain: 0.42,
        hold: 0.14,
        release: 0.78,
        filterHz: 5200,
        filterEndHz: 2400,
        pan,
        shimmerSend: 0.88,
        delaySec: i * 0.068,
      });
    }
    // Warm crystalline C4/G4 heart resonance foundation
    this.playVoice({
      freq: 261.63,
      wave: 'triangle',
      secondWave: 'sine',
      detuneCents: 6,
      gain: 0.11,
      attack: 0.05,
      decay: 0.35,
      sustain: 0.45,
      hold: 0.28,
      release: 0.88,
      filterHz: 1400,
      shimmerSend: 0.72,
    });
  }

  private playCollectArtifact(artifactId: ArtifactId): void {
    // Mysterious ancient synth chime tailored subtly per relic
    const notes = ARTIFACT_CHIME_ROOTS[artifactId] ?? ARTIFACT_CHIME_ROOTS.tome;
    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      const pan = (i % 2 === 0 ? -1 : 1) * (0.2 + i * 0.09);
      this.playVoice({
        freq,
        endFreq: freq * 1.004,
        wave: i === 0 ? 'sawtooth' : 'triangle',
        secondWave: 'sine',
        detuneCents: 9,
        gain: 0.1,
        attack: 0.022,
        decay: 0.26,
        sustain: 0.36,
        hold: 0.16,
        release: 0.85,
        filterHz: 3200 - i * 180,
        filterEndHz: 1200,
        filterQ: 2.0,
        pan,
        shimmerSend: 0.84,
        delaySec: i * 0.095,
      });
    }
    // Deep mysterious ancient sub-fifth hum
    this.playVoice({
      freq: notes[0] * 0.5,
      wave: 'triangle',
      secondWave: 'sawtooth',
      detuneCents: 7,
      gain: 0.115,
      attack: 0.07,
      decay: 0.4,
      sustain: 0.42,
      hold: 0.25,
      release: 0.9,
      filterHz: 780,
      shimmerSend: 0.65,
    });
  }

  private playEndingFanfare(kind: '32' | '64'): void {
    // Grand ascending hexahedron cosmic fanfare chord
    const notes =
      kind === '64'
        ? [...ENDING_FANFARE_CHORD, 1479.98, 1567.98] // Extra F#6 + G6 cosmic crown for 64-Cube ending
        : ENDING_FANFARE_CHORD;

    for (let i = 0; i < notes.length; i += 1) {
      const freq = notes[i];
      const spread = (i / Math.max(1, notes.length - 1)) * 2 - 1;
      const isLow = i < 3;
      this.playVoice({
        freq,
        wave: isLow ? 'sawtooth' : 'triangle',
        secondWave: 'sine',
        detuneCents: isLow ? 7 : 9.5,
        gain: isLow ? 0.095 : 0.09,
        attack: isLow ? 0.09 : 0.04,
        decay: 0.38,
        sustain: 0.54,
        hold: 0.45,
        release: 1.35,
        filterHz: isLow ? 1200 : 4800,
        filterEndHz: isLow ? 650 : 2200,
        pan: spread * 0.68,
        shimmerSend: 0.9,
        delaySec: i * 0.085,
      });
    }
  }

  private playJetpackUnlock(): void {
    // 1. Rising retro synth power-up sweep
    this.playVoice({
      freq: 196.0, // G3 -> G6 soaring retro sweep
      endFreq: 1567.98,
      wave: 'square',
      secondWave: 'sawtooth',
      detuneCents: 8,
      gain: 0.115,
      attack: 0.015,
      decay: 0.28,
      sustain: 0.45,
      hold: 0.16,
      release: 0.28,
      filterHz: 720,
      filterEndHz: 5200,
      filterQ: 2.3,
      pan: -0.25,
      endPan: 0.25,
      shimmerSend: 0.56,
    });

    // 2. Rapid ascending 4-note retro turbo chime
    const arp = [392.0, 523.25, 659.25, 1046.5];
    for (let i = 0; i < arp.length; i += 1) {
      this.playVoice({
        freq: arp[i],
        wave: 'triangle',
        secondWave: 'square',
        detuneCents: 5,
        gain: 0.095,
        attack: 0.005,
        decay: 0.09,
        sustain: 0.25,
        hold: 0.04,
        release: 0.26,
        filterHz: 4200,
        pan: -0.3 + i * 0.2,
        shimmerSend: 0.65,
        delaySec: 0.08 + i * 0.055,
      });
    }

    // 3. Jet thruster ignition whoosh
    this.playNoiseBurst({
      duration: 0.36,
      gain: 0.1,
      filterType: 'bandpass',
      freqStart: 540,
      freqEnd: 2900,
      q: 1.7,
      attackSec: 0.04,
      shimmerSend: 0.42,
      delaySec: 0.04,
    });
  }

  private playDoorLocked(): void {
    // Muted woody double-thud
    const knocks: readonly [number, number, number][] = [
      [168, 92, 0],
      [142, 78, 0.105],
    ];
    for (let i = 0; i < knocks.length; i += 1) {
      const [fStart, fEnd, delaySec] = knocks[i];
      this.playVoice({
        freq: fStart,
        endFreq: fEnd,
        wave: 'triangle',
        secondWave: 'sine',
        detuneCents: 3,
        gain: 0.13,
        attack: 0.004,
        decay: 0.045,
        sustain: 0.08,
        hold: 0,
        release: 0.045,
        filterHz: 520,
        filterQ: 2.0,
        shimmerSend: 0.06,
        delaySec,
      });
      this.playNoiseBurst({
        duration: 0.032,
        gain: 0.07,
        filterType: 'bandpass',
        freqStart: 860 - i * 110,
        freqEnd: 380,
        q: 2.4,
        shimmerSend: 0.04,
        delaySec,
      });
    }
  }

  public playEvent(event: SimEvent): void {
    if (!this.canTrigger(event.type)) {
      return;
    }

    switch (event.type) {
      case 'rotate_start': {
        const dir = event.direction;
        this.playNoiseBurst({
          duration: 0.36,
          gain: 0.14,
          filterType: 'bandpass',
          freqStart: dir > 0 ? 420 : 1450,
          freqEnd: dir > 0 ? 1550 : 380,
          q: 2.2,
          panStart: -dir * 0.72,
          panEnd: dir * 0.58,
          shimmerSend: 0.45,
        });
        this.playVoice({
          freq: dir > 0 ? 293.66 : 392.0,
          endFreq: dir > 0 ? 440.0 : 261.63,
          wave: 'triangle',
          secondWave: 'sine',
          detuneCents: 8,
          gain: 0.09,
          attack: 0.02,
          decay: 0.14,
          sustain: 0.25,
          hold: 0.06,
          release: 0.18,
          filterHz: 2100,
          filterEndHz: 950,
          pan: -dir * 0.65,
          endPan: dir * 0.55,
          shimmerSend: 0.48,
        });
        break;
      }

      case 'rotate_complete':
        this.playVoice({
          freq: 523.25,
          wave: 'sine',
          gain: 0.045,
          attack: 0.004,
          decay: 0.03,
          sustain: 0.1,
          hold: 0,
          release: 0.06,
          filterHz: 2200,
          shimmerSend: 0.2,
        });
        break;

      case 'jump': {
        const startHz = event.fromClimb ? 330 : 260;
        const endHz = event.fromClimb ? 640 : 520;
        this.playVoice({
          freq: startHz,
          endFreq: endHz,
          wave: 'triangle',
          secondWave: 'sine',
          detuneCents: 5,
          gain: 0.135,
          attack: 0.006,
          decay: 0.075,
          sustain: 0.18,
          hold: 0.01,
          release: 0.07,
          filterHz: 2600,
          shimmerSend: 0.14,
        });
        break;
      }

      case 'land': {
        const intensity = Math.max(0.35, Math.min(1.4, event.impactSpeed * 4.5));
        this.playVoice({
          freq: 120,
          endFreq: 54,
          wave: 'triangle',
          gain: Math.min(0.2, 0.11 * intensity),
          attack: 0.004,
          decay: 0.055,
          sustain: 0.05,
          hold: 0,
          release: 0.05,
          filterHz: 460,
          shimmerSend: 0.06,
        });
        this.playFootstep(event.surface, intensity > 0.9);
        break;
      }

      case 'footstep':
        this.playFootstep(event.surface, event.running);
        break;

      case 'grab_ledge':
        this.playVoice({
          freq: event.kind === 'corner' ? 310 : 270,
          endFreq: event.kind === 'corner' ? 465 : 405,
          wave: 'triangle',
          gain: 0.1,
          attack: 0.005,
          decay: 0.045,
          sustain: 0.1,
          hold: 0,
          release: 0.05,
          filterHz: 1500,
          shimmerSend: 0.12,
        });
        break;

      case 'pull_up':
        this.playVoice({
          freq: 220,
          endFreq: 350,
          wave: 'sine',
          gain: 0.07,
          attack: 0.01,
          decay: 0.05,
          sustain: 0.1,
          hold: 0,
          release: 0.06,
          filterHz: 1400,
          shimmerSend: 0.1,
        });
        break;

      case 'climb_step':
        if (event.kind === 'ladder') {
          this.playVoice({
            freq: 225,
            endFreq: 130,
            wave: 'triangle',
            gain: 0.085,
            attack: 0.003,
            decay: 0.035,
            sustain: 0.05,
            hold: 0,
            release: 0.03,
            filterHz: 850,
            shimmerSend: 0.05,
          });
        } else {
          this.playNoiseBurst({
            duration: 0.065,
            gain: 0.075,
            filterType: 'bandpass',
            freqStart: 1700,
            freqEnd: 950,
            q: 1.5,
          });
        }
        break;

      case 'lift_crate':
        this.playVoice({
          freq: event.heavy ? 125 : 175,
          endFreq: event.heavy ? 210 : 320,
          wave: 'triangle',
          secondWave: 'sawtooth',
          gain: 0.13,
          attack: 0.01,
          decay: 0.09,
          sustain: 0.2,
          hold: 0.02,
          release: 0.09,
          filterHz: 1100,
          shimmerSend: 0.12,
        });
        break;

      case 'throw_crate':
        this.playNoiseBurst({
          duration: 0.13,
          gain: 0.11,
          filterType: 'bandpass',
          freqStart: 950,
          freqEnd: 320,
          q: 1.3,
        });
        this.playVoice({
          freq: event.heavy ? 200 : 280,
          endFreq: 110,
          wave: 'triangle',
          gain: 0.11,
          attack: 0.005,
          decay: 0.07,
          sustain: 0.1,
          hold: 0,
          release: 0.07,
          filterHz: 900,
          shimmerSend: 0.1,
        });
        break;

      case 'collect_bit': {
        const idx = Math.max(0, (event.bits - 1) % SHARD_NOTES.length);
        const noteHz = SHARD_NOTES[idx];
        this.playVoice({
          freq: noteHz,
          wave: 'triangle',
          secondWave: 'sine',
          detuneCents: 6,
          gain: 0.16,
          attack: 0.008,
          decay: 0.16,
          sustain: 0.32,
          hold: 0.05,
          release: 0.42,
          filterHz: 4600,
          shimmerSend: 0.72,
        });
        this.playVoice({
          freq: noteHz * 2,
          wave: 'sine',
          gain: 0.055,
          attack: 0.01,
          decay: 0.1,
          sustain: 0.15,
          hold: 0.02,
          release: 0.28,
          filterHz: 5400,
          shimmerSend: 0.8,
        });
        if (event.assembledCube) {
          this.playAssembleChord(true);
        }
        break;
      }

      case 'collect_cube':
        this.playAssembleChord(true);
        break;

      case 'collect_anticube':
        this.playAssembleChord(false);
        break;

      case 'collect_key':
        [880, 1174.66, 1567.98].forEach((freq, i) => {
          this.playVoice({
            freq,
            wave: 'triangle',
            secondWave: 'sine',
            gain: 0.11,
            attack: 0.005,
            decay: 0.12,
            sustain: 0.2,
            hold: 0.02,
            release: 0.28,
            filterHz: 4800,
            shimmerSend: 0.55,
            delaySec: i * 0.055,
          });
        });
        break;

      case 'collect_artifact':
        this.playCollectArtifact(event.artifactId);
        break;

      case 'collect_heart':
        this.playCollectHeart();
        break;

      case 'find_owl':
        this.playOwlHoot();
        break;

      case 'open_chest':
        this.playVoice({
          freq: 220,
          endFreq: 330,
          wave: 'triangle',
          gain: 0.1,
          attack: 0.015,
          decay: 0.1,
          sustain: 0.2,
          hold: 0.04,
          release: 0.15,
          filterHz: 1400,
          shimmerSend: 0.25,
        });
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          this.playVoice({
            freq,
            wave: 'triangle',
            secondWave: 'sine',
            gain: 0.1,
            attack: 0.008,
            decay: 0.14,
            sustain: 0.3,
            hold: 0.06,
            release: 0.38,
            filterHz: 4200,
            shimmerSend: 0.62,
            delaySec: 0.1 + i * 0.065,
          });
        });
        break;

      case 'bell_hit':
        this.playBellFM(event.face, event.hitsOnFace);
        break;

      case 'code_input': {
        const base = CODE_INPUT_FREQS[event.input] ?? 523.25;
        const stepLift = Math.pow(2, Math.min(7, event.bufferLength) / 24);
        this.playVoice({
          freq: base * stepLift,
          wave: 'triangle',
          secondWave: 'sine',
          detuneCents: 4,
          gain: 0.12,
          attack: 0.005,
          decay: 0.09,
          sustain: 0.2,
          hold: 0.02,
          release: 0.22,
          filterHz: 3600,
          shimmerSend: 0.55,
        });
        break;
      }

      case 'puzzle_solved':
        [659.25, 587.33, 523.25, 739.99, 783.99, 1046.5].forEach((freq, i) => {
          this.playVoice({
            freq,
            wave: 'triangle',
            secondWave: 'sine',
            detuneCents: 6,
            gain: 0.12,
            attack: 0.01,
            decay: 0.18,
            sustain: 0.35,
            hold: 0.08,
            release: 0.55,
            filterHz: 4000,
            pan: (i % 2 === 0 ? -1 : 1) * 0.28,
            shimmerSend: 0.72,
            delaySec: i * 0.09,
          });
        });
        break;

      case 'door_enter': {
        const chord = event.isWarpGate
          ? [196.0, 293.66, 392.0, 587.33, 739.99]
          : [261.63, 392.0, 523.25];
        chord.forEach((freq, i) => {
          this.playVoice({
            freq,
            endFreq: event.isWarpGate ? freq * 1.12 : freq,
            wave: 'triangle',
            secondWave: 'sine',
            detuneCents: 9,
            gain: 0.095,
            attack: 0.04,
            decay: 0.2,
            sustain: 0.4,
            hold: 0.14,
            release: 0.55,
            filterHz: event.isWarpGate ? 3400 : 2200,
            shimmerSend: 0.68,
            delaySec: i * 0.045,
          });
        });
        break;
      }

      case 'door_locked':
        this.playDoorLocked();
        break;

      case 'splash':
        this.playSplash(event.liquid, event.entering);
        break;

      case 'fez_awaken':
        // Grand warm analog harmonic bloom + ascending crystalline sparkle
        [130.81, 196.0, 261.63, 329.63, 392.0, 493.88, 587.33, 739.99, 1046.5].forEach(
          (freq, i) => {
            this.playVoice({
              freq,
              wave: i < 3 ? 'sawtooth' : 'triangle',
              secondWave: 'sine',
              detuneCents: 8,
              gain: i < 3 ? 0.085 : 0.1,
              attack: 0.09,
              decay: 0.35,
              sustain: 0.5,
              hold: 0.35,
              release: 1.1,
              filterHz: i < 3 ? 1100 : 4200,
              pan: -0.5 + (i / 8) * 1.0,
              shimmerSend: 0.82,
              delaySec: i * 0.08,
            });
          },
        );
        break;

      case 'dot_speak': {
        const base = 780 + (event.text.length % 7) * 55;
        [base, base * 1.25, base * 1.12].forEach((freq, i) => {
          this.playVoice({
            freq,
            endFreq: freq * 1.08,
            wave: 'sine',
            secondWave: 'triangle',
            detuneCents: 3,
            gain: 0.07,
            attack: 0.005,
            decay: 0.04,
            sustain: 0.15,
            hold: 0.01,
            release: 0.07,
            filterHz: 3200,
            shimmerSend: 0.45,
            delaySec: i * 0.045,
          });
        });
        break;
      }

      case 'suffer':
        this.playVoice({
          freq: 290,
          endFreq: 98,
          wave: 'sawtooth',
          secondWave: 'square',
          detuneCents: 18,
          gain: 0.15,
          attack: 0.005,
          decay: 0.14,
          sustain: 0.25,
          hold: 0.04,
          release: 0.16,
          filterHz: 1400,
          filterEndHz: 340,
          shimmerSend: 0.12,
        });
        break;

      case 'freefall_start':
        this.playNoiseBurst({
          duration: 0.45,
          gain: 0.11,
          filterType: 'bandpass',
          freqStart: 1200,
          freqEnd: 340,
          q: 3.0,
          shimmerSend: 0.35,
        });
        break;

      case 'respawn':
        [329.63, 440.0, 523.25, 659.25].forEach((freq, i) => {
          this.playVoice({
            freq,
            wave: 'sine',
            secondWave: 'triangle',
            gain: 0.085,
            attack: 0.05,
            decay: 0.14,
            sustain: 0.3,
            hold: 0.05,
            release: 0.32,
            filterHz: 2800,
            shimmerSend: 0.68,
            delaySec: i * 0.055,
          });
        });
        break;

      case 'valve_turn':
        this.playValveTurn(event.newWaterOffset);
        break;

      case 'pivot_turn':
        this.playPivotTurn(event.angleSteps);
        break;

      case 'bomb_explode':
        this.playBombExplode();
        break;

      case 'bouncer_launch':
        this.playVoice({
          freq: 190,
          endFreq: 680,
          wave: 'triangle',
          secondWave: 'sine',
          detuneCents: 7,
          gain: 0.16,
          attack: 0.008,
          decay: 0.15,
          sustain: 0.25,
          hold: 0.02,
          release: 0.14,
          filterHz: 3000,
          shimmerSend: 0.3,
        });
        break;

      case 'jetpack_unlock':
        this.playJetpackUnlock();
        break;

      case 'ending_trigger':
        this.playEndingFanfare(event.kind);
        break;

      case 'lightning_strike':
        this.playLightningStrike(event.intensity);
        break;

      case 'screen_change':
        this.playVoice({
          freq: 660,
          wave: 'sine',
          gain: 0.045,
          attack: 0.004,
          decay: 0.035,
          sustain: 0.08,
          hold: 0,
          release: 0.06,
          filterHz: 2400,
          shimmerSend: 0.2,
        });
        break;

      default: {
        const _exhaustive: never = event;
        void _exhaustive;
      }
    }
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
    this.dryBus.disconnect();
    this.shimmerSend.disconnect();
    this.limiter.disconnect();
    this.outputNode.disconnect();
  }
}
