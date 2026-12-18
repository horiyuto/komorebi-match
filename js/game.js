/* こもれびマッチ - 画面と操作 */
(function () {
  'use strict';
  const E = window.KEngine;
  const LEVELS = window.KLevels.LEVELS;
  const AREAS = window.KLevels.AREAS;
  const Art = window.KArt;
  const Sound = window.KSound;

  const $ = function (id) { return document.getElementById(id); };
  let speed = 1;

  function safeStorage() {
    try {
      const k = '__komorebi_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return window.localStorage;
    } catch (e) {
      return window.KSave.memoryStorage();
    }
  }
  const save = window.KSave.createSave(safeStorage(), 'komorebi-match-v1');

  document.getElementById('sprite-host').innerHTML = Art.sprite;
  Sound.setSfx(save.setting('sfx') !== false);
  Sound.setBgm(save.setting('bgm') !== false);
  window.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') Sound.unlock(); }, { capture: true });
  window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') Sound.unlock(); }, { capture: true });
  window.addEventListener('keydown', Sound.unlock, { capture: true });

  /* ---------- 画面切り替え ---------- */
  function showScreen(name) {
    let theme = '';
    if (name === 'game') {
      const area = LEVELS[levelIndex].area;
      const areaStart = LEVELS.findIndex(function (lv) { return lv.area === area; });
      theme = AREAS[area].theme;
      Sound.setScene(theme, Math.floor((levelIndex - areaStart) / 2));
    } else {
      if ($('screen-game').classList.contains('active')) Sound.stopEffects();
      Sound.setScene();
    }
    $('app').dataset.theme = theme;
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + name); });
    if (name === 'map') renderMap();
    if (name === 'game') requestAnimationFrame(layoutBoard);
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1400);
  }

  /* ---------- モーダル ---------- */
  let modalOnClose = null, modalReturnFocus = null;
  function openModal(html, onClose) {
    if (!$('modal').classList.contains('show')) modalReturnFocus = document.activeElement;
    $('modal-body').innerHTML = html;
    $('modal').classList.add('show');
    $('modal').setAttribute('aria-hidden', 'false');
    modalOnClose = onClose || null;
    const first = $('modal-body').querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
  function closeModal() {
    if (modalReturnFocus && modalReturnFocus.isConnected) modalReturnFocus.focus({ preventScroll: true });
    if ($('modal').contains(document.activeElement)) document.activeElement.blur();
    modalReturnFocus = null;
    $('modal').classList.remove('show');
    $('modal').setAttribute('aria-hidden', 'true');
    const cb = modalOnClose; modalOnClose = null;
    if (cb) cb();
  }
  function bindModal(map) {
    Object.keys(map).forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { Sound.play('tap'); map[id](); });
    });
  }

  function goalIcon(g) {
    switch (g.type) {
      case 'collect': return Art.use('pc' + g.color);
      case 'moss': return Art.use('ic-moss');
      case 'rock': return Art.use('ob-rock1');
      case 'vine': return '<span class="ic" style="position:relative;width:28px;height:28px;display:inline-block">' + Art.use('pc0') + '<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><use href="#ob-vine"/></svg></span>';
      case 'score': return Art.use('ic-star');
    }
    return '';
  }
  function goalLabel(g) {
    switch (g.type) {
      case 'collect': return Art.NAMES[g.color] + 'を集める';
      case 'moss': return 'こけをはがす';
      case 'rock': return 'いしをくだく';
      case 'vine': return 'つるをほどく';
      case 'score': return 'スコア';
    }
    return '';
  }
  function goalChip(g, remaining) {
    return '<div class="goal' + (remaining === 0 ? ' done' : '') + '" title="' + goalLabel(g) + '">' + goalIcon(g) +
      '<span class="remaining">' + (remaining === 0 ? '✓' : remaining) + '</span></div>';
  }

  /* ---------- タイトル ---------- */
  (function buildTitle() {
    let html = '';
    for (let i = 0; i < 6; i++) html += '<svg viewBox="0 0 100 100" style="animation-delay:' + (i * 0.18) + 's"><use href="#pc' + i + '"/></svg>';
    $('logo-pieces').innerHTML = html;
  })();
  $('btn-play').addEventListener('click', function () { Sound.play('tap'); showScreen('map'); });
  $('btn-howto').addEventListener('click', function () { Sound.play('tap'); openHowto(); });
  $('btn-settings').addEventListener('click', function () { Sound.play('tap'); openSettings(); });
  $('map-back').addEventListener('click', function () { Sound.play('tap'); showScreen('title'); });
  $('map-settings').addEventListener('click', function () { Sound.play('tap'); openSettings(); });

  function openHowto(onClose) {
    const sp = function (id, extra) { return '<span class="ic">' + Art.use('pc1') + (extra ? '<svg viewBox="0 0 100 100"><use href="#' + extra + '"/></svg>' : '') + '</span>'; };
    openModal(
      '<h2>あそびかた</h2>' +
      '<div class="howto">' +
      '<p>となりあうピースを<b>スワイプ</b>（PCはドラッグ、またはクリックで2つ選ぶ）して入れかえ、同じ種類を<b>縦か横に3つ以上</b>そろえると消えます。そろわない入れかえは元にもどり、手数はへりません。</p>' +
      '<p>決められた<b>手数</b>のうちに、画面上の<b>目標</b>を全部達成するとクリア！ 残った手数はボーナスになります。</p>' +
      '<p><b>連鎖ベスト</b>：クリアした回の最長連鎖をステージごとに記録します。クリア後のボーナス連鎖は入りません。</p>' +
      '<h3>とくべつなピース</h3>' +
      '<div class="row">' + sp('sp-row') + '<div><b>かぜのつぼみ</b>（4つ一列）<br>横または縦の1列をまるごと消す</div></div>' +
      '<div class="row">' + sp('sp-bomb') + '<div><b>はじけの実</b>（L字・T字）<br>まわり3×3をはじけさせる</div></div>' +
      '<div class="row">' + Art.use('pc-rainbow') + '<div><b>こもれび玉</b>（5つ一直線）<br>入れかえた相手と同じ種類を全部消す</div></div>' +
      '<p>とくべつなピース同士を入れかえると、合体してもっと大きな技になります！</p>' +
      '<h3>森のしかけ</h3>' +
      '<div class="row">' + Art.use('ic-moss') + '<div><b>こけ</b>：上でピースを消すとはがれる。こい色は2回。</div></div>' +
      '<div class="row">' + Art.use('ob-rock2') + '<div><b>いし</b>：となりでそろえるか技を当てるとくだける。</div></div>' +
      '<div class="row"><span class="ic">' + Art.use('pc4') + '<svg viewBox="0 0 100 100"><use href="#ob-vine"/></svg></span><div><b>つる</b>：まかれたピースは動かせない。そろえるとほどける。</div></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn primary" id="m-ok">わかった！</button></div>',
      onClose
    );
    bindModal({ 'm-ok': closeModal });
  }

  function openSettings(onClose) {
    const render = function () {
      openModal(
        '<h2>せってい</h2>' +
        '<div class="setting-row"><span>効果音</span><button class="toggle' + (Sound.sfx ? ' on' : '') + '" id="t-sfx" aria-label="効果音" aria-pressed="' + Sound.sfx + '"></button></div>' +
        '<div class="setting-row"><span>BGM</span><button class="toggle' + (Sound.bgm ? ' on' : '') + '" id="t-bgm" aria-label="BGM" aria-pressed="' + Sound.bgm + '"></button></div>' +
        '<div class="modal-actions"><button class="btn primary" id="m-close">とじる</button></div>' +
        '<button class="link-btn" id="m-reset">進捗をリセット</button>',
        onClose
      );
      $('t-sfx').addEventListener('click', function () {
        Sound.setSfx(!Sound.sfx); save.setSetting('sfx', Sound.sfx);
        this.classList.toggle('on', Sound.sfx);
        this.setAttribute('aria-pressed', Sound.sfx);
        Sound.play('tap');
      });
      $('t-bgm').addEventListener('click', function () {
        Sound.setBgm(!Sound.bgm); save.setSetting('bgm', Sound.bgm);
        this.classList.toggle('on', Sound.bgm);
        this.setAttribute('aria-pressed', Sound.bgm);
        Sound.play('tap');
      });
      bindModal({
        'm-close': closeModal,
        'm-reset': function () {
          openModal('<h2>リセットしますか？</h2><p>クリア記録と星がすべて消えます。</p>' +
            '<div class="modal-actions row"><button class="btn small" id="m-no">やめる</button><button class="btn small primary" id="m-yes">リセット</button></div>', onClose);
          bindModal({
            'm-no': render,
            'm-yes': function () { save.reset(); closeModal(); toast('リセットしました'); if ($('screen-map').classList.contains('active')) renderMap(); }
          });
        }
      });
    };
    render();
  }

  /* ---------- マップ ---------- */
  const TREE = function (hue, s) {
    return '<svg viewBox="0 0 100 120" width="' + 70 * s + '" height="' + 84 * s + '"><rect x="44" y="70" width="12" height="40" rx="5" fill="#7a5230"/>' +
      '<circle cx="50" cy="50" r="34" fill="hsl(' + hue + ',45%,38%)"/><circle cx="34" cy="60" r="22" fill="hsl(' + hue + ',48%,44%)"/>' +
      '<circle cx="66" cy="58" r="24" fill="hsl(' + hue + ',48%,42%)"/><circle cx="44" cy="36" r="14" fill="hsl(' + hue + ',55%,55%)" opacity=".6"/></svg>';
  };
  const SHROOM = '<svg viewBox="0 0 100 100" width="40" height="40"><rect x="40" y="50" width="20" height="36" rx="8" fill="#fff3dc"/><path d="M10 56 Q50 0 90 56Z" fill="#e8584a"/><circle cx="36" cy="38" r="6" fill="#fff"/><circle cx="60" cy="30" r="5" fill="#fff"/><circle cx="68" cy="46" r="4" fill="#fff"/></svg>';

  function renderMap() {
    const inner = $('map-inner');
    const n = LEVELS.length, spacing = 100, gap = 110;
    const H = 120 + n * spacing + AREAS.length * gap;
    const pos = LEVELS.map(function (lv, i) {
      return { x: 50 + 27 * Math.sin(i * 0.85), y: H - 110 - i * spacing - lv.area * gap };
    });
    inner.style.height = H + 'px';
    let html = '';
    AREAS.forEach(function (area, a) {
      const idx = LEVELS.map(function (lv, i) { return lv.area === a ? i : -1; }).filter(function (i) { return i >= 0; });
      const top = pos[idx[idx.length - 1]].y - 70, bottom = pos[idx[0]].y + 100;
      html += '<div class="area-band ' + area.theme + '" style="top:' + top + 'px;height:' + (bottom - top) + 'px"></div>';
      html += '<div class="area-title" style="top:' + (pos[idx[0]].y + 52) + 'px">' + (a + 1) + '. ' + area.name + '</div>';
    });
    // 道
    let d = 'M' + pos[0].x + ' ' + pos[0].y;
    for (let i = 1; i < n; i++) {
      const p0 = pos[i - 1], p1 = pos[i], my = (p0.y + p1.y) / 2;
      d += ' C' + p0.x + ' ' + my + ' ' + p1.x + ' ' + my + ' ' + p1.x + ' ' + p1.y;
    }
    html += '<svg class="map-path" viewBox="0 0 100 ' + H + '" preserveAspectRatio="none" style="height:' + H + 'px">' +
      '<path d="' + d + '" stroke="#8a6438" stroke-width="22" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".55"/>' +
      '<path d="' + d + '" stroke="#f6e2b0" stroke-width="14" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
      '<path d="' + d + '" stroke="#fff" stroke-width="3" fill="none" stroke-dasharray="2 14" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".8"/></svg>';
    // 飾り
    for (let k = 0; k < n * 1.4; k++) {
      const y = H - 60 - k * (spacing / 1.4) - 30;
      const leftSide = k % 2 === 0;
      const x = leftSide ? 2 + ((k * 37) % 9) : 78 + ((k * 23) % 10);
      const area = AREAS[Math.min(AREAS.length - 1, Math.floor(k / 1.4 / 6))];
      const hue = area.theme === 'tree' ? 150 + (k % 3) * 10 : 100 + (k % 4) * 8;
      html += '<div class="map-deco" style="left:' + x + '%;top:' + y + 'px">' + (k % 5 === 3 ? SHROOM : TREE(hue, 0.7 + (k % 3) * 0.15)) + '</div>';
    }
    const current = save.highestUnlocked(n);
    LEVELS.forEach(function (lv, i) {
      const unlockedLv = save.isUnlocked(i);
      const stars = save.stars(i);
      let cls = 'node';
      if (!unlockedLv) cls += ' locked';
      else if (stars > 0) cls += ' cleared';
      if (i === current && stars === 0) cls += ' current';
      let inner2 = unlockedLv ? String(i + 1) : '<svg class="lock" viewBox="0 0 100 100"><use href="#ic-lock"/></svg>';
      if (unlockedLv && stars > 0) {
        inner2 += '<div class="stars">';
        for (let s = 0; s < 3; s++) inner2 += '<svg viewBox="0 0 100 100" class="' + (s < stars ? '' : 'off') + '"><use href="#ic-star"/></svg>';
        inner2 += '</div>';
      }
      if (i === current) inner2 += '<svg class="here" viewBox="0 0 100 100"><use href="#pc0"/></svg>';
      html += '<button class="' + cls + '" data-level="' + i + '" style="left:' + pos[i].x + '%;top:' + pos[i].y + 'px" aria-label="ステージ' + (i + 1) + (unlockedLv ? '' : '（ロック中）') + '">' + inner2 + '</button>';
    });
    inner.innerHTML = html;
    $('star-total').textContent = save.totalStars() + ' / ' + n * 3;
    inner.querySelectorAll('.node').forEach(function (b) {
      b.addEventListener('click', function () {
        const i = Number(b.dataset.level);
        if (!save.isUnlocked(i)) { Sound.play('invalid'); toast('まえのステージをクリアしよう'); return; }
        Sound.play('tap');
        openLevelIntro(i);
      });
    });
    const scroller = $('map-scroll');
    requestAnimationFrame(function () {
      scroller.scrollTop = Math.max(0, pos[current].y - scroller.clientHeight * 0.55);
    });
  }

  function openLevelIntro(i) {
    const lv = LEVELS[i];
    const best = save.best(i);
    const bestChain = save.bestChain(i);
    let goals = '';
    lv.goals.forEach(function (g) {
      let target = g.target;
      if (g.type === 'moss' || g.type === 'rock' || g.type === 'vine') {
        const grid = E.parseLayout(lv.layout);
        target = 0;
        grid.cells.forEach(function (row) { row.forEach(function (c) { if (c[g.type] > 0) target++; }); });
      }
      goals += '<div class="goal" title="' + goalLabel(g) + '">' + goalIcon(g) + '<span>' + target + '</span></div>';
    });
    const goalText = lv.goals.map(goalLabel).join('・');
    openModal(
      '<h2>ステージ ' + (i + 1) + '</h2><p class="sub">' + AREAS[lv.area].name + '「' + lv.name + '」</p>' +
      '<div class="modal-goals">' + goals + '</div>' +
      '<p style="margin:4px 0">' + goalText + '<br>手数 <b>' + lv.moves + '</b> 回のうちに達成しよう！</p>' +
      (lv.tip ? '<div class="tip">💡 ' + lv.tip + '</div>' : '') +
      (best ? '<p style="margin:4px 0;font-size:13px;color:#8a6a3a">ハイスコア ' + best.toLocaleString() + '</p>' : '') +
      (bestChain ? '<p class="chain-record">連鎖ベスト ' + bestChain + '連鎖</p>' : '') +
      '<div class="modal-actions"><button class="btn primary big" id="m-start">はじめる</button><button class="btn small" id="m-cancel">もどる</button></div>'
    );
    bindModal({
      'm-start': function () { closeModal(); startLevel(i); },
      'm-cancel': closeModal
    });
  }

  /* ---------- ゲーム本体 ---------- */
  const boardEl = $('board'), tilesEl = $('tiles'), piecesEl = $('pieces'), overEl = $('overlays'), fxEl = $('fx');
  let state = null, levelIndex = 0, busy = false, selected = null, ended = false;
  let runBestChain = 0;
  let pieceEls = new Map(), tileEls = [], obEls = [];
  let cellSize = 44, hintTimer = null, skipRequested = false, runToken = 0;

  function startLevel(i) {
    levelIndex = i;
    runToken++;
    Sound.stopEffects();
    Sound.play('tap');
    state = E.createGame(LEVELS[i]);
    busy = false; selected = null; ended = false; skipRequested = false; speed = 1;
    runBestChain = 0; bonusRunning = false;
    drag = null;
    $('area-label').textContent = AREAS[LEVELS[i].area].name + '  /  ステージ ' + (i + 1);
    $('stage-label').textContent = LEVELS[i].name;
    $('guide').textContent = i === 0 ? 'となりと入れかえて、3つそろえよう' : LEVELS[i].goals.map(goalLabel).join('・');
    showScreen('game');
    buildBoard();
    updateHud(true);
    resetHint();
  }

  function buildBoard() {
    boardEl.style.setProperty('--cols', state.cols);
    boardEl.style.setProperty('--rows', state.rows);
    tilesEl.innerHTML = ''; piecesEl.innerHTML = ''; overEl.innerHTML = ''; fxEl.innerHTML = '';
    pieceEls = new Map(); tileEls = []; obEls = [];
    for (let r = 0; r < state.rows; r++) {
      tileEls.push([]); obEls.push([]);
      for (let c = 0; c < state.cols; c++) {
        const cell = state.cells[r][c];
        obEls[r].push({});
        if (cell.void) { tileEls[r].push(null); continue; }
        const t = document.createElement('div');
        t.className = 'tile' + ((r + c) % 2 ? ' alt' : '');
        t.style.setProperty('--r', r); t.style.setProperty('--c', c);
        t.innerHTML = '<div class="moss"></div>';
        tilesEl.appendChild(t);
        tileEls[r].push(t);
      }
    }
    updateObstacles(true);
    layoutBoard();
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const p = state.cells[r][c].piece;
        if (!p) continue;
        const el = createPieceEl(p, r - state.rows - 1, c);
        el.classList.add('fall');
        el.style.transitionDuration = (380 + r * 25 + c * 15) + 'ms';
      }
    }
    void piecesEl.offsetWidth;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const p = state.cells[r][c].piece;
        if (p) setXY(pieceEls.get(p.id), r, c);
      }
    }
  }

  function layoutBoard() {
    if (!state) return;
    const wrap = $('board-wrap');
    const w = wrap.clientWidth - 16 - 16, h = wrap.clientHeight - 24 - 16;
    if (w <= 0 || h <= 0) return;
    cellSize = Math.floor(Math.max(20, Math.min(w / state.cols, h / state.rows, 72)));
    boardEl.style.setProperty('--cell', cellSize + 'px');
  }
  window.addEventListener('resize', layoutBoard);
  new ResizeObserver(layoutBoard).observe($('board-wrap'));
  window.addEventListener('orientationchange', function () { setTimeout(layoutBoard, 200); });

  function updateObstacles(initial) {
    let anyRock = false, anyVine = false;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.cells[r][c];
        const t = tileEls[r][c];
        if (t) {
          t.classList.toggle('m1', cell.moss === 1);
          t.classList.toggle('m2', cell.moss >= 2);
        }
        const slot = obEls[r][c];
        [['rock', cell.rock], ['vine', cell.vine]].forEach(function (pair) {
          const kind = pair[0], lvl = pair[1];
          const el = slot[kind];
          if (lvl > 0) {
            const sym = kind === 'rock' ? 'ob-rock' + Math.min(2, lvl) : 'ob-vine';
            if (!el) {
              const o = document.createElement('div');
              o.className = 'ob ' + kind;
              o.style.setProperty('--r', r); o.style.setProperty('--c', c);
              o.innerHTML = '<svg viewBox="0 0 100 100"><use href="#' + sym + '"/></svg>';
              o._lvl = lvl;
              overEl.appendChild(o);
              slot[kind] = o;
            } else if (el._lvl !== lvl) {
              el._lvl = lvl;
              el.innerHTML = '<svg viewBox="0 0 100 100"><use href="#' + sym + '"/></svg>';
              el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
              if (!initial) kind === 'rock' ? anyRock = true : anyVine = true;
            }
          } else if (el) {
            slot[kind] = null;
            el.classList.add('gone');
            setTimeout(function () { el.remove(); }, 380);
            if (!initial) kind === 'rock' ? anyRock = true : anyVine = true;
          }
        });
      }
    }
    if (anyRock) Sound.play('rock');
    if (anyVine) Sound.play('vine');
  }

  function setXY(el, r, c) {
    el.style.setProperty('--x', c);
    el.style.setProperty('--y', r);
    el._r = r; el._c = c;
  }

  function createPieceEl(p, r, c) {
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.id = p.id;
    setLook(el, p);
    setXY(el, r, c);
    piecesEl.appendChild(el);
    pieceEls.set(p.id, el);
    return el;
  }

  function setLook(el, p) {
    const key = p.color + ':' + (p.special || '');
    if (el._look === key) return false;
    const changed = el._look != null;
    el._look = key;
    el.innerHTML = Art.pieceHTML(p);
    if (changed) { el.classList.remove('appear'); void el.offsetWidth; el.classList.add('appear'); }
    return changed;
  }

  // 盤面の状態とDOMを合わせる。動いたピースはアニメーション
  function sync(spawnFrom) {
    let maxDur = 0;
    const seen = new Set();
    const toMove = [];
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const p = state.cells[r][c].piece;
        if (!p) continue;
        seen.add(p.id);
        let el = pieceEls.get(p.id);
        if (!el) {
          if (spawnFrom && spawnFrom.has(p.id)) {
            el = createPieceEl(p, spawnFrom.get(p.id), c);
          } else {
            el = createPieceEl(p, r, c);
            el.classList.add('appear');
            continue;
          }
        }
        setLook(el, p);
        if (el._r !== r || el._c !== c) toMove.push([el, r, c]);
      }
    }
    pieceEls.forEach(function (el, id) {
      if (!seen.has(id)) { el.remove(); pieceEls.delete(id); }
    });
    if (toMove.length) void piecesEl.offsetWidth;
    toMove.forEach(function (m) {
      const el = m[0], r = m[1], c = m[2];
      const dist = Math.abs(r - el._r) + Math.abs(c - el._c);
      const falling = r > el._r && c === el._c;
      const dur = Math.round((falling ? 120 + 60 * Math.sqrt(dist) * 1.6 : 160 + 40 * Math.sqrt(dist)) * speed);
      el.classList.toggle('fall', falling);
      el.classList.remove('land');
      el.style.transitionDuration = dur + 'ms';
      setXY(el, r, c);
      if (falling) setTimeout(function () { el.classList.add('land'); setTimeout(function () { el.classList.remove('land'); }, 220); }, dur);
      maxDur = Math.max(maxDur, dur);
    });
    return maxDur;
  }

  let lastHud = null;
  function updateHud(reset) {
    const movesEl = $('moves');
    if (!reset && lastHud && lastHud.moves !== state.moves) {
      $('moves-box').classList.remove('bump'); void $('moves-box').offsetWidth; $('moves-box').classList.add('bump');
    }
    movesEl.textContent = state.moves;
    $('moves-box').classList.toggle('warn', state.moves <= 5 && !ended);
    $('score').textContent = state.score.toLocaleString();
    const stars = state.level.stars;
    const max = stars[2];
    $('score-fill').style.width = Math.min(100, state.score / max * 100) + '%';
    if (reset) {
      let marks = '';
      for (let s = 0; s < 3; s++) {
        const at = s === 0 ? Math.max(stars[0], max * 0.15) : stars[s];
        marks += '<svg viewBox="0 0 100 100" style="left:' + Math.min(100, at / max * 100) + '%"><use href="#ic-star"/></svg>';
      }
      $('score-marks').innerHTML = marks;
    }
    const markEls = $('score-marks').children;
    const done = E.goalsDone(state);
    Sound.setLift(!ended && state.moves <= state.level.moves / 2);
    $('chain-record').textContent = '連鎖　今回 ' + (runBestChain || '–') + ' / ベスト ' + (save.bestChain(levelIndex) || '–');
    for (let s = 0; s < markEls.length; s++) {
      markEls[s].classList.toggle('on', s === 0 ? done : state.score >= stars[s]);
    }
    const rem = state.goals.map(function (g) { return E.goalRemaining(state, g); });
    if (reset || !lastHud) {
      $('goals').innerHTML = state.goals.map(function (g, i) { return goalChip(g, rem[i]); }).join('');
    } else {
      const chips = $('goals').children;
      let completed = false;
      rem.forEach(function (n, i) {
        if (lastHud.rem[i] === n) return;
        const chip = chips[i];
        chip.querySelector('.remaining').textContent = n === 0 ? '✓' : n;
        if (n === 0) completed = true;
        chip.classList.toggle('done', n === 0);
        chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
      });
      if (completed && !ended) Sound.play('goal');
    }
    lastHud = { moves: state.moves, rem: rem };
  }

  /* ---------- 入力 ---------- */
  const sleep = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  let drag = null, bonusRunning = false;

  function cellAt(e) {
    const rect = boardEl.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left) / cellSize), r = Math.floor((e.clientY - rect.top) / cellSize);
    if (r < 0 || c < 0 || r >= state.rows || c >= state.cols) return null;
    return { r: r, c: c };
  }
  function elAt(pos) {
    const p = state.cells[pos.r][pos.c].piece;
    return p ? pieceEls.get(p.id) : null;
  }
  function select(pos) {
    clearSelection();
    selected = pos;
    const el = elAt(pos);
    if (el) el.classList.add('selected');
  }
  function clearSelection() {
    selected = null;
    piecesEl.querySelectorAll('.piece.selected').forEach(function (el) { el.classList.remove('selected'); });
  }
  function nudge(el) {
    if (!el) return;
    el.classList.remove('kept'); void el.offsetWidth; el.classList.add('kept');
  }

  boardEl.addEventListener('pointerdown', function (e) {
    if (!state || busy || ended || drag || e.button !== 0) return;
    const cell = cellAt(e);
    if (!cell) return;
    e.preventDefault();
    drag = { cell: cell, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
  });
  boardEl.addEventListener('pointermove', function (e) {
    if (!drag || drag.id !== e.pointerId || drag.moved) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const th = Math.max(8, cellSize * 0.3);
    if (Math.abs(dx) < th && Math.abs(dy) < th) return;
    drag.moved = true;
    const a = drag.cell;
    const b = Math.abs(dx) > Math.abs(dy) ? { r: a.r, c: a.c + Math.sign(dx) } : { r: a.r + Math.sign(dy), c: a.c };
    clearSelection();
    attemptSwap(a, b);
  });
  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    if (d.moved || busy || ended || e.type === 'pointercancel') return;
    const a = d.cell;
    if (selected && Math.abs(selected.r - a.r) + Math.abs(selected.c - a.c) === 1) {
      const s = selected;
      clearSelection();
      attemptSwap(s, a);
      return;
    }
    if (selected && selected.r === a.r && selected.c === a.c) { clearSelection(); return; }
    const cell = state.cells[a.r][a.c];
    if (E.movable(cell)) { select(a); Sound.play('tap'); resetHint(); }
    else { clearSelection(); nudge(elAt(a)); }
  }
  boardEl.addEventListener('pointerup', endDrag);
  boardEl.addEventListener('pointercancel', endDrag);
  $('screen-game').addEventListener('pointerdown', function () { if (bonusRunning) skipRequested = true; });

  async function attemptSwap(a, b) {
    if (busy || ended || !state) return;
    if (b.r < 0 || b.c < 0 || b.r >= state.rows || b.c >= state.cols) return;
    busy = true;
    clearHint();
    const token = runToken;
    const elA = elAt(a), elB = elAt(b);
    const res = E.trySwap(state, a, b);
    if (!res.valid) {
      if (res.reason === 'noMatch' && elA && elB) {
        [elA, elB].forEach(function (el) { el.classList.remove('fall'); el.style.transitionDuration = '140ms'; });
        setXY(elA, b.r, b.c); setXY(elB, a.r, a.c);
        await sleep(150);
        if (token !== runToken) return;
        Sound.play('invalid');
        setXY(elA, a.r, a.c); setXY(elB, b.r, b.c);
        await sleep(150);
      } else {
        Sound.play('invalid');
        nudge(elA); nudge(elB);
      }
      if (token === runToken) { busy = false; resetHint(); }
      return;
    }
    Sound.play('swap');
    [elA, elB].forEach(function (el) { if (el) { el.classList.remove('fall'); el.style.transitionDuration = '150ms'; } });
    if (elA) setXY(elA, b.r, b.c);
    if (elB) setXY(elB, a.r, a.c);
    updateHud();
    await sleep(165);
    if (token !== runToken) return;
    await runResolution(token);
    if (token !== runToken) return;
    await afterMove(token);
  }

  /* ---------- 消去と落下の演出 ---------- */
  async function runResolution(token) {
    let step;
    while (token === runToken && (step = E.resolveStep(state))) {
      await animateClear(step, token);
      if (token !== runToken) return;
      const g = E.applyGravity(state);
      const spawnFrom = new Map();
      g.spawned.forEach(function (s) { spawnFrom.set(s.id, s.fromRow); });
      const dur = sync(spawnFrom);
      updateHud();
      await sleep(dur + 30);
      if (skipRequested && bonusRunning) return;
    }
  }

  function addFx(cls, style, html) {
    const el = document.createElement('div');
    el.className = cls;
    if (style) Object.keys(style).forEach(function (k) { el.style[k] = style[k]; });
    if (html) el.innerHTML = html;
    fxEl.appendChild(el);
    return el;
  }

  function drawEffect(e) {
    const cs = cellSize;
    let el = null;
    if (e.type === 'row') el = addFx('fx-beam row', { top: ((e.r + 0.25) * cs) + 'px' });
    else if (e.type === 'col') el = addFx('fx-beam col', { left: ((e.c + 0.25) * cs) + 'px' });
    else if (e.type === 'bomb') {
      const size = (2 * e.radius + 1.6) * cs;
      el = addFx('fx-ring', { left: ((e.c + 0.5) * cs - size / 2) + 'px', top: ((e.r + 0.5) * cs - size / 2) + 'px', width: size + 'px', height: size + 'px' });
      const fr = $('board-frame');
      fr.classList.remove('shake'); void fr.offsetWidth; fr.classList.add('shake');
    } else if (e.type === 'rainbow') {
      const W = state.cols * cs, H = state.rows * cs;
      const x0 = (e.c + 0.5) * cs, y0 = (e.r + 0.5) * cs;
      const col = Art.COLORS[e.color] || '#fff';
      let lines = '';
      e.targets.forEach(function (t) {
        const x1 = (t.c + 0.5) * cs, y1 = (t.r + 0.5) * cs;
        lines += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y1 + '" stroke="#fff" stroke-width="7" stroke-linecap="round"/>' +
          '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y1 + '" stroke="' + col + '" stroke-width="3.5" stroke-linecap="round"/>';
      });
      el = addFx('', null, '<svg class="fx-svg" viewBox="0 0 ' + W + ' ' + H + '">' + lines + '</svg>');
      el.style.position = 'absolute'; el.style.inset = '0';
    } else if (e.type === 'all') el = addFx('fx-flash');
    if (el) setTimeout(function () { el.remove(); }, 750);
  }

  function particles(r, c, color, count) {
    const cs = cellSize;
    const col = color >= 0 ? Art.COLORS[color] : '#ffe680';
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, d = cs * (0.5 + Math.random() * 0.6);
      const el = addFx('particle' + (color === 0 ? ' leafy' : ''), {
        left: ((c + 0.5) * cs) + 'px', top: ((r + 0.5) * cs) + 'px', background: col
      });
      el.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
      el.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px');
      setTimeout(function () { el.remove(); }, 560);
    }
  }

  const COMBO_WORDS = ['', '', 'いいね！', 'すごい！', 'すばらしい！', 'こもれびー！'];
  async function animateClear(step, token) {
    const types = step.effects.map(function (e) { return e.type; });
    if (types.indexOf('all') >= 0 || types.indexOf('rainbow') >= 0) Sound.play('rainbow');
    else if (types.indexOf('bomb') >= 0) Sound.play('bomb');
    else if (types.indexOf('row') >= 0 || types.indexOf('col') >= 0) Sound.play('line');
    if (step.matched || (step.chain >= 2 && !bonusRunning)) Sound.play('match', step.chain);
    if (step.created.length) Sound.play('create');
    step.effects.forEach(drawEffect);
    const many = step.cleared.length > 16;
    let sr = 0, sc = 0;
    step.cleared.forEach(function (cl) {
      const el = pieceEls.get(cl.id);
      if (el) {
        pieceEls.delete(cl.id);
        el.classList.remove('selected', 'hint');
        el.classList.add('pop');
        setTimeout(function () { el.remove(); }, 300);
      }
      particles(cl.r, cl.c, cl.color, many ? 2 : 5);
      sr += cl.r; sc += cl.c;
    });
    step.vines.forEach(function (v) { nudge(pieceEls.get(v.id)); });
    updateObstacles(false);
    const n = step.cleared.length || 1;
    if (step.gained > 0) {
      const el = addFx('float-score', { left: ((sc / n + 0.5) * cellSize) + 'px', top: ((sr / n + 0.5) * cellSize) + 'px' }, '+' + step.gained);
      setTimeout(function () { el.remove(); }, 850);
    }
    if (!bonusRunning) runBestChain = Math.max(runBestChain, step.chain);
    if (step.chain >= 2 && !bonusRunning) {
      const previous = fxEl.querySelector('.combo-text');
      if (previous) previous.remove();
      const el = addFx('combo-text', null, step.chain + '連鎖！<small>' + COMBO_WORDS[Math.min(step.chain, COMBO_WORDS.length - 1)] + '</small>');
      setTimeout(function () { el.remove(); }, 950);
    }
    updateHud();
    await sleep(170 * speed);
    if (token !== runToken) return;
    sync(null);
    await sleep(100 * speed);
  }

  /* ---------- 手番の後処理・勝敗 ---------- */
  async function afterMove(token) {
    const st = E.status(state);
    if (st === 'won') { await winSequence(token); return; }
    if (st === 'lost') {
      ended = true;
      updateHud();
      await sleep(450);
      if (token !== runToken) return;
      Sound.play('lose');
      showLose();
      return;
    }
    if (E.ensureMoves(state) === 'shuffled') {
      toast('手づまり！ シャッフルするよ');
      Sound.play('shuffle');
      await sleep(500);
      if (token !== runToken) return;
      const d = sync(null);
      await sleep(d + 60);
    }
    if (token !== runToken) return;
    busy = false;
    resetHint();
  }

  function showBanner(text, sub) {
    const b = $('banner');
    b.innerHTML = text + (sub ? '<small>' + sub + '</small>' : '');
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }

  function finishInstant() {
    for (let guard = 0; guard < 300; guard++) {
      E.runToStable(state);
      if (E.triggerExistingSpecials(state)) continue;
      if (!E.makeBonus(state)) break;
    }
    E.runToStable(state);
    pieceEls.forEach(function (el) { el.remove(); });
    pieceEls = new Map();
    fxEl.innerHTML = '';
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const p = state.cells[r][c].piece;
        if (p) createPieceEl(p, r, c);
      }
    }
    updateObstacles(false);
    updateHud();
  }

  async function winSequence(token) {
    ended = true;
    busy = true;
    clearSelection();
    clearHint();
    updateHud();
    showBanner('ステージクリア！', state.moves > 0 ? 'のこり手数がボーナスに！' : '');
    Sound.play('win');
    await sleep(1400);
    if (token !== runToken) return;
    bonusRunning = true;
    speed = 0.6;
    skipRequested = false;
    if (state.moves > 0) toast('タップでスキップ');
    for (let guard = 0; guard < 300; guard++) {
      if (token !== runToken) { bonusRunning = false; speed = 1; return; }
      if (skipRequested) { finishInstant(); break; }
      if (E.triggerExistingSpecials(state)) { await runResolution(token); continue; }
      const pos = E.makeBonus(state);
      if (!pos) break;
      Sound.play('bonus', guard);
      sync(null);
      updateHud();
      await sleep(140);
      await runResolution(token);
    }
    bonusRunning = false;
    speed = 1;
    if (token !== runToken) return;
    await sleep(350);
    if (token !== runToken) return;
    const stars = E.starsFor(state);
    const res = save.recordResult(levelIndex, stars, state.score, runBestChain);
    showResult(stars, res);
  }

  function showResult(stars, res) {
    const lv = LEVELS[levelIndex];
    const next = levelIndex + 1 < LEVELS.length;
    let starHtml = '';
    for (let s = 0; s < 3; s++) starHtml += '<svg viewBox="0 0 100 100"><use href="#ic-star"/></svg>';
    const allClear = levelIndex === LEVELS.length - 1;
    openModal(
      '<h2>ステージ ' + (levelIndex + 1) + ' クリア！</h2><p class="sub">' + lv.name + '</p>' +
      '<div class="result-stars" id="result-stars">' + starHtml + '</div>' +
      '<div class="result-score">' + state.score.toLocaleString() + (res.newBest ? '<span class="badge">ハイスコア！</span>' : '') + '</div>' +
      '<p class="chain-record">最長 ' + runBestChain + '連鎖' + (res.chainImproved ? '<span class="badge">連鎖ベスト更新！</span>' : '') + '</p>' +
      (allClear ? '<div class="tip">🌳 森に朝がやってきたよ！ 全ステージクリアおめでとう！ 星3つをめざしてみよう。</div>' : '') +
      '<div class="modal-actions">' + (next ? '<button class="btn primary big" id="m-next">つぎへ</button>' : '') +
      '<div class="modal-actions row"><button class="btn small" id="m-retry">もう一度</button><button class="btn small" id="m-map">地図へ</button></div></div>'
    );
    const resultStars = $('result-stars');
    for (let s = 0; s < stars; s++) {
      setTimeout(function () {
        if (!resultStars.isConnected || !$('modal').classList.contains('show')) return;
        resultStars.children[s].classList.add('on');
        Sound.play('star', s);
      }, 300 + s * 380);
    }
    bindModal({
      'm-next': function () { closeModal(); showScreen('map'); openLevelIntro(levelIndex + 1); },
      'm-retry': function () { closeModal(); startLevel(levelIndex); },
      'm-map': function () { closeModal(); showScreen('map'); }
    });
  }

  function showLose() {
    const chips = state.goals.map(function (g) { return goalChip(g, E.goalRemaining(state, g)); }).join('');
    openModal(
      '<h2>手数がなくなっちゃった…</h2><p class="sub">あと少し！ のこりの目標</p>' +
      '<div class="modal-goals">' + chips + '</div>' +
      '<div class="modal-actions"><button class="btn primary big" id="m-retry">もう一度</button><button class="btn small" id="m-map">地図へ</button></div>'
    );
    bindModal({
      'm-retry': function () { closeModal(); startLevel(levelIndex); },
      'm-map': function () { closeModal(); showScreen('map'); }
    });
  }

  function openPause() {
    if (ended) return;
    drag = null;
    clearHint();
    openModal(
      '<h2>ひとやすみ</h2><p class="sub">ステージ ' + (levelIndex + 1) + '「' + LEVELS[levelIndex].name + '」</p>' +
      '<div class="modal-actions"><button class="btn primary" id="m-resume">つづける</button>' +
      '<button class="btn" id="m-howto">あそびかた</button><button class="btn" id="m-set">せってい</button>' +
      '<button class="btn" id="m-restart">やりなおす</button><button class="btn" id="m-quit">地図にもどる</button></div>'
    );
    bindModal({
      'm-resume': function () { closeModal(); resetHint(); },
      'm-howto': function () { openHowto(openPause); },
      'm-set': function () { openSettings(openPause); },
      'm-restart': function () { closeModal(); startLevel(levelIndex); },
      'm-quit': function () { closeModal(); runToken++; bonusRunning = false; speed = 1; clearHint(); showScreen('map'); }
    });
  }
  $('btn-pause').addEventListener('click', function () { Sound.play('tap'); openPause(); });

  /* ---------- ヒント ---------- */
  function clearHint() {
    clearTimeout(hintTimer);
    piecesEl.querySelectorAll('.piece.hint').forEach(function (el) { el.classList.remove('hint'); });
  }
  function resetHint() {
    clearHint();
    hintTimer = setTimeout(showHint, 6000);
  }
  $('btn-hint').addEventListener('click', function () { showHint(true); });
  function showHint(manual) {
    if (!state || busy || ended || !$('screen-game').classList.contains('active')) return;
    if (drag || (selected && !manual) || $('modal').classList.contains('show')) { resetHint(); return; }
    clearHint();
    clearSelection();
    if (manual) Sound.play('tap');
    const moves = E.findMoves(state);
    if (!moves.length) return;
    const m = moves[Math.floor(Math.random() * moves.length)];
    m.forEach(function (p) { const el = elAt(p); if (el) el.classList.add('hint'); });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('modal').classList.contains('show')) {
        const cancel = $('m-cancel') || $('m-resume') || $('m-close') || $('m-ok');
        if (cancel) cancel.click();
      } else if ($('screen-game').classList.contains('active') && !ended) openPause();
    }
  });

  // 自動テスト用の参照
  window.__komorebi = {
    get state() { return state; },
    get busy() { return busy; },
    get ended() { return ended; },
    get cellSize() { return cellSize; },
    startLevel: startLevel,
    showScreen: showScreen,
    refresh: function () { sync(null); updateObstacles(true); updateHud(); },
    save: save
  };
})();
