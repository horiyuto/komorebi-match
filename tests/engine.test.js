'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const { LEVELS } = require('../js/levels.js');

function game(layout, board, extra) {
  const level = Object.assign({ moves: 10, colors: 5, layout: layout, goals: [{ type: 'score', target: 999999 }], stars: [0, 1, 2] }, extra || {});
  const st = E.createGame(level, { seed: 42 });
  if (board) E.setBoard(st, board);
  return st;
}
const P5 = ['.....', '.....', '.....', '.....', '.....'];
// 3-match board: swapping (1,2)<->(2,2) makes row 2 "000"
const B3 = ['13243', '24031', '00123', '31340', '42412'];

function invariants(st) {
  const ids = new Set();
  for (let r = 0; r < st.rows; r++) {
    for (let c = 0; c < st.cols; c++) {
      const cell = st.cells[r][c];
      if (cell.void || cell.rock > 0) {
        assert.equal(cell.piece, null, `no piece in void/rock at ${r},${c}`);
      } else {
        assert.ok(cell.piece, `piece expected at ${r},${c}`);
        assert.ok(!ids.has(cell.piece.id), 'unique ids');
        ids.add(cell.piece.id);
      }
    }
  }
}

test('initial boards have no matches and a valid move for every level', () => {
  LEVELS.forEach((lv, i) => {
    for (let seed = 1; seed <= 6; seed++) {
      const st = E.createGame(lv, { seed: seed * 7919 + i });
      assert.equal(E.findMatches(st).length, 0, `level ${i + 1} seed ${seed} matches`);
      assert.ok(E.findMove(st), `level ${i + 1} seed ${seed} has a move`);
      invariants(st);
    }
  });
});

test('levels are valid and goals are reachable in principle', () => {
  assert.ok(LEVELS.length >= 20);
  LEVELS.forEach((lv, i) => {
    const grid = E.parseLayout(lv.layout);
    lv.layout.forEach((row) => assert.equal(row.length, grid.cols, `level ${i + 1} rectangular`));
    const st = E.createGame(lv, { seed: 1 });
    lv.goals.forEach((g) => {
      if (g.type === 'moss') assert.ok(st.initial.moss > 0, `level ${i + 1} has moss`);
      if (g.type === 'rock') assert.ok(st.initial.rock > 0, `level ${i + 1} has rock`);
      if (g.type === 'vine') assert.ok(st.initial.vine > 0, `level ${i + 1} has vine`);
      if (g.type === 'collect') assert.ok(g.color < lv.colors, `level ${i + 1} collect color exists`);
    });
    assert.ok(lv.stars[0] <= lv.stars[1] && lv.stars[1] <= lv.stars[2]);
  });
});

test('invalid swap is reverted and does not consume a move', () => {
  const st = game(P5, B3);
  const before = st.cells.map((row) => row.map((c) => c.piece.id).join(',')).join('|');
  const res = E.trySwap(st, { r: 0, c: 0 }, { r: 0, c: 1 });
  assert.equal(res.valid, false);
  assert.equal(res.reason, 'noMatch');
  assert.equal(st.moves, 10);
  const after = st.cells.map((row) => row.map((c) => c.piece.id).join(',')).join('|');
  assert.equal(after, before);
  assert.equal(E.trySwap(st, { r: 0, c: 0 }, { r: 2, c: 2 }).valid, false);
  assert.equal(E.trySwap(st, { r: 0, c: 0 }, { r: 1, c: 1 }).reason, 'notAdjacent');
});

test('valid 3-match clears, consumes a move and refills the board', () => {
  const st = game(P5, B3);
  const res = E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 });
  assert.equal(res.valid, true);
  assert.equal(st.moves, 9);
  const step = E.resolveStep(st);
  assert.equal(step.cleared.length, 3);
  assert.equal(step.created.length, 0);
  assert.ok(st.score > 0);
  const g = E.applyGravity(st);
  assert.equal(g.spawned.length, 3);
  invariants(st);
  E.runToStable(st);
  invariants(st);
  assert.equal(E.findMatches(st).length, 0);
});

test('4 in a row creates a line piece at the swapped cell', () => {
  const st = game(P5, ['34243', '12034', '00103', '34321', '21432']);
  assert.equal(E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 }).valid, true);
  const step = E.resolveStep(st);
  assert.equal(step.cleared.length, 4);
  assert.equal(step.created.length, 1);
  const p = st.cells[2][2].piece;
  assert.equal(p.special, 'row');
  assert.equal(p.color, 0);
});

test('L shape creates a bomb, 5 in a row creates a rainbow orb', () => {
  const st = game(P5, ['12034', '34021', '00403', '21342', '43213']);
  assert.equal(E.trySwap(st, { r: 2, c: 3 }, { r: 2, c: 2 }).valid, true);
  E.resolveStep(st);
  assert.equal(st.cells[2][2].piece.special, 'bomb');

  const st2 = game(P5, ['12342', '34012', '00400', '21321', '43234']);
  assert.equal(E.trySwap(st2, { r: 1, c: 2 }, { r: 2, c: 2 }).valid, true);
  const step = E.resolveStep(st2);
  assert.equal(step.cleared.length, 5);
  assert.equal(st2.cells[2][2].piece.special, 'rainbow');
  assert.equal(st2.cells[2][2].piece.color, -1);
});

test('a matched line piece triggers and clears its whole column', () => {
  const st = game(P5, B3);
  st.cells[2][0].piece.special = 'col';
  E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 });
  const step = E.resolveStep(st);
  assert.equal(step.cleared.length, 7);
  assert.ok(step.effects.some((e) => e.type === 'col' && e.c === 0));
  for (let r = 0; r < 5; r++) assert.equal(st.cells[r][0].piece, null);
});

