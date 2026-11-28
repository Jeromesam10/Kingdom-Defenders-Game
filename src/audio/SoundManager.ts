/**
 * Fully procedural audio: every sound effect and music track is synthesised with the Web Audio API,
 * so the game never references missing audio files. Audio starts after the first user gesture.
 */
export type Sfx =
  | 'click' | 'hover' | 'build' | 'upgrade' | 'sell' | 'error'
  | 'arrow' | 'cannon' | 'magic' | 'frost' | 'poison' | 'lightning' | 'sniper' | 'fire'
  | 'explosion' | 'hit' | 'death' | 'coin' | 'leak' | 'wave' | 'tick' | 'boss' | 'bossDeath'
  | 'meteor' | 'heal' | 'freeze' | 'reinforce' | 'achievement' | 'stomp' | 'breath' | 'summon' | 'clash';

export type Track = 'menu' | 'battle' | 'boss';

interface TrackDef {
  bpm: number;
  chords: number[][];
  melody: (number | null)[];
  drums: boolean;
  bassOct: number;
  lead: OscillatorType;
  arp: boolean;
}

const TRACKS: Record<Track, TrackDef> = {
  menu: {
    bpm: 84,
    // Am - F - C - G (heroic, wistful)
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    melody: [76, null, 74, 72, 74, null, 72, 69, 72, null, 71, 67, 69, null, null, null,
      69, null, 72, 76, 77, null, 76, 72, 74, null, 72, 71, 72, null, null, null],
    drums: false,
    bassOct: -12,
    lead: 'triangle',
    arp: true,
  },
  battle: {
    bpm: 128,
    // Dm - Bb - C - Am (driving)
    chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 48, 52]],
    melody: [74, null, 72, 74, 77, null, 76, 74, 72, null, 70, 72, 74, null, null, null,
      69, null, 72, 74, 76, null, 74, 72, 70, null, 69, 67, 69, null, null, null],
    drums: true,
    bassOct: -12,
    lead: 'square',
    arp: true,
  },
  boss: {
    bpm: 140,
    // Em - C - D - B (tense)
    chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 51, 54]],
    melody: [76, 75, 76, null, 79, null, 76, null, 74, 72, 74, null, 71, null, null, null,
      76, 75, 76, null, 81, null, 79, null, 78, 76, 75, null, 71, null, null, null],
    drums: true,
    bassOct: -24,
    lead: 'sawtooth',
    arp: false,
  },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<Sfx, number>();
  private activeVoices = 0;

  musicVolume = 0.5;
  sfxVolume = 0.7;
  muted = false;

  private currentTrack: Track | null = null;
  private wantedTrack: Track | null = null;
  private schedTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;

  get unlocked(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Must be called from a user gesture handler. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.connect(this.master);
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(this.master);
        const len = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.applyVolumes();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.wantedTrack && this.currentTrack !== this.wantedTrack) this.playMusic(this.wantedTrack);
    } catch {
      this.ctx = null;
    }
  }

  setVolumes(music: number, sfx: number, muted: boolean): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.35, t, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.6, t, 0.02);
  }

  // ------------------------------------------------------------------ synthesis primitives
  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    opts: { slide?: number; attack?: number; delay?: number; dest?: AudioNode; filter?: number } = {},
  ): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t0 + dur);
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node: AudioNode = osc;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(opts.dest ?? this.sfxGain!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    this.activeVoices++;
    osc.onended = () => this.activeVoices--;
  }

  private noise(
    dur: number,
    vol: number,
    freq: number,
    type: BiquadFilterType,
    opts: { slide?: number; delay?: number; q?: number; dest?: AudioNode; attack?: number } = {},
  ): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (opts.slide) f.frequency.exponentialRampToValueAtTime(Math.max(30, opts.slide), t0 + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + (opts.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(opts.dest ?? this.sfxGain!);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
    this.activeVoices++;
    src.onended = () => this.activeVoices--;
  }

  // ------------------------------------------------------------------ sound effects
  play(name: Sfx, volume = 1): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.sfxVolume <= 0) return;
    // throttle repeated sounds so big fights don't become noise
    const now = performance.now();
    const minGap: Partial<Record<Sfx, number>> = {
      arrow: 70, hit: 50, death: 60, coin: 70, magic: 90, frost: 90, poison: 110, cannon: 90,
      explosion: 90, fire: 110, lightning: 90, sniper: 60, hover: 40, clash: 120, tick: 200,
    };
    const last = this.lastPlayed.get(name) ?? 0;
    if (now - last < (minGap[name] ?? 30)) return;
    if (this.activeVoices > 48 && !['click', 'boss', 'wave', 'error', 'achievement'].includes(name)) return;
    this.lastPlayed.set(name, now);
    const v = volume;
    const r = () => 0.92 + Math.random() * 0.16;

    switch (name) {
      case 'click':
        this.tone(660, 0.06, 'triangle', 0.25 * v);
        this.tone(990, 0.05, 'sine', 0.12 * v, { delay: 0.02 });
        break;
      case 'hover':
        this.tone(1200, 0.025, 'sine', 0.05 * v);
        break;
      case 'build':
        this.noise(0.12, 0.3 * v, 600, 'lowpass');
        this.tone(180, 0.15, 'triangle', 0.35 * v, { slide: 120 });
        this.tone(360, 0.1, 'square', 0.08 * v, { delay: 0.08, filter: 1500 });
        break;
      case 'upgrade':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.18 * v, { delay: i * 0.06 }));
        this.noise(0.3, 0.06 * v, 6000, 'highpass', { delay: 0.2 });
        break;
      case 'sell':
        this.tone(900, 0.08, 'square', 0.08 * v, { filter: 3000 });
        this.tone(600, 0.12, 'square', 0.08 * v, { delay: 0.07, filter: 3000 });
        break;
      case 'error':
        this.tone(160, 0.18, 'square', 0.12 * v, { filter: 900 });
        this.tone(120, 0.2, 'square', 0.1 * v, { delay: 0.08, filter: 900 });
        break;
      case 'arrow':
        this.noise(0.09, 0.12 * v, 3500 * r(), 'highpass');
        this.tone(900 * r(), 0.06, 'triangle', 0.05 * v, { slide: 500 });
        break;
      case 'cannon':
        this.noise(0.35, 0.45 * v, 500, 'lowpass', { slide: 120 });
        this.tone(110, 0.3, 'sine', 0.5 * v, { slide: 40 });
        break;
      case 'magic':
        this.tone(520 * r(), 0.22, 'sine', 0.12 * v, { slide: 1300 });
        this.tone(780 * r(), 0.18, 'triangle', 0.07 * v, { slide: 1800, delay: 0.03 });
        break;
      case 'frost':
        this.noise(0.18, 0.08 * v, 6000, 'highpass');
        this.tone(1600 * r(), 0.15, 'sine', 0.08 * v, { slide: 2600 });
        break;
      case 'poison':
        this.tone(320 * r(), 0.12, 'sine', 0.1 * v, { slide: 160 });
        this.tone(260 * r(), 0.1, 'sine', 0.08 * v, { slide: 420, delay: 0.07 });
        break;
      case 'lightning':
        this.noise(0.22, 0.25 * v, 2500, 'bandpass', { q: 0.7 });
        this.tone(90, 0.18, 'sawtooth', 0.12 * v, { slide: 60, filter: 1200 });
        this.noise(0.08, 0.18 * v, 5000, 'highpass', { delay: 0.05 });
        break;
      case 'sniper':
        this.noise(0.14, 0.35 * v, 1800, 'highpass');
        this.tone(220, 0.18, 'square', 0.12 * v, { slide: 50, filter: 1000 });
        break;
      case 'fire':
        this.noise(0.35, 0.18 * v, 900 * r(), 'lowpass', { slide: 2400, attack: 0.05 });
        break;
      case 'explosion':
        this.noise(0.6, 0.4 * v, 700, 'lowpass', { slide: 80 });
        this.tone(90, 0.45, 'sine', 0.4 * v, { slide: 30 });
        break;
      case 'hit':
        this.tone(240 * r(), 0.05, 'square', 0.04 * v, { filter: 1200 });
        break;
      case 'death':
        this.tone(380 * r(), 0.2, 'sawtooth', 0.07 * v, { slide: 90, filter: 1600 });
        this.noise(0.12, 0.06 * v, 900, 'lowpass');
        break;
      case 'coin':
        this.tone(1320, 0.06, 'square', 0.06 * v, { filter: 4000 });
        this.tone(1760, 0.12, 'square', 0.06 * v, { delay: 0.05, filter: 4000 });
        break;
      case 'leak':
        this.tone(220, 0.3, 'square', 0.14 * v, { slide: 70, filter: 1200 });
        this.noise(0.25, 0.15 * v, 400, 'lowpass');
        break;
      case 'wave':
        // war horn
        this.tone(147, 0.9, 'sawtooth', 0.18 * v, { attack: 0.12, filter: 900 });
        this.tone(220, 0.9, 'sawtooth', 0.12 * v, { attack: 0.12, filter: 900 });
        this.tone(294, 0.6, 'sawtooth', 0.08 * v, { attack: 0.1, filter: 1400, delay: 0.45 });
        break;
      case 'tick':
        this.tone(1000, 0.05, 'sine', 0.1 * v);
        break;
      case 'boss':
        this.tone(55, 1.4, 'sawtooth', 0.35 * v, { slide: 38, attack: 0.15, filter: 500 });
        this.tone(82, 1.2, 'sawtooth', 0.2 * v, { slide: 55, attack: 0.2, filter: 400 });
        this.noise(1.2, 0.25 * v, 300, 'lowpass', { attack: 0.2 });
        break;
      case 'bossDeath':
        this.noise(1.6, 0.5 * v, 900, 'lowpass', { slide: 60 });
        this.tone(70, 1.4, 'sine', 0.5 * v, { slide: 25 });
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.14 * v, { delay: 0.6 + i * 0.1 }));
        break;
      case 'meteor':
        this.noise(0.8, 0.25 * v, 300, 'bandpass', { slide: 3000, attack: 0.3 });
        break;
      case 'heal':
        [523, 659, 784, 988, 1175].forEach((f, i) => this.tone(f, 0.35, 'sine', 0.12 * v, { delay: i * 0.07 }));
        break;
      case 'freeze':
        this.noise(0.8, 0.15 * v, 7000, 'highpass', { attack: 0.05 });
        [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.06 * v, { delay: i * 0.08 }));
        break;
      case 'reinforce':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'sawtooth', 0.08 * v, { delay: i * 0.09, filter: 1800 }));
        this.noise(0.3, 0.1 * v, 2000, 'bandpass', { delay: 0.3 });
        break;
      case 'achievement':
        [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.15 * v, { delay: i * 0.09 }));
        this.tone(1319, 0.6, 'sine', 0.1 * v, { delay: 0.4 });
        break;
      case 'stomp':
        this.noise(0.5, 0.5 * v, 250, 'lowpass', { slide: 60 });
        this.tone(60, 0.5, 'sine', 0.6 * v, { slide: 30 });
        break;
      case 'breath':
        this.noise(1.0, 0.35 * v, 600, 'lowpass', { slide: 2500, attack: 0.1 });
        this.tone(80, 0.9, 'sawtooth', 0.15 * v, { slide: 50, filter: 600 });
        break;
      case 'summon':
        this.tone(200, 0.6, 'sawtooth', 0.1 * v, { slide: 600, filter: 1200 });
        this.noise(0.6, 0.12 * v, 1200, 'bandpass', { q: 4 });
        break;
      case 'clash':
        this.noise(0.08, 0.15 * v, 4000, 'bandpass', { q: 3 });
        this.tone(1800 * r(), 0.08, 'square', 0.03 * v, { filter: 5000 });
        break;
    }
  }

  // ------------------------------------------------------------------ music
  playMusic(track: Track): void {
    this.wantedTrack = track;
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.currentTrack === track && this.schedTimer !== null) return;
    this.stopMusic(false);
    this.currentTrack = track;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.schedTimer = window.setInterval(() => this.schedule(), 60);
  }

  stopMusic(clearWanted = true): void {
    if (this.schedTimer !== null) window.clearInterval(this.schedTimer);
    this.schedTimer = null;
    this.currentTrack = null;
    if (clearWanted) this.wantedTrack = null;
  }

  private schedule(): void {
    if (!this.ctx || !this.currentTrack || !this.musicGain) return;
    const def = TRACKS[this.currentTrack];
    const sixteenth = 60 / def.bpm / 4;
    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      this.playStep(def, this.step, this.nextNoteTime, sixteenth);
      this.nextNoteTime += sixteenth;
      this.step++;
    }
  }

  private musicNote(freq: number, t: number, dur: number, type: OscillatorType, vol: number, filter = 2400): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filter;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f);
    f.connect(g);
    g.connect(this.musicGain!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private musicDrum(kind: 'kick' | 'snare' | 'hat', t: number): void {
    const ctx = this.ctx!;
    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.7, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(g);
      g.connect(this.musicGain!);
      osc.start(t);
      osc.stop(t + 0.25);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 7000 : 1800;
    const g = ctx.createGain();
    const dur = kind === 'hat' ? 0.04 : 0.15;
    g.gain.setValueAtTime(kind === 'hat' ? 0.12 : 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private playStep(def: TrackDef, step: number, t: number, s16: number): void {
    const bar = Math.floor(step / 16) % def.chords.length;
    const pos = step % 16;
    const chord = def.chords[bar];
    // pad on bar start
    if (pos === 0) chord.forEach((n) => this.musicNote(midi(n), t, s16 * 15, 'triangle', 0.05, 1200));
    // bass
    if (pos % 4 === 0 || (def.drums && pos % 4 === 3 && pos !== 15 && this.currentTrack === 'boss')) {
      this.musicNote(midi(chord[0] + def.bassOct), t, s16 * 3.2, 'sawtooth', 0.11, 600);
    }
    // arpeggio
    if (def.arp && pos % 2 === 0) {
      const n = chord[(pos / 2) % chord.length] + 12;
      this.musicNote(midi(n), t, s16 * 1.6, 'sine', 0.035, 3000);
    }
    // melody (32 sixteenth-note pairs → 2 bars of eighths)
    if (pos % 2 === 0) {
      const mi = ((step / 2) | 0) % def.melody.length;
      const note = def.melody[mi];
      if (note !== null && Math.floor(step / 64) % 2 === 1) this.musicNote(midi(note), t, s16 * 2.6, def.lead, 0.045, 2600);
    }
    if (def.drums) {
      if (pos % 4 === 0) this.musicDrum('kick', t);
      if (pos === 4 || pos === 12) this.musicDrum('snare', t);
      if (pos % 2 === 1) this.musicDrum('hat', t);
    }
  }

  /** Short one-shot fanfare (stops music). */
  jingle(kind: 'victory' | 'defeat'): void {
    this.stopMusic();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const dest = this.musicGain!;
    if (kind === 'victory') {
      const notes = [523, 659, 784, 1046, 784, 1046, 1319];
      const times = [0, 0.15, 0.3, 0.45, 0.75, 0.9, 1.1];
      notes.forEach((f, i) => this.tone(f, i === notes.length - 1 ? 1.2 : 0.25, 'square', 0.25, { delay: times[i], dest, filter: 3000 }));
      [262, 330, 392].forEach((f) => this.tone(f, 2, 'triangle', 0.2, { delay: 1.1, dest }));
    } else {
      const notes = [392, 370, 349, 330, 311];
      notes.forEach((f, i) => this.tone(f, i === notes.length - 1 ? 1.6 : 0.4, 'sawtooth', 0.2, { delay: i * 0.35, dest, filter: 1200 }));
      [131, 156].forEach((f) => this.tone(f, 2.2, 'triangle', 0.25, { delay: 1.4, dest }));
    }
  }
}
