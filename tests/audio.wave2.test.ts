// ============================================================================
// krunked FEZ — Wave 2 Adaptive Audio, Ambient Soundscapes & SFX Test Suite
// Verifies:
//   1. resolveMusicSuiteId maps all 24 Wave 2 room tracks across all 11 suites
//   2. All 11 modal music suites have valid scales, tempos, polymetric cycles,
//      chord progressions, and ambient bed modes
//   3. Biome Ambient Beds activate properly (incl. level.hasRain) & stop cleanly
//   4. AudioEngine & ProceduralSynth safely handle EVERY Wave 2 SimEvent
//      headlessly and under mock Web Audio with strict polyphony & cooldown caps
//   5. setVolumes clamping and dispose() lifecycle safety
// ============================================================================

import { describe, expect, it, vi } from 'vitest';
import {
  AMBIENT_BED_MODES,
  AdaptiveMusicEngine,
  MODAL_SCALE_NAMES,
  MUSIC_SUITE_IDS,
  MUSIC_SUITES,
  resolveAmbientBedMode,
  resolveMusicSuiteId,
  type MusicSuiteId,
} from '../src/audio/AdaptiveMusicEngine.ts';
import { AudioEngine } from '../src/audio/AudioEngine.ts';
import {
  ENDING_FANFARE_CHORD,
  HEART_CHORD,
  MAX_ACTIVE_VOICES,
  OWL_HOOT_NOTES,
  ProceduralSynth,
  SFX_COOLDOWNS_SEC,
} from '../src/audio/ProceduralSynth.ts';
import type {
  BiomeId,
  DayPhase,
  LevelDef,
  SimEvent,
  SimState,
  TrileSetId,
} from '../src/contracts/index.ts';

interface RoomAudioFixture {
  id: string;
  musicTrack: string;
  biome: BiomeId;
  trileSet: TrileSetId;
  expectedSuite: MusicSuiteId;
  hasRain?: boolean;
  liquidType?: LevelDef['liquidType'];
}

