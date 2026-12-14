import type { WeaponId } from '../types/game';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private rainGain: GainNode | null = null;
  public muted = false;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.initRainLoop();
  }

  private initRainLoop(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.38;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    src.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.ctx.destination);
    src.start();
  }

  public setRainVolume(volume: number): void {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(this.muted ? 0 : volume, this.ctx.currentTime, 0.3);
  }

  public playNoiseBurst(
    duration: number,
    freq: number,
    q: number,
    gainVal: number,
    type: BiquadFilterType = 'lowpass'
  ): void {
    if (this.muted || !this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  public playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    vol = 0.14
  ): void {
    if (this.muted || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), this.ctx.currentTime + duration);

    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  public gunshot(weaponId: WeaponId): void {
    if (weaponId === 'pistol') {
      this.playNoiseBurst(0.16, 1600, 0.8, 0.34);
      this.playTone(220, 55, 0.11, 'triangle', 0.2);
    } else if (weaponId === 'shotgun') {
      this.playNoiseBurst(0.32, 950, 0.5, 0.52);
      this.playTone(150, 38, 0.22, 'sawtooth', 0.24);
    } else if (weaponId === 'ar') {
      this.playNoiseBurst(0.14, 2100, 0.9, 0.30);
      this.playTone(260, 65, 0.09, 'sawtooth', 0.17);
    } else if (weaponId === 'sniper') {
      this.playNoiseBurst(0.42, 1300, 0.6, 0.58);
      this.playTone(320, 42, 0.28, 'sawtooth', 0.25);
    }
  }

  public melee(heavy = false): void {
    this.playNoiseBurst(heavy ? 0.16 : 0.12, heavy ? 1400 : 2400, 1.4, heavy ? 0.24 : 0.18, 'bandpass');
    this.playTone(heavy ? 260 : 420, heavy ? 95 : 140, 0.12, 'sine', 0.1);
  }

  public reload(): void {
    this.playTone(520, 740, 0.06, 'square', 0.06);
    window.setTimeout(() => this.playTone(680, 920, 0.07, 'square', 0.06), 240);
  }

  public hit(crit: boolean): void {
    this.playTone(crit ? 1400 : 880, crit ? 1900 : 620, 0.07, 'sine', crit ? 0.16 : 0.09);
  }

  public footstep(sprint: boolean): void {
    this.playNoiseBurst(0.055, sprint ? 620 : 420, 1.2, sprint ? 0.08 : 0.045);
  }

  public chime(): void {
    this.playTone(523, 659, 0.18, 'triangle', 0.12);
    window.setTimeout(() => this.playTone(659, 1046, 0.28, 'triangle', 0.12), 140);
  }

  public abilityPulse(): void {
    this.playTone(380, 1180, 0.36, 'sine', 0.18);
    this.playTone(760, 290, 0.42, 'triangle', 0.14);
  }

  public abilityBurst(): void {
    this.playNoiseBurst(0.45, 720, 0.7, 0.42);
    this.playTone(180, 48, 0.48, 'sawtooth', 0.22);
    this.playTone(620, 1420, 0.28, 'sine', 0.15);
  }

  public heal(): void {
    this.playTone(440, 660, 0.18, 'sine', 0.11);
    window.setTimeout(() => this.playTone(660, 880, 0.22, 'sine', 0.11), 130);
    window.setTimeout(() => this.playTone(880, 1320, 0.28, 'triangle', 0.11), 260);
  }

  public explosion(): void {
    this.playNoiseBurst(0.7, 260, 0.5, 0.38);
    this.playTone(85, 28, 0.65, 'sawtooth', 0.2);
  }

  public alarm(): void {
    this.playTone(740, 520, 0.24, 'square', 0.06);
  }

  public bossRoar(): void {
    this.playTone(110, 42, 0.65, 'sawtooth', 0.22);
    this.playNoiseBurst(0.55, 380, 0.9, 0.28);
  }

  public distantRumble(): void {
    this.playNoiseBurst(1.1, 140, 0.7, 0.12);
    this.playTone(62, 34, 0.95, 'sine', 0.08);
  }

  public dispose(): void {
    this.setRainVolume(0);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
