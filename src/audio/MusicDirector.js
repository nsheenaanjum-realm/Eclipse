/**
 * Pure Web Audio 7-state adaptive soundtrack director (zero external audio files, smooth crossfades):
 *   - menu:        Main menu — cinematic orchestral atmosphere
 *   - intro:       Story introduction — emotional piano & orchestral strings
 *   - exploration: Peaceful atmospheric valley ambience
 *   - emergency:   Suspenseful low-pulse & minor tension
 *   - combat:      Energetic rhythmic action music
 *   - rescue:      Emotional hopeful major-key uplift
 *   - victory:     Short triumphant quest-completion fanfare (auto-returns to exploration)
 */

const A3 = 220;
const D3 = 146.83;
const midiHz = (semi, base = D3) => base * Math.pow(2, semi / 12);

const MOODS = {
  menu: {
    stepSec: 6.0,
    baseHz: D3,
    prog: [
      { bass: -12, chords: [-5, 0, 3, 7], melody: [12, 15, 19], pad: true, horn: true },       // Dm
      { bass: -16, chords: [-4, 2, 5, 10], melody: [14, 17, 22], pad: true, horn: false },     // Bb
      { bass: -14, chords: [-2, 2, 7, 10], melody: [14, 19, 21], pad: true, horn: true },      // C
      { bass: -17, chords: [-5, 1, 4, 7], melody: [13, 16, 19], pad: true, horn: false },      // A
    ],
  },
  intro: {
    stepSec: 4.5,
    baseHz: D3,
    prog: [
      { bass: -12, chords: [0, 3, 7, 14], piano: [12, 15, 19, 22], strings: true },            // Dm9
      { bass: -16, chords: [-4, 2, 5, 10], piano: [10, 14, 17, 22], strings: true },           // BbMaj7
      { bass: -21, chords: [-9, 0, 3, 7], piano: [12, 15, 19, 24], strings: true },            // Fadd9
      { bass: -14, chords: [-2, 2, 7, 12], piano: [12, 14, 19, 21], strings: true },           // Csus2
    ],
  },
  exploration: {
    stepSec: 7.0,
    baseHz: D3,
    prog: [
      { bass: -12, chords: [0, 2, 7, 12], shimmer: [19, 26] },                                 // Dsus2
      { bass: -21, chords: [-9, -2, 3, 7], shimmer: [15, 22] },                                // Fmaj7
      { bass: -14, chords: [-2, 2, 7, 10], shimmer: [19, 24] },                                // Cadd9
      { bass: -19, chords: [-7, 0, 5, 8], shimmer: [17, 24] },                                 // Gm7
    ],
  },
  emergency: {
    stepSec: 2.0,
    baseHz: D3,
    prog: [
      { bass: -12, chords: [0, 1, 6, 12], pulse: true },                                       // Dm(b9/#11) tension
      { bass: -12, chords: [0, 3, 6, 13], pulse: true },                                       // diminished tension
      { bass: -11, chords: [-11, 1, 5, 12], pulse: true },
      { bass: -13, chords: [-1, 0, 6, 11], pulse: true },
    ],
  },
  combat: {
    stepSec: 1.6,
    baseHz: D3,
    prog: [
      { bass: -12, chords: [0, 7, 12, 15], arp: [12, 15, 19, 24], perc: true },                // Dm drive
      { bass: -16, chords: [-4, 3, 10, 14], arp: [10, 14, 17, 22], perc: true },               // Bb drive
      { bass: -14, chords: [-2, 5, 12, 19], arp: [12, 14, 19, 24], perc: true },               // C drive
      { bass: -17, chords: [-5, 4, 11, 16], arp: [13, 16, 19, 25], perc: true },               // A7 push
    ],
  },
  rescue: {
    stepSec: 4.0,
    baseHz: A3 * 0.5,
    prog: [
      { bass: -9, chords: [0, 4, 7, 11], piano: [12, 16, 19, 23], strings: true },             // F#m/Amaj warmth
      { bass: -7, chords: [2, 6, 9, 14], piano: [14, 18, 21, 26], strings: true },
      { bass: -12, chords: [0, 4, 7, 14], piano: [12, 16, 19, 24], strings: true },
      { bass: -5, chords: [-1, 4, 7, 11], piano: [11, 16, 19, 23], strings: true },
    ],
  },
};

