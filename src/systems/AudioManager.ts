/** Named one-shot cues; music is scheduled separately from interface and world sounds. */
export type SfxCue =
  | 'uiClick'
  | 'panelOpen'
  | 'panelClose'
  | 'confirm'
  | 'blocked'
  | 'footstep'
  | 'terminal'
  | 'clock'
  | 'clockOutBell'
  | 'lunchBell'
  | 'dayReport'
  | 'pageTurn';

const MASTER_VOLUME = 0.62;
const DEFAULT_MUSIC_VOLUME = 0.9;
const DEFAULT_EFFECTS_VOLUME = 0.72;

/** Offline procedural soundtrack and effects, mixed through one master bus. */
class AudioManager {
  private context?: AudioContext;
  private master?: GainNode;
  private musicBus?: GainNode;
  private effectsBus?: GainNode;
  private musicFilter?: BiquadFilterNode;
  private reverb?: ConvolverNode;
  private reverbReturn?: GainNode;
  private musicTimer?: number;
  private beat = 0;
  private muted = false;
  private musicLevel = DEFAULT_MUSIC_VOLUME;
  private effectsLevel = DEFAULT_EFFECTS_VOLUME;

  constructor() {
    this.muted = localStorage.getItem('status-blocked-muted') === 'true';
    this.musicLevel = this.readVolume('status-blocked-music-volume', DEFAULT_MUSIC_VOLUME);
    this.effectsLevel = this.readVolume('status-blocked-effects-volume', DEFAULT_EFFECTS_VOLUME);
  }

  get isMuted(): boolean { return this.muted; }
  get musicVolume(): number { return this.musicLevel; }
  get effectsVolume(): number { return this.effectsLevel; }

  setMusicVolume(volume: number): void {
    this.musicLevel = this.clampVolume(volume);
    localStorage.setItem('status-blocked-music-volume', String(this.musicLevel));
    if (this.context && this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicLevel, this.context.currentTime, 0.025);
  }

