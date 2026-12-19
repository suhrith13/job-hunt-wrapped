/* Job Hunt Wrapped — procedural soundtrack.
   Every note is generated live with the Web Audio API, so there is no audio file and nothing to license. */
(function (root) {
  'use strict';
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  // Chords are MIDI note lists, one chord per bar (16 steps).
  const VIBES = {
    lofi: {
      name: 'Lo-fi Study Grind', blurb: 'Dusty beats for refreshing your inbox', bpm: 76, swing: 0.2,
      chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
      kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 10],
      chordHits: [0, 6], keys: 'ep', crackle: true,
      melody: [null, null, 12, null, 10, null, 7, null, null, null, 9, null, 7, null, 4, null]
    },
    chip: {
      name: '8-bit Job Quest', blurb: 'Level 1: apply. Level 2: apply again.', bpm: 138, swing: 0,
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
      kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14],
      arp: 'square', keys: null,
      melody: [12, null, 15, null, 19, null, 17, 15, 12, null, 10, null, 12, null, null, null]
    },
    synth: {
      name: 'Synthwave Rejection Drive', blurb: 'Driving at night after another "unfortunately"', bpm: 100, swing: 0,
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
      kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14],
      pad: true, arp: 'triangle', keys: null, melody: null
    },
    hold: {
      name: 'HR Hold Music', blurb: 'Your application is very important to us', bpm: 96, swing: 0.1,
      chords: [[50, 53, 57, 60, 64], [55, 59, 62, 65], [48, 52, 55, 59, 62], [57, 61, 64, 67]],
      kick: [0, 8], snare: [], rim: [0, 3, 6, 10, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 6, 8, 14], bassFifth: [6, 14],
      chordHits: [0, 3, 8, 11], keys: 'vibe',
      melody: [16, null, null, 14, null, null, 12, null, 11, null, 12, null, 14, null, null, null]
    },
    chai: {
      name: 'Chai Break Hustle', blurb: 'Tabla, a drone and one more application', bpm: 88, swing: 0.08,
      chords: [[50, 57], [50, 57], [50, 57], [50, 57]],
      tabla: ['dha', 'dhin', 'dhin', 'dha', 'dha', 'dhin', 'dhin', 'dha', 'dha', 'tin', 'tin', 'ta', 'ta', 'dhin', 'dhin', 'dha'],
      drone: true, keys: null, pluck: true,
      scale: [62, 64, 66, 69, 71, 74, 76, 78],
      melody: [0, null, 2, null, 3, null, 2, 1, 0, null, null, null, 4, null, 3, null]
    }
  };

  class Music {
    constructor() { this.ctx = null; this.vibe = 'lofi'; this.muted = true; this.timer = null; this.step = 0; this.bar = 0; }

    _init() {
      if (this.ctx) return;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) throw new Error('Web Audio is not supported');
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(ctx.destination);
      this.bus = ctx.createGain(); this.bus.gain.value = 0.55; this.bus.connect(this.master);
      // echo send for space
      this.delay = ctx.createDelay(1); this.fb = ctx.createGain(); this.fb.gain.value = 0.28;
      this.wet = ctx.createGain(); this.wet.gain.value = 0.22;
      this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.wet); this.wet.connect(this.master);
      // shared noise buffer
      const len = ctx.sampleRate; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }

    /** Must be called from a click or tap. Resolves once sound is running. */
    async play(vibe) {
      this._init();
      if (vibe) this.setVibe(vibe);
      this.muted = false;
      const resumed = this.ctx.resume();
      if (!this.timer) { this.next = this.ctx.currentTime + 0.08; this.timer = setInterval(() => this._tick(), 25); }
      await resumed;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(0.9, t + 0.6);
      this.next = Math.max(this.next || 0, this.ctx.currentTime + 0.05);
    }

    mute() {
      this.muted = true;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(0, t + 0.3);
      setTimeout(() => { if (this.muted) { clearInterval(this.timer); this.timer = null; this.ctx.suspend(); } }, 400);
    }

    async toggle() { if (this.muted) await this.play(); else this.mute(); return !this.muted; }

    setVibe(id) {
      if (!VIBES[id]) return;
      this.vibe = id; this.step = 0; this.bar = 0;
      if (this.delay) this.delay.delayTime.value = (60 / VIBES[id].bpm) * 0.75;
    }

    _tick() {
      const v = VIBES[this.vibe]; const sixteenth = 60 / v.bpm / 4;
      while (this.next < this.ctx.currentTime + 0.12) {
        const swing = this.step % 2 ? sixteenth * v.swing : 0;
        this._playStep(v, this.step, this.bar, this.next + swing, sixteenth);
        this.next += sixteenth;
        this.step = (this.step + 1) % 16;
        if (this.step === 0) this.bar = (this.bar + 1) % 4;
      }
    }

    _playStep(v, s, bar, t, dur) {
      const chord = v.chords[bar];
      if (v.kick && v.kick.includes(s)) this.kick(t);
      if (v.snare && v.snare.includes(s)) this.snare(t);
      if (v.hat && v.hat.includes(s)) this.hat(t, s % 4 === 2 ? 0.07 : 0.045);
      if (v.rim && v.rim.includes(s)) this.rim(t);
      if (v.bass && v.bass.includes(s)) {
        const root = chord[0] - 24 + ((v.bassFifth && v.bassFifth.includes(s)) ? 7 : 0);
        this.tone(mtof(root), t, dur * (v.chip ? 1.6 : 3), v.arp === 'square' ? 'square' : 'sawtooth', 0.16, 500);
      }
      if (v.keys && v.chordHits && v.chordHits.includes(s)) chord.forEach(n => this.keys(mtof(n), t, dur * 7, v.keys));
      if (v.pad && s === 0) chord.forEach(n => { this.tone(mtof(n), t, dur * 16, 'sawtooth', 0.05, 1400, 0.5); this.tone(mtof(n) * 1.004, t, dur * 16, 'sawtooth', 0.04, 1400, 0.5); });
      if (v.arp) { const n = chord[s % chord.length] + 12 + (s >= 8 ? 12 : 0); this.tone(mtof(n), t, dur * 0.9, v.arp, v.arp === 'square' ? 0.05 : 0.06, 3000, 0, true); }
      if (v.melody && v.melody[s] != null) {
        if (v.scale) this.pluck(mtof(v.scale[v.melody[s] % v.scale.length] + (bar === 3 ? 0 : 0)), t);
        else this.tone(mtof(chord[0] + v.melody[s]), t, dur * 2.5, v.arp === 'square' ? 'square' : 'triangle', 0.07, 2400, 0, true);
      }
      if (v.tabla) this.tabla(v.tabla[s], t);
      if (v.drone && s === 0 && bar % 2 === 0) chord.forEach(n => this.tone(mtof(n - 12), t, dur * 32, 'sawtooth', 0.045, 900, 1.5));
      if (v.crackle && Math.random() < 0.35) this.crackle(t + Math.random() * dur);
    }

    // ---------- instruments ----------
    _env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

    tone(freq, t, len, type, vol, cutoff, attack, echo) {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff || 2000;
      o.connect(f); f.connect(g); g.connect(this.bus); if (echo) g.connect(this.delay);
      this._env(g, t, vol, attack || 0.008, len); o.start(t); o.stop(t + (attack || 0) + len + 0.05);
    }
    keys(freq, t, len, kind) {
      const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sine'; o2.type = kind === 'vibe' ? 'sine' : 'triangle'; o.frequency.value = freq; o2.frequency.value = freq * 2;
      const g2 = c.createGain(); g2.gain.value = kind === 'vibe' ? 0.25 : 0.12;
      f.type = 'lowpass'; f.frequency.value = kind === 'vibe' ? 3000 : 1400;
      o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.bus); g.connect(this.delay);
      if (kind === 'vibe') { const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5; lg.gain.value = 0.3; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + len + 0.1); }
      this._env(g, t, 0.055, 0.01, len); o.start(t); o2.start(t); o.stop(t + len + 0.1); o2.stop(t + len + 0.1);
    }
    pluck(freq, t) {
      const c = this.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(freq * 0.985, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
      f.type = 'bandpass'; f.Q.value = 6; f.frequency.setValueAtTime(freq * 4, t); f.frequency.exponentialRampToValueAtTime(freq * 1.5, t + 0.4);
      o.connect(f); f.connect(g); g.connect(this.bus); g.connect(this.delay);
      this._env(g, t, 0.16, 0.004, 0.7); o.start(t); o.stop(t + 0.8);
    }
    kick(t) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      o.connect(g); g.connect(this.bus); this._env(g, t, 0.9, 0.003, 0.32); o.start(t); o.stop(t + 0.4);
    }
    _noise(t, len, type, freq, vol, q) {
      const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise; f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      n.connect(f); f.connect(g); g.connect(this.bus); this._env(g, t, vol, 0.002, len);
      n.start(t, Math.random() * 0.5); n.stop(t + len + 0.05);
    }
    snare(t) { this._noise(t, 0.18, 'bandpass', 1800, 0.35, 0.8); this.tone(190, t, 0.08, 'triangle', 0.12, 2000); }
    hat(t, vol) { this._noise(t, 0.045, 'highpass', 7500, vol); }
    rim(t) { this._noise(t, 0.03, 'bandpass', 3200, 0.22, 4); }
    crackle(t) { this._noise(t, 0.008, 'highpass', 3000, 0.03 + Math.random() * 0.04); }
    tabla(bol, t) {
      const c = this.ctx;
      const hit = (f0, f1, len, vol) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6);
        o.connect(g); g.connect(this.bus); this._env(g, t, vol, 0.002, len); o.start(t); o.stop(t + len + 0.05);
      };
      const bayan = () => hit(110, 70, 0.45, 0.5);
      const daya = () => { hit(440, 470, 0.22, 0.22); this._noise(t, 0.02, 'bandpass', 2500, 0.08, 3); };
      if (bol === 'dha' || bol === 'dhin') { bayan(); daya(); }
      else daya();
    }
  }

  root.WrappedMusic = { Music, VIBES };
})(typeof window !== 'undefined' ? window : this);
