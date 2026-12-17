/* こもれびマッチ - ステージデータ (すべてオリジナル)
 * 盤面記号: . 通常 / # 穴 / m,M こけ(1層,2層) / r,R いし(1層,2層) / v つる / w,W つる+こけ
 * 色: 0 はっぱ / 1 きのみ / 2 どんぐり / 3 はな / 4 しずく / 5 ほし
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KLevels = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const AREAS = [
    { name: 'はじまりの小道', theme: 'path' },
    { name: 'ひだまりの泉', theme: 'spring' },
    { name: 'こけむす谷', theme: 'valley' },
    { name: 'ほしぞらの大樹', theme: 'tree' },
    { name: 'あけぼのの丘', theme: 'dawn' }
  ];

  const FULL8 = ['........', '........', '........', '........', '........', '........', '........', '........'];

  const LEVELS = [
    // ---- はじまりの小道 ----
    { area: 0, name: 'こもれびの入口', moves: 15, layout: ['.......', '.......', '.......', '.......', '.......', '.......', '.......'],
      goals: [{ type: 'score', target: 3000 }],
      tip: 'となりのピースとスワイプで入れかえて、同じ種類を3つ以上そろえよう！' },
    { area: 0, name: 'はっぱの通り道', moves: 20, layout: FULL8,
      goals: [{ type: 'collect', color: 0, target: 25 }, { type: 'collect', color: 1, target: 25 }],
      tip: '4つそろえると「かぜのつぼみ」が生まれるよ。1列まるごと吹きとばせる！' },
    { area: 0, name: 'しめった木かげ', moves: 16,
      layout: ['........', '........', '..mmmm..', '..mmmm..', '..mmmm..', '..mmmm..', '........', '........'],
      goals: [{ type: 'moss' }],
      tip: 'こけの上でピースを消すと、こけがはがれるよ。全部きれいにしよう！' },
    { area: 0, name: 'どんぐり広場', moves: 22,
      layout: ['#......#', '........', '........', '........', '........', '........', '........', '........', '#......#'],
      goals: [{ type: 'collect', color: 2, target: 30 }, { type: 'collect', color: 3, target: 30 }],
      tip: 'L字やT字にそろえると「はじけの実」！ まわりをまとめて消せるよ。' },
    { area: 0, name: 'こけの十字路', moves: 26,
      layout: ['...MM...', '...MM...', '...MM...', 'MMMMMMMM', 'MMMMMMMM', '...MM...', '...MM...', '...MM...'],
      goals: [{ type: 'moss' }],
      tip: '色のこいこけは2回消すとはがれるよ。' },
    { area: 0, name: 'ころころ小石', moves: 20,
      layout: ['........', '..r..r..', '........', '.r.RR.r.', '........', '........', '.r.rr.r.', '........'],
      goals: [{ type: 'rock' }],
      tip: 'いしはとなりでピースをそろえるとくだけるよ。5つ一直線で「こもれび玉」！' },

    // ---- ひだまりの泉 ----
    { area: 1, name: 'つるの橋', moves: 22,
      layout: ['........', '........', '.vvvvvv.', '........', '........', '.vvvvvv.', '........', '........'],
      goals: [{ type: 'vine' }],
      tip: 'つるにまかれたピースは動かせないよ。そろえて消すとつるがほどける！' },
    { area: 1, name: '泉のまんなか', moves: 22,
      layout: ['........', '........', '........', '...##...', '...##...', '........', '........', '........'],
      goals: [{ type: 'collect', color: 4, target: 25 }, { type: 'collect', color: 0, target: 25 }, { type: 'collect', color: 3, target: 25 }] },
    { area: 1, name: 'いしだたみの庭', moves: 30,
      layout: ['mmmmmmmm', 'mm....mm', 'm..rr..m', 'm.r..r.m', 'm.r..r.m', 'm..rr..m', 'mm....mm', 'mmmmmmmm'],
      goals: [{ type: 'moss' }] },
    { area: 1, name: 'からまる小枝', moves: 25,
      layout: ['v......v', '.v....v.', '..v..v..', '...vv...', '...vv...', '..v..v..', '.v....v.', 'v......v', '........'],
      goals: [{ type: 'vine' }, { type: 'score', target: 4000 }] },
    { area: 1, name: 'ハートのこけ', moves: 30,
      layout: ['#mm##mm#', 'mMMmmMMm', 'mMMMMMMm', 'mMMMMMMm', '.mMMMMm.', '..mMMm..', '...mm...', '........', '........'],
      goals: [{ type: 'moss' }] },
    { area: 1, name: 'かたい岩場', moves: 24,
      layout: ['........', '.R....R.', '..R..R..', '........', '........', '..R..R..', '.R....R.', '........'],
      goals: [{ type: 'rock' }, { type: 'collect', color: 4, target: 30 }] },

    // ---- こけむす谷 ----
    { area: 2, name: 'みどりの回廊', moves: 30,
      layout: ['........', '.wwwwww.', '.w....w.', '.w.mm.w.', '.w.mm.w.', '.w....w.', '.wwwwww.', '........'],
      goals: [{ type: 'moss' }, { type: 'vine' }] },
    { area: 2, name: 'きのみの谷', moves: 25,
      layout: ['.#....#.', '........', '........', '........', '...##...', '........', '........', '........', '.#....#.'],
      goals: [{ type: 'collect', color: 1, target: 35 }, { type: 'collect', color: 3, target: 35 }] },
    { area: 2, name: '六つの色', moves: 26, colors: 6,
      layout: ['........', '........', '........', '........', '........', '........', '........', '........', '........'],
      goals: [{ type: 'score', target: 9000 }],
      tip: 'ここからは「ほし」もまざるよ。特別なピース同士を入れかえると大技に！' },
    { area: 2, name: 'いしがきの下', moves: 28,
      layout: ['........', '........', '........', 'rrRRRRrr', 'mmmmmmmm', 'mmmmmmmm', 'mmmmmmmm', 'mmmmmmmm'],
      goals: [{ type: 'moss' }, { type: 'rock' }] },
    { area: 2, name: 'ひしがたの池', moves: 26, colors: 6,
      layout: ['###..###', '##....##', '#......#', '........', '........', '#......#', '##....##', '###..###'],
      goals: [{ type: 'collect', color: 5, target: 15 }, { type: 'collect', color: 2, target: 25 }] },
    { area: 2, name: 'ねっこの迷路', moves: 28,
      layout: ['........', '........', '..r..r..', '........', 'vvvvvvvv', 'vvvvvvvv', '.vvvvvv.', '..vvvv..'],
      goals: [{ type: 'vine' }] },

    // ---- ほしぞらの大樹 ----
    { area: 3, name: '大樹のふもと', moves: 30,
      layout: ['mmmmmmmmm', 'mmmmmmmmm', 'mmMMMMMmm', 'mmMMMMMmm', 'mmMMMMMmm', 'mmMMMMMmm', 'mmMMMMMmm', 'mmmmmmmmm', 'mmmmmmmmm'],
      goals: [{ type: 'moss' }] },
    { area: 3, name: 'ほしくずの石畳', moves: 28,
      layout: ['R.r.R.r.', '........', '.R.R.R.R', '........', 'r.R.r.R.', '........', '.R.R.R.R', '........'],
      goals: [{ type: 'rock' }] },
    { area: 3, name: 'ふたつの小島', moves: 24,
      layout: ['...##...', '...##...', '...##...', 'mmm##mmm', 'mmm##mmm', 'mmm##mmm', '...##...', '...##...'],
      goals: [{ type: 'moss' }] },
    { area: 3, name: '夜つゆの枝', moves: 30, colors: 6,
      layout: ['.........', '.........', '..v...v..', '...v.v...', '....v....', '...v.v...', '..v...v..', '.........', '.........'],
      goals: [{ type: 'vine' }, { type: 'collect', color: 4, target: 25 }, { type: 'collect', color: 5, target: 25 }] },
    { area: 3, name: 'まもりの苔庭', moves: 36,
      layout: ['mmmmmmmm', 'mWWmmWWm', 'mW.RR.Wm', 'mm.RR.mm', 'mm....mm', 'mW....Wm', 'mWWmmWWm', 'mmmmmmmm'],
      goals: [{ type: 'moss' }, { type: 'rock' }] },
    { area: 3, name: 'ほしぞらの大樹', moves: 40,
      layout: ['##mMMm##', '#mMMMMm#', 'mMMMMMMm', 'mMMRRMMm', '#mMRRMm#', '###..###', '###vv###', '##v..v##', '#v.vv.v#'],
      goals: [{ type: 'moss' }, { type: 'rock' }, { type: 'vine' }] },

    // ---- あけぼのの丘 ----
    { area: 4, name: '朝つゆの羽', moves: 28,
      layout: ['........', 'm......m', 'mM....Mm', 'mMW..WMm', '.mw..wm.', '.mM..Mm.', '..w..w..', '........'],
      goals: [{ type: 'moss' }, { type: 'collect', color: 4, target: 28 }],
      tip: '羽のふちのこけは、横一列を消す「かぜのつぼみ」でねらおう。' },
    { area: 4, name: '花のかんむり', moves: 34, colors: 6,
      layout: ['.........', '..v...v..', '.vRvvvRv.', '.v.....v.', '.R.....R.', '.v.....v.', '..vR.Rv..', '...vvv...', '.........'],
      goals: [{ type: 'rock' }, { type: 'vine' }, { type: 'collect', color: 3, target: 24 }] },
    { area: 4, name: '日の出の丘', moves: 28,
      layout: ['....m....', '.m..M..m.', '..m...m..', '...WWW...', 'm.MR.RM.m', '..W...W..', 'mmwRRRwmm', '#mmMMMmm#', '##mmmmm##'],
      goals: [{ type: 'moss' }, { type: 'rock' }, { type: 'vine' }] }
  ];

  // 星のしきい値 (シミュレーション結果をもとに調整)
  const STARS = [
    [3000, 4200, 5600], [0, 4600, 7800], [0, 4300, 7300], [0, 5300, 9100], [0, 7200, 12200], [0, 3300, 5600],
    [0, 4800, 8300], [0, 3300, 5600], [0, 7200, 12200], [4000, 7900, 13500], [0, 9500, 16300], [0, 5200, 9000],
    [0, 6000, 10300], [0, 4200, 7200], [9000, 10500, 13000], [0, 6500, 11100], [0, 2300, 3800], [0, 5900, 10100],
    [0, 11100, 18900], [0, 6100, 10500], [0, 2300, 4000], [0, 4400, 7600], [0, 9000, 15000], [0, 8000, 14000],
    [0, 8200, 13700], [0, 7200, 12200], [0, 10000, 17000]
  ];

  LEVELS.forEach(function (lv, i) {
    if (!lv.stars && STARS[i]) lv.stars = STARS[i];
    lv.id = i;
    if (!lv.colors) lv.colors = 5;
    if (!lv.stars) {
      const scoreGoal = lv.goals.filter(function (g) { return g.type === 'score'; })[0];
      const base = scoreGoal ? scoreGoal.target : 0;
      lv.stars = [base, Math.max(base + 1000, lv.moves * 130), Math.max(base + 2500, lv.moves * 210)];
    }
  });

  return { AREAS: AREAS, LEVELS: LEVELS };
});
