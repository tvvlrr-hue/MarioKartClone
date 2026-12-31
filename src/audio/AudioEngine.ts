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

// Helper to craft upbeat catchy 32-step (2-bar or 4-bar 8th-note) arcade kart tracks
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

  private masterVolume = 0.8;
  private musicVolume = 0.65;
  private sfxVolume = 0.85;
  private muted = false;

  private currentTrack: MusicTrackId | null = null;
  private overrideTrack: MusicTrackId | null = null;
  private stepIdx = 0;
  private nextStepTime = 0;
  private schedulerTimer: number | null = null;
  private finalLapMode = false;

  // Continuous engine sound
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineActive = false;

  // Cached white noise buffer for drums/explosions
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.createNoiseBuffer();
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.currentTrack && this.schedulerTimer === null) {
      this.startScheduler();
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

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.0;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  public playMusic(track: MusicTrackId, finalLap = false): void {
    this.finalLapMode = finalLap;
    if (this.currentTrack === track && !this.overrideTrack) return;
    this.currentTrack = track;
    this.overrideTrack = null;
    this.stepIdx = 0;
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
      this.startScheduler();
    }
  }

  public setFinalLap(enabled: boolean): void {
    this.finalLapMode = enabled;
  }

  public setMusicOverride(track: MusicTrackId | null): void {
    if (this.overrideTrack === track) return;
    this.overrideTrack = track;
    this.stepIdx = 0;
    if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.04;
  }

  public stopMusic(): void {
    this.currentTrack = null;
    this.overrideTrack = null;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null) return;
    if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.05;
    this.schedulerTimer = window.setInterval(() => this.scheduleSteps(), 25);
  }

  private scheduleSteps(): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const activeId = this.overrideTrack ?? this.currentTrack;
    if (!activeId) return;
    const song = SONGS[activeId];
    const tempoMult = this.finalLapMode && !this.overrideTrack && activeId !== 'menu' && activeId !== 'victory' ? 1.15 : 1.0;
    const pitchShift = this.finalLapMode && !this.overrideTrack && activeId !== 'menu' && activeId !== 'victory' ? 1 : 0;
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

  // ---- Continuous Engine Sound ----
  public startEngine(): void {
    if (!this.ctx || !this.sfxGain || this.engineActive) return;
    this.engineActive = true;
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

  public updateEngine(speedRatio: number, boosting: boolean, drifting: boolean, paused: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineOsc2 || !this.engineFilter || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const base = 58 + Math.max(0, Math.min(1.6, speedRatio)) * 95 + (boosting ? 35 : 0) + (drifting ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(boosting ? 920 : 340 + speedRatio * 420, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.055 + Math.min(1, speedRatio) * 0.045, now, 0.06);
  }

  public stopEngine(): void {
    if (!this.engineActive) return;
    this.engineActive = false;
    try {
      this.engineOsc?.stop();
      this.engineOsc2?.stop();
    } catch {}
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
  }

  // ---- Sound Effects ----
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
    if (kind === 'hover') this.tone(680, 740, 0.035, 'sine', 0.04);
    else if (kind === 'click') this.tone(520, 780, 0.07, 'triangle', 0.12);
    else if (kind === 'select') {
      this.tone(587, 880, 0.09, 'triangle', 0.13);
      setTimeout(() => this.tone(880, 1175, 0.12, 'triangle', 0.1), 50);
    } else if (kind === 'back') this.tone(420, 260, 0.09, 'triangle', 0.1);
  }

  public playCountdown(step: 3 | 2 | 1 | 0): void {
    if (step > 0) this.tone(440, 440, 0.22, 'triangle', 0.22);
    else {
      this.tone(880, 880, 0.45, 'sawtooth', 0.16);
      this.tone(1174, 1318, 0.45, 'triangle', 0.18);
    }
  }

  public playCoin(): void {
    this.tone(988, 988, 0.08, 'sine', 0.16);
    setTimeout(() => this.tone(1319, 1319, 0.18, 'sine', 0.18), 65);
  }

  public playHop(): void {
    this.tone(180, 380, 0.09, 'triangle', 0.11);
  }

  public playDriftTier(tier: 1 | 2 | 3): void {
    const f = tier === 1 ? 520 : tier === 2 ? 720 : 980;
    this.tone(f, f * 1.25, 0.11, 'triangle', 0.14);
  }

  public playBoost(power: 'mini' | 'pad' | 'mushroom' | 'rocket' = 'mini'): void {
    const dur = power === 'mushroom' || power === 'rocket' ? 0.45 : 0.28;
    this.tone(240, 920, dur, 'sawtooth', 0.11);
    this.tone(360, 1280, dur * 0.85, 'triangle', 0.12);
  }

  public playGliderOpen(): void {
    this.tone(220, 660, 0.28, 'sine', 0.15);
  }

  public playItemTick(): void {
    this.tone(600 + Math.random() * 500, 720, 0.035, 'square', 0.05);
  }

  public playItemLock(): void {
    this.tone(784, 784, 0.09, 'triangle', 0.18);
    setTimeout(() => this.tone(1047, 1047, 0.16, 'triangle', 0.2), 70);
  }

  public playShellFire(): void {
    this.tone(520, 180, 0.16, 'sawtooth', 0.15);
  }

  public playBounce(): void {
    this.tone(260, 420, 0.07, 'square', 0.09);
  }

  public playHit(): void {
    this.tone(320, 80, 0.35, 'sawtooth', 0.22);
    if (this.ctx && this.sfxGain) this.playSnare(this.ctx.currentTime, 0.25, this.sfxGain);
  }

  public playExplosion(): void {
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
    this.playExplosion();
    this.tone(1400, 160, 0.45, 'sawtooth', 0.18);
  }

  public playInk(): void {
    this.tone(240, 95, 0.2, 'sine', 0.2);
    setTimeout(() => this.tone(190, 120, 0.15, 'triangle', 0.15), 80);
  }

  public playLap(isFinal: boolean): void {
    const notes = isFinal ? [587, 740, 880, 1175] : [523, 659, 784];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, n, 0.14, 'triangle', 0.17), i * 80);
    });
  }

  public playFinish(rank: number): void {
    const seq = rank <= 3 ? [523, 659, 784, 1047, 784, 1047] : [440, 392, 349, 392];
    seq.forEach((n, i) => {
      setTimeout(() => this.tone(n, n, 0.18, 'triangle', 0.19), i * 110);
    });
  }

  public playWrongWay(): void {
    this.tone(280, 220, 0.12, 'sawtooth', 0.08);
  }

  public playStall(): void {
    this.tone(140, 70, 0.35, 'sawtooth', 0.15);
  }

  public playBallHit(strength = 0.7): void {
    const s = Math.max(0.2, Math.min(1.2, strength));
    this.tone(180 * s + 90, 55, 0.16, 'triangle', 0.24 * s);
    this.tone(360, 120, 0.08, 'sine', 0.14 * s);
  }

  public playGoalHorn(): void {
    if (!this.ctx || !this.sfxGain) return;
    // Celebratory stadium brass horn chord + crowd noise swell
    this.tone(130.8, 130.8, 1.35, 'sawtooth', 0.14);
    this.tone(164.8, 164.8, 1.35, 'sawtooth', 0.12);
    this.tone(196.0, 196.0, 1.35, 'sawtooth', 0.13);
    this.tone(261.6, 261.6, 1.25, 'triangle', 0.15);
    this.playExplosion();
  }

  public playDodgeFlip(): void {
    this.tone(260, 680, 0.18, 'triangle', 0.16);
    this.tone(180, 90, 0.15, 'sawtooth', 0.08);
  }

  public playBoostPad(): void {
    this.tone(520, 980, 0.14, 'triangle', 0.13);
    setTimeout(() => this.tone(780, 1260, 0.12, 'sine', 0.11), 50);
  }
}
