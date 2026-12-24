// audio.js — Procedural audio for the Hogwarts open-world game.
// Everything is synthesised with WebAudio (oscillators + filtered noise):
// spell effects, ambience, an original orchestral-ish music loop, and
// optional speechSynthesis voice lines. No audio files, no CDN, and every
// method is a safe no-op when AudioContext is unavailable.

const NOTE = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Original melodies (MIDI notes, 0 = rest). Not based on any film theme.
// Each mood: tempo (bpm), scale-root melody over 16 steps, chord roots per bar.
const MOODS = {
  menu: {
    bpm: 72, wave: 'triangle', melodyGain: 0.16, padGain: 0.05,
    melody: [76, 0, 79, 81, 79, 0, 76, 74, 72, 0, 74, 76, 74, 0, 0, 0],
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [57, 60, 64]], bass: [45, 41, 43, 45],
  },
  castle: {
    bpm: 84, wave: 'triangle', melodyGain: 0.14, padGain: 0.045,
    melody: [72, 76, 79, 76, 81, 79, 76, 74, 72, 74, 76, 0, 74, 0, 72, 0],
    chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]], bass: [36, 33, 29, 31],
  },
  forest: {
    bpm: 60, wave: 'sine', melodyGain: 0.13, padGain: 0.06,
    melody: [69, 0, 0, 72, 0, 71, 0, 0, 67, 0, 0, 69, 64, 0, 0, 0],
    chords: [[45, 48, 52], [43, 47, 50], [41, 45, 48], [40, 44, 47]], bass: [33, 31, 29, 28],
  },
  battle: {
    bpm: 132, wave: 'sawtooth', melodyGain: 0.09, padGain: 0.05,
    melody: [62, 62, 65, 62, 69, 67, 65, 62, 60, 60, 64, 60, 67, 65, 64, 62],
    chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [48, 52, 55]], bass: [38, 38, 34, 36],
  },
  quidditch: {
    bpm: 120, wave: 'triangle', melodyGain: 0.15, padGain: 0.04,
    melody: [72, 76, 79, 84, 79, 76, 79, 81, 79, 76, 74, 76, 72, 0, 0, 0],
    chords: [[48, 52, 55], [41, 45, 48], [43, 47, 50], [48, 52, 55]], bass: [36, 29, 31, 36],
  },
};

