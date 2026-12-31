export type MusicTrackId =
  | 'menu'
  | 'sunburst'
  | 'farm'
  | 'underwater'
  | 'snow'
  | 'haunted'
  | 'neon'
  | 'magma'
  | 'rainbow'
  | 'star'
  | 'victory'
  | 'arena';

type SfxId =
  | 'engine'
  | 'skid'
  | 'nitro'
  | 'jump'
  | 'parachute'
  | 'countdown'
  | 'go'
  | 'coin'
  | 'shoot'
  | 'explosion'
  | 'crash'
  | 'bounce'
  | 'goal'
  | 'thunder'
  | 'goo'
  | 'final_lap'
  | 'finish'
  | 'finish_win'
  | 'tick'
  | 'select'
  | 'rev';

const AUDIO_BASE =
  typeof window !== 'undefined' && window.location.protocol === 'file:'
    ? 'https://shellshock-gp.project-json.workers.dev/audio'
    : '/audio';

const FAST_MUSIC_TRACKS = new Set<MusicTrackId>([
  'sunburst',
  'farm',
  'haunted',
  'rainbow',
]);

// Engine and skid first so real looping driving audio is ready immediately
const ALL_SFX_IDS: readonly SfxId[] = [
  'engine',
  'skid',
  'nitro',
  'jump',
  'parachute',
  'countdown',
  'go',
  'coin',
  'shoot',
  'explosion',
  'crash',
  'bounce',
  'goal',
  'thunder',
  'goo',
  'final_lap',
  'finish',
  'finish_win',
  'tick',
  'select',
  'rev',
];

interface SfxPlayOptions {
  gain?: number;
  rate?: number;
  jitter?: boolean;
  maxDuration?: number;
  fadeOut?: number;
}

interface NoteStep {
  m?: number; // melody midi
  b?: number; // bass midi
  c?: number[]; // chord midi notes
  k?: boolean; // kick
  s?: boolean; // snare
  h?: boolean; // hihat
}