test('rainbow orb swapped with a normal piece clears all of that color', () => {
  const st = game(P5, ['*3243', '24031', '00123', '31340', '42412']);
  let threes = 0;
  st.cells.forEach((row) => row.forEach((c) => { if (c.piece.color === 3) threes++; }));
  const res = E.trySwap(st, { r: 0, c: 0 }, { r: 0, c: 1 });
  assert.equal(res.valid, true);
  assert.equal(res.combo, true);
  const step = E.resolveStep(st);
  assert.equal(step.cleared.length, threes + 1);
  st.cells.forEach((row) => row.forEach((c) => { if (c.piece) assert.notEqual(c.piece.color, 3); }));
});

test('two special pieces combine without needing a match', () => {
  const st = game(P5, B3);
  st.cells[0][0].piece.special = 'row';
  st.cells[0][1].piece.special = 'col';
  assert.equal(E.trySwap(st, { r: 0, c: 0 }, { r: 0, c: 1 }).valid, true);
  const step = E.resolveStep(st);
  // row 0 (5) + column 1 (4 more)
  assert.equal(step.cleared.length, 9);

  const st2 = game(P5, B3);
  st2.cells[2][2].piece.special = 'bomb';
  st2.cells[2][3].piece.special = 'bomb';
  E.trySwap(st2, { r: 2, c: 3 }, { r: 2, c: 2 });
  const step2 = E.resolveStep(st2);
  assert.equal(step2.cleared.length, 25);
});

test('moss is purified, rocks crack from adjacent matches and stay fixed', () => {
  const st = game(['.....', '.....', 'mmM..', '.R...', '.....'], B3, { goals: [{ type: 'moss' }, { type: 'rock' }] });
  assert.equal(E.goalRemaining(st, st.goals[0]), 3);
  assert.equal(E.goalRemaining(st, st.goals[1]), 1);
  E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 });
  const step = E.resolveStep(st);
  assert.equal(step.moss.length, 3);
  assert.equal(st.cells[2][2].moss, 1);
  assert.equal(E.goalRemaining(st, st.goals[0]), 1);
  assert.equal(st.cells[3][1].rock, 1);
  E.applyGravity(st);
  assert.equal(st.cells[3][1].piece, null);
  invariants(st);
});

test('vines lock pieces; matching breaks the vine but keeps the piece', () => {
  const st = game(['.....', '.....', '.v...', '.....', '.....'], B3, { goals: [{ type: 'vine' }] });
  assert.equal(E.canSwap(st, { r: 2, c: 1 }, { r: 1, c: 1 }), false);
  assert.equal(E.trySwap(st, { r: 2, c: 1 }, { r: 2, c: 2 }).valid, false);
  const id = st.cells[2][1].piece.id;
  E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 });
  const step = E.resolveStep(st);
  assert.equal(step.vines.length, 1);
  assert.equal(step.cleared.length, 2);
  assert.equal(st.cells[2][1].vine, 0);
  assert.equal(st.cells[2][1].piece.id, id);
  assert.equal(E.status(st), 'won');
});

test('collect goals, win and lose states, stars', () => {
  const st = game(P5, B3, { goals: [{ type: 'collect', color: 0, target: 3 }], stars: [0, 50, 100000] });
  E.trySwap(st, { r: 1, c: 2 }, { r: 2, c: 2 });
  E.resolveStep(st);
  assert.equal(st.goals[0].progress >= 3, true);
  assert.equal(E.status(st), 'won');
  assert.equal(E.starsFor(st), 2);

  const lost = game(P5, B3, { moves: 1, goals: [{ type: 'collect', color: 0, target: 50 }] });
  E.trySwap(lost, { r: 1, c: 2 }, { r: 2, c: 2 });
  E.runToStable(lost);
  assert.equal(E.status(lost), 'lost');
  assert.equal(E.starsFor(lost), 0);
  assert.equal(E.trySwap(lost, { r: 0, c: 0 }, { r: 0, c: 1 }).reason, 'noMoves');
});

test('dead boards are reshuffled into a playable state', () => {
  const st = game(['...', '...', '...'], ['012', '340', '123']);
  assert.equal(E.findMove(st), null);
  assert.equal(E.ensureMoves(st), 'shuffled');
  assert.ok(E.findMove(st));
  assert.equal(E.findMatches(st).length, 0);
  invariants(st);
});

test('bonus converts remaining moves into line pieces', () => {
  const st = game(P5, B3, { moves: 3 });
  const pos = E.makeBonus(st);
  assert.ok(pos);
  assert.equal(st.moves, 2);
  const step = E.resolveStep(st);
  assert.ok(step.cleared.length >= 5);
});

test('random play keeps the board consistent on every level', () => {
  LEVELS.forEach((lv, i) => {
    const st = E.createGame(lv, { seed: 1000 + i });
    const rng = E.createRng(i + 1);
    for (let n = 0; n < 40 && E.status(st) === 'playing'; n++) {
      const moves = E.findMoves(st);
      assert.ok(moves.length > 0, `level ${i + 1} has moves`);
      const m = moves[rng.int(moves.length)];
      assert.equal(E.trySwap(st, m[0], m[1]).valid, true);
      E.runToStable(st);
      invariants(st);
      assert.equal(E.findMatches(st).length, 0);
      if (E.status(st) === 'playing') {
        assert.notEqual(E.ensureMoves(st), 'failed');
        invariants(st);
      }
    }
  });
});