// Ambience recipe per place: which layers to build.
const AMBIENCE = {
  courtyard:  { wind: 0.05, birds: true },
  greatHall:  { fire: 0.10, wind: 0.012 },
  library:    { fire: 0.05, wind: 0.008 },
  classroom:  { wind: 0.02, birds: true },
  hogsmeade:  { wind: 0.07, birds: true },
  forest:     { wind: 0.09, birds: true, owl: true },
  lake:       { lake: 0.12, wind: 0.04, birds: true },
  quidditch:  { wind: 0.10, birds: true },
  dormitory:  { fire: 0.08, wind: 0.015 },
  corridor:   { wind: 0.025 },
  dungeon:    { drips: true, wind: 0.02 },
  greenhouse: { birds: true, wind: 0.03, lake: 0.03 },
};

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._noiseBuffer = null;
    this._music = null;     // { mood, timer, step, nextTime, gain }
    this._ambience = null;  // { place, nodes:[], timers:[], gain }
    this._utterance = null;
  }

  /** Create/resume the AudioContext. Call from a user gesture (click/key). */
  init() {
    try {
      if (!this.ctx) {
        const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        // Gentle limiter-ish safety: master -> compressor -> destination.
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 6;
        this.master.connect(comp); comp.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    } catch (e) { return false; }
  }

  get ready() { return !!(this.ctx && this.master); }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.ready) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.9, t + 0.08);
    }
    if (this.muted) this.stopSpeech();
  }

  // ---- low-level helpers -------------------------------------------------
  _noise() {
    if (!this._noiseBuffer) {
      const len = this.ctx.sampleRate * 2;
      this._noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this._noiseBuffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { // slightly brown-ish noise, less harsh
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.2;
      }
    }
    return this._noiseBuffer;
  }

  _tone({ freq = 440, freqEnd = null, type = 'sine', dur = 0.3, gain = 0.2, delay = 0, dest = null }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(dest || this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  _noiseBurst({ dur = 0.4, gain = 0.2, delay = 0, filterType = 'bandpass', freq = 1000, freqEnd = null, q = 1, dest = null }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise(); src.loop = true;
    src.playbackRate.value = 0.7 + Math.random() * 0.6;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.05, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  _arp(notes, { step = 0.09, type = 'triangle', gain = 0.18, dur = 0.35 } = {}) {
    notes.forEach((m, i) => this._tone({ freq: NOTE(m), type, dur, gain, delay: i * step }));
  }

  // ---- one-shot effects --------------------------------------------------
  playSpell(spellId) {
    if (!this.ready) return;
    switch (spellId) {
      case 'lumos':
        this._arp([88, 93, 100], { step: 0.07, type: 'sine', gain: 0.14, dur: 0.6 }); break;
      case 'nox':
        this._tone({ freq: 1200, freqEnd: 300, type: 'sine', dur: 0.35, gain: 0.12 }); break;
      case 'wingardiumLeviosa':
        this._tone({ freq: 500, freqEnd: 1500, type: 'sine', dur: 0.7, gain: 0.13 });
        this._arp([79, 84, 88], { step: 0.12, type: 'sine', gain: 0.08, dur: 0.5 }); break;
      case 'expelliarmus':
        this._noiseBurst({ dur: 0.25, gain: 0.22, freq: 2400, freqEnd: 500, q: 2 });
        this._tone({ freq: 900, freqEnd: 180, type: 'square', dur: 0.22, gain: 0.07 }); break;
      case 'stupefy':
        this._tone({ freq: 220, freqEnd: 55, type: 'sawtooth', dur: 0.4, gain: 0.16 });
        this._noiseBurst({ dur: 0.3, gain: 0.18, filterType: 'lowpass', freq: 900, freqEnd: 200 }); break;
      case 'flipendo':
        this._tone({ freq: 300, freqEnd: 90, type: 'triangle', dur: 0.3, gain: 0.2 });
        this._noiseBurst({ dur: 0.18, gain: 0.14, freq: 700, freqEnd: 250 }); break;
      case 'alohomora':
        [0, 0.09, 0.18].forEach((d, i) =>
          this._tone({ freq: 1800 + i * 500, type: 'square', dur: 0.06, gain: 0.05, delay: d }));
        this._arp([76, 81, 88], { step: 0.08, type: 'sine', gain: 0.1, dur: 0.4 }); break;
      case 'incendio':
        this._noiseBurst({ dur: 0.8, gain: 0.26, filterType: 'lowpass', freq: 1600, freqEnd: 300 });
        this._tone({ freq: 140, freqEnd: 60, type: 'sawtooth', dur: 0.6, gain: 0.08 }); break;
      case 'aguamenti':
        this._noiseBurst({ dur: 0.7, gain: 0.2, filterType: 'bandpass', freq: 900, freqEnd: 1800, q: 0.7 }); break;
      case 'accio':
        this._tone({ freq: 1600, freqEnd: 700, type: 'sine', dur: 0.45, gain: 0.12 });
        this._noiseBurst({ dur: 0.4, gain: 0.1, freq: 2000, freqEnd: 800, q: 3 }); break;
      case 'expectoPatronum':
        this._arp([72, 76, 79, 84, 88], { step: 0.13, type: 'sine', gain: 0.16, dur: 1.1 });
        this._tone({ freq: NOTE(48), type: 'triangle', dur: 1.4, gain: 0.1 }); break;
      case 'periculum':
        this._tone({ freq: 700, freqEnd: 2100, type: 'sine', dur: 0.5, gain: 0.14 });
        this._noiseBurst({ dur: 0.3, gain: 0.12, freq: 3000, freqEnd: 1200, delay: 0.35 }); break;
      case 'transfigure':
        this._arp([84, 79, 84, 91], { step: 0.06, type: 'triangle', gain: 0.12, dur: 0.3 }); break;
      case 'avadaKedavra':
        this._tone({ freq: 1600, freqEnd: 80, type: 'sawtooth', dur: 0.7, gain: 0.14 });
        this._noiseBurst({ dur: 0.6, gain: 0.2, filterType: 'highpass', freq: 2500, freqEnd: 600 }); break;
      default: // generic sparkle
        this._arp([81, 86, 93], { step: 0.06, type: 'sine', gain: 0.11, dur: 0.4 });
    }
  }

  playHit() {
    if (!this.ready) return;
    this._tone({ freq: 160, freqEnd: 50, type: 'sine', dur: 0.25, gain: 0.3 });
    this._noiseBurst({ dur: 0.15, gain: 0.16, filterType: 'lowpass', freq: 700, freqEnd: 150 });
  }

  playPickup() {
    if (!this.ready) return;
    this._arp([88, 95], { step: 0.07, type: 'sine', gain: 0.15, dur: 0.3 });
  }

  playQuest() { // little fanfare
    if (!this.ready) return;
    this._arp([72, 76, 79, 84], { step: 0.11, type: 'triangle', gain: 0.18, dur: 0.55 });
    this._tone({ freq: NOTE(48), type: 'triangle', dur: 0.8, gain: 0.12, delay: 0.33 });
    this._tone({ freq: NOTE(60), type: 'triangle', dur: 0.8, gain: 0.1, delay: 0.33 });
  }

  playDoor() {
    if (!this.ready) return;
    // creak: slow sawtooth wobble through a narrow bandpass, then a thud
    this._tone({ freq: 110, freqEnd: 75, type: 'sawtooth', dur: 0.7, gain: 0.05 });
    this._noiseBurst({ dur: 0.65, gain: 0.06, freq: 420, freqEnd: 260, q: 9 });
    this._tone({ freq: 90, freqEnd: 45, type: 'sine', dur: 0.3, gain: 0.22, delay: 0.62 });
  }

  playSplash() {
    if (!this.ready) return;
    this._noiseBurst({ dur: 0.55, gain: 0.22, filterType: 'bandpass', freq: 1400, freqEnd: 500, q: 0.6 });
    this._noiseBurst({ dur: 0.8, gain: 0.1, filterType: 'lowpass', freq: 600, freqEnd: 200, delay: 0.08 });
  }

  playBroom() { // whoosh
    if (!this.ready) return;
    this._noiseBurst({ dur: 0.9, gain: 0.2, freq: 400, freqEnd: 2200, q: 1.6 });
    this._noiseBurst({ dur: 0.7, gain: 0.12, freq: 2200, freqEnd: 500, q: 1.6, delay: 0.55 });
  }

  // ---- ambience ----------------------------------------------------------
  _loopNoise({ filterType = 'lowpass', freq = 400, gain = 0.05, lfoRate = 0.1, lfoDepth = 0, dest }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise(); src.loop = true;
    src.playbackRate.value = 0.5 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = gain;
    const nodes = [src, f, g];
    if (lfoDepth > 0) {
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = lfoRate;
      const lfoGain = this.ctx.createGain(); lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain); lfoGain.connect(f.frequency); lfo.start();
      nodes.push(lfo, lfoGain);
    }
    src.connect(f); f.connect(g); g.connect(dest);
    src.start();
    return nodes;
  }

  _chirp(dest, owl = false) {
    if (!this.ready) return;
    const base = owl ? 380 : 2400 + Math.random() * 1400;
    const n = owl ? 2 : 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      this._tone({
        freq: base, freqEnd: base * (owl ? 0.85 : 1.25),
        type: 'sine', dur: owl ? 0.28 : 0.09, gain: owl ? 0.05 : 0.035,
        delay: i * (owl ? 0.38 : 0.13), dest,
      });
    }
  }

  startAmbience(place) {
    if (!this.ready) return;
    if (this._ambience && this._ambience.place === place) return;
    this.stopAmbience();
    const recipe = AMBIENCE[place] || { wind: 0.04 };
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 1.2);
    gain.connect(this.master);
    const nodes = [gain]; const timers = [];
    try {
      if (recipe.wind) nodes.push(...this._loopNoise({ freq: 320, gain: recipe.wind, lfoRate: 0.07, lfoDepth: 140, dest: gain }));
      if (recipe.lake) nodes.push(...this._loopNoise({ freq: 520, gain: recipe.lake, lfoRate: 0.12, lfoDepth: 220, dest: gain }));
      if (recipe.fire) {
        nodes.push(...this._loopNoise({ freq: 240, gain: recipe.fire, lfoRate: 0.5, lfoDepth: 60, dest: gain }));
        const crackle = () => { // random fire pops
          if (!this._ambience) return;
          this._noiseBurst({ dur: 0.04, gain: 0.05 + Math.random() * 0.07, filterType: 'highpass', freq: 1800, dest: gain });
          timers.push(setTimeout(crackle, 120 + Math.random() * 700));
        };
        crackle();
      }
      if (recipe.birds) {
        const sing = () => {
          if (!this._ambience) return;
          this._chirp(gain, false);
          timers.push(setTimeout(sing, 1800 + Math.random() * 5200));
        };
        timers.push(setTimeout(sing, 600));
      }
      if (recipe.owl) {
        const hoot = () => {
          if (!this._ambience) return;
          this._chirp(gain, true);
          timers.push(setTimeout(hoot, 9000 + Math.random() * 14000));
        };
        timers.push(setTimeout(hoot, 4000));
      }
      if (recipe.drips) {
        const drip = () => {
          if (!this._ambience) return;
          this._tone({ freq: 1400, freqEnd: 700, type: 'sine', dur: 0.12, gain: 0.06, dest: gain });
          timers.push(setTimeout(drip, 1600 + Math.random() * 4200));
        };
        drip();
      }
    } catch (e) { /* ambience is decorative; never throw */ }
    this._ambience = { place, nodes, timers, gain };
  }

  stopAmbience() {
    if (!this._ambience) return;
    const { nodes, timers, gain } = this._ambience;
    this._ambience = null;
    timers.forEach(clearTimeout);
    try {
      const t = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.4);
      setTimeout(() => nodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }), 500);
    } catch (e) { /* ignore */ }
  }

  // ---- music -------------------------------------------------------------
  startMusic(mood = 'castle') {
    if (!this.ready) return;
    const cfg = MOODS[mood] || MOODS.castle;
    if (this._music && this._music.mood === mood) return;
    this.stopMusic();
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 1.5);
    gain.connect(this.master);
    const stepDur = 60 / cfg.bpm / 2; // eighth notes
    const state = { mood, cfg, gain, step: 0, nextTime: this.ctx.currentTime + 0.1, timer: null };
    const schedule = () => {
      if (this._music !== state) return;
      while (state.nextTime < this.ctx.currentTime + 0.35) {
        const delay = Math.max(0, state.nextTime - this.ctx.currentTime);
        const bar = Math.floor(state.step / 16) % 4;
        const idx = state.step % 16;
        const note = cfg.melody[idx];
        if (note) {
          this._tone({ freq: NOTE(note), type: cfg.wave, dur: stepDur * 1.9, gain: cfg.melodyGain, delay, dest: gain });
          this._tone({ freq: NOTE(note + 12), type: 'sine', dur: stepDur * 1.4, gain: cfg.melodyGain * 0.3, delay, dest: gain });
        }
        if (idx === 0) { // pad chord + bass at bar start
          cfg.chords[bar].forEach((m) =>
            this._tone({ freq: NOTE(m), type: 'sine', dur: stepDur * 16, gain: cfg.padGain, delay, dest: gain }));
          this._tone({ freq: NOTE(cfg.bass[bar]), type: 'triangle', dur: stepDur * 8, gain: 0.11, delay, dest: gain });
        }
        if (idx === 8) this._tone({ freq: NOTE(cfg.bass[bar] + 7), type: 'triangle', dur: stepDur * 6, gain: 0.07, delay, dest: gain });
        if (mood === 'battle' && idx % 2 === 0) // drum-ish pulse
          this._noiseBurst({ dur: 0.08, gain: idx % 8 === 0 ? 0.16 : 0.07, filterType: 'lowpass', freq: 300, delay, dest: gain });
        if (mood === 'quidditch' && idx % 4 === 2) // light percussion
          this._noiseBurst({ dur: 0.05, gain: 0.05, filterType: 'highpass', freq: 4000, delay, dest: gain });
        state.step++;
        state.nextTime += stepDur;
      }
      state.timer = setTimeout(schedule, 120);
    };
    this._music = state;
    schedule();
  }

  stopMusic() {
    if (!this._music) return;
    const { timer, gain } = this._music;
    this._music = null;
    clearTimeout(timer);
    try {
      const t = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.5);
      setTimeout(() => { try { gain.disconnect(); } catch (e) {} }, 600);
    } catch (e) { /* ignore */ }
  }

  // ---- speech ------------------------------------------------------------
  /**
   * Speak a line in English via speechSynthesis (if available).
   * voice: { pitch = 1, rate = 1, volume = 1 }. Cancels any current line.
   * Returns true if speech started.
   */
  speak(text, voice = {}) {
    try {
      if (this.muted || !text) return false;
      const synth = (typeof window !== 'undefined') && window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'en-GB';
      u.pitch = Math.min(2, Math.max(0, voice.pitch != null ? voice.pitch : 1));
      u.rate = Math.min(2, Math.max(0.5, voice.rate != null ? voice.rate : 1));
      u.volume = Math.min(1, Math.max(0, voice.volume != null ? voice.volume : 1));
      const voices = synth.getVoices ? synth.getVoices() : [];
      const en = voices.find((v) => /^en[-_]GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang));
      if (en) u.voice = en;
      this._utterance = u;
      synth.speak(u);
      return true;
    } catch (e) { return false; }
  }

  stopSpeech() {
    try {
      const synth = (typeof window !== 'undefined') && window.speechSynthesis;
      if (synth) synth.cancel();
    } catch (e) { /* ignore */ }
    this._utterance = null;
  }

  /** Stop music, ambience and speech. One-shot effects already playing decay naturally. */
  stopAll() {
    this.stopMusic();
    this.stopAmbience();
    this.stopSpeech();
  }
}