  setEffectsVolume(volume: number): void {
    this.effectsLevel = this.clampVolume(volume);
    localStorage.setItem('status-blocked-effects-volume', String(this.effectsLevel));
    if (this.context && this.effectsBus) this.effectsBus.gain.setTargetAtTime(this.effectsLevel, this.context.currentTime, 0.025);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    localStorage.setItem('status-blocked-muted', String(muted));
    if (this.context && this.master) this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.context.currentTime, 0.015);
  }

  start(): void {
    if (typeof window === 'undefined' || !window.AudioContext) return;
    if (!this.context) this.create();
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => undefined);
    if (!this.musicTimer) this.startMusic();
  }

  private create(): void {
    const AudioContextClass = window.AudioContext;
    this.context = new AudioContextClass();
    this.master = this.context.createGain();
    this.musicBus = this.context.createGain();
    this.effectsBus = this.context.createGain();
    this.musicFilter = this.context.createBiquadFilter();
    this.reverb = this.context.createConvolver();
    this.reverbReturn = this.context.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER_VOLUME;
    this.musicBus.gain.value = this.musicLevel;
    this.effectsBus.gain.value = this.effectsLevel;
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1450;
    this.musicFilter.Q.value = 0.55;
    this.reverb.buffer = this.makeRoomImpulse(this.context, 1.7, 2.4);
    this.reverbReturn.gain.value = 0.2;
    this.musicBus.connect(this.musicFilter);
    this.musicFilter.connect(this.master);
    this.musicFilter.connect(this.reverb);
    this.reverb.connect(this.reverbReturn);
    this.reverbReturn.connect(this.master);
    this.effectsBus.connect(this.master);
    this.master.connect(this.context.destination);
  }

  private startMusic(): void {
    if (!this.context || !this.musicBus || !this.musicFilter) return;
    const context = this.context;
    const musicBus = this.musicBus;
    const tempo = 66;
    const beatLength = 60 / tempo;
    // Soft electric-piano chords keep the lounge/elevator mood unhurried and slightly hazy.
    const chords = [
      [130.81, 261.63, 329.63, 392, 587.33], // settled opening voicing
      [110, 220, 261.63, 392, 493.88], // gentle minor color
      [87.31, 174.61, 261.63, 349.23, 440], // warm lower voicing
      [98, 196, 246.94, 293.66, 440], // open, unresolved return
    ];
    const melody = [null, 523.25, null, null, 587.33, null, 659.25, null, null, 587.33, null, 493.88, null, null, 440, null];
    const tick = () => {
      if (context.state !== 'running') return;
      const beatInBar = this.beat % 4;
      const chordIndex = Math.floor(this.beat / 4) % chords.length;
      if (beatInBar === 0) {
        chords[chordIndex].slice(1).forEach((frequency, index) => {
          this.tone(frequency, beatLength * 3.7, index === 1 ? 'triangle' : 'sine', 0.009, musicBus, 0, 0.32, (index - 1) * 2);
        });
        this.tone(chords[chordIndex][0], beatLength * 1.7, 'sine', 0.018, musicBus, 0, 0.08);
      } else if (beatInBar === 2) {
        this.tone(chords[chordIndex][0] * 2, beatLength * 1.5, 'sine', 0.009, musicBus, 0, 0.1);
      }
      const melodyNote = melody[this.beat % melody.length];
      if (melodyNote) this.tone(melodyNote, beatLength * 0.72, 'sine', 0.008, musicBus, 0, 0.035, -2);
      this.beat += 1;
    };
    this.musicTimer = window.setInterval(tick, beatLength * 1000);
    tick();
  }

  playSfx(cue: SfxCue): void {
    this.start();
    if (!this.context || !this.effectsBus || this.muted) return;
    const effectsBus = this.effectsBus;
    switch (cue) {
      case 'uiClick':
        this.tone(740, 0.045, 'triangle', 0.018, effectsBus);
        this.noise(0.018, 2200, 0.012, effectsBus);
        break;
      case 'panelOpen':
        this.noise(0.11, 900, 0.012, effectsBus);
        this.tone(392, 0.22, 'sine', 0.018, effectsBus, 0, 0.025);
        this.tone(523.25, 0.28, 'sine', 0.014, effectsBus, 0.045, 0.035);
        break;
      case 'panelClose':
        this.noise(0.075, 700, 0.01, effectsBus);
        this.tone(440, 0.14, 'sine', 0.016, effectsBus, 0, 0.02);
        this.tone(329.63, 0.17, 'sine', 0.012, effectsBus, 0.045, 0.025);
        break;
      case 'confirm':
        [392, 493.88, 587.33].forEach((frequency, index) => this.tone(frequency, 0.22, 'sine', 0.022, effectsBus, index * 0.045, 0.018));
        break;
      case 'blocked':
        this.tone(220, 0.16, 'triangle', 0.025, effectsBus, 0, 0.012);
        this.tone(207.65, 0.2, 'triangle', 0.021, effectsBus, 0.12, 0.02);
        this.noise(0.055, 430, 0.009, effectsBus, 0.1);
        break;
      case 'footstep':
        this.noise(0.055, 240, 0.022, effectsBus);
        this.tone(118, 0.06, 'sine', 0.018, effectsBus, 0, 0.004);
        break;
      case 'terminal':
        this.tone(880, 0.07, 'sine', 0.02, effectsBus, 0, 0.008);
        this.tone(659.25, 0.095, 'sine', 0.015, effectsBus, 0.07, 0.012);
        break;
      case 'clock':
        this.tone(587.33, 0.07, 'sine', 0.018, effectsBus, 0, 0.005);
        this.tone(784, 0.11, 'sine', 0.016, effectsBus, 0.11, 0.008);
        break;
      case 'clockOutBell':
        this.tone(1046.5, 0.72, 'sine', 0.024, effectsBus, 0, 0.006, -3);
        this.tone(1318.5, 0.62, 'sine', 0.014, effectsBus, 0.015, 0.008, 2);
        this.tone(1760, 0.4, 'sine', 0.007, effectsBus, 0.025, 0.01, -2);
        break;
      case 'lunchBell':
        this.tone(880, 0.48, 'sine', 0.02, effectsBus, 0, 0.008, -2);
        this.tone(1174.66, 0.42, 'sine', 0.012, effectsBus, 0.13, 0.01, 2);
        break;
      case 'dayReport':
        [261.63, 329.63, 392, 493.88].forEach((frequency, index) => this.tone(frequency, 0.75, 'sine', 0.018, effectsBus, index * 0.055, 0.12));
        break;
      case 'pageTurn':
        this.noise(0.2, 1150, 0.014, effectsBus);
        this.tone(293.66, 0.12, 'triangle', 0.012, effectsBus, 0.025, 0.018);
        break;
    }
  }

  private tone(frequency: number, duration: number, type: OscillatorType, volume: number, destination: AudioNode, delay = 0, attack = 0.012, detune = 0): void {
    if (!this.context) return;
    const start = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.detune.setValueAtTime(detune, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain); gain.connect(destination);
    oscillator.start(start); oscillator.stop(start + duration + 0.02);
  }

  private noise(duration: number, cutoff: number, volume: number, destination: AudioNode, delay = 0): void {
    if (!this.context) return;
    const length = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) samples[index] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    const start = this.context.currentTime + delay;
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.012, duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter); filter.connect(gain); gain.connect(destination);
    source.start(start); source.stop(start + duration + 0.01);
  }

  private makeRoomImpulse(context: AudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      const tail = 1 - index / length;
      samples[index] = (Math.random() * 2 - 1) * Math.pow(tail, decay);
    }
    return buffer;
  }

  private readVolume(key: string, fallback: number): number {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    const value = Number(stored);
    return Number.isFinite(value) ? this.clampVolume(value) : fallback;
  }

  private clampVolume(volume: number): number {
    return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
  }
}

export const audioManager = new AudioManager();
