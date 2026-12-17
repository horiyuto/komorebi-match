/* こもれびマッチ - 自作の効果音とBGM (Web Audioで合成) */
(function (root) {
  'use strict';

  let ctx = null, master = null, sfxBus = null, bgmBus = null, noiseBuf = null;
  let sfxOn = true, bgmOn = true, bgmTimer = null, nextBeat = 0, beatIndex = 0;

  const PENTA = [0, 2, 4, 7, 9];
  function noteFreq(i, base) {
    const oct = Math.floor(i / 5), deg = ((i % 5) + 5) % 5;
    return (base || 523.25) * Math.pow(2, (PENTA[deg] + 12 * oct) / 12);
  }
  const midi = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  function ensure() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      bgmBus = ctx.createGain(); bgmBus.gain.value = 0.16; bgmBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, t0, dur, opt) {
    opt = opt || {};
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(opt.slide, t0 + dur);
    const v = opt.vol == null ? 0.25 : opt.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (opt.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(opt.bus || sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(t0, dur, opt) {
    opt = opt || {};
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = opt.filter || 'lowpass';
    f.frequency.setValueAtTime(opt.from || 2000, t0);
    if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t0 + dur);
    f.Q.value = opt.q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(opt.vol || 0.3, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t0); s.stop(t0 + dur + 0.05);
  }

  function play(name, arg) {
    if (!sfxOn || !ensure()) return;
    const t = ctx.currentTime + 0.01;
    switch (name) {
      case 'tap': tone(880, t, 0.06, { vol: 0.08, type: 'triangle' }); break;
      case 'swap': tone(520, t, 0.09, { vol: 0.12, type: 'triangle', slide: 780 }); break;
      case 'invalid':
        tone(220, t, 0.09, { vol: 0.12, type: 'square', slide: 180 });
        tone(196, t + 0.1, 0.12, { vol: 0.1, type: 'square', slide: 150 });
        break;
      case 'match': {
        const chain = Math.min(arg || 1, 10);
        const base = chain - 1;
        [0, 2, 4].forEach(function (k, i) {
          tone(noteFreq(base + k), t + i * 0.045, 0.22, { vol: 0.16, type: 'sine' });
          tone(noteFreq(base + k) * 2, t + i * 0.045, 0.12, { vol: 0.04, type: 'triangle' });
        });
        break;
      }
      case 'goal':
        [7, 9, 12].forEach(function (n, i) {
          tone(noteFreq(n), t + 0.12 + i * 0.08, 0.32, { vol: 0.09, type: 'triangle' });
        });
        break;
      case 'create':
        [0, 3, 5, 7].forEach(function (k, i) { tone(noteFreq(k + 2), t + i * 0.05, 0.25, { vol: 0.12, type: 'triangle' }); });
        break;
      case 'line':
        noise(t, 0.35, { filter: 'bandpass', from: 600, to: 5000, q: 2, vol: 0.35 });
        tone(400, t, 0.3, { vol: 0.08, type: 'sawtooth', slide: 1200 });
        break;
      case 'bomb':
        noise(t, 0.45, { filter: 'lowpass', from: 1800, to: 120, vol: 0.55 });
        tone(140, t, 0.35, { vol: 0.3, slide: 50 });
        break;
      case 'rainbow':
        for (let i = 0; i < 10; i++) tone(noteFreq(i + 3), t + i * 0.035, 0.3, { vol: 0.09, type: 'triangle' });
        break;
      case 'rock': noise(t, 0.15, { filter: 'highpass', from: 1200, vol: 0.25 }); tone(180, t, 0.1, { vol: 0.12, type: 'square', slide: 90 }); break;
      case 'vine': noise(t, 0.12, { filter: 'bandpass', from: 2500, q: 4, vol: 0.2 }); break;
      case 'shuffle': for (let i = 0; i < 6; i++) tone(noteFreq(8 - i), t + i * 0.04, 0.1, { vol: 0.08, type: 'triangle' }); break;
      case 'star': tone(noteFreq((arg || 0) * 2 + 7), t, 0.4, { vol: 0.18, type: 'triangle' }); tone(noteFreq((arg || 0) * 2 + 9), t + 0.06, 0.4, { vol: 0.1 }); break;
      case 'win':
        [0, 2, 4, 5, 7, 10].forEach(function (k, i) { tone(noteFreq(k), t + i * 0.09, 0.35, { vol: 0.16, type: 'triangle' }); });
        tone(noteFreq(10), t + 0.6, 0.8, { vol: 0.12 });
        break;
      case 'lose':
        [4, 3, 1, 0].forEach(function (k, i) { tone(noteFreq(k, 392), t + i * 0.16, 0.3, { vol: 0.13, type: 'triangle' }); });
        break;
      case 'bonus': tone(noteFreq(5 + (arg || 0) % 8), t, 0.15, { vol: 0.1, type: 'triangle' }); break;
    }
  }

  // やわらかい森のBGM: C - Am - F - G のアルペジオ
  const CHORDS = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]];
  const PATTERN = [0, 2, 1, 3, 2, 1, 3, 2];
  function scheduleBgm() {
    if (!ctx) return;
    const spb = 60 / 84 / 2;
    while (nextBeat < ctx.currentTime + 0.4) {
      const bar = Math.floor(beatIndex / 8) % CHORDS.length;
      const step = beatIndex % 8;
      const chord = CHORDS[bar];
      if (step === 0) tone(midi(chord[0] - 24), nextBeat, spb * 7, { vol: 0.35, type: 'sine', bus: bgmBus, attack: 0.05 });
      const n = chord[PATTERN[step]];
      tone(midi(n + 12), nextBeat, spb * 1.8, { vol: 0.22, type: 'triangle', bus: bgmBus, attack: 0.02 });
      if (step === 4 && Math.floor(beatIndex / 8) % 2 === 1) tone(midi(n + 19), nextBeat, spb * 3, { vol: 0.08, type: 'sine', bus: bgmBus, attack: 0.05 });
      nextBeat += spb;
      beatIndex++;
    }
  }
  function startBgm() {
    if (!bgmOn || bgmTimer || !ensure()) return;
    nextBeat = ctx.currentTime + 0.1;
    bgmTimer = setInterval(scheduleBgm, 120);
    scheduleBgm();
  }
  function stopBgm() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else ctx.resume();
    });
  }

  root.KSound = {
    unlock: function () { if (ensure() && bgmOn) startBgm(); },
    play: play,
    setSfx: function (on) { sfxOn = !!on; },
    setBgm: function (on) { bgmOn = !!on; if (on) startBgm(); else stopBgm(); },
    get sfx() { return sfxOn; },
    get bgm() { return bgmOn; }
  };
})(typeof self !== 'undefined' ? self : this);
