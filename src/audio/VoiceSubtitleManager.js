/**
 * Browser SpeechSynthesis manager for:
 *  1) Professional English Story Narrator (with synced subtitle events & safe fallback timer)
 *  2) Distinct synthetic female RPG System Voice (with cooldowns, anti-overlap & deduplication)
 */
export class VoiceSubtitleManager {
  constructor(settingsStore, { onNarrationSubtitle, onSystemSubtitle, onSystemChime } = {}) {
    this.settings = settingsStore;
    this.onNarrationSubtitle = onNarrationSubtitle ?? (() => {});
    this.onSystemSubtitle = onSystemSubtitle ?? (() => {});
    this.onSystemChime = onSystemChime ?? (() => {});

    this.synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.voices = [];
    this.unlocked = false;
    this.narrating = false;
    this.systemSpeaking = false;
    this.currentSystemPriority = 0;

    this.activeNarrationToken = 0;
    this.activeSystemToken = 0;
    this.activeSystemTimer = null;
    this.activeNarrationTimer = null;

    // Cooldown and deduplication maps prevent repeated spam
    this.categoryCooldowns = new Map();
    this.recentMessages = new Map();

    if (this.synth) {
      this.refreshVoices();
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', () => this.refreshVoices());
      } else {
        this.synth.onvoiceschanged = () => this.refreshVoices();
      }
    }
  }

  refreshVoices() {
    if (!this.synth) return;
    try {
      const list = this.synth.getVoices();
      if (Array.isArray(list) && list.length > 0) {
        this.voices = list;
      }
    } catch {
      this.voices = [];
    }
  }

  unlock() {
    this.unlocked = true;
    this.refreshVoices();
    if (!this.synth) return;
    try {
      // Silent zero-volume utterance primes speechSynthesis inside user gesture
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.rate = 1;
      this.synth.speak(u);
      this.synth.cancel();
    } catch {
      // Ignore if browser blocks priming
    }
  }

  pickNarratorVoice() {
    const en = this.voices.filter((v) => /^en/i.test(v.lang));
    if (!en.length) return null;
    const preferred = [
      /natural/i,
      /daniel|george|ryan|guy|arthur|oliver|brian|christopher|eric/i,
      /google uk english male/i,
      /microsoft.*(david|mark|andrew|ryan|george)/i,
      /en-gb|en-us/i,
    ];
    for (const rx of preferred) {
      const hit = en.find((v) => rx.test(`${v.name} ${v.lang}`));
      if (hit) return hit;
    }
    return en[0];
  }

  pickSystemVoice() {
    const en = this.voices.filter((v) => /^en/i.test(v.lang));
    if (!en.length) return null;
    const preferred = [
      /(aria|jenny|sonia|libby|emma|ava|samantha|victoria|karen|zira|hazel|susan|heera|neerja).*natural/i,
      /google uk english female|google us english/i,
      /zira|aria|jenny|samantha|victoria|karen|hazel|libby|sonia|fiona|tessa|serena/i,
      /female|woman/i,
    ];
    for (const rx of preferred) {
      const hit = en.find((v) => rx.test(`${v.name} ${v.lang}`));
      if (hit) return hit;
    }
    // Fallback to a second English voice if available so it differs from Narrator
    const narrator = this.pickNarratorVoice();
    return en.find((v) => v !== narrator) ?? en[0];
  }

  estimateReadMs(text, rate = 1) {
    const words = String(text).trim().split(/\s+/).filter(Boolean).length;
    return Math.max(2400, Math.round(((words / (2.5 * rate)) * 1000) + 900));
  }

  clearNarrationTimer() {
    if (this.activeNarrationTimer !== null) {
      clearTimeout(this.activeNarrationTimer);
      this.activeNarrationTimer = null;
    }
  }

  clearSystemTimer() {
    if (this.activeSystemTimer !== null) {
      clearTimeout(this.activeSystemTimer);
      this.activeSystemTimer = null;
    }
  }

  /**
   * Speaks one cinematic narration line with synchronized subtitle display.
   * Resolves cleanly when utterance finishes, errors, or fallback duration elapses.
   */
  speakNarrationLine(text, { minMs = 2800, maxMs = 14000 } = {}) {
    const token = ++this.activeNarrationToken;
    this.narrating = true;
    this.systemSpeaking = false;
    this.clearNarrationTimer();
    this.clearSystemTimer();
    this.onSystemSubtitle('');
    this.onNarrationSubtitle(text);

    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
    }

    const vol = this.settings.getEffective('narration');
    const estimated = Math.min(maxMs, Math.max(minMs, this.estimateReadMs(text, 0.94)));

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.clearNarrationTimer();
        if (this.activeNarrationToken === token) {
          this.narrating = false;
        }
        resolve();
      };

      // Always arm a maximum safety timer so headless / muted / voice-less browsers never stall
      this.activeNarrationTimer = setTimeout(finish, estimated + 1200);

      if (!this.synth || !this.unlocked || vol <= 0.005) {
        this.clearNarrationTimer();
        this.activeNarrationTimer = setTimeout(finish, estimated);
        return;
      }

      try {
        const utter = new SpeechSynthesisUtterance(text);
        const voice = this.pickNarratorVoice();
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || 'en-US';
        utter.volume = vol;
        utter.rate = 0.94;
        utter.pitch = 0.90;
        utter.onend = () => {
          if (this.activeNarrationToken !== token) return;
          finish();
        };
        utter.onerror = () => {
          if (this.activeNarrationToken !== token) return;
          // Hold subtitle for readable fallback duration when speech output fails
          this.clearNarrationTimer();
          this.activeNarrationTimer = setTimeout(finish, estimated);
        };
        this.synth.speak(utter);
      } catch {
        this.clearNarrationTimer();
        this.activeNarrationTimer = setTimeout(finish, estimated);
      }
    });
  }

  stopNarration() {
    this.activeNarrationToken++;
    this.narrating = false;
    this.clearNarrationTimer();
    this.onNarrationSubtitle('');
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Speaks a short synthetic-female RPG System notification with cooldown & anti-overlap.
   */
  announceSystem(category, text, { priority = 1, cooldownMs = 18000, dedupeMs = 25000 } = {}) {
    if (!text || this.narrating) return false;

    const now = performance.now();
    const lastCat = this.categoryCooldowns.get(category) ?? -Infinity;
    if (now - lastCat < cooldownMs) return false;

    const lastText = this.recentMessages.get(text) ?? -Infinity;
    if (now - lastText < dedupeMs) return false;

    // Prevent lower-priority overlap while System is already speaking
    if (this.systemSpeaking && priority < this.currentSystemPriority) {
      return false;
    }

    const sysToken = ++this.activeSystemToken;
    this.categoryCooldowns.set(category, now);
    this.recentMessages.set(text, now);
    this.systemSpeaking = true;
    this.currentSystemPriority = priority;
    this.clearSystemTimer();

    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
    }

    this.onSystemChime(category);
    this.onSystemSubtitle(text);

    const vol = this.settings.getEffective('system');
    const displayMs = Math.max(3200, this.estimateReadMs(text, 1.05));

    const finish = () => {
      if (this.activeSystemToken !== sysToken) return;
      this.clearSystemTimer();
      this.systemSpeaking = false;
      this.currentSystemPriority = 0;
      this.onSystemSubtitle('');
    };

    this.activeSystemTimer = setTimeout(finish, displayMs + 800);

    if (!this.synth || !this.unlocked || vol <= 0.005) {
      this.clearSystemTimer();
      this.activeSystemTimer = setTimeout(finish, displayMs);
      return true;
    }

    try {
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickSystemVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'en-US';
      utter.volume = vol;
      // Distinct synthetic female cadence
      utter.rate = 1.06;
      utter.pitch = 1.24;
      utter.onend = () => {
        if (this.activeSystemToken !== sysToken) return;
        this.clearSystemTimer();
        this.activeSystemTimer = setTimeout(finish, 450);
      };
      utter.onerror = () => {
        if (this.activeSystemToken !== sysToken) return;
        this.clearSystemTimer();
        this.activeSystemTimer = setTimeout(finish, displayMs);
      };
      this.synth.speak(utter);
    } catch {
      this.clearSystemTimer();
      this.activeSystemTimer = setTimeout(finish, displayMs);
    }
    return true;
  }

  onSettingsChanged() {
    const narVol = this.settings.getEffective('narration');
    const sysVol = this.settings.getEffective('system');
    if (this.synth && narVol <= 0.005 && this.narrating) {
      try {
        this.synth.cancel();
      } catch {
        // Keep subtitle timer advancing
      }
    }
    if (this.synth && sysVol <= 0.005 && this.systemSpeaking) {
      try {
        this.synth.cancel();
      } catch {
        // Keep subtitle timer advancing
      }
    }
  }

  stopAll() {
    this.stopNarration();
    this.clearSystemTimer();
    this.systemSpeaking = false;
    this.currentSystemPriority = 0;
    this.onSystemSubtitle('');
  }
}