interface SongDef {
  bpm: number;
  melodyWave: OscillatorType;
  bassWave: OscillatorType;
  chordWave: OscillatorType;
  melodyGain: number;
  bassGain: number;
  chordGain: number;
  steps: NoteStep[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Offline synth fallback definitions (used ONLY if MP3 loading fails or errors)
const SONGS: Record<MusicTrackId, SongDef> = {
  menu: {
    bpm: 122,
    melodyWave: 'triangle',
    bassWave: 'sawtooth',
    chordWave: 'sine',
    melodyGain: 0.16,
    bassGain: 0.12,
    chordGain: 0.08,
    steps: [
      { m: 72, b: 48, c: [60, 64, 67, 71], k: true, h: true },
      { m: 74, h: true },
      { m: 76, b: 48, s: true, h: true },
      { m: 79, h: true },
      { m: 81, b: 52, k: true, h: true },
      { m: 79, h: true },
      { m: 76, b: 55, s: true, h: true },
      { m: 74, h: true },
      { m: 72, b: 45, c: [57, 60, 64, 67], k: true, h: true },
      { m: 74, h: true },
      { m: 76, b: 45, s: true, h: true },
      { m: 72, h: true },
      { m: 69, b: 48, k: true, h: true },
      { m: 72, h: true },
      { m: 74, b: 52, s: true, h: true },
      { m: 76, h: true },
      { m: 77, b: 41, c: [53, 57, 60, 64], k: true, h: true },
      { m: 76, h: true },
      { m: 74, b: 41, s: true, h: true },
      { m: 72, h: true },
      { m: 74, b: 45, k: true, h: true },
      { m: 77, h: true },
      { m: 79, b: 48, s: true, h: true },
      { m: 77, h: true },
      { m: 76, b: 43, c: [55, 59, 62, 65], k: true, h: true },
      { m: 74, h: true },
      { m: 72, b: 43, s: true, h: true },
      { m: 71, h: true },
      { m: 74, b: 47, k: true, h: true },
      { m: 76, h: true },
      { m: 79, b: 50, s: true, h: true },
      { m: 74, h: true },
    ],
  },
  sunburst: {
    bpm: 142,
    melodyWave: 'square',
    bassWave: 'triangle',
    chordWave: 'triangle',
    melodyGain: 0.09,
    bassGain: 0.19,
    chordGain: 0.06,
    steps: [
      { m: 76, b: 48, c: [60, 64, 67], k: true, h: true },
      { m: 76, h: true },
      { m: 79, b: 55, s: true, h: true },
      { m: 81, h: true },
      { m: 84, b: 48, k: true, h: true },
      { m: 83, h: true },
      { m: 81, b: 52, s: true, h: true },
      { m: 79, h: true },
      { m: 77, b: 41, c: [53, 57, 60], k: true, h: true },
      { m: 79, h: true },
      { m: 81, b: 48, s: true, h: true },
      { m: 77, h: true },
      { m: 76, b: 41, k: true, h: true },
      { m: 74, h: true },
      { m: 72, b: 45, s: true, h: true },
      { m: 74, h: true },
      { m: 76, b: 45, c: [57, 60, 64], k: true, h: true },
      { m: 79, h: true },
      { m: 81, b: 52, s: true, h: true },
      { m: 83, h: true },
      { m: 84, b: 45, k: true, h: true },
      { m: 81, h: true },
      { m: 79, b: 50, s: true, h: true },
      { m: 76, h: true },
      { m: 74, b: 43, c: [55, 59, 62], k: true, h: true },
      { m: 76, h: true },
      { m: 79, b: 50, s: true, h: true },
      { m: 83, h: true },
      { m: 81, b: 43, k: true, h: true },
      { m: 79, h: true },
      { m: 76, b: 47, s: true, h: true },
      { m: 74, h: true },
    ],
  },
  neon: {
    bpm: 134,
    melodyWave: 'sawtooth',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    melodyGain: 0.085,
    bassGain: 0.14,
    chordGain: 0.06,
    steps: [
      { m: 69, b: 33, c: [57, 60, 64], k: true, h: true },
      { m: 72, b: 33, h: true },
      { m: 76, b: 45, s: true, h: true },
      { m: 79, b: 33, h: true },
      { m: 76, b: 33, k: true, h: true },
      { m: 72, b: 45, h: true },
      { m: 74, b: 33, s: true, h: true },
      { m: 76, b: 45, h: true },
      { m: 77, b: 41, c: [53, 57, 60], k: true, h: true },
      { m: 72, b: 41, h: true },
      { m: 76, b: 53, s: true, h: true },
      { m: 81, b: 41, h: true },
      { m: 79, b: 41, k: true, h: true },
      { m: 76, b: 53, h: true },
      { m: 72, b: 41, s: true, h: true },
      { m: 74, b: 43, h: true },
      { m: 76, b: 36, c: [48, 52, 55], k: true, h: true },
      { m: 79, b: 36, h: true },
      { m: 84, b: 48, s: true, h: true },
      { m: 83, b: 36, h: true },
      { m: 79, b: 36, k: true, h: true },
      { m: 76, b: 48, h: true },
      { m: 74, b: 36, s: true, h: true },
      { m: 72, b: 48, h: true },
      { m: 71, b: 40, c: [52, 56, 59], k: true, h: true },
      { m: 74, b: 40, h: true },
      { m: 76, b: 52, s: true, h: true },
      { m: 80, b: 40, h: true },
      { m: 76, b: 40, k: true, h: true },
      { m: 74, b: 52, h: true },
      { m: 71, b: 40, s: true, h: true },
      { m: 68, b: 52, h: true },
    ],
  },
  magma: {
    bpm: 148,
    melodyWave: 'sawtooth',
    bassWave: 'square',
    chordWave: 'sawtooth',
    melodyGain: 0.085,
    bassGain: 0.11,
    chordGain: 0.04,
    steps: [
      { m: 62, b: 38, c: [50, 53, 57], k: true, h: true },
      { m: 62, b: 38, h: true },
      { m: 65, b: 38, s: true, h: true },
      { m: 67, b: 38, k: true },
      { m: 68, b: 38, k: true, h: true },
      { m: 67, b: 38, h: true },
      { m: 65, b: 41, s: true, h: true },
      { m: 62, b: 40, h: true },
      { m: 69, b: 34, c: [46, 50, 53], k: true, h: true },
      { m: 69, b: 34, h: true },
      { m: 67, b: 34, s: true, h: true },
      { m: 65, b: 34, h: true },
      { m: 64, b: 36, c: [48, 52, 55], k: true, h: true },
      { m: 65, b: 36, h: true },
      { m: 67, b: 36, s: true, h: true },
      { m: 64, b: 36, h: true },
      { m: 74, b: 38, c: [50, 53, 57], k: true, h: true },
      { m: 72, b: 38, h: true },
      { m: 69, b: 38, s: true, h: true },
      { m: 72, b: 38, k: true },
      { m: 74, b: 38, k: true, h: true },
      { m: 76, b: 38, h: true },
      { m: 77, b: 41, s: true, h: true },
      { m: 74, b: 41, h: true },
      { m: 73, b: 33, c: [45, 49, 52], k: true, h: true },
      { m: 69, b: 33, h: true },
      { m: 76, b: 33, s: true, h: true },
      { m: 73, b: 33, h: true },
      { m: 70, b: 34, k: true, h: true },
      { m: 69, b: 33, h: true },
      { m: 67, b: 31, s: true, h: true },
      { m: 64, b: 33, h: true },
    ],
  },
  rainbow: {
    bpm: 152,
    melodyWave: 'triangle',
    bassWave: 'sawtooth',
    chordWave: 'sine',
    melodyGain: 0.16,
    bassGain: 0.11,
    chordGain: 0.08,
    steps: [
      { m: 79, b: 48, c: [60, 64, 67, 71], k: true, h: true },
      { m: 84, h: true },
      { m: 88, b: 52, s: true, h: true },
      { m: 86, h: true },
      { m: 84, b: 55, k: true, h: true },
      { m: 79, h: true },
      { m: 83, b: 52, s: true, h: true },
      { m: 86, h: true },
      { m: 81, b: 45, c: [57, 60, 64, 69], k: true, h: true },
      { m: 84, h: true },
      { m: 88, b: 48, s: true, h: true },
      { m: 84, h: true },
      { m: 79, b: 52, k: true, h: true },
      { m: 81, h: true },
      { m: 83, b: 48, s: true, h: true },
      { m: 79, h: true },
      { m: 77, b: 41, c: [53, 57, 60, 64], k: true, h: true },
      { m: 81, h: true },
      { m: 84, b: 45, s: true, h: true },
      { m: 88, h: true },
      { m: 89, b: 48, k: true, h: true },
      { m: 88, h: true },
      { m: 84, b: 45, s: true, h: true },
      { m: 81, h: true },
      { m: 79, b: 43, c: [55, 59, 62, 67], k: true, h: true },
      { m: 83, h: true },
      { m: 86, b: 47, s: true, h: true },
      { m: 91, h: true },
      { m: 89, b: 50, k: true, h: true },
      { m: 86, h: true },
      { m: 83, b: 47, s: true, h: true },
      { m: 84, h: true },
    ],
  },
  star: {
    bpm: 174,
    melodyWave: 'square',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    melodyGain: 0.1,
    bassGain: 0.14,
    chordGain: 0.06,
    steps: [
      { m: 84, b: 48, k: true, h: true },
      { m: 84, h: true },
      { m: 84, b: 48, s: true, h: true },
      { m: 79, h: true },
      { m: 84, b: 52, k: true, h: true },
      { m: 84, h: true },
      { m: 84, b: 55, s: true, h: true },
      { m: 81, h: true },
      { m: 83, b: 47, k: true, h: true },
      { m: 83, h: true },
      { m: 83, b: 47, s: true, h: true },
      { m: 79, h: true },
      { m: 83, b: 50, k: true, h: true },
      { m: 83, h: true },
      { m: 83, b: 55, s: true, h: true },
      { m: 79, h: true },
    ],
  },
  victory: {
    bpm: 132,
    melodyWave: 'triangle',
    bassWave: 'triangle',
    chordWave: 'sine',
    melodyGain: 0.16,
    bassGain: 0.16,
    chordGain: 0.09,
    steps: [
      { m: 72, b: 48, c: [60, 64, 67], k: true, h: true },
      { m: 76, h: true },
      { m: 79, b: 55, s: true, h: true },
      { m: 84, h: true },
      { m: 84, b: 48, k: true, h: true },
      { m: 83, h: true },
      { m: 81, b: 53, s: true, h: true },
      { m: 79, h: true },
      { m: 81, b: 41, c: [53, 57, 60], k: true, h: true },
      { m: 84, h: true },
      { m: 86, b: 48, s: true, h: true },
      { m: 84, h: true },
      { m: 83, b: 43, c: [55, 59, 62], k: true, h: true },
      { m: 79, h: true },
      { m: 84, b: 48, s: true, h: true },
      { m: 84, h: true },
    ],
  },
  farm: {
    bpm: 136,
    melodyWave: 'triangle',
    bassWave: 'triangle',
    chordWave: 'sine',
    melodyGain: 0.16,
    bassGain: 0.17,
    chordGain: 0.06,
    steps: [
      { m: 79, b: 43, k: true, h: true }, { m: 74, h: true }, { m: 79, b: 50, s: true, h: true }, { m: 83, h: true },
      { m: 86, b: 43, k: true, h: true }, { m: 83, h: true }, { m: 79, b: 47, s: true, h: true }, { m: 74, h: true },
      { m: 81, b: 48, k: true, h: true }, { m: 76, h: true }, { m: 81, b: 55, s: true, h: true }, { m: 84, h: true },
      { m: 83, b: 43, k: true, h: true }, { m: 81, h: true }, { m: 79, b: 50, s: true, h: true }, { m: 76, h: true },
    ],
  },
  underwater: {
    bpm: 120,
    melodyWave: 'sine',
    bassWave: 'triangle',
    chordWave: 'sine',
    melodyGain: 0.18,
    bassGain: 0.16,
    chordGain: 0.08,
    steps: [
      { m: 72, b: 48, c: [60, 64, 67, 71], k: true, h: true }, { m: 76, h: true }, { m: 79, h: true }, { m: 84, h: true },
      { m: 83, b: 45, s: true, h: true }, { m: 79, h: true }, { m: 76, h: true }, { m: 72, h: true },
      { m: 74, b: 41, c: [53, 57, 60, 64], k: true, h: true }, { m: 77, h: true }, { m: 81, h: true }, { m: 79, h: true },
      { m: 76, b: 43, s: true, h: true }, { m: 74, h: true }, { m: 71, h: true }, { m: 74, h: true },
    ],
  },
  snow: {
    bpm: 140,
    melodyWave: 'triangle',
    bassWave: 'triangle',
    chordWave: 'sine',
    melodyGain: 0.15,
    bassGain: 0.16,
    chordGain: 0.08,
    steps: [
      { m: 81, b: 45, k: true, h: true }, { m: 84, h: true }, { m: 88, b: 52, s: true, h: true }, { m: 84, h: true },
      { m: 83, b: 43, k: true, h: true }, { m: 86, h: true }, { m: 88, b: 50, s: true, h: true }, { m: 83, h: true },
      { m: 79, b: 41, k: true, h: true }, { m: 84, h: true }, { m: 86, b: 48, s: true, h: true }, { m: 81, h: true },
      { m: 83, b: 40, k: true, h: true }, { m: 79, h: true }, { m: 81, b: 47, s: true, h: true }, { m: 76, h: true },
    ],
  },
  haunted: {
    bpm: 130,
    melodyWave: 'sawtooth',
    bassWave: 'square',
    chordWave: 'triangle',
    melodyGain: 0.075,
    bassGain: 0.1,
    chordGain: 0.04,
    steps: [
      { m: 69, b: 33, k: true, h: true }, { m: 72, h: true }, { m: 75, b: 33, s: true, h: true }, { m: 76, h: true },
      { m: 75, b: 32, k: true, h: true }, { m: 72, h: true }, { m: 69, b: 32, s: true, h: true }, { m: 68, h: true },
      { m: 71, b: 35, k: true, h: true }, { m: 74, h: true }, { m: 77, b: 35, s: true, h: true }, { m: 76, h: true },
      { m: 74, b: 33, k: true, h: true }, { m: 71, h: true }, { m: 68, b: 40, s: true, h: true }, { m: 69, h: true },
    ],
  },
  arena: {
    bpm: 138,
    melodyWave: 'sawtooth',
    bassWave: 'sawtooth',
    chordWave: 'triangle',
    melodyGain: 0.08,
    bassGain: 0.14,
    chordGain: 0.06,
    steps: [
      { m: 72, b: 36, c: [48, 52, 55], k: true, h: true },
      { m: 75, b: 36, h: true },
      { m: 79, b: 48, s: true, h: true },
      { m: 75, b: 36, h: true },
      { m: 82, b: 39, k: true, h: true },
      { m: 79, b: 39, h: true },
      { m: 75, b: 51, s: true, h: true },
      { m: 74, b: 39, h: true },
      { m: 72, b: 34, c: [46, 50, 53], k: true, h: true },
      { m: 74, b: 34, h: true },
      { m: 77, b: 46, s: true, h: true },
      { m: 74, b: 34, h: true },
      { m: 79, b: 31, k: true, h: true },
      { m: 77, b: 31, h: true },
      { m: 74, b: 43, s: true, h: true },
      { m: 71, b: 31, h: true },
    ],
  },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private outputTrim: GainNode | null = null;
  private activeVoices = 0;
  private readonly maxVoices = 32;

  private masterVolume = 0.8;
  private musicVolume = 0.65;
  private sfxVolume = 0.85;
  private duckFactor = 1.0;
  private duckTimer: number | null = null;
  private muted = false;

  // Track state
  private currentTrack: MusicTrackId | null = null;
  private overrideTrack: MusicTrackId | null = null;
  private finalLapMode = false;

  // Streaming MP3 music state
  private musicEl: HTMLAudioElement | null = null;
  private activeMusicUrl: string | null = null;
  private failedMusicUrls = new Set<string>();
  private savedBaseTimes = new Map<MusicTrackId, number>();
  private musicVolTimer: number | null = null;
  private currentMusicElVol = 0;

  // Offline synth music fallback scheduler
  private stepIdx = 0;
  private nextStepTime = 0;
  private schedulerTimer: number | null = null;

  // Decoded SFX buffers (lazy-loaded after unlock)
  private sfxBuffers = new Map<SfxId, AudioBuffer>();
  private failedSfx = new Set<SfxId>();
  private sfxPreloadStarted = false;

  // Continuous real looping engine & drift skid
  private engineActive = false;
  private engineSource: AudioBufferSourceNode | null = null;
  private engineBufGain: GainNode | null = null;
  private skidSource: AudioBufferSourceNode | null = null;
  private skidBufGain: GainNode | null = null;
  private lastEngineState = { speedRatio: 0, boosting: false, drifting: false, paused: false };

  // Fallback oscillator engine (used ONLY if engine.mp3 fails to load)
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Cached white noise buffer for offline synth fallbacks
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.12;
      this.outputTrim = this.ctx.createGain();
      this.outputTrim.gain.value = 0.68;

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.outputTrim);
      this.outputTrim.connect(this.ctx.destination);

      this.createNoiseBuffer();
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.preloadAllSfx();

    if (this.engineActive && !this.engineSource && this.sfxBuffers.has('engine')) {
      this.startRealEngineLoop();
    }
    if (this.engineActive && !this.skidSource && this.sfxBuffers.has('skid')) {
      this.startRealSkidLoop();
    }

    if (this.currentTrack || this.overrideTrack) {
      this.syncMusicPlayback(false);
    }
  }

