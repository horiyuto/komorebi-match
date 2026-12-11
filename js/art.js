/* こもれびマッチ - オリジナルSVGアート (外部画像なし) */
(function (root) {
  'use strict';

  const INK = '#3b2414';

  function face(cx, cy, s) {
    s = s || 1;
    return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')">' +
      '<ellipse cx="-10" cy="0" rx="4.2" ry="5.6" fill="' + INK + '"/>' +
      '<ellipse cx="10" cy="0" rx="4.2" ry="5.6" fill="' + INK + '"/>' +
      '<circle cx="-8.6" cy="-2.2" r="1.7" fill="#fff"/>' +
      '<circle cx="11.4" cy="-2.2" r="1.7" fill="#fff"/>' +
      '<path d="M-4.5 7 Q0 11 4.5 7" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="-17" cy="7" rx="5" ry="3" fill="#ff6f8e" opacity=".5"/>' +
      '<ellipse cx="17" cy="7" rx="5" ry="3" fill="#ff6f8e" opacity=".5"/>' +
      '</g>';
  }

  function grad(id, a, b, x1, y1, x2, y2) {
    return '<linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) + '" x2="' + (x2 || 0) + '" y2="' + (y2 == null ? 1 : y2) + '">' +
      '<stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>';
  }

  function rgrad(id, stops, cx, cy, r) {
    return '<radialGradient id="' + id + '" cx="' + (cx || 0.4) + '" cy="' + (cy || 0.35) + '" r="' + (r || 0.75) + '">' +
      stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('') +
      '</radialGradient>';
  }

  const shine = function (x, y, rx, ry, rot) {
    return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" opacity=".55" transform="rotate(' + (rot || -30) + ' ' + x + ' ' + y + ')"/>';
  };

  function starPath(cx, cy, R, r, n) {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const rad = i % 2 ? r : R;
      const a = -Math.PI / 2 + i * Math.PI / n;
      d += (i ? 'L' : 'M') + (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
    }
    return d + 'Z';
  }

  const defs =
    grad('g-leaf', '#b8f07a', '#3f9a37') +
    rgrad('g-berry', [[0, '#ffb3a1'], [0.55, '#f0484f'], [1, '#b81f35']]) +
    grad('g-acorn', '#ffd98a', '#c8782a') +
    grad('g-cap', '#a26a35', '#6b4220') +
    rgrad('g-petal', [[0, '#ffe3f1'], [1, '#f06aa8']], 0.5, 0.3, 0.8) +
    rgrad('g-heart', [[0, '#fff8c8'], [1, '#ffc93c']]) +
    rgrad('g-drop', [[0, '#e3f8ff'], [0.5, '#6cc8f5'], [1, '#2678d1']], 0.35, 0.45, 0.8) +
    grad('g-star', '#fff7a8', '#f5b301') +
    rgrad('g-orb', [[0, '#ffffff'], [0.35, '#fff6c4'], [0.75, '#ffd36b'], [1, '#ffb347']], 0.45, 0.4, 0.7) +
    rgrad('g-glow', [[0, '#fffbe0', 0.9], [1, '#fffbe0', 0]], 0.5, 0.5, 0.5) +
    grad('g-rock', '#c9c3b8', '#7d766b') +
    grad('g-rock2', '#a8a196', '#5d574e') +
    grad('g-wind', '#ffffff', '#c8fff1', 0, 0, 1, 0);

  const pieces = [
    // 0 はっぱ
    '<path d="M50 6 C80 20 92 50 76 76 C66 92 34 92 24 76 C8 50 20 20 50 6Z" fill="url(#g-leaf)" stroke="#2f7a2a" stroke-width="2.5"/>' +
    '<path d="M50 14 L50 86" stroke="#e9ffd0" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
    '<path d="M50 40 L34 30 M50 40 L66 30 M50 70 L32 58 M50 70 L68 58" stroke="#e9ffd0" stroke-width="2" stroke-linecap="round" opacity=".5"/>' +
    shine(36, 30, 7, 12) + face(50, 56, 0.9),
    // 1 きのみ
    '<circle cx="50" cy="56" r="36" fill="url(#g-berry)" stroke="#9c1b2c" stroke-width="2.5"/>' +
    '<path d="M50 22 C44 10 34 10 28 14 C36 18 42 22 50 22Z M50 22 C56 10 66 8 74 12 C66 18 58 22 50 22Z" fill="#59b34a" stroke="#2f7a2a" stroke-width="2"/>' +
    '<g fill="#ffd9c9" opacity=".7"><circle cx="30" cy="50" r="2"/><circle cx="70" cy="48" r="2"/><circle cx="36" cy="78" r="2"/><circle cx="66" cy="78" r="2"/><circle cx="50" cy="84" r="2"/></g>' +
    shine(36, 40, 7, 11) + face(50, 58),
    // 2 どんぐり
    '<ellipse cx="50" cy="60" rx="31" ry="32" fill="url(#g-acorn)" stroke="#9a5a1c" stroke-width="2.5"/>' +
    '<path d="M14 46 Q16 18 50 16 Q84 18 86 46 Q50 56 14 46Z" fill="url(#g-cap)" stroke="#4e2f15" stroke-width="2.5"/>' +
    '<path d="M24 34 L34 44 M36 26 L46 40 M50 22 L56 38 M64 24 L66 40 M76 32 L76 44" stroke="#d8a36d" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
    '<rect x="46" y="6" width="8" height="13" rx="4" fill="#6b4220"/>' +
    shine(34, 62, 5, 9) + face(50, 68, 0.9),
    // 3 はな
    (function () {
      let s = '';
      for (let i = 0; i < 5; i++) {
        const a = i * 72;
        s += '<ellipse cx="50" cy="24" rx="17" ry="21" fill="url(#g-petal)" stroke="#d84a8e" stroke-width="2" transform="rotate(' + a + ' 50 52) rotate(0)"/>';
      }
      return s.replace(/cy="24"/g, 'cy="25"') + '<circle cx="50" cy="52" r="22" fill="url(#g-heart)" stroke="#e7a315" stroke-width="2"/>' + face(50, 54, 0.75);
    })(),
    // 4 しずく
    '<path d="M50 6 C60 26 84 44 84 64 A34 32 0 0 1 16 64 C16 44 40 26 50 6Z" fill="url(#g-drop)" stroke="#1f63ad" stroke-width="2.5"/>' +
    '<path d="M34 46 Q30 56 32 66" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".6"/>' +
    face(52, 64, 0.95),
    // 5 ほし
    '<path d="' + starPath(50, 54, 42, 21, 5) + '" fill="url(#g-star)" stroke="#e09800" stroke-width="7" stroke-linejoin="round"/>' +
    '<path d="' + starPath(50, 54, 42, 21, 5) + '" fill="url(#g-star)"/>' +
    shine(38, 38, 5, 9) + face(50, 58, 0.85)
  ];

  const rainbowColors = ['#7ed957', '#ff6b6b', '#ffb347', '#ff8fc7', '#5ec8ff', '#ffe066'];
  let orb = '<circle cx="50" cy="50" r="46" fill="url(#g-glow)"/>';
  rainbowColors.forEach(function (col, i) {
    const a0 = (i * 60 - 90) * Math.PI / 180, a1 = ((i + 1) * 60 - 90) * Math.PI / 180;
    const R = 38;
    orb += '<path d="M' + (50 + R * Math.cos(a0)).toFixed(1) + ' ' + (50 + R * Math.sin(a0)).toFixed(1) +
      ' A' + R + ' ' + R + ' 0 0 1 ' + (50 + R * Math.cos(a1)).toFixed(1) + ' ' + (50 + R * Math.sin(a1)).toFixed(1) +
      '" stroke="' + col + '" stroke-width="9" fill="none" stroke-linecap="round"/>';
  });
  orb += '<circle cx="50" cy="50" r="27" fill="url(#g-orb)" stroke="#ffcf5a" stroke-width="2"/>' +
    '<path d="' + starPath(50, 50, 13, 5, 4) + '" fill="#fff" opacity=".95"/>' +
    shine(40, 40, 5, 8);

  const specials = {
    row: '<g class="wind"><path d="M2 50 L20 38 L20 62Z" fill="#fff" stroke="#36b37e" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M98 50 L80 38 L80 62Z" fill="#fff" stroke="#36b37e" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<path d="M18 50 H82" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/>' +
      '<path d="M18 50 H82" stroke="#5ee0b0" stroke-width="2" stroke-linecap="round" stroke-dasharray="6 7"/></g>',
    bomb: '<g class="ring"><circle cx="50" cy="52" r="44" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="10 8" opacity=".95"/>' +
      '<circle cx="50" cy="52" r="44" fill="none" stroke="#ff9d2e" stroke-width="2.5" stroke-dasharray="10 8"/>' +
      '<path d="' + starPath(86, 18, 9, 3.5, 4) + '" fill="#fff6b0" stroke="#ff9d2e" stroke-width="1.5"/>' +
      '<path d="' + starPath(14, 86, 7, 3, 4) + '" fill="#fff6b0" stroke="#ff9d2e" stroke-width="1.5"/></g>'
  };
  specials.col = '<g transform="rotate(90 50 50)">' + specials.row + '</g>';

  const rock1 = '<path d="M14 70 L10 44 L26 20 L56 12 L82 24 L92 52 L84 80 L56 90 L26 86Z" fill="url(#g-rock)" stroke="#5a544b" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M28 26 L52 18 L70 26" stroke="#efe9de" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>' +
    '<path d="M48 36 L56 52 L46 62 L54 78" stroke="#4a443c" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  const rock2 = '<path d="M12 72 L8 44 L24 18 L56 8 L84 22 L94 52 L86 82 L56 92 L24 88Z" fill="url(#g-rock2)" stroke="#3f3a33" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M26 24 L52 14 L72 24" stroke="#d6d0c4" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>' +
    '<path d="M10 52 Q30 40 50 50 T92 48 L94 56 Q70 64 50 60 T8 62Z" fill="#6fae3e" opacity=".9"/>' +
    '<circle cx="30" cy="70" r="5" fill="#8a8277"/><circle cx="66" cy="76" r="4" fill="#8a8277"/>';

  const vine = '<g fill="none" stroke-linecap="round">' +
    '<path d="M-4 20 C20 40 30 10 50 30 S80 70 104 50" stroke="#2f6b25" stroke-width="10"/>' +
    '<path d="M-4 20 C20 40 30 10 50 30 S80 70 104 50" stroke="#5fae3a" stroke-width="6"/>' +
    '<path d="M-4 80 C24 60 36 92 56 72 S84 40 104 84" stroke="#2f6b25" stroke-width="10"/>' +
    '<path d="M-4 80 C24 60 36 92 56 72 S84 40 104 84" stroke="#76c24a" stroke-width="6"/></g>' +
    '<g fill="#8fdc5a" stroke="#2f6b25" stroke-width="2"><path d="M24 26 q8 -14 18 -6 q-6 12 -18 6Z"/><path d="M70 54 q12 -6 16 6 q-12 6 -16 -6Z"/><path d="M38 78 q4 14 -8 16 q-4 -12 8 -16Z"/></g>';

  const sprite =
    '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">' +
    '<defs>' + defs + '</defs>' +
    pieces.map(function (p, i) { return '<symbol id="pc' + i + '" viewBox="0 0 100 100" overflow="visible">' + p + '</symbol>'; }).join('') +
    '<symbol id="pc-rainbow" viewBox="0 0 100 100" overflow="visible">' + orb + '</symbol>' +
    '<symbol id="sp-row" viewBox="0 0 100 100" overflow="visible">' + specials.row + '</symbol>' +
    '<symbol id="sp-col" viewBox="0 0 100 100" overflow="visible">' + specials.col + '</symbol>' +
    '<symbol id="sp-bomb" viewBox="0 0 100 100" overflow="visible">' + specials.bomb + '</symbol>' +
    '<symbol id="ob-rock1" viewBox="0 0 100 100">' + rock1 + '</symbol>' +
    '<symbol id="ob-rock2" viewBox="0 0 100 100">' + rock2 + '</symbol>' +
    '<symbol id="ob-vine" viewBox="0 0 100 100" overflow="visible">' + vine + '</symbol>' +
    '<symbol id="ic-moss" viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="26" fill="#7cc04a" stroke="#3f7d26" stroke-width="5"/><g fill="#b9ec7f"><circle cx="34" cy="36" r="8"/><circle cx="62" cy="58" r="10"/><circle cx="36" cy="68" r="6"/></g><path d="M66 30 q4 -14 10 -2 M58 34 q-2 -12 8 -8" stroke="#3f7d26" stroke-width="4" fill="none" stroke-linecap="round"/></symbol>' +
    '<symbol id="ic-star" viewBox="0 0 100 100"><path d="' + starPath(50, 54, 44, 21, 5) + '" fill="url(#g-star)" stroke="#d48a00" stroke-width="6" stroke-linejoin="round"/></symbol>' +
    '<symbol id="ic-lock" viewBox="0 0 100 100"><rect x="22" y="44" width="56" height="44" rx="10" fill="#8b6a46" stroke="#5a3f22" stroke-width="5"/><path d="M34 44 V32 a16 16 0 0 1 32 0 V44" stroke="#5a3f22" stroke-width="8" fill="none"/><circle cx="50" cy="64" r="6" fill="#f3d9a6"/></symbol>' +
    '</svg>';

  function use(id, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 100 100"><use href="#' + id + '"/></svg>';
  }

  function pieceHTML(p) {
    let html = '<div class="inner">';
    if (p.special === 'rainbow') html += use('pc-rainbow', 'pc orb');
    else {
      html += use('pc' + p.color, 'pc');
      if (p.special) html += use('sp-' + p.special, 'sp sp-' + p.special);
    }
    return html + '</div>';
  }

  root.KArt = {
    sprite: sprite,
    use: use,
    pieceHTML: pieceHTML,
    starPath: starPath,
    NAMES: ['はっぱ', 'きのみ', 'どんぐり', 'はな', 'しずく', 'ほし'],
    COLORS: ['#6cc04a', '#ef4d57', '#e8a13a', '#f27bb4', '#4aa8ec', '#ffd23a']
  };
})(typeof self !== 'undefined' ? self : this);
