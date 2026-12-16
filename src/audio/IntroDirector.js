/**
 * Cinematic black-screen opening director for ECLIPSE: THE AWAKENING.
 * Fades in from black, displays the title card, plays synchronized English narration
 * + subtitles, supports skipping at any time, and unlocks gameplay only when done/skipped.
 */

const INTRO_BEATS = [
  'When the crimson eclipse tore across the sky, the world fell silent within hours.',
  'Ash swallowed the cities, twisted creatures rose from the mist, and humanity scattered into the ruins.',
  'You awaken on the edge of the shattered valley—a blade at your side, and an unknown System echoing in your mind.',
  'Something ancient stalks the meadow ahead. Draw your steel, survive the shadow, and protect those still left behind.',
  'Step into the light before it fades. Welcome to Eclipse: The Awakening.',
];

export class IntroDirector {
  constructor(voiceManager, musicDirector) {
    this.voice = voiceManager;
    this.music = musicDirector;
    this.active = false;
    this.completed = false;
    this.cancelled = false;
    this.runToken = 0;
    this.onCompleteCb = null;

    this.el = document.getElementById('cinematic-intro');
    this.titleEl = document.getElementById('intro-title');
    this.subEl = document.getElementById('intro-subtitle');
    this.skipBtn = document.getElementById('intro-skip');

    if (this.skipBtn) {
      this.skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.skip();
      });
    }

    this.keyHandler = (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        this.skip();
      }
    };
    addEventListener('keydown', this.keyHandler, true);
  }

  setSubtitle(text) {
    if (!this.subEl) return;
    if (!text) {
      this.subEl.textContent = '';
      this.subEl.classList.remove('visible');
      return;
    }
    this.subEl.textContent = text;
    this.subEl.classList.add('visible');
  }

  async start(onComplete) {
    if (this.active) return;
    this.active = true;
    this.completed = false;
    this.cancelled = false;
    this.onCompleteCb = onComplete;
    const token = ++this.runToken;

    this.music?.setState('intro', { fadeSec: 1.4 });

    if (this.el) {
      this.el.classList.remove('hidden', 'fade-out');
      this.el.classList.add('active');
    }
    if (this.titleEl) {
      this.titleEl.classList.remove('revealed');
      requestAnimationFrame(() => {
        if (!this.cancelled) this.titleEl?.classList.add('revealed');
      });
    }

    // Brief black-screen atmospheric lead-in before first narrated line
    await new Promise((r) => setTimeout(r, 900));
    if (this.cancelled || this.runToken !== token) return;

    for (const line of INTRO_BEATS) {
      if (this.cancelled || this.runToken !== token) return;
      await this.voice.speakNarrationLine(line);
      if (this.cancelled || this.runToken !== token) return;
      await new Promise((r) => setTimeout(r, 320));
    }

    if (!this.cancelled && this.runToken === token) {
      this.finish();
    }
  }

  skip() {
    if (!this.active || this.completed) return;
    this.cancelled = true;
    this.runToken++;
    this.voice.stopNarration();
    this.finish();
  }

  finish() {
    if (this.completed) return;
    this.completed = true;
    this.active = false;
    this.voice.stopNarration();
    this.setSubtitle('');

    if (this.el) {
      this.el.classList.add('fade-out');
      setTimeout(() => {
        this.el?.classList.remove('active', 'fade-out');
        this.el?.classList.add('hidden');
      }, 650);
    }

    const cb = this.onCompleteCb;
    this.onCompleteCb = null;
    if (typeof cb === 'function') cb();
  }
}
