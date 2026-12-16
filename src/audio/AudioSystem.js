import { AudioSettingsStore } from './AudioSettingsStore.js';
import { MusicDirector } from './MusicDirector.js';
import { VoiceSubtitleManager } from './VoiceSubtitleManager.js';
import { IntroDirector } from './IntroDirector.js';

/**
 * Unified non-invasive audio & narration facade for ECLIPSE: THE AWAKENING.
 * Coordinates MusicDirector, VoiceSubtitleManager, IntroDirector, Sfx routing,
 * HUD audio settings panel, and gameplay state transitions without altering core 3D gameplay.
 */
export class AudioSystem {
  constructor(sfx) {
    this.sfx = sfx;
    this.settings = new AudioSettingsStore();
    this.unlocked = false;
    this.gameplayActive = false;
    this.musicStarted = false;
    this.music = null;
    this.rescueLockUntil = 0;

    // Gameplay edge-detection state
    this.prevMonsterState = null;
    this.prevMonsterAlive = true;
    this.prevPlayerAlive = true;

    this.sysSubEl = document.getElementById('system-subtitle');
    this.sysSubTextEl = document.getElementById('system-subtitle-text');
    this.muteBtnEl = document.getElementById('audio-mute-btn');
    this.settingsBtnEl = document.getElementById('audio-settings-btn');
    this.panelEl = document.getElementById('audio-panel');

    this.voice = new VoiceSubtitleManager(this.settings, {
      onNarrationSubtitle: (text) => this.intro?.setSubtitle(text),
      onSystemSubtitle: (text) => this.renderSystemSubtitle(text),
      onSystemChime: (cat) => this.playSystemChime(cat),
    });

    this.intro = new IntroDirector(this.voice, null);

    this.bindUi();
    this.settings.subscribe(() => this.applySettings());
  }

  /**
   * Must be called inside a user click/keydown gesture to satisfy browser autoplay rules.
   */
  unlock(initialMood = 'menu') {
    if (!this.sfx.ctx) {
      this.sfx.start();
    }
    if (this.sfx.ctx?.state === 'suspended') {
      this.sfx.ctx.resume().catch(() => {});
    }
    if (!this.music && this.sfx.ctx) {
      this.music = new MusicDirector(this.sfx.ctx, this.sfx.ctx.destination, this.settings);
      this.intro.music = this.music;
      this.music.start(initialMood);
      this.musicStarted = true;
    } else if (this.music && !this.musicStarted) {
      this.music.start(initialMood);
      this.musicStarted = true;
    }
    this.unlocked = true;
    this.voice.unlock();
    this.applySettings();
  }

  startMenuMusic() {
    this.unlock('menu');
    this.music?.setState('menu', { fadeSec: 1.5 });
  }

  startCinematicIntro(onGameplayReady) {
    this.unlock('intro');
    this.gameplayActive = false;
    this.intro.start(() => {
      this.gameplayActive = true;
      this.music?.setState('exploration', { fadeSec: 1.6 });
      if (typeof onGameplayReady === 'function') onGameplayReady();
      // Announce initial RPG quest activation shortly after gameplay opens
      setTimeout(() => {
        if (this.gameplayActive) {
          this.triggerQuestActivated('Survey the ruined valley and confront the Forest Wraith.');
        }
      }, 900);
    });
  }

  applySettings() {
    const s = this.settings.get();
    if (this.sfx?.master && this.sfx.ctx) {
      const target = this.settings.getEffective('sfx') * 0.55;
      const now = this.sfx.ctx.currentTime;
      this.sfx.master.gain.cancelScheduledValues(now);
      this.sfx.master.gain.setValueAtTime(this.sfx.master.gain.value, now);
      this.sfx.master.gain.linearRampToValueAtTime(target, now + 0.08);
    }
    this.music?.syncVolume();
    this.voice.onSettingsChanged();

    if (this.muteBtnEl) {
      this.muteBtnEl.textContent = s.muted ? 'Audio: Muted' : 'Audio: On';
      this.muteBtnEl.classList.toggle('muted', s.muted);
    }

    for (const ch of ['music', 'narration', 'system', 'sfx']) {
      const slider = document.getElementById(`vol-${ch}`);
      const valLabel = document.getElementById(`vol-${ch}-val`);
      const muteToggle = document.getElementById(`mute-${ch}`);
      const val = Math.round((s[`${ch}Volume`] ?? 1) * 100);
      if (slider && document.activeElement !== slider) slider.value = String(val);
      if (valLabel) valLabel.textContent = `${val}%`;
      if (muteToggle) {
        const isChMuted = s.muted || s.channelMutes[ch];
        muteToggle.classList.toggle('muted', isChMuted);
        muteToggle.textContent = isChMuted ? 'Muted' : 'Mute';
      }
    }
  }