  public isReady(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  public setVolumes(master: number, music: number, sfx: number, muted: boolean): void {
    this.masterVolume = master;
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  private targetMusicElementVolume(): number {
    if (this.muted) return 0;
    const m = this.masterVolume * this.masterVolume;
    const mu = this.musicVolume * this.musicVolume;
    return Math.max(0, Math.min(1, m * mu * this.duckFactor));
  }

  public duckMusic(factor = 0.52, durationMs = 650): void {
    this.duckFactor = Math.min(this.duckFactor, Math.max(0.15, Math.min(1, factor)));
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * this.musicVolume * this.duckFactor, this.ctx.currentTime, 0.025);
    }
    this.smoothMusicElementVolume();
    if (this.duckTimer !== null) window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      this.duckFactor = 1.0;
      if (this.ctx && this.musicGain) {
        this.musicGain.gain.setTargetAtTime(this.musicVolume * this.musicVolume, this.ctx.currentTime, 0.14);
      }
      this.smoothMusicElementVolume();
    }, durationMs);
  }

  private applyVolumes(): void {
    if (this.ctx && this.masterGain && this.musicGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      const m = this.muted ? 0 : this.masterVolume * this.masterVolume;
      const mu = this.musicVolume * this.musicVolume * this.duckFactor;
      const sx = this.sfxVolume * this.sfxVolume;
      this.masterGain.gain.setTargetAtTime(m, now, 0.03);
      this.musicGain.gain.setTargetAtTime(mu, now, 0.03);
      this.sfxGain.gain.setTargetAtTime(sx, now, 0.03);
    }
    this.smoothMusicElementVolume();
  }

  private smoothMusicElementVolume(): void {
    if (!this.musicEl) return;
    const target = this.targetMusicElementVolume();
    if (Math.abs(this.currentMusicElVol - target) < 0.005) {
      this.currentMusicElVol = target;
      this.musicEl.volume = target;
      if (this.musicVolTimer !== null) {
        window.clearInterval(this.musicVolTimer);
        this.musicVolTimer = null;
      }
      return;
    }
    if (this.musicVolTimer !== null) return;
    this.musicVolTimer = window.setInterval(() => {
      if (!this.musicEl) {
        if (this.musicVolTimer !== null) {
          window.clearInterval(this.musicVolTimer);
          this.musicVolTimer = null;
        }
        return;
      }
      const tgt = this.targetMusicElementVolume();
      const diff = tgt - this.currentMusicElVol;
      if (Math.abs(diff) <= 0.025) {
        this.currentMusicElVol = tgt;
        this.musicEl.volume = tgt;
        if (this.musicVolTimer !== null) {
          window.clearInterval(this.musicVolTimer);
          this.musicVolTimer = null;
        }
      } else {
        this.currentMusicElVol += diff * 0.28;
        this.musicEl.volume = Math.max(0, Math.min(1, this.currentMusicElVol));
      }
    }, 20);
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private preloadAllSfx(): void {
    if (this.sfxPreloadStarted || !this.ctx) return;
    this.sfxPreloadStarted = true;
    for (const id of ALL_SFX_IDS) {
      this.loadSfxBuffer(id);
    }
  }

  private loadSfxBuffer(id: SfxId): void {
    if (!this.ctx || this.sfxBuffers.has(id) || this.failedSfx.has(id)) return;
    const ctx = this.ctx;
    const url = `${AUDIO_BASE}/sfx/${id}.mp3`;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab.slice(0)))
      .then((buffer) => {
        this.sfxBuffers.set(id, buffer);
        if (id === 'engine' && this.engineActive && !this.engineSource) {
          this.stopFallbackEngineOsc();
          this.startRealEngineLoop();
        } else if (id === 'skid' && this.engineActive && !this.skidSource) {
          this.startRealSkidLoop();
        }
      })
      .catch(() => {
        this.failedSfx.add(id);
        if (id === 'engine' && this.engineActive && !this.engineSource) {
          this.startFallbackEngineOsc();
        }
      });
  }

  private playSfxBuffer(id: SfxId, opts: SfxPlayOptions = {}): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const isPriority = id === 'countdown' || id === 'go' || id === 'finish' || id === 'finish_win' || id === 'goal';
    if (this.activeVoices >= this.maxVoices && !isPriority) return false;
    const buffer = this.sfxBuffers.get(id);
    if (!buffer) return false;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const baseRate = opts.rate ?? 1.0;
    const jitterMult = opts.jitter === false ? 1.0 : 0.95 + Math.random() * 0.1;
    const finalRate = Math.max(0.25, Math.min(4.0, baseRate * jitterMult));
    src.playbackRate.setValueAtTime(finalRate, now);

    const gain = this.ctx.createGain();
    const targetGain = opts.gain ?? 0.7;
    gain.gain.setValueAtTime(targetGain, now);

    src.connect(gain);
    gain.connect(this.sfxGain);

    this.activeVoices += 1;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      gain.disconnect();
    };

    const naturalDur = buffer.duration / finalRate;
    const maxDur = opts.maxDuration;
    if (maxDur !== undefined && maxDur < naturalDur) {
      const fadeDur = Math.min(opts.fadeOut ?? Math.min(0.18, maxDur * 0.35), maxDur * 0.8);
      const fadeStart = now + Math.max(0.01, maxDur - fadeDur);
      gain.gain.setValueAtTime(targetGain, fadeStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + maxDur);
      src.start(now);
      src.stop(now + maxDur + 0.03);
    } else {
      src.start(now);
    }
    return true;
  }

  // ---- Music Playback (MP3 streaming with automatic offline synth fallback) ----
  private getMusicSpec(
    track: MusicTrackId,
    finalLap: boolean,
    isOverride: boolean
  ): { url: string; loop: boolean; rate: number } {
    const useFastVariant =
      finalLap && !isOverride && FAST_MUSIC_TRACKS.has(track);
    const useRateBoost =
      finalLap &&
      !isOverride &&
      !useFastVariant &&
      track !== 'menu' &&
      track !== 'victory' &&
      track !== 'star';
    const fileName = useFastVariant ? `${track}_fast.mp3` : `${track}.mp3`;
    return {
      url: `${AUDIO_BASE}/music/${fileName}`,
      loop: track !== 'victory',
      rate: useRateBoost ? 1.12 : 1.0,
    };
  }

  private ensureMusicElement(): HTMLAudioElement {
    if (this.musicEl) return this.musicEl;
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.volume = 0;
    this.currentMusicElVol = 0;
    el.addEventListener('error', () => {
      if (!this.activeMusicUrl) return;
      this.failedMusicUrls.add(this.activeMusicUrl);
      this.startScheduler();
    });
    this.musicEl = el;
    return el;
  }

  private setElementPitchBehavior(el: HTMLAudioElement, rate: number): void {
    // Allow natural slight pitch-up on final lap rate boost, just like arcade kart racers
    const pitchEl = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    const preserve = rate === 1.0;
    if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = preserve;
    if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = preserve;
    if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = preserve;
    el.playbackRate = rate;
  }

  private syncMusicPlayback(resetTime: boolean): void {
    const activeId = this.overrideTrack ?? this.currentTrack;
    if (!activeId) return;

    const isOverride = this.overrideTrack !== null;
    const spec = this.getMusicSpec(activeId, this.finalLapMode, isOverride);

    // If this MP3 URL previously failed to load/decode, use offline synth fallback
    if (this.failedMusicUrls.has(spec.url)) {
      if (this.musicEl && !this.musicEl.paused) {
        this.musicEl.pause();
      }
      this.activeMusicUrl = spec.url;
      if (this.ctx) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
        this.startScheduler();
      }
      return;
    }

    // Stop synth fallback if running
    this.stopScheduler();

    const el = this.ensureMusicElement();
    const urlChanged = this.activeMusicUrl !== spec.url;

    if (urlChanged) {
      this.activeMusicUrl = spec.url;
      el.src = spec.url;
      el.loop = spec.loop;
      this.setElementPitchBehavior(el, spec.rate);

      if (resetTime || activeId === 'victory') {
        el.currentTime = 0;
      } else if (!isOverride && this.savedBaseTimes.has(activeId)) {
        const saved = this.savedBaseTimes.get(activeId) ?? 0;
        if (saved > 0) {
          const restore = () => {
            if (this.activeMusicUrl === spec.url) {
              try {
                if (!isFinite(el.duration) || saved < el.duration - 0.5) {
                  el.currentTime = saved;
                }
              } catch {}
            }
          };
          if (el.readyState >= 1) restore();
          else el.addEventListener('loadedmetadata', restore, { once: true });
        }
      }
      el.load();
    } else {
      el.loop = spec.loop;
      this.setElementPitchBehavior(el, spec.rate);
      if (resetTime) {
        try {
          el.currentTime = 0;
        } catch {}
      }
    }

    this.smoothMusicElementVolume();

    if (el.paused || urlChanged || resetTime) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
          // NotAllowedError = autoplay gate (retry on unlock); AbortError = interrupted by track switch
          if (name === 'NotAllowedError' || name === 'AbortError') return;
          if (this.activeMusicUrl === spec.url) {
            this.failedMusicUrls.add(spec.url);
            this.startScheduler();
          }
        });
      }
    }
  }

  public playMusic(track: MusicTrackId, finalLap = false): void {
    const prevTrack = this.currentTrack;
    const prevFinal = this.finalLapMode;
    const hadOverride = this.overrideTrack !== null;

    this.currentTrack = track;
    this.finalLapMode = finalLap;
    this.overrideTrack = null;

    const changed = prevTrack !== track || hadOverride || prevFinal !== finalLap;
    if (changed) {
      if (prevTrack !== track) {
        this.savedBaseTimes.delete(track);
        this.stepIdx = 0;
      }
      this.syncMusicPlayback(prevTrack !== track);
    } else if (this.musicEl && this.musicEl.paused) {
      this.syncMusicPlayback(false);
    }
  }

  public setFinalLap(enabled: boolean): void {
    if (this.finalLapMode === enabled) return;
    this.finalLapMode = enabled;
    if (this.currentTrack && !this.overrideTrack) {
      // Save current time when swapping rate-boosted track; fast MP3 variants start cleanly from top
      if (!FAST_MUSIC_TRACKS.has(this.currentTrack) && this.musicEl && !isNaN(this.musicEl.currentTime)) {
        this.savedBaseTimes.set(this.currentTrack, this.musicEl.currentTime);
      } else if (this.currentTrack) {
        this.savedBaseTimes.delete(this.currentTrack);
      }
      this.syncMusicPlayback(FAST_MUSIC_TRACKS.has(this.currentTrack));
    }
  }

  public setMusicOverride(track: MusicTrackId | null): void {
    if (this.overrideTrack === track) return;
    // Save base track playback position when entering override
    if (this.overrideTrack === null && track !== null && this.currentTrack && this.musicEl) {
      if (!isNaN(this.musicEl.currentTime) && this.musicEl.currentTime > 0) {
        this.savedBaseTimes.set(this.currentTrack, this.musicEl.currentTime);
      }
    }
    this.overrideTrack = track;
    this.stepIdx = 0;
    if (track !== null) {
      this.syncMusicPlayback(true);
    } else if (this.currentTrack) {
      this.syncMusicPlayback(false);
    } else {
      this.stopMusic();
    }
  }

  public stopMusic(): void {
    this.currentTrack = null;
    this.overrideTrack = null;
    this.savedBaseTimes.clear();
    this.activeMusicUrl = null;
    this.stopScheduler();
    if (this.musicVolTimer !== null) {
      window.clearInterval(this.musicVolTimer);
      this.musicVolTimer = null;
    }
    if (this.musicEl) {
      try {
        this.musicEl.pause();
        this.musicEl.currentTime = 0;
      } catch {}
    }
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null) return;
    if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.05;
    this.schedulerTimer = window.setInterval(() => this.scheduleSteps(), 25);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private scheduleSteps(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const activeId = this.overrideTrack ?? this.currentTrack;
    if (!activeId) return;
    const song = SONGS[activeId];
    const tempoMult =
      this.finalLapMode && !this.overrideTrack && activeId !== 'menu' && activeId !== 'victory'
        ? 1.15
        : 1.0;
    const pitchShift =
      this.finalLapMode && !this.overrideTrack && activeId !== 'menu' && activeId !== 'victory'
        ? 1
        : 0;
    const stepDur = 60 / (song.bpm * tempoMult) / 2; // 8th note

    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      const step = song.steps[this.stepIdx % song.steps.length];
      const t = this.nextStepTime;
      if (step.m !== undefined) {
        this.playNote(song.melodyWave, midiToFreq(step.m + pitchShift), t, stepDur * 0.88, song.melodyGain, this.musicGain, 2800);
      }
      if (step.b !== undefined) {
        this.playNote(song.bassWave, midiToFreq(step.b + pitchShift), t, stepDur * 0.85, song.bassGain, this.musicGain, 700);
      }
      if (step.c) {
        for (const cn of step.c) {
          this.playNote(song.chordWave, midiToFreq(cn + pitchShift), t, stepDur * 3.4, song.chordGain, this.musicGain, 1600);
        }
      }
      if (step.k) this.playKick(t, 0.22, this.musicGain);
      if (step.s) this.playSnare(t, 0.09, this.musicGain);
      if (step.h) this.playHat(t, 0.035, this.musicGain);

      this.nextStepTime += stepDur;
      this.stepIdx++;
    }
  }

  private playNote(
    type: OscillatorType,
    freq: number,
    startTime: number,
    dur: number,
    peakGain: number,
    dest: AudioNode,
    cutoff = 4000
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playKick(t: number, vol: number, dest: AudioNode): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  private playSnare(t: number, vol: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 0.1);
  }

  private playHat(t: number, vol: number, dest: AudioNode): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 0.04);
  }

  // ---- Continuous Real Looping Engine & Drift Skid Sound ----
  private startRealEngineLoop(): void {
    if (!this.ctx || !this.sfxGain || this.engineSource) return;
    const buffer = this.sfxBuffers.get('engine');
    if (!buffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = 0.68;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.engineSource = src;
    this.engineBufGain = gain;

    const s = this.lastEngineState;
    this.updateEngine(s.speedRatio, s.boosting, s.drifting, s.paused);
  }

  private startRealSkidLoop(): void {
    if (!this.ctx || !this.sfxGain || this.skidSource) return;
    const buffer = this.sfxBuffers.get('skid');
    if (!buffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = 1.0;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(gain);
    gain.connect(this.sfxGain);
    src.start();

    this.skidSource = src;
    this.skidBufGain = gain;

    const s = this.lastEngineState;
    this.updateEngine(s.speedRatio, s.boosting, s.drifting, s.paused);
  }

  private startFallbackEngineOsc(): void {
    if (!this.ctx || !this.sfxGain || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc.frequency.value = 65;
    this.engineOsc2.frequency.value = 130;

    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 380;
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc.start();
    this.engineOsc2.start();
  }

  private stopFallbackEngineOsc(): void {
    try {
      this.engineOsc?.stop();
      this.engineOsc2?.stop();
    } catch {}
    try {
      this.engineOsc?.disconnect();
      this.engineOsc2?.disconnect();
      this.engineFilter?.disconnect();
      this.engineGain?.disconnect();
    } catch {}
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
  }

  public startEngine(): void {
    if (!this.ctx || !this.sfxGain || this.engineActive) return;
    this.engineActive = true;
    this.preloadAllSfx();

    if (this.sfxBuffers.has('engine')) {
      this.startRealEngineLoop();
    } else if (this.failedSfx.has('engine')) {
      this.startFallbackEngineOsc();
    }

    if (this.sfxBuffers.has('skid')) {
      this.startRealSkidLoop();
    }
  }

  public updateEngine(speedRatio: number, boosting: boolean, drifting: boolean, paused: boolean): void {
    this.lastEngineState = { speedRatio, boosting, drifting, paused };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1.6, speedRatio));

    if (this.engineSource && this.engineBufGain) {
      if (paused) {
        this.engineBufGain.gain.setTargetAtTime(0, now, 0.05);
      } else {
        const rate = Math.max(
          0.68,
          Math.min(1.95, 0.68 + s * 0.72 + (boosting ? 0.28 : 0) + (drifting ? 0.06 : 0))
        );
        const vol = 0.14 + Math.min(1, s) * 0.14 + (boosting ? 0.06 : 0);
        this.engineSource.playbackRate.setTargetAtTime(rate, now, 0.05);
        this.engineBufGain.gain.setTargetAtTime(vol, now, 0.06);
      }
    } else if (this.engineOsc && this.engineOsc2 && this.engineFilter && this.engineGain) {
      if (paused) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      } else {
        const base = 58 + s * 95 + (boosting ? 35 : 0) + (drifting ? 14 : 0);
        this.engineOsc.frequency.setTargetAtTime(base, now, 0.05);
        this.engineOsc2.frequency.setTargetAtTime(base * 1.5, now, 0.05);
        this.engineFilter.frequency.setTargetAtTime(boosting ? 920 : 340 + speedRatio * 420, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.055 + Math.min(1, speedRatio) * 0.045, now, 0.06);
      }
    }

    if (this.skidSource && this.skidBufGain) {
      if (paused || !drifting || s < 0.15) {
        this.skidBufGain.gain.setTargetAtTime(0, now, 0.055);
      } else {
        const skidVol = Math.min(0.28, 0.1 + s * 0.14);
        const skidRate = 0.88 + Math.min(1, s) * 0.28;
        this.skidSource.playbackRate.setTargetAtTime(skidRate, now, 0.06);
        this.skidBufGain.gain.setTargetAtTime(skidVol, now, 0.055);
      }
    }
  }

  public stopEngine(): void {
    if (!this.engineActive) return;
    this.engineActive = false;

    try {
      this.engineSource?.stop();
    } catch {}
    try {
      this.engineSource?.disconnect();
      this.engineBufGain?.disconnect();
    } catch {}
    this.engineSource = null;
    this.engineBufGain = null;

    try {
      this.skidSource?.stop();
    } catch {}
    try {
      this.skidSource?.disconnect();
      this.skidBufGain?.disconnect();
    } catch {}
    this.skidSource = null;
    this.skidBufGain = null;

    this.stopFallbackEngineOsc();
  }

  // ---- Sound Effects (real decoded MP3 buffers with graceful synth fallback) ----
  private tone(freqStart: number, freqEnd: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public playUI(kind: 'click' | 'hover' | 'back' | 'select'): void {
    if (!this.ctx || !this.sfxGain) return;
    if (kind === 'hover') {
      if (this.playSfxBuffer('tick', { gain: 0.14, rate: 1.35, maxDuration: 0.1, fadeOut: 0.05 })) return;
      this.tone(680, 740, 0.035, 'sine', 0.04);
    } else if (kind === 'click') {
      if (this.playSfxBuffer('tick', { gain: 0.35, rate: 1.05, maxDuration: 0.16, fadeOut: 0.06 })) return;
      this.tone(520, 780, 0.07, 'triangle', 0.12);
    } else if (kind === 'select') {
      if (this.playSfxBuffer('select', { gain: 0.38, rate: 1.0, maxDuration: 0.38, fadeOut: 0.1 })) return;
      this.tone(587, 880, 0.09, 'triangle', 0.13);
      setTimeout(() => this.tone(880, 1175, 0.12, 'triangle', 0.1), 50);
    } else if (kind === 'back') {
      if (this.playSfxBuffer('tick', { gain: 0.3, rate: 0.72, maxDuration: 0.18, fadeOut: 0.06 })) return;
      this.tone(420, 260, 0.09, 'triangle', 0.1);
    }
  }

  public playCountdown(step: 3 | 2 | 1 | 0): void {
    if (step > 0) {
      if (this.playSfxBuffer('countdown', { gain: 0.65, rate: 1.0, jitter: false })) return;
      this.tone(440, 440, 0.22, 'triangle', 0.22);
    } else {
      if (this.playSfxBuffer('go', { gain: 0.75, rate: 1.0, jitter: false })) return;
      this.tone(880, 880, 0.45, 'sawtooth', 0.16);
      this.tone(1174, 1318, 0.45, 'triangle', 0.18);
    }
  }

  public playCoin(): void {
    if (this.playSfxBuffer('coin', { gain: 0.55, rate: 1.0 })) return;
    this.tone(988, 988, 0.08, 'sine', 0.16);
    setTimeout(() => this.tone(1319, 1319, 0.18, 'sine', 0.18), 65);
  }

  public playHop(): void {
    if (this.playSfxBuffer('jump', { gain: 0.5, rate: 1.0 })) return;
    this.tone(180, 380, 0.09, 'triangle', 0.11);
  }

  public playDriftTier(tier: 1 | 2 | 3): void {
    const rate = tier === 1 ? 0.94 : tier === 2 ? 1.18 : 1.44;
    if (this.playSfxBuffer('select', { gain: 0.34 + tier * 0.06, rate, jitter: false, maxDuration: 0.32, fadeOut: 0.12 })) {
      return;
    }
    const f = tier === 1 ? 520 : tier === 2 ? 720 : 980;
    this.tone(f, f * 1.25, 0.11, 'triangle', 0.14);
  }

  public playBoost(power: 'mini' | 'pad' | 'mushroom' | 'rocket' = 'mini'): void {
    const maxDuration =
      power === 'rocket' ? 2.1 : power === 'mushroom' ? 1.45 : power === 'pad' ? 0.95 : 0.7;
    const rate = power === 'rocket' ? 1.08 : power === 'mushroom' ? 1.0 : power === 'pad' ? 1.12 : 1.04;
    const gain = power === 'rocket' ? 0.65 : power === 'mushroom' ? 0.58 : 0.46;
    if (this.playSfxBuffer('nitro', { gain, rate, maxDuration, fadeOut: maxDuration * 0.4 })) return;
    const dur = power === 'mushroom' || power === 'rocket' ? 0.45 : 0.28;
    this.tone(240, 920, dur, 'sawtooth', 0.11);
    this.tone(360, 1280, dur * 0.85, 'triangle', 0.12);
  }

  public playGliderOpen(): void {
    if (this.playSfxBuffer('parachute', { gain: 0.62, rate: 1.0 })) return;
    this.tone(220, 660, 0.28, 'sine', 0.15);
  }

  public playItemTick(): void {
    if (this.playSfxBuffer('tick', { gain: 0.22, rate: 0.9 + Math.random() * 0.45, maxDuration: 0.12, fadeOut: 0.04 })) {
      return;
    }
    this.tone(600 + Math.random() * 500, 720, 0.035, 'square', 0.05);
  }

  public playItemLock(): void {
    if (this.playSfxBuffer('select', { gain: 0.55, rate: 1.08, jitter: false })) return;
    this.tone(784, 784, 0.09, 'triangle', 0.18);
    setTimeout(() => this.tone(1047, 1047, 0.16, 'triangle', 0.2), 70);
  }

  public playShellFire(): void {
    if (this.playSfxBuffer('shoot', { gain: 0.62, rate: 1.0 })) return;
    this.tone(520, 180, 0.16, 'sawtooth', 0.15);
  }

  public playBounce(): void {
    if (this.playSfxBuffer('bounce', { gain: 0.48, rate: 1.0 })) return;
    this.tone(260, 420, 0.07, 'square', 0.09);
  }

  public playHit(): void {
    this.duckMusic(0.65, 420);
    if (this.playSfxBuffer('crash', { gain: 0.68, rate: 1.0 })) return;
    this.tone(320, 80, 0.35, 'sawtooth', 0.22);
    if (this.ctx && this.sfxGain) this.playSnare(this.ctx.currentTime, 0.25, this.sfxGain);
  }

  public playExplosion(): void {
    this.duckMusic(0.50, 700);
    if (this.playSfxBuffer('explosion', { gain: 0.78, rate: 1.0 })) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.55);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.62);
    this.tone(110, 32, 0.5, 'sine', 0.28);
  }

  public playLightning(): void {
    this.duckMusic(0.50, 700);
    if (this.playSfxBuffer('thunder', { gain: 0.78, rate: 1.0 })) return;
    this.playExplosion();
    this.tone(1400, 160, 0.45, 'sawtooth', 0.18);
  }

  public playInk(): void {
    if (this.playSfxBuffer('goo', { gain: 0.65, rate: 1.0 })) return;
    this.tone(240, 95, 0.2, 'sine', 0.2);
    setTimeout(() => this.tone(190, 120, 0.15, 'triangle', 0.15), 80);
  }

  public playLap(isFinal: boolean): void {
    if (isFinal) {
      if (this.playSfxBuffer('final_lap', { gain: 0.75, rate: 1.0, jitter: false })) return;
    } else {
      const a = this.playSfxBuffer('select', { gain: 0.5, rate: 1.1, jitter: false });
      const b = this.playSfxBuffer('coin', { gain: 0.42, rate: 1.0, jitter: false });
      if (a || b) return;
    }
    const notes = isFinal ? [587, 740, 880, 1175] : [523, 659, 784];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, n, 0.14, 'triangle', 0.17), i * 80);
    });
  }

  public playFinish(rank: number): void {
    const id: SfxId = rank <= 3 ? 'finish_win' : 'finish';
    if (this.playSfxBuffer(id, { gain: 0.75, rate: 1.0, jitter: false })) return;
    const seq = rank <= 3 ? [523, 659, 784, 1047, 784, 1047] : [440, 392, 349, 392];
    seq.forEach((n, i) => {
      setTimeout(() => this.tone(n, n, 0.18, 'triangle', 0.19), i * 110);
    });
  }

  public playWrongWay(): void {
    this.tone(280, 220, 0.12, 'sawtooth', 0.08);
  }

  public playStall(): void {
    if (this.playSfxBuffer('rev', { gain: 0.45, rate: 0.62, jitter: false, maxDuration: 0.65, fadeOut: 0.25 })) {
      return;
    }
    this.tone(140, 70, 0.35, 'sawtooth', 0.15);
  }

  public playBallHit(strength = 0.7): void {
    const s = Math.max(0.2, Math.min(1.2, strength));
    if (this.playSfxBuffer('bounce', { gain: Math.min(0.85, 0.35 + s * 0.45), rate: 0.8 + s * 0.35 })) {
      return;
    }
    this.tone(180 * s + 90, 55, 0.16, 'triangle', 0.24 * s);
    this.tone(360, 120, 0.08, 'sine', 0.14 * s);
  }

  public playGoalHorn(): void {
    this.duckMusic(0.50, 700);
    if (this.playSfxBuffer('goal', { gain: 0.8, rate: 1.0, jitter: false, maxDuration: 5.5, fadeOut: 1.2 })) {
      return;
    }
    if (!this.ctx || !this.sfxGain) return;
    // Celebratory stadium brass horn chord + crowd noise swell
    this.tone(130.8, 130.8, 1.35, 'sawtooth', 0.14);
    this.tone(164.8, 164.8, 1.35, 'sawtooth', 0.12);
    this.tone(196.0, 196.0, 1.35, 'sawtooth', 0.13);
    this.tone(261.6, 261.6, 1.25, 'triangle', 0.15);
    this.playExplosion();
  }

  public playDodgeFlip(): void {
    const hopped = this.playSfxBuffer('jump', { gain: 0.52, rate: 1.2 });
    const boosted = this.playSfxBuffer('nitro', { gain: 0.35, rate: 1.18, maxDuration: 0.42, fadeOut: 0.2 });
    if (hopped || boosted) return;
    this.tone(260, 680, 0.18, 'triangle', 0.16);
    this.tone(180, 90, 0.15, 'sawtooth', 0.08);
  }

  public playBoostPad(): void {
    if (this.playSfxBuffer('nitro', { gain: 0.48, rate: 1.18, maxDuration: 0.75, fadeOut: 0.3 })) return;
    this.tone(520, 980, 0.14, 'triangle', 0.13);
    setTimeout(() => this.tone(780, 1260, 0.12, 'sine', 0.11), 50);
  }
}