const WAVE2_24_ROOM_FIXTURES: readonly RoomAudioFixture[] = [
  // Biome 1: Village (4 rooms -> village)
  { id: 'gomez_house_2d', musicTrack: 'village', biome: 'village', trileSet: 'village', expectedSuite: 'village' },
  { id: 'villageville_3d', musicTrack: 'village', biome: 'village', trileSet: 'village', expectedSuite: 'village' },
  { id: 'boileroom', musicTrack: 'boileroom', biome: 'village', trileSet: 'standard', expectedSuite: 'village' },
  { id: 'school', musicTrack: 'school', biome: 'village', trileSet: 'village', expectedSuite: 'village' },

  // Biome 2: Nature & Coast (4 rooms -> nature / bell)
  { id: 'nature_hub', musicTrack: 'nature', biome: 'nature', trileSet: 'coastal', expectedSuite: 'nature', liquidType: 'Water' },
  { id: 'waterfall', musicTrack: 'waterfall', biome: 'nature', trileSet: 'coastal', expectedSuite: 'nature', liquidType: 'Water' },
  { id: 'lighthouse', musicTrack: 'lighthouse', biome: 'nature', trileSet: 'coastal', expectedSuite: 'nature', liquidType: 'Water' },
  { id: 'bell_tower', musicTrack: 'bell', biome: 'nature', trileSet: 'bell', expectedSuite: 'bell' },

  // Biome 3: Industrial (4 rooms -> industrial)
  { id: 'industrial_hub', musicTrack: 'industrial', biome: 'industrial', trileSet: 'industrial', expectedSuite: 'industrial' },
  { id: 'pivot_one', musicTrack: 'pivot_one', biome: 'industrial', trileSet: 'industrial', expectedSuite: 'industrial' },
  { id: 'spinning_plates', musicTrack: 'spinning_plates', biome: 'industrial', trileSet: 'industrial', expectedSuite: 'industrial' },
  { id: 'mine_bomb_pillar', musicTrack: 'mine_bomb_pillar', biome: 'industrial', trileSet: 'new_mines', expectedSuite: 'industrial' },

  // Biome 4: Sewer & Lava (4 rooms -> sewer / lava)
  { id: 'sewer_hub', musicTrack: 'sewer', biome: 'sewer', trileSet: 'sewer', expectedSuite: 'sewer', liquidType: 'Sewer' },
  { id: 'sewer_geyser', musicTrack: 'sewer_geyser', biome: 'sewer', trileSet: 'sewer', expectedSuite: 'sewer', liquidType: 'Sewer' },
  { id: 'sewer_pillars', musicTrack: 'sewer_pillars', biome: 'sewer', trileSet: 'sewer', expectedSuite: 'sewer', liquidType: 'Sewer' },
  { id: 'lava_fork', musicTrack: 'lava', biome: 'lava', trileSet: 'lava', expectedSuite: 'lava', liquidType: 'Lava' },

  // Biome 5: Graveyard & Forest (4 rooms -> graveyard)
  { id: 'graveyard_gate', musicTrack: 'graveyard', biome: 'graveyard', trileSet: 'grave', expectedSuite: 'graveyard', hasRain: true },
  { id: 'mausoleum', musicTrack: 'mausoleum', biome: 'graveyard', trileSet: 'grave', expectedSuite: 'graveyard', hasRain: false },
  { id: 'crypt', musicTrack: 'crypt', biome: 'graveyard', trileSet: 'grave', expectedSuite: 'graveyard', hasRain: false },
  { id: 'owl_tree', musicTrack: 'owl_tree', biome: 'graveyard', trileSet: 'tree', expectedSuite: 'graveyard', hasRain: false },

  // Biome 6: Ancient Zu & Memory Core (4 rooms -> zu / observatory / clock / memory)
  { id: 'zu_city_ruins', musicTrack: 'zu', biome: 'zu', trileSet: 'zu', expectedSuite: 'zu' },
  { id: 'observatory', musicTrack: 'observatory', biome: 'zu', trileSet: 'observatory', expectedSuite: 'observatory' },
  { id: 'clock', musicTrack: 'clock', biome: 'zu', trileSet: 'clock', expectedSuite: 'clock' },
  { id: 'memory_core', musicTrack: 'memory', biome: 'memory', trileSet: 'cmycave', expectedSuite: 'memory' },
];

function createAllWave2SimEvents(): SimEvent[] {
  const origin = { x: 5, y: 4, z: 5 };
  return [
    { type: 'rotate_start', from: 'Front', to: 'Right', direction: 1 },
    { type: 'rotate_complete', viewpoint: 'Right' },
    { type: 'jump', pos: origin, fromClimb: false },
    { type: 'land', pos: origin, impactSpeed: 0.24, surface: 'stone' },
    { type: 'footstep', pos: origin, surface: 'grass', running: true },
    { type: 'grab_ledge', pos: origin, kind: 'corner' },
    { type: 'pull_up', pos: origin },
    { type: 'climb_step', pos: origin, kind: 'vine' },
    { type: 'lift_crate', pos: origin, heavy: true },
    { type: 'throw_crate', pos: origin, heavy: true },
    { type: 'collect_bit', pos: origin, bits: 8, assembledCube: true },
    { type: 'collect_cube', pos: origin, total: 12 },
    { type: 'collect_anticube', pos: origin, total: 9, puzzleId: 'mausoleum' },
    { type: 'collect_key', pos: origin, total: 2 },
    { type: 'collect_artifact', pos: origin, artifactId: 'tome' },
    { type: 'collect_artifact', pos: origin, artifactId: 'writing_cube' },
    { type: 'collect_artifact', pos: origin, artifactId: 'counting_cube' },
    { type: 'collect_artifact', pos: origin, artifactId: 'skull' },
    { type: 'collect_heart', pos: origin, total: 3 },
    { type: 'find_owl', pos: origin, owlId: 'owl_waterfall', total: 2 },
    { type: 'open_chest', pos: origin, rewardKind: 'GoldenCube' },
    { type: 'code_input', input: 'SpinRight', bufferLength: 4 },
    { type: 'puzzle_solved', puzzleId: 'observatory_telescope', pos: origin, label: 'Constellations' },
    { type: 'bell_hit', face: 'Left', hitsOnFace: 10, pos: origin },
    { type: 'valve_turn', pos: origin, newWaterOffset: -2.5 },
    { type: 'pivot_turn', pivotGroupId: 'pivot_a', angleSteps: 2, pos: origin },
    { type: 'bomb_explode', pos: origin },
    { type: 'bouncer_launch', pos: origin },
    { type: 'door_enter', fromRoom: 'nature_hub', toRoom: 'sewer_hub', isWarpGate: true },
    { type: 'door_locked', pos: origin, requiredCubes: 32, needsKey: true },
    { type: 'splash', pos: origin, liquid: 'Sewer', entering: true },
    { type: 'suffer', pos: origin, reason: 'lava' },
    { type: 'freefall_start', pos: origin },
    { type: 'respawn', pos: origin },
    { type: 'fez_awaken', pos: origin },
    { type: 'dot_speak', speaker: 'Dot', text: 'Look at the stars through the telescope!' },
    { type: 'jetpack_unlock', pos: origin },
    { type: 'ending_trigger', kind: '32' },
    { type: 'ending_trigger', kind: '64' },
    { type: 'screen_change', from: 'playing', to: 'telescope' },
    { type: 'lightning_strike', intensity: 1.0 },
  ];
}

