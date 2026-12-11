'use strict';
// 難易度調整用: 貪欲法ボットで各ステージを遊び、クリア率とスコアを表示する
const E = require('../js/engine.js');
const { LEVELS } = require('../js/levels.js');

const GAMES = Number(process.env.SIM_GAMES || 12);

function remainingTotal(st) {
  return st.goals.map((g) => E.goalRemaining(st, g));
}

function evaluate(st, move, seed) {
  const sim = E.cloneState(st, seed);
  const before = remainingTotal(sim);
  const score0 = sim.score;
  E.trySwap(sim, move[0], move[1]);
  E.runToStable(sim);
  const after = remainingTotal(sim);
  let v = 0;
  before.forEach((b, i) => {
    const g = sim.goals[i];
    const w = g.type === 'score' ? 1 : 120;
    v += (b - after[i]) * w;
  });
  v += (sim.score - score0) * 0.3;
  if (E.goalsDone(sim)) v += 1e6;
  return v;
}

function finishBonus(st) {
  for (let guard = 0; guard < 100; guard++) {
    if (E.triggerExistingSpecials(st)) { E.runToStable(st); continue; }
    if (!E.makeBonus(st)) break;
    E.runToStable(st);
  }
}

function play(level, seed) {
  const st = E.createGame(level, { seed });
  let n = 0;
  while (E.status(st) === 'playing') {
    const moves = E.findMoves(st);
    let best = null, bestV = -Infinity;
    moves.forEach((m, i) => {
      const v = evaluate(st, m, seed * 31 + n * 7 + i);
      if (v > bestV) { bestV = v; best = m; }
    });
    if (!best) break;
    E.trySwap(st, best[0], best[1]);
    E.runToStable(st);
    if (E.status(st) === 'playing') E.ensureMoves(st);
    n++;
  }
  const won = E.status(st) === 'won';
  const movesLeft = st.moves;
  if (won) finishBonus(st);
  return { won, score: st.score, movesLeft, stars: E.starsFor(st) };
}

const pct = (arr, p) => { if (!arr.length) return 0; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

const suggestions = [];
console.log('stage | win% | avgLeft | p50score | p80score | stars(thr) | starDist');
LEVELS.forEach((lv, i) => {
  const res = [];
  for (let g = 0; g < GAMES; g++) res.push(play(lv, 5000 + g * 97 + i));
  const wins = res.filter((r) => r.won);
  const scores = wins.map((r) => r.score);
  const dist = [0, 0, 0, 0];
  res.forEach((r) => dist[r.stars]++);
  const avgLeft = wins.length ? (wins.reduce((a, r) => a + r.movesLeft, 0) / wins.length).toFixed(1) : '-';
  console.log(`${String(i + 1).padStart(2)} ${lv.name} | ${Math.round(100 * wins.length / res.length)}% | ${avgLeft} | ${pct(scores, 0.5)} | ${pct(scores, 0.8)} | ${lv.stars.join('/')} | ${dist.join(',')}`);
  const p50 = pct(scores, 0.5) || lv.stars[2];
  suggestions.push([lv.stars[0], Math.round(p50 * 0.45 / 100) * 100, Math.round(p50 * 0.75 / 100) * 100]);
});
console.log('suggested stars: ' + JSON.stringify(suggestions));
