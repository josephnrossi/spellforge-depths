'use strict';
// Procedural Web Audio sound effects + light ambient music. No audio files.
// iOS: the context is created/resumed on the first touch and resumed again whenever the app comes back.
const SETTINGS_KEY = 'spellforge-settings';
const Settings = Object.assign({ sound: true, sfx: 0.8, music: 0.35, aimLines: false, shake: true }, (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } })());
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(Settings)); } catch (e) { } Sound.applyVolume(); }
const Sound = {
  ctx: null, master: null, sfxBus: null, musicBus: null, noiseBuf: null, last: {}, played: 0, voices: 0, loops: {}, nextNote: 0, drone: null,
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
        const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
        this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(comp);
        this.musicBus = this.ctx.createGain(); this.musicBus.connect(comp);
        const n = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, n, n); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.applyVolume();
      }
      if (this.ctx.state === 'running' && this.unlocked) return;
      this.ctx.resume(); this.unlocked = true;
      // iOS needs a sound started inside the gesture to fully unlock
      const b = this.ctx.createBufferSource(); b.buffer = this.ctx.createBuffer(1, 1, 22050); b.connect(this.ctx.destination); b.start(0);
    } catch (e) { }
  },
  applyVolume() { if (!this.ctx) return; const on = Settings.sound ? 1 : 0; this.master.gain.value = on; this.sfxBus.gain.value = Settings.sfx; this.musicBus.gain.value = Settings.music * 0.6; },
  suspend() { if (this.ctx && this.ctx.state === 'running') { this.ctx.suspend().catch(() => { }); this.unlocked = false; } },
  resume() { if (this.ctx && this.ctx.state !== 'running') { this.ctx.resume().catch(() => { }); this.unlocked = false; } },
  ok() { return this.ctx && this.ctx.state === 'running' && Settings.sound && this.voices < 28; },
  gap(name, ms) { const n = performance.now(); if (this.last[name] && n - this.last[name] < ms) return false; this.last[name] = n; return true; },
  env(g, t, a, peak, dur) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); },
  track(src, dur) { this.voices++; this.played++; src.onended = () => this.voices--; },
  tone(f, dur, o = {}) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0), osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    if (o.detune) osc.detune.value = o.detune;
    let node = osc; if (o.lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; osc.connect(fl); node = fl; }
    node.connect(g); g.connect(o.bus || this.sfxBus); this.env(g, t, o.a || 0.005, o.vol || 0.2, dur);
    osc.start(t); osc.stop(t + dur + 0.05); this.track(osc, dur);
  },
  noise(dur, o = {}) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0), src = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter();
    src.buffer = this.noiseBuf; src.playbackRate.value = o.rate || 1; fl.type = o.ft || 'lowpass'; fl.frequency.setValueAtTime(o.f || 2000, t); if (o.fto) fl.frequency.exponentialRampToValueAtTime(o.fto, t + dur); fl.Q.value = o.q || 0.7;
    src.connect(fl); fl.connect(g); g.connect(o.bus || this.sfxBus); this.env(g, t, o.a || 0.004, o.vol || 0.2, dur);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05); this.track(src, dur);
  },
  arp(notes, step, o = {}) { notes.forEach((f, i) => this.tone(f, o.dur || 0.18, { ...o, delay: i * step })); },
  play(name, arg) {
    if (!this.ok()) return; const r = Math.random;
    switch (name) {
      case 'missile': if (!this.gap(name, 40)) return; this.tone(900 + r() * 120, 0.08, { type: 'square', to: 1500, vol: 0.05, lp: 3000 }); this.tone(1800, 0.06, { vol: 0.04, delay: 0.01 }); break;
      case 'fireball': this.noise(0.3, { f: 400, fto: 1800, vol: 0.18 }); this.tone(140, 0.25, { type: 'sawtooth', to: 70, vol: 0.06, lp: 600 }); break;
      case 'explode': if (!this.gap(name, 50)) return; this.noise(0.7, { f: 1200, fto: 70, vol: 0.45 }); this.tone(70, 0.45, { to: 28, vol: 0.4 }); this.noise(0.15, { f: 3000, ft: 'highpass', vol: 0.08 }); break;
      case 'nova': this.noise(0.45, { ft: 'highpass', f: 2500, vol: 0.14 }); this.tone(1300, 0.4, { type: 'triangle', to: 500, vol: 0.09 }); this.tone(2600, 0.3, { to: 1600, vol: 0.04, delay: 0.03 }); break;
      case 'chain': for (let i = 0; i < 4; i++) this.noise(0.04, { ft: 'bandpass', f: 2000 + r() * 2500, q: 2, vol: 0.18, delay: i * 0.035 }); this.tone(220, 0.16, { type: 'sawtooth', to: 140, vol: 0.06, lp: 2500 }); break;
      case 'blink': this.tone(300, 0.16, { to: 1400, vol: 0.09 }); this.noise(0.14, { ft: 'bandpass', f: 1500, fto: 4000, q: 1.5, vol: 0.08 }); break;
      case 'hit': { if (!this.gap(name, 28)) return; const f = { fire: 500, frost: 1400, lightning: 2200, arcane: 1000, phys: 300 }[arg] || 800; this.noise(0.05, { ft: 'bandpass', f, q: 1.5, vol: 0.12 }); this.tone(f / 3, 0.05, { type: 'square', vol: 0.03, lp: 1500 }); break; }
      case 'crit': this.tone(1500, 0.07, { type: 'square', vol: 0.05, lp: 4000 }); this.tone(2250, 0.09, { vol: 0.05, delay: 0.03 }); break;
      case 'part': if (!this.gap(name, 60)) return; this.tone(arg === 'head' ? 1200 : arg === 'legs' ? 300 : 600, 0.06, { type: 'triangle', vol: 0.06 }); break;
      case 'miss': if (!this.gap(name, 80)) return; this.noise(0.12, { ft: 'bandpass', f: 900, fto: 400, q: 1, vol: 0.1 }); break;
      case 'die': {
        if (!this.gap('die' + arg, 40)) return;
        if (arg === 'skel') for (let i = 0; i < 5; i++) this.noise(0.03, { ft: 'highpass', f: 2500, vol: 0.12, delay: i * 0.04 + r() * 0.02 });
        else if (arg === 'golem') { this.noise(0.5, { f: 600, fto: 80, vol: 0.3 }); this.tone(55, 0.4, { to: 35, vol: 0.25 }); }
        else if (arg === 'bloat') this.noise(0.3, { f: 900, fto: 200, vol: 0.25, rate: 0.6 });
        else { this.tone(320, 0.25, { type: 'sawtooth', to: 60, vol: 0.07, lp: 900 }); this.noise(0.12, { f: 700, vol: 0.08 }); }
        break; }
      case 'freeze': if (!this.gap(name, 90)) return; this.tone(1500, 0.25, { type: 'triangle', to: 2300, vol: 0.07 }); this.noise(0.25, { ft: 'highpass', f: 5000, vol: 0.07 }); break;
      case 'shatter': for (let i = 0; i < 5; i++) this.tone(2000 + r() * 2500, 0.12, { vol: 0.05, delay: i * 0.025 }); this.noise(0.2, { ft: 'highpass', f: 3500, vol: 0.12 }); break;
      case 'loot': {
        const L = { common: [[880], 0.06], magic: [[880, 1320], 0.07], rare: [[880, 1108, 1320], 0.08], legendary: [[660, 880, 1108, 1320, 1760], 0.09] }[arg] || [[880], 0.06];
        this.arp(L[0], L[1], { type: 'triangle', vol: arg === 'legendary' ? 0.12 : 0.08, dur: 0.25 }); if (arg === 'legendary') { this.tone(440, 1.2, { vol: 0.05, a: 0.2 }); this.tone(554, 1.2, { vol: 0.04, a: 0.2 }); this.tone(659, 1.2, { vol: 0.04, a: 0.2 }); }
        break; }
      case 'gold': if (!this.gap(name, 60)) return; this.tone(1318, 0.07, { vol: 0.06 }); this.tone(1760, 0.12, { vol: 0.06, delay: 0.05 }); break;
      case 'potion': for (let i = 0; i < 4; i++) this.tone(300 + i * 120 + r() * 60, 0.08, { vol: 0.07, delay: i * 0.05 }); break;
      case 'levelup': this.arp([523, 659, 784, 1046], 0.09, { type: 'triangle', vol: 0.12, dur: 0.3 }); this.tone(1046, 0.9, { vol: 0.05, delay: 0.36, a: 0.05 }); this.tone(1318, 0.9, { vol: 0.04, delay: 0.36, a: 0.05 }); break;
      case 'step': if (!this.gap(name, 200)) return; this.noise(0.04, { f: 500 + r() * 200, vol: 0.035 }); break;
      case 'ui': if (!this.gap(name, 40)) return; this.tone(1000, 0.035, { type: 'square', vol: 0.03, lp: 3000 }); break;
      case 'lock': if (!this.gap(name, 60)) return; this.tone(1600, 0.03, { type: 'square', vol: 0.03, lp: 4000 }); this.tone(2100, 0.04, { vol: 0.03, delay: 0.03 }); break;
      case 'hurt': if (!this.gap(name, 90)) return; this.tone(220, 0.14, { type: 'square', to: 90, vol: 0.09, lp: 1400 }); this.noise(0.08, { f: 1200, vol: 0.08 }); break;
      case 'roar': { const base = { boss: 90, wyrm: 70, lich: 140, colossus: 50 }[arg] || 80; this.tone(base, 1.3, { type: 'sawtooth', to: base * 0.55, vol: 0.22, lp: 700, a: 0.08 }); this.tone(base * 1.5, 1.1, { type: 'sawtooth', to: base * 0.8, vol: 0.1, lp: 500, a: 0.1, detune: 12 }); this.noise(1.1, { f: 500, fto: 150, vol: 0.18, a: 0.1 }); break; }
      case 'shop': this.arp([784, 988, 1175], 0.06, { type: 'triangle', vol: 0.08 }); break;
      case 'buy': this.tone(1568, 0.08, { type: 'square', vol: 0.05, lp: 3000 }); this.tone(2093, 0.2, { vol: 0.07, delay: 0.06 }); this.noise(0.08, { ft: 'highpass', f: 4000, vol: 0.05 }); break;
      case 'reroll': this.arp([600, 900, 700, 1200], 0.05, { type: 'square', vol: 0.04, lp: 2500 }); break;
      case 'wall': if (!this.gap(name, 70)) return; this.noise(0.55, { f: 1300, fto: 90, vol: 0.32 }); for (let i = 0; i < 4; i++) this.noise(0.04, { f: 2500, vol: 0.1, delay: 0.05 + i * 0.06 + r() * 0.03 }); this.tone(60, 0.35, { to: 35, vol: 0.2 }); break;
      case 'chip': if (!this.gap(name, 50)) return; this.noise(0.05, { ft: 'bandpass', f: 1800, q: 1.2, vol: 0.08 }); break;
      case 'ignite': if (!this.gap(name, 120)) return; this.noise(0.35, { ft: 'bandpass', f: 700, fto: 1400, q: 0.8, vol: 0.09 }); break;
      case 'sizzle': if (!this.gap(name, 150)) return; this.noise(0.3, { ft: 'highpass', f: 3000, vol: 0.06 }); break;
      case 'zap': if (!this.gap(name, 80)) return; for (let i = 0; i < 6; i++) this.noise(0.03, { ft: 'bandpass', f: 3000 + r() * 2000, q: 3, vol: 0.12, delay: i * 0.03 }); break;
      case 'telegraph': if (!this.gap(name, 200)) return; this.tone(180, 0.5, { type: 'sawtooth', to: 260, vol: 0.05, lp: 800 }); break;
      case 'death': this.tone(400, 1.2, { type: 'sawtooth', to: 50, vol: 0.12, lp: 1200 }); this.tone(300, 1.4, { type: 'triangle', to: 40, vol: 0.08, delay: 0.1 }); break;
      case 'stairs': this.arp([392, 330, 262, 196], 0.08, { type: 'triangle', vol: 0.08, dur: 0.25 }); break;
    }
  },
  loop(name, on) {
    if (!this.ctx) return; const L = this.loops[name];
    if (on && !L && this.ok()) {
      const c = this.ctx, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), osc = c.createOscillator(), og = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      src.buffer = this.noiseBuf; src.loop = true; fl.type = 'bandpass'; fl.frequency.value = 2400; fl.Q.value = 1.6; src.connect(fl); fl.connect(g);
      osc.type = 'triangle'; osc.frequency.value = 660; lfo.frequency.value = 7; lg.gain.value = 25; lfo.connect(lg); lg.connect(osc.frequency); osc.connect(og); og.gain.value = 0.25; og.connect(g);
      g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.09, c.currentTime + 0.06); g.connect(this.sfxBus);
      src.start(); osc.start(); lfo.start(); this.loops[name] = { src, osc, lfo, g };
    } else if (!on && L) { const t = this.ctx.currentTime; L.g.gain.cancelScheduledValues(t); L.g.gain.setValueAtTime(L.g.gain.value, t); L.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); [L.src, L.osc, L.lfo].forEach(n => n.stop(t + 0.1)); delete this.loops[name]; }
  },
  // light ambient music: soft drone + sparse minor-pentatonic notes, scheduled ahead
  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return; const c = this.ctx;
    const want = Settings.sound && Settings.music > 0 && G.state === 'play';
    if (want && !this.drone) {
      const g = c.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.05, c.currentTime + 2); const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 320; fl.connect(g); g.connect(this.musicBus);
      const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 82.4; o2.detune.value = 7; o1.connect(fl); o2.connect(fl); o1.start(); o2.start(); this.drone = { g, o1, o2 };
      this.nextNote = c.currentTime + 1;
    } else if (!want && this.drone) { const d = this.drone, t = c.currentTime; d.g.gain.setValueAtTime(d.g.gain.value, t); d.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); d.o1.stop(t + 0.6); d.o2.stop(t + 0.6); this.drone = null; }
    if (this.drone && c.currentTime > this.nextNote - 0.2) {
      const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3]; const f = scale[(Math.random() * scale.length) | 0] * (Math.random() < 0.3 ? 0.5 : 1);
      const delay = this.nextNote - c.currentTime; this.tone(f, 2.4, { vol: 0.05, a: 0.3, delay: Math.max(0, delay), bus: this.musicBus });
      this.nextNote += 1.6 + Math.random() * 2.2;
    }
  },
};
// unlock on the first touch / click / key, and on every touch while suspended (iOS can suspend after calls or backgrounding)
['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, () => Sound.unlock(), { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.suspend(); else Sound.resume(); });
addEventListener('pageshow', () => Sound.resume()); addEventListener('focus', () => Sound.resume());
