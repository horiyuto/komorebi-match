/* こもれびマッチ - Web Audioで合成する効果音とBGM */
(function (root) {
  'use strict';

  const music = root.KMusic;
  const midi = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
  let ctx, master, sfx, noiseBuf;
  let sfxOn = true, bgmOn = true, playback = null;
  let track = music.path, menu = true, section = 0, cursor = 0, lift = false;

  function channel(volume) {
    const bus = ctx.createGain();
    bus.gain.value = volume;
    bus.connect(master);
    return { bus: bus, sources: new Set() };
  }

  function canPlay() {
    return ctx && ctx.state === 'running' && !document.hidden;
  }

  function audioWarning(error) {
    console.warn('こもれびマッチ: 音声を切り替えられませんでした', error);
  }

  function unlock() {
    if (document.hidden) return;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (error) { audioWarning(error); return; }
      master = ctx.createGain();
      master.gain.value = 0.62;
      master.connect(ctx.destination);
      sfx = channel(0.82);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      ctx.addEventListener('statechange', syncMusic);
    }
    if (ctx.state !== 'running') ctx.resume().catch(audioWarning);
    syncMusic();
  }

  function scheduleSource(ch, source, at, until) {
    ch.sources.add(source);
    source.onended = function () { ch.sources.delete(source); };
    source.start(at);
    source.stop(until);
  }

  function cut(ch) {
    ch.sources.forEach(function (source) { source.stop(); });
    ch.sources.clear();
  }

  function envelope(ch, at, dur, vol, attack, hold) {
    const env = ctx.createGain();
    const peak = at + Math.min(dur * 0.45, attack);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(vol, peak);
    if (hold) env.gain.exponentialRampToValueAtTime(vol * hold, at + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    env.connect(ch.bus);
    return env;
  }

  function oscillator(ch, env, at, dur, freq, type, slide) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur * 0.6);
    o.connect(env);
    scheduleSource(ch, o, at, at + dur + 0.01);
  }

  function tone(ch, at, dur, freq, vol, attack, type, slide) {
    oscillator(ch, envelope(ch, at, dur, vol, attack), at, dur, freq, type || 'sine', slide);
  }

  function noise(ch, at, dur, from, to, vol, q) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noiseBuf;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, at + dur);
    source.connect(filter);
    filter.connect(envelope(ch, at, dur, vol, 0.013));
    scheduleSource(ch, source, at, at + dur + 0.01);
  }

  function instrument(ch, type, n, at, dur, vol) {
    const f = midi(n);
    if (type === 'wood' || type === 'glass') {
      const glass = type === 'glass';
      tone(ch, at, dur, f, vol, 0.006);
      tone(ch, at, dur * 0.33, f * (glass ? 2.76 : 4), vol * 0.23, 0.004);
      if (glass) tone(ch, at, dur * 0.64, f * 2, vol * 0.12, 0.009);
    } else {
      const flute = type === 'flute';
      const env = envelope(ch, at, dur, vol, flute ? 0.058 : 0.13, flute ? 0.64 : 0.52);
      oscillator(ch, env, at, dur, f * (flute ? 0.996 : 1), flute ? 'sine' : 'triangle', flute ? f : 0);
      tone(ch, at, dur * 0.92, f * (flute ? 2 : 1.004), vol * 0.14, 0.09);
    }
  }

  function play(name, arg) {
    if (!sfxOn || !canPlay()) return;
    const t = ctx.currentTime + 0.008;
    const key = track.key;
    const scale = track === music.valley ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    function pitch(degree) { return key + scale[degree % 5] + 12 * Math.floor(degree / 5); }
    function hit(voice, n, offset, dur, vol) { instrument(sfx, voice, n, t + offset, dur, vol); }
    function run(voice, degrees, spacing, dur, vol, start) {
      degrees.forEach(function (n, i) { hit(voice, pitch(n), (start || 0) + i * spacing, dur, vol); });
    }

    switch (name) {
      case 'tap':
        hit('wood', key, 0, 0.08, 0.12);
        break;
      case 'swap':
        noise(sfx, t, 0.095, 550, 1700, 0.21, 0.8);
        hit('wood', key - 5, 0.022, 0.1, 0.12);
        break;
      case 'invalid':
        hit('wood', key - 5, 0, 0.10, 0.18);
        hit('wood', key - 12, 0.082, 0.16, 0.13);
        break;
      case 'match': {
        const chain = Math.min(arg || 1, 8);
        const base = chain - 1;
        run('wood', [base, base + 2, base + 3], 0.052, 0.24, 0.23);
        if (chain >= 3) hit('glass', pitch(base + 3), 0.118, 0.31, 0.115);
        if (chain >= 5) hit('strings', pitch(base) - 12, 0.03, 0.36, 0.11);
        break;
      }
      case 'goal':
        run('flute', [2, 3, 5], 0.12, 0.31, 0.19, 0.085);
        hit('wood', key + 12, 0.325, 0.36, 0.16);
        break;
      case 'create':
        run('glass', [1, 4, 5, 7], 0.042, 0.28, 0.13, 0.075);
        break;
      case 'line':
        noise(sfx, t, 0.28, 430, 2900, 0.37, 1.5);
        tone(sfx, t + 0.02, 0.23, midi(key - 2), 0.15, 0.042, 'sine', midi(key + 10));
        break;
      case 'bomb':
        noise(sfx, t, 0.3, 1600, 145, 0.45, 0.66);
        tone(sfx, t, 0.31, 135, 0.32, 0.008, 'sine', 56);
        break;
      case 'rainbow':
        run('glass', [0, 3, 2, 5, 4, 8, 7, 10], 0.041, 0.43, 0.16);
        hit('strings', key, 0.02, 0.64, 0.16);
        break;
      case 'rock':
        noise(sfx, t, 0.16, 1250, 510, 0.35, 1.25);
        tone(sfx, t, 0.14, 196, 0.19, 0.007, 'sine', 94);
        break;
      case 'vine':
        noise(sfx, t, 0.22, 2400, 780, 0.31, 2.6);
        hit('wood', key + 7, 0.037, 0.14, 0.11);
        break;
      case 'shuffle':
        run('wood', [4, 2, 3, 1, 0, 3], 0.054, 0.14, 0.15);
        noise(sfx, t, 0.31, 1400, 2350, 0.19, 0.75);
        break;
      case 'star':
        hit('glass', pitch(3 + (arg || 0) * 2), 0, 0.6, 0.23);
        hit('glass', pitch(5 + (arg || 0) * 2), 0.074, 0.41, 0.12);
        break;
      case 'win':
        [0, 2, 3, 4, 3, 5].forEach(function (n, i) {
          hit('flute', pitch(n), [0, 0.14, 0.26, 0.43, 0.56, 0.75][i], i === 5 ? 0.56 : 0.3, 0.23);
        });
        hit('strings', key - 12, 0, 0.7, 0.15);
        hit('strings', key, 0.72, 0.58, 0.16);
        hit('glass', key + 12, 0.75, 0.55, 0.14);
        break;
      case 'lose':
        [7, 2, 0].forEach(function (n, i) { hit('strings', key - 12 + n, i * 0.19, 0.52, 0.21); });
        break;
      case 'bonus':
        hit('wood', pitch(4 + (arg || 0) % 4), 0, 0.17, 0.15);
        break;
    }
  }

  function scheduleMusic(m) {
    if (!canPlay() || playback !== m) return;
    const now = ctx.currentTime;
    // 遅れた分をまとめて鳴らさない。拍の位置だけを進める。
    m.next = Math.max(m.next, Math.ceil((now - m.start) / m.step));
    while (m.start + m.next * m.step < now + 0.18) {
      const tick = (m.offset + m.next) % (track.bars.length * 8);
      const step = tick % 8, bar = track.bars[Math.floor(tick / 8)];
      const at = m.start + m.next * m.step, d = m.step;
      bar.melody.forEach(function (n) {
        if (n.step === step) instrument(m.ch, track.lead, n.note, at, d * (n.length - 0.17), 0.34);
      });
      if (step === 0 || step === 4) {
        tone(m.ch, at, d * 3.9, midi(bar.chord[step === 0 ? 0 : 2] - 12), 0.23, 0.065);
      }
      if (!menu && (step === 0 || step === 3 || step === 6)) {
        const n = bar.chord[step / 3];
        instrument(m.ch, track.backing, n, at, d * (step === 0 ? 3.1 : 2.4), 0.16);
      }
      if (lift && (step === 2 || step === 5 || step === 7)) {
        instrument(m.ch, 'wood', bar.chord[step === 5 ? 1 : 2] + 12, at, d * 1.3, 0.095);
      }
      m.next++;
    }
  }

  function stopMusic() {
    const m = playback;
    if (!m) return;
    playback = null;
    clearInterval(m.timer);
    const elapsed = Math.max(0, Math.ceil((ctx.currentTime - m.start) / m.step));
    cursor = (m.offset + elapsed) % (track.bars.length * 8);
    cut(m.ch);
    m.ch.bus.disconnect();
  }

  function syncMusic() {
    if (!bgmOn || !canPlay()) { stopMusic(); return; }
    if (playback) return;
    const m = {
      ch: channel(menu ? 0.23 : 0.32),
      step: 30 / track.bpm,
      start: ctx.currentTime + 0.06,
      offset: cursor,
      next: 0
    };
    playback = m;
    m.timer = setInterval(function () { scheduleMusic(m); }, 65);
    scheduleMusic(m);
  }

  function stopEffects() { if (sfx) cut(sfx); }

  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) {
      stopMusic();
      stopEffects();
      ctx.suspend().catch(audioWarning);
    } else {
      ctx.resume().catch(audioWarning);
      syncMusic();
    }
  });

  root.KSound = {
    unlock: unlock,
    play: play,
    stopEffects: stopEffects,
    setScene: function (theme, phrase) {
      const next = theme ? music[theme] : music.path;
      const nextSection = phrase || 0;
      if (track === next && section === nextSection && menu === !theme) return;
      stopMusic();
      track = next; section = nextSection; menu = !theme; lift = false;
      cursor = section * 32;
      syncMusic();
    },
    setLift: function (on) { lift = on; },
    setSfx: function (on) { sfxOn = !!on; if (!sfxOn) stopEffects(); },
    setBgm: function (on) { bgmOn = !!on; syncMusic(); },
    get sfx() { return sfxOn; },
    get bgm() { return bgmOn; }
  };
})(typeof self !== 'undefined' ? self : this);