export class MusicDirector {
  constructor(ctx, out, settingsStore) {
    this.ctx = ctx;
    this.settings = settingsStore;
    this.state = null;
    this.returnState = 'exploration';
    this.running = false;
    this.stepIndex = 0;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(out);

    // Light warm filter + single shared hall convolver (3.6s keeps memory & CPU small)
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 5600;
    this.tone.Q.value = 0.35;

    const dry = ctx.createGain();
    dry.gain.value = 0.55;
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.buildImpulse(3.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.58;

    this.tone.connect(dry).connect(this.master);
    this.tone.connect(this.reverb).connect(wet).connect(this.master);

    // Two alternating crossfade buses so mood transitions never clip
    this.buses = [this.createBus(), this.createBus()];
    this.activeBusIdx = 0;
    this.noiseBuffer = this.buildNoise();
    this.nextBeatTime = 0;
    this.timer = null;
    this.victoryReturnTimer = null;

    this.syncVolume();
  }

  createBus() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.tone);
    return { gain: g, state: null };
  }

  buildImpulse(seconds) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += ((Math.random() * 2 - 1) - lp) * 0.14;
        d[i] = lp * Math.pow(1 - i / len, 2.3) * Math.min(1, i / (c.sampleRate * 0.03));
      }
    }
    return buf;
  }

  buildNoise() {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * 0.5);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  syncVolume() {
    const c = this.ctx;
    const now = c.currentTime;
    const target = this.settings.getEffective('music') * 0.34;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(target, now + 0.25);
  }

  start(initialState = 'menu') {
    if (!this.running) {
      this.running = true;
      this.timer = setInterval(() => this.schedule(), 250);
    }
    this.setState(initialState, { fadeSec: 1.4 });
  }

  setState(nextState, { fadeSec = 1.4, returnTo = 'exploration' } = {}) {
    if (!nextState) return;
    if (nextState === 'victory') {
      this.playVictoryFanfare(returnTo);
      return;
    }
    if (this.state === nextState) return;

    if (this.victoryReturnTimer !== null) {
      clearTimeout(this.victoryReturnTimer);
      this.victoryReturnTimer = null;
    }

    this.state = nextState;
    this.stepIndex = 0;
    const now = this.ctx.currentTime;
    this.nextBeatTime = now + 0.08;

    const prev = this.buses[this.activeBusIdx];
    this.activeBusIdx = 1 - this.activeBusIdx;
    const curr = this.buses[this.activeBusIdx];
    curr.state = nextState;

    prev.gain.gain.cancelScheduledValues(now);
    prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
    prev.gain.gain.linearRampToValueAtTime(0, now + fadeSec);

    curr.gain.gain.cancelScheduledValues(now);
    curr.gain.gain.setValueAtTime(curr.gain.gain.value, now);
    curr.gain.gain.linearRampToValueAtTime(1.0, now + fadeSec);

    if (!this.running) {
      this.running = true;
      this.timer = setInterval(() => this.schedule(), 250);
    }
    this.schedule();
  }

  playVictoryFanfare(returnTo = 'exploration') {
    if (this.victoryReturnTimer !== null) {
      clearTimeout(this.victoryReturnTimer);
      this.victoryReturnTimer = null;
    }
    this.state = 'victory';
    const now = this.ctx.currentTime;

    // Duck current bed temporarily
    const active = this.buses[this.activeBusIdx];
    active.gain.gain.cancelScheduledValues(now);
    active.gain.gain.setValueAtTime(active.gain.gain.value, now);
    active.gain.gain.linearRampToValueAtTime(0.18, now + 0.35);

    const fanfareBus = this.ctx.createGain();
    fanfareBus.gain.setValueAtTime(0.95, now);
    fanfareBus.connect(this.tone);

    // Bright D-major triumph motif (D4 - A4 - D5 - F#5 - A5)
    const notes = [
      { f: 293.66, t: 0.05, dur: 0.55, amp: 0.14 },
      { f: 440.0, t: 0.24, dur: 0.55, amp: 0.14 },
      { f: 587.33, t: 0.44, dur: 0.7, amp: 0.15 },
      { f: 739.99, t: 0.66, dur: 1.9, amp: 0.18 },
      { f: 880.0, t: 0.92, dur: 2.3, amp: 0.14 },
    ];
    for (const n of notes) {
      this.playPianoNote(n.f, now + n.t, n.dur, n.amp, fanfareBus);
      this.playWarmTone(n.f * 0.5, now + n.t, n.dur + 0.5, n.amp * 0.42, 'triangle', fanfareBus);
    }
    this.playWarmTone(146.83, now + 0.05, 3.0, 0.16, 'sine', fanfareBus);

    this.victoryReturnTimer = setTimeout(() => {
      this.victoryReturnTimer = null;
      if (this.state === 'victory') {
        this.setState(returnTo, { fadeSec: 1.6 });
      }
    }, 3600);
  }

  playStringPad(freq, t, dur, amp, bright, pan, dest) {
    const c = this.ctx;
    const rel = Math.min(2.6, dur * 0.55);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(360, t);
    lp.frequency.linearRampToValueAtTime(750 + 1300 * bright, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(380, t + dur + rel);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + Math.min(1.8, dur * 0.4));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + rel);

    const p = c.createStereoPanner();
    p.pan.value = pan;
    lp.connect(g).connect(p).connect(dest);

    for (const det of [-8, 0, 8]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = det;
      const og = c.createGain();
      og.gain.value = 0.33;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + dur + rel + 0.08);
    }
  }

  playPianoNote(freq, t, dur, amp, dest, pan = 0) {
    const c = this.ctx;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4800, freq * 6), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.5), t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.014);
    g.gain.exponentialRampToValueAtTime(amp * 0.25, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);

    const p = c.createStereoPanner();
    p.pan.value = pan;

    const o1 = c.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    const o2 = c.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    const g2 = c.createGain();
    g2.gain.value = 0.22;

    o1.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(p).connect(dest);

    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.45);
    o2.stop(t + dur + 0.45);
  }

  playWarmTone(freq, t, dur, amp, type, dest, pan = 0) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + Math.min(0.45, dur * 0.25));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    o.connect(g).connect(p).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.08);
  }

  playPercussionHit(t, strength, dest, high = false) {
    const c = this.ctx;
    if (high) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = c.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2400;
      hp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055 * strength, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      src.connect(hp).connect(g).connect(dest);
      src.start(t);
      src.stop(t + 0.14);
      return;
    }
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(118, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18 * strength, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.24);
  }

  schedule() {
    if (!this.running || !this.state || this.state === 'victory') return;
    const mood = MOODS[this.state];
    if (!mood) return;

    const bus = this.buses[this.activeBusIdx];
    const dest = bus.gain;
    const horizon = this.ctx.currentTime + Math.min(2.2, mood.stepSec);

    while (this.nextBeatTime < horizon) {
      const t = this.nextBeatTime;
      const ch = mood.prog[this.stepIndex % mood.prog.length];
      const dur = mood.stepSec;
      const base = mood.baseHz;

      // Sub / bass foundation
      this.playWarmTone(midiHz(ch.bass, base), t, dur * 0.95, this.state === 'combat' ? 0.15 : 0.11, 'sine', dest);

      if (this.state === 'menu') {
        ch.chords.forEach((s, i) => {
          const pan = (i / (ch.chords.length - 1) - 0.5) * 0.9;
          this.playStringPad(midiHz(s, base), t + i * 0.18, dur, 0.036, 0.65, pan, dest);
        });
        if (ch.horn) {
          this.playStringPad(midiHz(ch.melody[0], base), t + 1.2, dur * 0.72, 0.025, 0.85, -0.25, dest);
        }
      } else if (this.state === 'intro' || this.state === 'rescue') {
        const ampPad = this.state === 'rescue' ? 0.032 : 0.028;
        ch.chords.forEach((s, i) => {
          const pan = (i / (ch.chords.length - 1) - 0.5) * 0.8;
          this.playStringPad(midiHz(s, base), t, dur, ampPad, this.state === 'rescue' ? 0.8 : 0.55, pan, dest);
        });
        ch.piano.forEach((s, i) => {
          const noteT = t + i * (dur / ch.piano.length) * 0.85;
          const pan = ((i % 2) - 0.5) * 0.45;
          this.playPianoNote(midiHz(s, base), noteT, dur * 0.65, 0.085, dest, pan);
        });
      } else if (this.state === 'exploration') {
        ch.chords.forEach((s, i) => {
          const pan = (i / (ch.chords.length - 1) - 0.5) * 1.1;
          this.playStringPad(midiHz(s, base), t + i * 0.35, dur, 0.026, 0.4, pan, dest);
        });
        if (ch.shimmer && this.stepIndex % 2 === 0) {
          this.playWarmTone(midiHz(ch.shimmer[0], base), t + 1.4, dur * 0.65, 0.015, 'sine', dest, 0.45);
          this.playWarmTone(midiHz(ch.shimmer[1], base), t + 2.8, dur * 0.55, 0.012, 'sine', dest, -0.45);
        }
      } else if (this.state === 'emergency') {
        ch.chords.forEach((s, i) => {
          this.playStringPad(midiHz(s, base), t, dur * 0.9, 0.034, 0.5, (i - 1.5) * 0.3, dest);
        });
        // Urgent double heartbeat + high sonar ping
        this.playPercussionHit(t, 1.0, dest, false);
        this.playPercussionHit(t + 0.36, 0.65, dest, false);
        this.playWarmTone(midiHz(ch.chords[3] + 12, base), t + 0.9, 0.38, 0.024, 'sine', dest, 0.35);
      } else if (this.state === 'combat') {
        ch.chords.forEach((s, i) => {
          this.playStringPad(midiHz(s, base), t, dur * 0.92, 0.032, 0.95, (i - 1.5) * 0.35, dest);
        });
        const subStep = dur / 4;
        for (let k = 0; k < 4; k++) {
          const st = t + k * subStep;
          this.playPercussionHit(st, k % 2 === 0 ? 1.0 : 0.6, dest, k % 2 === 1);
          const arpNote = ch.arp[k % ch.arp.length];
          this.playPianoNote(midiHz(arpNote, base), st, subStep * 1.1, 0.072, dest, k % 2 ? 0.3 : -0.3);
        }
      }

      this.stepIndex++;
      this.nextBeatTime = t + dur;
    }
  }

  dispose() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.victoryReturnTimer !== null) {
      clearTimeout(this.victoryReturnTimer);
      this.victoryReturnTimer = null;
    }
  }
}
