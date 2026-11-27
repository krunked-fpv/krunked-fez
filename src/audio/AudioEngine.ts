// ============================================================================
// krunked FEZ — Unified AudioEngine (AudioController)
// Lazy Web Audio AudioContext unlock on first gesture, safe headless no-op,
// procedural Disasterpeace synth + adaptive music, and Custom Pack Ogg/WAV hook.
// ============================================================================

import type { AudioController, LevelDef, SimEvent, SimState } from '../contracts/index.ts';
import { AdaptiveMusicEngine, resolveMusicSuiteId } from './AdaptiveMusicEngine.ts';
import { ProceduralSynth } from './ProceduralSynth.ts';

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export class AudioEngine implements AudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private synth: ProceduralSynth | null = null;
  private music: AdaptiveMusicEngine | null = null;

  private masterVolume = 0.85;
  private musicVolume = 0.72;
  private sfxVolume = 0.88;

  private customAudioResolver: ((key: string) => string | null) | null = null;
  private readonly decodedBuffers = new Map<string, AudioBuffer>();
  private readonly pendingLoads = new Set<string>();

  private activeCustomTrackUrl: string | null = null;
  private customMusicSource: AudioBufferSourceNode | null = null;
  private customMusicGain: GainNode | null = null;

  private gestureListenersBound = false;
  private readonly boundGestureUnlock: EventListener;
  private disposed = false;

  constructor() {
    this.boundGestureUnlock = () => {
      this.unlock();
    };
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (this.gestureListenersBound || typeof window === 'undefined') {
      return;
    }
    this.gestureListenersBound = true;
    window.addEventListener('pointerdown', this.boundGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.boundGestureUnlock, { passive: true });
    window.addEventListener('touchstart', this.boundGestureUnlock, { passive: true });
  }

  private unbindGestureUnlock(): void {
    if (!this.gestureListenersBound || typeof window === 'undefined') {
      return;
    }
    this.gestureListenersBound = false;
    window.removeEventListener('pointerdown', this.boundGestureUnlock);
    window.removeEventListener('keydown', this.boundGestureUnlock);
    window.removeEventListener('touchstart', this.boundGestureUnlock);
  }

  private ensureContext(): boolean {
    if (this.disposed) {
      return false;
    }
    if (this.ctx) {
      return true;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) {
      // Safe no-op in headless / Node environments without Web Audio
      return false;
    }
    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      const musicGain = ctx.createGain();
      const sfxGain = ctx.createGain();

      masterGain.gain.value = this.masterVolume;
      musicGain.gain.value = this.musicVolume;
      sfxGain.gain.value = this.sfxVolume;

      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.musicGain = musicGain;
      this.sfxGain = sfxGain;
      this.synth = new ProceduralSynth(ctx, sfxGain);
      this.music = new AdaptiveMusicEngine(ctx, musicGain);
      return true;
    } catch {
      return false;
    }
  }

  public unlock(): void {
    if (this.disposed) {
      return;
    }
    if (!this.ensureContext() || !this.ctx) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') {
            this.unbindGestureUnlock();
          }
        })
        .catch(() => {});
    }
    if (this.ctx.state === 'running') {
      this.unbindGestureUnlock();
    }
  }

  public setVolumes(master: number, music: number, sfx: number): void {
    this.masterVolume = clamp01(master);
    this.musicVolume = clamp01(music);
    this.sfxVolume = clamp01(sfx);

    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
  }

  public setCustomAudioResolver(resolver: ((key: string) => string | null) | null): void {
    this.customAudioResolver = resolver;
    if (!resolver) {
      this.stopCustomMusic();
      this.music?.setExternalDucking(false);
    }
  }

  private resolveCustomUrl(candidates: readonly string[]): string | null {
    if (!this.customAudioResolver) {
      return null;
    }
    for (const key of candidates) {
      try {
        const url = this.customAudioResolver(key);
        if (url && url.length > 0) {
          return url;
        }
      } catch {
        // Ignore custom resolver errors
      }
    }
    return null;
  }

  private requestDecodeBuffer(url: string, onReady?: (buffer: AudioBuffer) => void): void {
    if (!this.ctx || typeof fetch !== 'function') {
      return;
    }
    const existing = this.decodedBuffers.get(url);
    if (existing) {
      onReady?.(existing);
      return;
    }
    if (this.pendingLoads.has(url)) {
      return;
    }
    this.pendingLoads.add(url);
    const ctx = this.ctx;
    void fetch(url)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr))
      .then((decoded) => {
        this.pendingLoads.delete(url);
        if (this.disposed) return;
        this.decodedBuffers.set(url, decoded);
        onReady?.(decoded);
      })
      .catch(() => {
        this.pendingLoads.delete(url);
      });
  }

  private stopCustomMusic(): void {
    if (this.customMusicSource) {
      try {
        this.customMusicSource.stop();
      } catch {
        // Ignore already stopped
      }
      this.customMusicSource.disconnect();
      this.customMusicSource = null;
    }
    if (this.customMusicGain) {
      this.customMusicGain.disconnect();
      this.customMusicGain = null;
    }
    this.activeCustomTrackUrl = null;
  }

  private syncCustomMusic(level: LevelDef): void {
    if (!this.ctx || !this.musicGain || !this.music) {
      return;
    }
    const suiteId = resolveMusicSuiteId(level);
    const customUrl = this.resolveCustomUrl([
      `music/${level.musicTrack}`,
      `music/${suiteId}`,
      level.musicTrack,
      suiteId,
    ]);

    if (!customUrl) {
      if (this.activeCustomTrackUrl !== null) {
        this.stopCustomMusic();
        this.music.setExternalDucking(false);
      }
      return;
    }

    if (customUrl === this.activeCustomTrackUrl) {
      return;
    }

    this.activeCustomTrackUrl = customUrl;
    this.requestDecodeBuffer(customUrl, (buffer) => {
      if (this.disposed || this.activeCustomTrackUrl !== customUrl || !this.ctx || !this.musicGain) {
        return;
      }
      this.stopCustomMusic();
      this.activeCustomTrackUrl = customUrl;

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setTargetAtTime(0.95, now, 0.25);

      source.connect(gain);
      gain.connect(this.musicGain);
      source.start(now);

      this.customMusicSource = source;
      this.customMusicGain = gain;
      this.music?.setExternalDucking(true);
    });
  }

  private tryPlayCustomSfx(event: SimEvent): boolean {
    if (!this.ctx || !this.sfxGain || !this.customAudioResolver) {
      return false;
    }
    const url = this.resolveCustomUrl([`sfx/${event.type}`, event.type]);
    if (!url) {
      return false;
    }
    const cached = this.decodedBuffers.get(url);
    if (!cached) {
      // Begin async decode; play procedural fallback immediately so there is no silence
      this.requestDecodeBuffer(url);
      return false;
    }
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = cached;
      src.connect(this.sfxGain);
      src.onended = () => {
        src.disconnect();
      };
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  public update(state: SimState, level: LevelDef, dtSec: number): void {
    if (this.disposed || !this.ctx || !this.music) {
      return;
    }
    if (this.ctx.state !== 'running') {
      return;
    }
    this.syncCustomMusic(level);
    this.music.update(state, level, dtSec);
  }

  public handleEvents(events: readonly SimEvent[], _state: SimState): void {
    if (this.disposed || events.length === 0) {
      return;
    }
    if (!this.ctx || !this.synth || this.ctx.state !== 'running') {
      return;
    }
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      if (!this.tryPlayCustomSfx(event)) {
        this.synth.playEvent(event);
      }
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.unbindGestureUnlock();
    this.stopCustomMusic();
    this.synth?.dispose();
    this.music?.dispose();
    this.synth = null;
    this.music = null;
    this.decodedBuffers.clear();
    this.pendingLoads.clear();

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
  }
}
