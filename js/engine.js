/* こもれびマッチ - ゲームロジック (DOM非依存) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SPECIAL_BONUS = { row: 60, col: 60, bomb: 100, rainbow: 200 };

  function createRng(seed) {
    let a = seed >>> 0;
    const rng = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.int = function (n) { return Math.floor(rng() * n); };
    return rng;
  }

  function parseLayout(layout) {
    const rows = layout.length;
    let cols = 0;
    layout.forEach(function (s) { cols = Math.max(cols, s.length); });
    const cells = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const ch = layout[r][c] || '#';
        const cell = { void: false, piece: null, moss: 0, rock: 0, vine: 0 };
        switch (ch) {
          case '#': case ' ': cell.void = true; break;
          case '.': break;
          case 'm': cell.moss = 1; break;
          case 'M': cell.moss = 2; break;
          case 'r': cell.rock = 1; break;
          case 'R': cell.rock = 2; break;
          case 'v': cell.vine = 1; break;
          case 'w': cell.vine = 1; cell.moss = 1; break;
          case 'W': cell.vine = 1; cell.moss = 2; break;
          default: throw new Error('Unknown layout char: ' + ch);
        }
        row.push(cell);
      }
      cells.push(row);
    }
    return { rows: rows, cols: cols, cells: cells };
  }

  function forEachCell(state, fn) {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) fn(state.cells[r][c], r, c);
    }
  }

  function inBounds(state, r, c) {
    return r >= 0 && r < state.rows && c >= 0 && c < state.cols;
  }

  function movable(cell) {
    return !!(cell && !cell.void && !cell.rock && cell.piece && !cell.vine);
  }

  function makePiece(state, color, special) {
    return { id: state.nextId++, color: color, special: special || null };
  }

  function matchColor(state, r, c) {
    const cell = state.cells[r][c];
    if (cell.void || cell.rock || !cell.piece) return -1;
    if (cell.piece.special === 'rainbow') return -1;
    return cell.piece.color;
  }

  function pickSafeColor(state, r, c) {
    const bad = {};
    if (c >= 2) {
      const a = matchColor(state, r, c - 1);
      if (a >= 0 && a === matchColor(state, r, c - 2)) bad[a] = true;
    }
    if (r >= 2) {
      const b = matchColor(state, r - 1, c);
      if (b >= 0 && b === matchColor(state, r - 2, c)) bad[b] = true;
    }
    const allowed = [];
    for (let k = 0; k < state.colors; k++) if (!bad[k]) allowed.push(k);
    if (!allowed.length) return state.rng.int(state.colors);
    return allowed[state.rng.int(allowed.length)];
  }

  function countObstacles(state) {
    const out = { moss: 0, rock: 0, vine: 0 };
    forEachCell(state, function (cell) {
      if (cell.moss > 0) out.moss++;
      if (cell.rock > 0) out.rock++;
      if (cell.vine > 0) out.vine++;
    });
    return out;
  }

  function createGame(level, options) {
    const opts = options || {};
    const seed = opts.seed != null ? opts.seed : ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    const grid = parseLayout(level.layout);
    const state = {
      level: level,
      rows: grid.rows,
      cols: grid.cols,
      cells: grid.cells,
      colors: level.colors || 5,
      rng: createRng(seed),
      nextId: 1,
      score: 0,
      moves: level.moves,
      movesUsed: 0,
      chain: 0,
      pending: null,
      goals: level.goals.map(function (g) { return Object.assign({ progress: 0 }, g); })
    };
    state.initial = countObstacles(state);
    fillInitial(state);
    return state;
  }

  function fillInitial(state) {
    for (let attempt = 0; attempt < 100; attempt++) {
      forEachCell(state, function (cell, r, c) {
        if (cell.void || cell.rock) { cell.piece = null; return; }
        cell.piece = makePiece(state, pickSafeColor(state, r, c), null);
      });
      if (findMatches(state).length === 0 && findMove(state)) return;
    }
    shuffle(state);
  }

  /* ---------- マッチ判定 ---------- */
  function findMatches(state) {
    const rows = state.rows, cols = state.cols;
    const runs = [];
    for (let r = 0; r < rows; r++) {
      let c = 0;
      while (c < cols) {
        const col = matchColor(state, r, c);
        let e = c + 1;
        if (col >= 0) while (e < cols && matchColor(state, r, e) === col) e++;
        if (col >= 0 && e - c >= 3) {
          const cells = [];
          for (let k = c; k < e; k++) cells.push([r, k]);
          runs.push({ dir: 'h', color: col, cells: cells });
        }
        c = e;
      }
    }
    for (let c = 0; c < cols; c++) {
      let r = 0;
      while (r < rows) {
        const col = matchColor(state, r, c);
        let e = r + 1;
        if (col >= 0) while (e < rows && matchColor(state, e, c) === col) e++;
        if (col >= 0 && e - r >= 3) {
          const cells = [];
          for (let k = r; k < e; k++) cells.push([k, c]);
          runs.push({ dir: 'v', color: col, cells: cells });
        }
        r = e;
      }
    }
    const parent = runs.map(function (_, i) { return i; });
    const find = function (i) { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const owner = new Map();
    runs.forEach(function (run, i) {
      run.cells.forEach(function (rc) {
        const k = rc[0] * cols + rc[1];
        if (owner.has(k)) {
          const a = find(owner.get(k)), b = find(i);
          if (a !== b) parent[a] = b;
        } else owner.set(k, i);
      });
    });
    const groupsMap = new Map();
    runs.forEach(function (run, i) {
      const root = find(i);
      if (!groupsMap.has(root)) groupsMap.set(root, { color: run.color, runs: [], keys: new Set() });
      const g = groupsMap.get(root);
      g.runs.push(run);
      run.cells.forEach(function (rc) { g.keys.add(rc[0] * cols + rc[1]); });
    });
    const groups = Array.from(groupsMap.values());
    groups.forEach(function (g) { g.special = classify(g); });
    return groups;
  }

  function classify(g) {
    let maxLen = 0, hasH = false, hasV = false, longest = null;
    g.runs.forEach(function (run) {
      if (run.cells.length > maxLen) { maxLen = run.cells.length; longest = run; }
      if (run.dir === 'h') hasH = true; else hasV = true;
    });
    g.longest = longest;
    if (maxLen >= 5) return 'rainbow';
    if (hasH && hasV) return 'bomb';
    if (maxLen === 4) return longest.dir === 'h' ? 'row' : 'col';
    return null;
  }

  function chooseSpawn(state, g, swapKeys) {
    const cols = state.cols;
    const ok = function (k) { return !state.cells[Math.floor(k / cols)][k % cols].vine; };
    for (let i = 0; i < swapKeys.length; i++) if (g.keys.has(swapKeys[i]) && ok(swapKeys[i])) return swapKeys[i];
    if (g.special === 'bomb') {
      const hKeys = new Set();
      g.runs.forEach(function (run) { if (run.dir === 'h') run.cells.forEach(function (rc) { hKeys.add(rc[0] * cols + rc[1]); }); });
      for (let i = 0; i < g.runs.length; i++) {
        const run = g.runs[i];
        if (run.dir !== 'v') continue;
        for (let j = 0; j < run.cells.length; j++) {
          const k = run.cells[j][0] * cols + run.cells[j][1];
          if (hKeys.has(k) && ok(k)) return k;
        }
      }
    }
    const lc = g.longest.cells;
    const mid = Math.floor((lc.length - 1) / 2);
    for (let d = 0; d < lc.length; d++) {
      const cand = [mid + d, mid - d];
      for (let j = 0; j < cand.length; j++) {
        const i = cand[j];
        if (i < 0 || i >= lc.length) continue;
        const k = lc[i][0] * cols + lc[i][1];
        if (ok(k)) return k;
      }
    }
    for (const k of g.keys) if (ok(k)) return k;
    return -1;
  }

  /* ---------- 交換 ---------- */
  function isAdjacent(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  }

  function swapPieces(state, a, b) {
    const ca = state.cells[a.r][a.c], cb = state.cells[b.r][b.c];
    const t = ca.piece; ca.piece = cb.piece; cb.piece = t;
  }

  function isComboPair(p1, p2) {
    return p1.special === 'rainbow' || p2.special === 'rainbow' || (!!p1.special && !!p2.special);
  }

  function canSwap(state, a, b) {
    if (!a || !b || !inBounds(state, a.r, a.c) || !inBounds(state, b.r, b.c)) return false;
    if (!isAdjacent(a, b)) return false;
    return movable(state.cells[a.r][a.c]) && movable(state.cells[b.r][b.c]);
  }

  function trySwap(state, a, b) {
    if (state.moves <= 0) return { valid: false, reason: 'noMoves' };
    if (!a || !b || !inBounds(state, a.r, a.c) || !inBounds(state, b.r, b.c) || !isAdjacent(a, b)) {
      return { valid: false, reason: 'notAdjacent' };
    }
    if (!canSwap(state, a, b)) return { valid: false, reason: 'blocked' };
    swapPieces(state, a, b);
    const pAtA = state.cells[a.r][a.c].piece, pAtB = state.cells[b.r][b.c].piece;
    const combo = isComboPair(pAtA, pAtB);
    if (!combo && !hasMatchAt(state, a.r, a.c) && !hasMatchAt(state, b.r, b.c)) {
      swapPieces(state, a, b);
      return { valid: false, reason: 'noMatch' };
    }
    state.moves -= 1;
    state.movesUsed += 1;
    state.chain = 0;
    state.pending = { swap: { a: { r: a.r, c: a.c }, b: { r: b.r, c: b.c } }, combo: combo };
    return { valid: true, combo: combo };
  }

  function hasMatchAt(state, r, c) {
    const col = matchColor(state, r, c);
    if (col < 0) return false;
    let n = 1;
    for (let k = c - 1; k >= 0 && matchColor(state, r, k) === col; k--) n++;
    for (let k = c + 1; k < state.cols && matchColor(state, r, k) === col; k++) n++;
    if (n >= 3) return true;
    n = 1;
    for (let k = r - 1; k >= 0 && matchColor(state, k, c) === col; k--) n++;
    for (let k = r + 1; k < state.rows && matchColor(state, k, c) === col; k++) n++;
    return n >= 3;
  }

  function mostCommonColor(state) {
    const counts = [];
    for (let k = 0; k < state.colors; k++) counts.push(0);
    forEachCell(state, function (cell) {
      if (cell.piece && !cell.piece.special && cell.piece.color >= 0) counts[cell.piece.color]++;
    });
    let best = 0;
    for (let k = 1; k < counts.length; k++) if (counts[k] > counts[best]) best = k;
    return best;
  }

  function triggerSpecial(state, r, c, p, add, effects) {
    switch (p.special) {
      case 'row':
        for (let k = 0; k < state.cols; k++) add(r, k);
        effects.push({ type: 'row', r: r, c: c });
        break;
      case 'col':
        for (let k = 0; k < state.rows; k++) add(k, c);
        effects.push({ type: 'col', r: r, c: c });
        break;
      case 'bomb':
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) add(r + dr, c + dc);
        effects.push({ type: 'bomb', r: r, c: c, radius: 1 });
        break;
      case 'rainbow': {
        const color = mostCommonColor(state);
        const targets = [];
        forEachCell(state, function (cell, rr, cc) {
          if (cell.piece && cell.piece.color === color && cell.piece.special !== 'rainbow') {
            targets.push({ r: rr, c: cc });
            add(rr, cc);
          }
        });
        effects.push({ type: 'rainbow', r: r, c: c, color: color, targets: targets });
        break;
      }
    }
  }

  function applyCombo(state, pending, add, consumed, effects) {
    const a = pending.swap.a, b = pending.swap.b;
    const cols = state.cols;
    const pA = state.cells[a.r][a.c].piece, pB = state.cells[b.r][b.c].piece;
    const sA = pA.special, sB = pB.special;
    const ka = a.r * cols + a.c, kb = b.r * cols + b.c;
    if (sA === 'rainbow' && sB === 'rainbow') {
      consumed.add(ka); consumed.add(kb);
      forEachCell(state, function (cell, r, c) { add(r, c); });
      effects.push({ type: 'all', r: b.r, c: b.c });
      return;
    }
    if (sA === 'rainbow' || sB === 'rainbow') {
      const rb = sA === 'rainbow' ? a : b;
      const other = sA === 'rainbow' ? b : a;
      const op = state.cells[other.r][other.c].piece;
      consumed.add(rb.r * cols + rb.c);
      add(rb.r, rb.c);
      const targets = [];
      let flip = 0;
      forEachCell(state, function (cell, r, c) {
        const p = cell.piece;
        if (!p || p.color !== op.color || p.special === 'rainbow') return;
        if (op.special && !p.special && !cell.vine) {
          p.special = op.special === 'bomb' ? 'bomb' : (flip++ % 2 ? 'col' : 'row');
        }
        targets.push({ r: r, c: c });
        add(r, c);
      });
      effects.push({ type: 'rainbow', r: rb.r, c: rb.c, color: op.color, targets: targets, convert: !!op.special });
      return;
    }
    consumed.add(ka); consumed.add(kb);
    add(a.r, a.c); add(b.r, b.c);
    const lineA = sA === 'row' || sA === 'col', lineB = sB === 'row' || sB === 'col';
    if (lineA && lineB) {
      for (let k = 0; k < cols; k++) add(b.r, k);
      for (let k = 0; k < state.rows; k++) add(k, b.c);
      effects.push({ type: 'row', r: b.r, c: b.c }, { type: 'col', r: b.r, c: b.c });
    } else if (sA === 'bomb' && sB === 'bomb') {
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) add(b.r + dr, b.c + dc);
      effects.push({ type: 'bomb', r: b.r, c: b.c, radius: 2 });
    } else {
      for (let d = -1; d <= 1; d++) {
        for (let k = 0; k < cols; k++) add(b.r + d, k);
        for (let k = 0; k < state.rows; k++) add(k, b.c + d);
        if (b.r + d >= 0 && b.r + d < state.rows) effects.push({ type: 'row', r: b.r + d, c: b.c, big: true });
        if (b.c + d >= 0 && b.c + d < cols) effects.push({ type: 'col', r: b.r, c: b.c + d, big: true });
      }
    }
  }

  /* ---------- 消去1ステップ ---------- */
  function resolveStep(state) {
    const pending = state.pending;
    state.pending = null;
    const rows = state.rows, cols = state.cols, cells = state.cells;
    const clear = new Set();
    const queue = [];
    const consumed = new Set();
    const triggered = new Set();
    const effects = [];
    const created = [];
    const matchKeys = new Set();
    const add = function (r, c) {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return;
      if (cells[r][c].void) return;
      const k = r * cols + c;
      if (!clear.has(k)) { clear.add(k); queue.push(k); }
    };
    const swapKeys = [];
    if (pending && pending.swap) {
      swapKeys.push(pending.swap.b.r * cols + pending.swap.b.c, pending.swap.a.r * cols + pending.swap.a.c);
    }

    if (pending && pending.combo) {
      applyCombo(state, pending, add, consumed, effects);
    } else {
      if (pending && pending.forced) pending.forced.forEach(function (p) { add(p.r, p.c); });
      const groups = findMatches(state);
      groups.forEach(function (g) {
        g.keys.forEach(function (k) { matchKeys.add(k); add(Math.floor(k / cols), k % cols); });
        if (g.special) {
          const k = chooseSpawn(state, g, swapKeys);
          if (k >= 0) {
            created.push({ r: Math.floor(k / cols), c: k % cols, color: g.special === 'rainbow' ? -1 : g.color, special: g.special });
          }
        }
      });
    }

    for (let qi = 0; qi < queue.length; qi++) {
      const k = queue[qi];
      const r = Math.floor(k / cols), c = k % cols;
      const cell = cells[r][c];
      const p = cell.piece;
      if (!p || !p.special || cell.vine || cell.rock || consumed.has(k) || triggered.has(k)) continue;
      triggered.add(k);
      triggerSpecial(state, r, c, p, add, effects);
    }

    if (clear.size === 0) return null;
    state.chain += 1;
    const chain = state.chain;

    const cleared = [], mossHits = [], vineHits = [], rocks = [];
    const rockHits = new Set();
    let gained = 0;
    clear.forEach(function (k) {
      const r = Math.floor(k / cols), c = k % cols;
      const cell = cells[r][c];
      if (cell.rock > 0) { rockHits.add(k); return; }
      const p = cell.piece;
      if (!p) return;
      if (cell.vine > 0) {
        cell.vine -= 1;
        vineHits.push({ r: r, c: c, id: p.id });
        gained += 40;
        return;
      }
      cell.piece = null;
      cleared.push({ r: r, c: c, id: p.id, color: p.color, special: p.special });
      gained += 20 * chain;
      if (cell.moss > 0) {
        cell.moss -= 1;
        mossHits.push({ r: r, c: c, left: cell.moss });
        gained += 30;
      }
      if (p.color >= 0) {
        state.goals.forEach(function (g) { if (g.type === 'collect' && g.color === p.color) g.progress += 1; });
      }
    });
    matchKeys.forEach(function (k) {
      const r = Math.floor(k / cols), c = k % cols;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        const rr = r + d[0], cc = c + d[1];
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && cells[rr][cc].rock > 0) rockHits.add(rr * cols + cc);
      });
    });
    rockHits.forEach(function (k) {
      const r = Math.floor(k / cols), c = k % cols;
      const cell = cells[r][c];
      if (cell.rock <= 0) return;
      cell.rock -= 1;
      rocks.push({ r: r, c: c, left: cell.rock });
      gained += 50;
    });
    const made = [];
    created.forEach(function (cr) {
      const cell = cells[cr.r][cr.c];
      if (cell.piece || cell.rock || cell.void) return;
      const p = makePiece(state, cr.color, cr.special);
      cell.piece = p;
      made.push({ r: cr.r, c: cr.c, id: p.id, color: p.color, special: p.special });
      gained += SPECIAL_BONUS[cr.special] || 0;
    });
    state.score += gained;
    return {
      chain: chain, cleared: cleared, created: made, effects: effects,
      rocks: rocks, moss: mossHits, vines: vineHits, gained: gained, matched: matchKeys.size > 0
    };
  }

  /* ---------- 落下と補充 ---------- */
  function applyGravity(state) {
    const rows = state.rows, cols = state.cols, cells = state.cells;
    const moves = [], spawned = [];
    for (let c = 0; c < cols; c++) {
      const slots = [];
      for (let r = rows - 1; r >= 0; r--) {
        const cell = cells[r][c];
        if (cell.void || cell.rock > 0 || (cell.vine > 0 && cell.piece)) continue;
        slots.push(r);
      }
      const pieces = [];
      slots.forEach(function (r) { if (cells[r][c].piece) pieces.push({ p: cells[r][c].piece, from: r }); });
      slots.forEach(function (r) { cells[r][c].piece = null; });
      const lowestSpawn = pieces.length < slots.length ? slots[pieces.length] : -1;
      slots.forEach(function (r, i) {
        if (i < pieces.length) {
          cells[r][c].piece = pieces[i].p;
          if (pieces[i].from !== r) moves.push({ id: pieces[i].p.id, from: { r: pieces[i].from, c: c }, to: { r: r, c: c } });
        } else {
          const p = makePiece(state, state.rng.int(state.colors), null);
          cells[r][c].piece = p;
          spawned.push({ id: p.id, r: r, c: c, fromRow: r - (lowestSpawn + 1) });
        }
      });
    }
    return { moves: moves, spawned: spawned };
  }

  /* ---------- 有効手・再配置 ---------- */
  function findMoves(state, limit) {
    const out = [];
    const rows = state.rows, cols = state.cols, cells = state.cells;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!movable(cells[r][c])) continue;
        const dirs = [[0, 1], [1, 0]];
        for (let d = 0; d < 2; d++) {
          const r2 = r + dirs[d][0], c2 = c + dirs[d][1];
          if (r2 >= rows || c2 >= cols || !movable(cells[r2][c2])) continue;
          const a = { r: r, c: c }, b = { r: r2, c: c2 };
          let ok = isComboPair(cells[r][c].piece, cells[r2][c2].piece);
          if (!ok) {
            swapPieces(state, a, b);
            ok = hasMatchAt(state, r, c) || hasMatchAt(state, r2, c2);
            swapPieces(state, a, b);
          }
          if (ok) {
            out.push([a, b]);
            if (limit && out.length >= limit) return out;
          }
        }
      }
    }
    return out;
  }

  function findMove(state) {
    const m = findMoves(state, 1);
    return m.length ? m[0] : null;
  }

  function shuffle(state) {
    const slots = [], pieces = [];
    forEachCell(state, function (cell, r, c) {
      if (movable(cell) && !cell.piece.special) { slots.push({ r: r, c: c }); pieces.push(cell.piece); }
    });
    const ok = function () { return findMatches(state).length === 0 && !!findMove(state); };
    for (let attempt = 0; attempt < 200; attempt++) {
      for (let i = pieces.length - 1; i > 0; i--) {
        const j = state.rng.int(i + 1);
        const t = pieces[i]; pieces[i] = pieces[j]; pieces[j] = t;
      }
      slots.forEach(function (s, i) { state.cells[s.r][s.c].piece = pieces[i]; });
      if (ok()) return true;
    }
    for (let attempt = 0; attempt < 200; attempt++) {
      slots.forEach(function (s) { state.cells[s.r][s.c].piece.color = -1; });
      slots.forEach(function (s) { state.cells[s.r][s.c].piece.color = pickSafeColor(state, s.r, s.c); });
      if (ok()) return true;
    }
    return false;
  }

  function ensureMoves(state) {
    if (findMatches(state).length > 0) return null;
    if (findMove(state)) return null;
    return shuffle(state) ? 'shuffled' : 'failed';
  }

  /* ---------- クリアボーナス ---------- */
  function triggerExistingSpecials(state) {
    const forced = [];
    forEachCell(state, function (cell, r, c) {
      if (cell.piece && cell.piece.special && !cell.vine) forced.push({ r: r, c: c });
    });
    if (!forced.length) return false;
    state.chain = 0;
    state.pending = { forced: forced };
    return true;
  }

  function makeBonus(state) {
    if (state.moves <= 0) return null;
    const cands = [];
    forEachCell(state, function (cell, r, c) {
      if (movable(cell) && !cell.piece.special) cands.push({ r: r, c: c });
    });
    if (!cands.length) return null;
    const pos = cands[state.rng.int(cands.length)];
    state.cells[pos.r][pos.c].piece.special = state.rng() < 0.5 ? 'row' : 'col';
    state.moves -= 1;
    state.chain = 0;
    state.pending = { forced: [pos] };
    return pos;
  }

  /* ---------- 目標と勝敗 ---------- */
  function goalRemaining(state, g) {
    let n = 0;
    switch (g.type) {
      case 'score': return Math.max(0, g.target - state.score);
      case 'collect': return Math.max(0, g.target - g.progress);
      case 'moss': forEachCell(state, function (cell) { if (cell.moss > 0) n++; }); return n;
      case 'rock': forEachCell(state, function (cell) { if (cell.rock > 0) n++; }); return n;
      case 'vine': forEachCell(state, function (cell) { if (cell.vine > 0) n++; }); return n;
      default: return 0;
    }
  }

  function goalsDone(state) {
    return state.goals.every(function (g) { return goalRemaining(state, g) === 0; });
  }

  function status(state) {
    if (goalsDone(state)) return 'won';
    if (state.moves <= 0) return 'lost';
    return 'playing';
  }

  function starsFor(state) {
    if (!goalsDone(state)) return 0;
    const s = state.level.stars || [0, Infinity, Infinity];
    if (state.score >= s[2]) return 3;
    if (state.score >= s[1]) return 2;
    return 1;
  }

  /* ---------- 補助 ---------- */
  function runToStable(state) {
    let steps = 0;
    while (resolveStep(state)) { applyGravity(state); steps++; if (steps > 500) break; }
    return steps;
  }

  function cloneState(state, seed) {
    return Object.assign({}, state, {
      cells: state.cells.map(function (row) {
        return row.map(function (cell) {
          return Object.assign({}, cell, { piece: cell.piece ? Object.assign({}, cell.piece) : null });
        });
      }),
      goals: state.goals.map(function (g) { return Object.assign({}, g); }),
      rng: createRng(seed != null ? seed : Math.floor(state.rng() * 4294967296)),
      pending: state.pending ? JSON.parse(JSON.stringify(state.pending)) : null
    });
  }

  // テスト用: 数字=色, '*'=こもれび玉, その他=そのまま
  function setBoard(state, rowsStr) {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const ch = (rowsStr[r] || '')[c];
        const cell = state.cells[r][c];
        if (cell.void || cell.rock || ch == null) continue;
        if (ch >= '0' && ch <= '9') cell.piece = makePiece(state, Number(ch), null);
        else if (ch === '*') cell.piece = makePiece(state, -1, 'rainbow');
      }
    }
  }

  return {
    createRng: createRng,
    parseLayout: parseLayout,
    createGame: createGame,
    findMatches: findMatches,
    hasMatchAt: hasMatchAt,
    canSwap: canSwap,
    movable: movable,
    trySwap: trySwap,
    resolveStep: resolveStep,
    applyGravity: applyGravity,
    findMoves: findMoves,
    findMove: findMove,
    shuffle: shuffle,
    ensureMoves: ensureMoves,
    triggerExistingSpecials: triggerExistingSpecials,
    makeBonus: makeBonus,
    goalRemaining: goalRemaining,
    goalsDone: goalsDone,
    status: status,
    starsFor: starsFor,
    runToStable: runToStable,
    cloneState: cloneState,
    setBoard: setBoard,
    countObstacles: countObstacles
  };
});