  bindUi() {
    const stopAllMouse = (el) => {
      if (!el) return;
      for (const ev of ['mousedown', 'mouseup', 'click', 'wheel']) {
        el.addEventListener(ev, (e) => e.stopPropagation());
      }
    };

    stopAllMouse(this.muteBtnEl);
    stopAllMouse(this.settingsBtnEl);
    stopAllMouse(this.panelEl);

    if (this.muteBtnEl) {
      this.muteBtnEl.addEventListener('click', () => {
        if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
        const muted = this.settings.toggleMute();
        if (muted) this.voice.stopAll();
      });
    }

    if (this.settingsBtnEl && this.panelEl) {
      this.settingsBtnEl.addEventListener('click', () => {
        if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
        this.panelEl.classList.toggle('open');
      });
    }

    const closeBtn = document.getElementById('audio-close-btn');
    if (closeBtn && this.panelEl) {
      closeBtn.addEventListener('click', () => this.panelEl.classList.remove('open'));
    }

    for (const ch of ['music', 'narration', 'system', 'sfx']) {
      const slider = document.getElementById(`vol-${ch}`);
      const muteBtn = document.getElementById(`mute-${ch}`);
      if (slider) {
        slider.addEventListener('input', (e) => {
          if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
          this.settings.setVolume(ch, Number(e.target.value) / 100);
        });
      }
      if (muteBtn) {
        muteBtn.addEventListener('click', () => {
          if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
          this.settings.toggleChannelMute(ch);
        });
      }
    }

    const masterMuteInPanel = document.getElementById('audio-master-mute');
    if (masterMuteInPanel) {
      masterMuteInPanel.addEventListener('click', () => {
        if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
        const muted = this.settings.toggleMute();
        if (muted) this.voice.stopAll();
      });
    }
  }

  toggleMute() {
    if (!this.unlocked) this.unlock(this.gameplayActive ? 'exploration' : 'menu');
    const muted = this.settings.toggleMute();
    if (muted) this.voice.stopAll();
    return muted;
  }

  renderSystemSubtitle(text) {
    if (!this.sysSubEl || !this.sysSubTextEl) return;
    if (!text) {
      this.sysSubEl.classList.remove('on');
      this.sysSubTextEl.textContent = '';
      return;
    }
    this.sysSubTextEl.textContent = text;
    this.sysSubEl.classList.add('on');
  }

  playSystemChime(category) {
    if (!this.sfx?.ctx || !this.sfx?.master) return;
    const vol = this.settings.getEffective('system');
    if (vol <= 0.005) return;

    const c = this.sfx.ctx;
    const now = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.08 * vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    g.connect(c.destination);

    const freqs =
      category === 'warning'
        ? [880, 622.25]
        : category === 'levelUp' || category === 'rescueComplete'
          ? [659.25, 987.77, 1318.5]
          : [783.99, 1046.5];

    freqs.forEach((f, idx) => {
      const o = c.createOscillator();
      o.type = category === 'warning' ? 'triangle' : 'sine';
      o.frequency.value = f;
      const t0 = now + idx * 0.075;
      o.connect(g);
      o.start(t0);
      o.stop(t0 + 0.24);
    });
  }

  // ---- Semantic RPG Event API ----
  triggerQuestActivated(objectiveText) {
    return this.voice.announceSystem(
      'questActivated',
      `Quest activated. ${objectiveText}`,
      { priority: 2, cooldownMs: 8000 }
    );
  }

  triggerLevelUp(levelLabel = '') {
    const msg = levelLabel
      ? `Combat milestone reached. Level up: ${levelLabel}.`
      : 'Combat milestone reached. Level up complete.';
    return this.voice.announceSystem('levelUp', msg, { priority: 3, cooldownMs: 10000 });
  }

  triggerEnemyDetected(name = 'Forest Wraith') {
    return this.voice.announceSystem(
      'enemyDetected',
      `Warning: Hostile ${name} detected ahead.`,
      { priority: 2, cooldownMs: 26000 }
    );
  }

  triggerCivilianDetected(name = 'Survivor') {
    return this.voice.announceSystem(
      'civilianDetected',
      `${name} detected nearby. Approach to assist.`,
      { priority: 2, cooldownMs: 22000 }
    );
  }

  triggerRescueComplete(name = 'Survivor') {
    this.rescueLockUntil = performance.now() + 7000;
    this.music?.setState('rescue', { fadeSec: 1.2 });
    return this.voice.announceSystem(
      'rescueComplete',
      `${name} secured. Rescue complete.`,
      { priority: 3, cooldownMs: 6000 }
    );
  }

  triggerWarning(message = 'Critical vitality. Evade incoming strikes.') {
    return this.voice.announceSystem('warning', message, { priority: 3, cooldownMs: 22000 });
  }

  setMusicState(state) {
    this.music?.setState(state, { fadeSec: 1.4 });
  }

  /**
   * Reads live player & monster states each frame without mutating gameplay logic.
   */
  update({ player, monster }) {
    if (!this.gameplayActive || !player || !monster || !this.music) return;

    const now = performance.now();
    const hpRatio = player.maxHp > 0 ? player.hp / player.maxHp : 1;
    const lowHp = player.alive && hpRatio <= 0.35;
    const engaged = monster.alive && (monster.state === 'chase' || monster.state === 'attack' || monster.state === 'stagger');

    // Edge events -> RPG System Voice
    if (engaged && this.prevMonsterState === 'roam') {
      this.triggerEnemyDetected('Forest Wraith');
    }
    if (lowHp) {
      this.triggerWarning('Warning: Vital signs critical. Evade incoming attacks.');
    }
    if (this.prevMonsterAlive && !monster.alive) {
      this.music.setState('victory', { returnTo: 'exploration' });
      this.triggerLevelUp('Forest Wraith Defeated');
    }
    if (!this.prevPlayerAlive && player.alive) {
      this.music.setState('exploration', { fadeSec: 1.2 });
    }

    this.prevMonsterState = monster.state;
    this.prevMonsterAlive = monster.alive;
    this.prevPlayerAlive = player.alive;

    // Adaptive Music Mood Resolution (respect active victory fanfare & temporary rescue swell)
    if (this.music.state === 'victory') return;
    if (now < this.rescueLockUntil) {
      this.music.setState('rescue', { fadeSec: 1.2 });
      return;
    }

    const desiredMood = lowHp ? 'emergency' : engaged ? 'combat' : 'exploration';
    this.music.setState(desiredMood, { fadeSec: 1.5 });
  }
}