function createTrackingMockAudioContext(autoEndVoices = false) {
  const createParam = (initial = 0) => ({
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });

  const gains: Array<{ gain: ReturnType<typeof createParam>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = [];
  const oscillators: Array<{
    type: string;
    frequency: ReturnType<typeof createParam>;
    detune: ReturnType<typeof createParam>;
    onended: (() => void) | null;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const bufferSources: Array<{
    buffer: unknown;
    loop: boolean;
    onended: (() => void) | null;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const filters: Array<{
    type: string;
    frequency: ReturnType<typeof createParam>;
    Q: ReturnType<typeof createParam>;
    gain: ReturnType<typeof createParam>;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  class TrackingAudioContext {
    public state: AudioContextState = 'running';
    public currentTime = 1.0;
    public sampleRate = 44100;
    public destination = { connect: vi.fn(), disconnect: vi.fn() };
    public resume = vi.fn().mockResolvedValue(undefined);
    public close = vi.fn().mockResolvedValue(undefined);

    public createGain() {
      const node = { gain: createParam(1), connect: vi.fn(), disconnect: vi.fn() };
      gains.push(node);
      return node;
    }
    public createDynamicsCompressor() {
      return {
        threshold: createParam(-10),
        knee: createParam(16),
        ratio: createParam(6),
        attack: createParam(0.004),
        release: createParam(0.14),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    }
    public createDelay() {
      return { delayTime: createParam(0.2), connect: vi.fn(), disconnect: vi.fn() };
    }
    public createBiquadFilter() {
      const node = {
        type: 'lowpass',
        frequency: createParam(2400),
        Q: createParam(1),
        gain: createParam(0),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    }
    public createOscillator() {
      const osc = {
        type: 'triangle',
        frequency: createParam(440),
        detune: createParam(0),
        onended: null as (() => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => {
          if (autoEndVoices) {
            osc.onended?.();
          }
        }),
      };
      oscillators.push(osc);
      return osc;
    }
    public createChannelMerger() {
      return { connect: vi.fn(), disconnect: vi.fn() };
    }
    public createStereoPanner() {
      return { pan: createParam(0), connect: vi.fn(), disconnect: vi.fn() };
    }
    public createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    public createBufferSource() {
      const src = {
        buffer: null as unknown,
        loop: false,
        onended: null as (() => void) | null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => {
          if (autoEndVoices) {
            src.onended?.();
          }
        }),
      };
      bufferSources.push(src);
      return src;
    }
  }

  return { TrackingAudioContext, gains, oscillators, bufferSources, filters };
}

describe('Wave 2 Audio: 24-Room Suite Resolution & 11 Modal Suites', () => {
  it('maps all 24 Wave 2 room music tracks cleanly across all 11 suites', () => {
    expect(WAVE2_24_ROOM_FIXTURES).toHaveLength(24);

    const coveredSuites = new Set<MusicSuiteId>();
    for (const room of WAVE2_24_ROOM_FIXTURES) {
      const resolved = resolveMusicSuiteId(room);
      expect(resolved).toBe(room.expectedSuite);
      coveredSuites.add(resolved);
    }

    // All 11 music suites must be exercised across the 24 rooms
    expect(coveredSuites.size).toBe(MUSIC_SUITE_IDS.length);
    for (const suiteId of MUSIC_SUITE_IDS) {
      expect(coveredSuites.has(suiteId)).toBe(true);
    }

    // Additional Wave 2 rooms & Disasterpeace soundtrack title aliases resolve cleanly
    expect(
      resolveMusicSuiteId({
        id: 'sewer_pillars',
        musicTrack: 'flow',
        biome: 'sewer',
        trileSet: 'sewer',
      }),
    ).toBe('sewer');
    expect(
      resolveMusicSuiteId({
        id: 'owl_tree',
        musicTrack: 'owl_tree',
        biome: 'graveyard',
        trileSet: 'tree',
      }),
    ).toBe('graveyard');
    expect(
      resolveMusicSuiteId({
        id: 'unknown_room',
        musicTrack: 'constellations',
        biome: 'village',
        trileSet: 'standard',
      }),
    ).toBe('observatory');
  });

  it('defines all 11 suites with valid non-empty scales, tempos, polymetric cycles, chords, and ambient bed modes', () => {
    expect(MUSIC_SUITE_IDS).toHaveLength(11);

    const modesUsed = new Set<string>();
    const bedsUsed = new Set<string>();

    for (const suiteId of MUSIC_SUITE_IDS) {
      const suite = MUSIC_SUITES[suiteId];
      expect(suite).toBeDefined();
      expect(suite.id).toBe(suiteId);
      expect(suite.title.length).toBeGreaterThan(0);

      // Modal scale integrity
      expect(MODAL_SCALE_NAMES).toContain(suite.mode);
      modesUsed.add(suite.mode);
      expect(suite.scaleSemitones.length).toBeGreaterThanOrEqual(7);
      expect(suite.scaleSemitones[0]).toBe(0);
      for (let i = 1; i < suite.scaleSemitones.length; i += 1) {
        expect(suite.scaleSemitones[i]).toBeGreaterThan(suite.scaleSemitones[i - 1]);
        expect(suite.scaleSemitones[i]).toBeLessThan(12);
      }

      // Valid musical tempo & MIDI root
      expect(Number.isFinite(suite.bpm)).toBe(true);
      expect(suite.bpm).toBeGreaterThanOrEqual(55);
      expect(suite.bpm).toBeLessThanOrEqual(130);
      expect(suite.rootMidi).toBeGreaterThanOrEqual(40);
      expect(suite.rootMidi).toBeLessThanOrEqual(72);

      // Valid non-empty chord progressions
      expect(suite.chords.length).toBeGreaterThanOrEqual(4);
      for (const chord of suite.chords) {
        expect(chord.length).toBeGreaterThanOrEqual(3);
      }

      // Authentic polymetric phrasing (5-bar or 7-bar accent cycles & coprime arpeggios)
      expect([5, 7]).toContain(suite.polymeterBars);
      expect(suite.arpPattern.length).toBeGreaterThanOrEqual(5);
      expect(suite.arpPattern.length % 2).toBe(1);
      expect(suite.melodyPattern.length).toBeGreaterThanOrEqual(5);
      expect(suite.bassSteps.length).toBeGreaterThanOrEqual(2);

      // Valid non-empty ambient bed mode
      expect(suite.ambientBed.length).toBeGreaterThan(0);
      expect(AMBIENT_BED_MODES).toContain(suite.ambientBed);
      bedsUsed.add(suite.ambientBed);
    }

    // All 5 requested modes (Dorian, Lydian, Aeolian, Phrygian, Locrian) are represented
    for (const mode of MODAL_SCALE_NAMES) {
      expect(modesUsed.has(mode)).toBe(true);
    }

    // All biome ambient bed families are represented
    for (const bed of ['waterfall', 'rain', 'industrial', 'sewer', 'lava', 'cosmic'] as const) {
      expect(bedsUsed.has(bed)).toBe(true);
    }
  });

  it('resolves Biome Ambient Beds accurately including graveyard level.hasRain gating', () => {
    expect(
      resolveAmbientBedMode({
        id: 'nature_hub',
        musicTrack: 'nature',
        biome: 'nature',
        trileSet: 'coastal',
      }),
    ).toBe('waterfall');
    expect(
      resolveAmbientBedMode({
        id: 'waterfall',
        musicTrack: 'waterfall',
        biome: 'nature',
        trileSet: 'coastal',
      }),
    ).toBe('waterfall');
    expect(
      resolveAmbientBedMode({
        id: 'graveyard_gate',
        musicTrack: 'graveyard',
        biome: 'graveyard',
        trileSet: 'grave',
        hasRain: true,
      }),
    ).toBe('rain');
    expect(
      resolveAmbientBedMode({
        id: 'mausoleum',
        musicTrack: 'mausoleum',
        biome: 'graveyard',
        trileSet: 'grave',
        hasRain: false,
      }),
    ).toBe('none');
    expect(
      resolveAmbientBedMode({
        id: 'industrial_hub',
        musicTrack: 'industrial',
        biome: 'industrial',
        trileSet: 'industrial',
      }),
    ).toBe('industrial');
    expect(
      resolveAmbientBedMode({
        id: 'sewer_hub',
        musicTrack: 'sewer',
        biome: 'sewer',
        trileSet: 'sewer',
        liquidType: 'Sewer',
      }),
    ).toBe('sewer');
    expect(
      resolveAmbientBedMode({
        id: 'lava_fork',
        musicTrack: 'lava',
        biome: 'lava',
        trileSet: 'lava',
        liquidType: 'Lava',
      }),
    ).toBe('lava');
    expect(
      resolveAmbientBedMode({
        id: 'observatory',
        musicTrack: 'observatory',
        biome: 'zu',
        trileSet: 'observatory',
      }),
    ).toBe('cosmic');
    expect(
      resolveAmbientBedMode({
        id: 'memory_core',
        musicTrack: 'memory',
        biome: 'memory',
        trileSet: 'cmycave',
      }),
    ).toBe('cosmic');
  });
});

describe('Wave 2 Audio: Headless Safety, Volume Clamping, Ambient Lifecycle & Full SFX Library', () => {
  it('safely handles EVERY Wave 2 SimEvent headlessly without throwing, respects setVolumes clamping, and disposes cleanly', () => {
    const audio = new AudioEngine();
    audio.unlock();

    // Extreme / non-finite volume values must never throw
    expect(() => audio.setVolumes(-2, 3.5, Number.NaN)).not.toThrow();
    expect(() => audio.setVolumes(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.5)).not.toThrow();
    expect(() => audio.setVolumes(0.85, 0.72, 0.88)).not.toThrow();

    const allEvents = createAllWave2SimEvents();
    const phases: readonly DayPhase[] = ['Dawn', 'Day', 'Dusk', 'Night'];

    for (let i = 0; i < WAVE2_24_ROOM_FIXTURES.length; i += 1) {
      const fixture = WAVE2_24_ROOM_FIXTURES[i];
      const level = {
        id: fixture.id,
        musicTrack: fixture.musicTrack,
        biome: fixture.biome,
        trileSet: fixture.trileSet,
        hasRain: fixture.hasRain,
        liquidType: fixture.liquidType ?? 'None',
      } as LevelDef;
      const state = {
        screen: 'playing',
        player: { submergedRatio: 0 },
        timeOfDay: { phase: phases[i % phases.length], dayFraction: (i % 4) * 0.25 },
      } as SimState;

      expect(() => audio.update(state, level, 1 / 60)).not.toThrow();
    }

    const playingState = {
      screen: 'playing',
      player: { submergedRatio: 0 },
      timeOfDay: { phase: 'Day', dayFraction: 0.5 },
    } as SimState;
    expect(() => audio.handleEvents(allEvents, playingState)).not.toThrow();

    // Double dispose and post-dispose calls must be zero-throw no-ops
    expect(() => audio.dispose()).not.toThrow();
    expect(() => audio.dispose()).not.toThrow();
    expect(() => audio.handleEvents(allEvents, playingState)).not.toThrow();
    expect(() =>
      audio.update(playingState, { id: 'memory_core', musicTrack: 'memory', biome: 'memory', trileSet: 'cmycave' } as LevelDef, 0.05),
    ).not.toThrow();
  });

  it('clamps setVolumes to [0, 1] on Web Audio GainNodes and stops all ambient sources & LFOs cleanly on dispose()', () => {
    const { TrackingAudioContext, gains, oscillators, bufferSources } = createTrackingMockAudioContext(true);
    const g = globalThis as unknown as { AudioContext?: unknown };
    const prev = g.AudioContext;
    g.AudioContext = TrackingAudioContext;

    try {
      const audio = new AudioEngine();
      audio.unlock();

      // Master, music, sfx are the first three GainNodes created by AudioEngine.ensureContext()
      const [masterGain, musicGain, sfxGain] = gains;

      audio.setVolumes(-0.5, 2.4, Number.NaN);
      expect(masterGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), 0.02);
      expect(musicGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, expect.any(Number), 0.02);
      expect(sfxGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, expect.any(Number), 0.02);

      audio.setVolumes(0.65, 0.4, 0.9);
      expect(masterGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.65, expect.any(Number), 0.02);
      expect(musicGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.4, expect.any(Number), 0.02);
      expect(sfxGain.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.9, expect.any(Number), 0.02);

      // Cycle across Dawn/Day/Dusk/Night & multiple ambient biomes (incl. sewer drips & graveyard rain)
      const phases: readonly DayPhase[] = ['Dawn', 'Day', 'Dusk', 'Night'];
      const ambientRooms = [
        { id: 'waterfall', musicTrack: 'waterfall', biome: 'nature', trileSet: 'coastal' },
        { id: 'graveyard_gate', musicTrack: 'graveyard', biome: 'graveyard', trileSet: 'grave', hasRain: true },
        { id: 'industrial_hub', musicTrack: 'industrial', biome: 'industrial', trileSet: 'industrial' },
        { id: 'sewer_hub', musicTrack: 'sewer', biome: 'sewer', trileSet: 'sewer', liquidType: 'Sewer' },
        { id: 'lava_fork', musicTrack: 'lava', biome: 'lava', trileSet: 'lava', liquidType: 'Lava' },
        { id: 'memory_core', musicTrack: 'memory', biome: 'memory', trileSet: 'cmycave' },
      ];

      for (let r = 0; r < ambientRooms.length; r += 1) {
        const level = ambientRooms[r] as LevelDef;
        const state = {
          screen: 'playing',
          player: { submergedRatio: 0 },
          timeOfDay: { phase: phases[r % phases.length], dayFraction: 0.25 * r },
        } as SimState;
        for (let step = 0; step < 25; step += 1) {
          audio.update(state, level, 0.08);
        }
      }

      // Track every looping ambient buffer source created before dispose
      const loopingSources = bufferSources.filter((s) => s.loop);
      expect(loopingSources.length).toBeGreaterThanOrEqual(1);

      audio.dispose();

      // Every looping ambient buffer source and every persistent LFO/drone oscillator must be stopped
      for (const src of loopingSources) {
        expect(src.stop).toHaveBeenCalled();
        expect(src.disconnect).toHaveBeenCalled();
      }
      const unstoppedOscs = oscillators.filter((osc) => osc.stop.mock.calls.length === 0);
      expect(unstoppedOscs).toHaveLength(0);
    } finally {
      g.AudioContext = prev;
    }
  });

  it('triggers bespoke Wave 2 SFX (incl. G5->E5 Owl hoot, Heart major-9th, Ending fanfare) and enforces strict polyphony cap + micro-cooldowns', () => {
    const { TrackingAudioContext, oscillators } = createTrackingMockAudioContext(false);
    const ctx = new TrackingAudioContext() as unknown as AudioContext;
    const dest = ctx.destination;
    const synth = new ProceduralSynth(ctx, dest);

    // 1. Verify Owl hoot plays exact G5 -> E5 pitches
    expect(OWL_HOOT_NOTES[0]).toBeCloseTo(783.99, 1);
    expect(OWL_HOOT_NOTES[1]).toBeCloseTo(659.25, 1);
    synth.playEvent({ type: 'find_owl', pos: { x: 0, y: 0, z: 0 }, owlId: 'owl_lighthouse', total: 1 });
    const owlFreqs = oscillators.flatMap((o) =>
      o.frequency.setValueAtTime.mock.calls.map((c: unknown[]) => Number(c[0])),
    );
    expect(owlFreqs.some((f) => Math.abs(f - 783.99) < 1)).toBe(true);
    expect(owlFreqs.some((f) => Math.abs(f - 659.25) < 1)).toBe(true);

    // 2. Verify Heart major-9th and Ending hexahedron fanfare constants are ascending & rich
    expect(HEART_CHORD.length).toBeGreaterThanOrEqual(6);
    expect(ENDING_FANFARE_CHORD.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < HEART_CHORD.length; i += 1) {
      expect(HEART_CHORD[i]).toBeGreaterThan(HEART_CHORD[i - 1]);
    }
    for (let i = 1; i < ENDING_FANFARE_CHORD.length; i += 1) {
      expect(ENDING_FANFARE_CHORD[i]).toBeGreaterThan(ENDING_FANFARE_CHORD[i - 1]);
    }

    // 3. Verify micro-cooldown prevents rapid duplicate spam of the same event at identical timestamp
    const countBeforeSpam = synth.getActiveVoiceCount();
    synth.playEvent({ type: 'find_owl', pos: { x: 0, y: 0, z: 0 }, owlId: 'owl_waterfall', total: 2 });
    expect(synth.getActiveVoiceCount()).toBe(countBeforeSpam);

    // 4. Rapid soak cascade across ALL Wave 2 events NEVER exceeds MAX_ACTIVE_VOICES
    const allEvents = createAllWave2SimEvents();
    const mutableCtx = ctx as unknown as { currentTime: number };
    for (let burst = 0; burst < 6; burst += 1) {
      mutableCtx.currentTime += 0.6; // past all cooldowns to stress-test voice cap!
      for (const ev of allEvents) {
        synth.playEvent(ev);
        expect(synth.getActiveVoiceCount()).toBeLessThanOrEqual(MAX_ACTIVE_VOICES);
      }
    }
    expect(synth.getActiveVoiceCount()).toBe(MAX_ACTIVE_VOICES);

    // 5. Verify every single SimEvent type has an explicit positive micro-cooldown
    for (const ev of allEvents) {
      expect(SFX_COOLDOWNS_SEC[ev.type]).toBeGreaterThan(0);
    }

    // 6. Verify AdaptiveMusicEngine tracks active ambient bed & suite cleanly
    const music = new AdaptiveMusicEngine(ctx, dest);
    const state = {
      screen: 'playing',
      player: { submergedRatio: 0 },
      timeOfDay: { phase: 'Night', dayFraction: 0.95 },
    } as SimState;
    music.update(
      state,
      {
        id: 'graveyard_gate',
        musicTrack: 'graveyard',
        biome: 'graveyard',
        trileSet: 'grave',
        hasRain: true,
      } as LevelDef,
      0.05,
    );
    expect(music.getCurrentSuiteId()).toBe('graveyard');
    expect(music.getCurrentAmbientBed()).toBe('rain');

    music.dispose();
    synth.dispose();
  });
});
