/* こもれびマッチ - BGM「こもれびの小径」の音源と、場面ごとの入り方 */
(function (root) {
  'use strict';

  // tools/bgm/render.py の出力。ファイルの前後 loopStart 秒には曲の続きが入っている。
  const track = {
    url: 'audio/komorebi-path.mp3',
    liftUrl: 'audio/komorebi-path-lift.mp3',
    loopStart: 1.0,
    loopLength: 131.54,
    sections: { intro: 0, A: 5.6873, A2: 28.4364, B: 51.1854, C: 73.9345, A3: 96.9453, coda: 119.7327 }
  };

  // エリアごとに、ステージ2つごとに入る区間を変える。音色と効果音の調も場面ごとに。
  // 効果音の調はBGM（ニ長調）にとけこむペンタトニックだけを使う。
  const scenes = {
    menu:   { entries: ['intro'], lowpass: 2400, shelf: 0, level: 0.7, key: 67 },
    path:   { entries: ['A', 'A2', 'B'], lowpass: 20000, shelf: 0, level: 1, key: 67 },
    spring: { entries: ['A2', 'B', 'A'], lowpass: 20000, shelf: 2, level: 1, key: 74 },
    valley: { entries: ['C', 'A', 'A2'], lowpass: 5200, shelf: -1, level: 1, key: 71, minor: true },
    tree:   { entries: ['B', 'A3', 'C'], lowpass: 9000, shelf: 0, level: 1, key: 69 },
    dawn:   { entries: ['A3', 'B', 'A2'], lowpass: 20000, shelf: 2.5, level: 1, key: 74 }
  };

  function entry(theme, phrase) {
    const scene = scenes[theme] || scenes.menu;
    return track.sections[scene.entries[(phrase || 0) % scene.entries.length]];
  }

  root.KBgm = { track: track, scenes: scenes, entry: entry };
})(typeof self !== 'undefined' ? self : this);
