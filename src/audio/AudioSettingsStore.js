const STORAGE_KEY = 'eclipse_audio_settings_v1';

const DEFAULTS = {
  muted: false,
  musicVolume: 0.72,
  narrationVolume: 0.92,
  systemVolume: 0.88,
  sfxVolume: 0.82,
  channelMutes: {
    music: false,
    narration: false,
    system: false,
    sfx: false,
  },
};

function clamp01(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

export class AudioSettingsStore {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULTS);
      const parsed = JSON.parse(raw);
      return {
        muted: Boolean(parsed.muted),
        musicVolume: clamp01(parsed.musicVolume ?? DEFAULTS.musicVolume),
        narrationVolume: clamp01(parsed.narrationVolume ?? DEFAULTS.narrationVolume),
        systemVolume: clamp01(parsed.systemVolume ?? DEFAULTS.systemVolume),
        sfxVolume: clamp01(parsed.sfxVolume ?? DEFAULTS.sfxVolume),
        channelMutes: {
          music: Boolean(parsed.channelMutes?.music),
          narration: Boolean(parsed.channelMutes?.narration),
          system: Boolean(parsed.channelMutes?.system),
          sfx: Boolean(parsed.channelMutes?.sfx),
        },
      };
    } catch {
      return structuredClone(DEFAULTS);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }

  get() {
    return this.state;
  }

  getEffective(channel) {
    if (this.state.muted || this.state.channelMutes[channel]) return 0;
    const key = `${channel}Volume`;
    return clamp01(this.state[key] ?? 1);
  }

  setVolume(channel, value) {
    const key = `${channel}Volume`;
    if (!(key in this.state)) return;
    this.state[key] = clamp01(value);
    if (this.state[key] > 0 && this.state.channelMutes[channel]) {
      this.state.channelMutes[channel] = false;
    }
    this.save();
    this.emit();
  }

  setMuted(muted) {
    this.state.muted = Boolean(muted);
    this.save();
    this.emit();
  }

  toggleMute() {
    this.setMuted(!this.state.muted);
    return this.state.muted;
  }

  toggleChannelMute(channel) {
    if (!(channel in this.state.channelMutes)) return false;
    this.state.channelMutes[channel] = !this.state.channelMutes[channel];
    this.save();
    this.emit();
    return this.state.channelMutes[channel];
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch (err) {
        console.warn('[AudioSettings] listener error:', err);
      }
    }
  }
}
