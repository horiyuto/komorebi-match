/* こもれびマッチ - Web Audioで合成する効果音と、BGM音源のループ再生 */
(function (root) {
  'use strict';

  const BGM = root.KBgm;
  const LOOP = BGM.track.loopLength;
  const LEAD = 0.3;          // 区間の頭の少し前から入り、拍頭で音量がそろうようにする
  const BGM_LEVEL = 0.39;
  const midi = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
  let ctx, master, sfx, noiseBuf, lowpass, shelf, bgmBus;
  let sfxOn = true, bgmOn = true, voice = null;
  let theme = '', phrase = 0, menu = true, lift = false, resumePos = 0;
  const files = { main: { url: BGM.track.url }, lift: { url: BGM.track.liftUrl } };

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
      lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.Q.value = 0.5;
      shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = 7000;
      bgmBus = ctx.createGain();
      lowpass.connect(shelf);
      shelf.connect(bgmBus);
      bgmBus.connect(master);
      applyTone(true);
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
    const scene = currentScene();
    const key = scene.key;
    const scale = scene.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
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

  /* ---------- BGM: 1曲の音源を場面ごとの位置から継ぎ目なくループさせる ---------- */
  function currentScene() {
    return BGM.scenes[menu ? 'menu' : theme] || BGM.scenes.menu;
  }

  function applyTone(now) {
    if (!ctx) return;
    const scene = currentScene(), t = ctx.currentTime;
    [[lowpass.frequency, Math.min(scene.lowpass, ctx.sampleRate / 2 - 200)],
      [shelf.gain, scene.shelf],
      [bgmBus.gain, BGM_LEVEL * scene.level]].forEach(function (pair) {
      if (now) pair[0].setValueAtTime(pair[1], t);
      else pair[0].setTargetAtTime(pair[1], t, 0.25);
    });
  }

  // 音源の取得と展開。取得できなくてもゲームはそのまま遊べ、次の場面切り替えなどで取り直す。
  function load(file) {
    if (file.buffer || file.busy) return;
    if (file.failedAt && Date.now() - file.failedAt < 15000) return;
    const fail = function (error) {
      file.busy = false;
      file.failedAt = Date.now();
      audioWarning(error);
    };
    if (!file.data) {
      if (!root.fetch) return;
      file.busy = true;
      root.fetch(file.url).then(function (res) {
        if (!res.ok) throw new Error(res.status + ' ' + file.url);
        return res.arrayBuffer();
      }).then(function (data) {
        file.busy = false;
        file.data = data;
        syncMusic();
      }).catch(fail);
      return;
    }
    if (!ctx) return;
    const data = file.data;
    file.data = null;
    file.busy = true;
    try {
      const pending = ctx.decodeAudioData(data, function (buffer) {
        file.busy = false;
        file.buffer = buffer;
        syncMusic();
      }, fail);
      if (pending && pending.catch) pending.catch(function () {});
    } catch (error) { fail(error); }
  }

  function position(v, t) {
    return (((v.pos + t - v.at) % LOOP) + LOOP) % LOOP;
  }

  function loopSource(buffer, at, pos, destination) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = BGM.track.loopStart;
    src.loopEnd = BGM.track.loopStart + LOOP;
    src.connect(destination);
    src.start(at, BGM.track.loopStart + pos);
    return src;
  }

  function startVoice(pos, fade) {
    const at = ctx.currentTime + 0.03;
    const v = { at: at, pos: pos, gain: ctx.createGain(), liftGain: null, src: null, liftSrc: null };
    v.gain.gain.setValueAtTime(0, at);
    v.gain.gain.linearRampToValueAtTime(1, at + fade);
    v.gain.connect(lowpass);
    v.src = loopSource(files.main.buffer, at, pos, v.gain);
    return v;
  }

  // 盛り上がり用の木琴の層。本体と同じループ位置にそろえて重ね、音量だけを上げ下げする。
  function attachLift(v) {
    if (!v || v.liftSrc || !files.lift.buffer) return;
    const at = ctx.currentTime + 0.04;
    v.liftGain = ctx.createGain();
    v.liftGain.gain.setValueAtTime(0, at);
    if (lift) v.liftGain.gain.linearRampToValueAtTime(1, at + 1.6);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = -0.35;
      v.liftGain.connect(pan);
      pan.connect(v.gain);
    } else {
      v.liftGain.connect(v.gain);
    }
    v.liftSrc = loopSource(files.lift.buffer, at, position(v, at), v.liftGain);
  }

  function rampLift(v) {
    if (!v || !v.liftGain) return;
    const gain = v.liftGain.gain, t = ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.linearRampToValueAtTime(lift ? 1 : 0, t + (lift ? 1.6 : 1));
  }

  function stopVoice(v, fade) {
    const gain = v.gain.gain, t = ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(fade ? gain.value : 0, t);
    if (fade) gain.linearRampToValueAtTime(0, t + fade);
    [v.src, v.liftSrc].forEach(function (src) {
      if (!src) return;
      src.onended = function () { src.disconnect(); };
      if (fade) src.stop(t + fade + 0.02);
      else src.stop();
    });
    setTimeout(function () { v.gain.disconnect(); }, (fade + 0.2) * 1000);
  }

  function stopMusic(fade) {
    if (!voice) return;
    resumePos = position(voice, Math.max(voice.at, ctx.currentTime));
    stopVoice(voice, fade === undefined ? 0.06 : fade);
    voice = null;
  }

  function syncMusic() {
    if (bgmOn) load(files.main);
    if (!bgmOn || !canPlay()) { stopMusic(); return; }
    if (!files.main.buffer) return;
    if (!voice) voice = startVoice(resumePos, LEAD);
    if (!menu) {
      load(files.lift);
      attachLift(voice);
    }
  }

  function stopEffects() { if (sfx) cut(sfx); }

  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) {
      stopMusic(0);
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
    // theme なし = タイトル・マップ。曲は止めずに、遠くで鳴っているような音色へ移る。
    // ステージに入ると、エリアとステージの組ごとに決めた区間から入り直す。
    setScene: function (nextTheme, nextPhrase) {
      nextPhrase = nextPhrase || 0;
      if (!nextTheme) {
        if (menu) return;
        menu = true;
        lift = false;
        rampLift(voice);
        applyTone();
        return;
      }
      if (!menu && nextTheme === theme && nextPhrase === phrase) return;
      menu = false;
      theme = nextTheme;
      phrase = nextPhrase;
      lift = false;
      applyTone();
      if (voice) {
        stopVoice(voice, 0.7);
        voice = null;
      }
      resumePos = ((BGM.entry(theme, phrase) - LEAD) % LOOP + LOOP) % LOOP;
      syncMusic();
    },
    setLift: function (on) {
      on = !!on && !menu;
      if (on === lift) return;
      lift = on;
      if (lift) syncMusic();
      rampLift(voice);
    },
    setSfx: function (on) { sfxOn = !!on; if (!sfxOn) stopEffects(); },
    setBgm: function (on) { bgmOn = !!on; syncMusic(); },
    get sfx() { return sfxOn; },
    get bgm() { return bgmOn; }
  };
})(typeof self !== 'undefined' ? self : this);