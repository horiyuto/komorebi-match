'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { KMusic } = require('../js/music.js');
const { AREAS } = require('../js/levels.js');

test('every area has a full, distinct score with changing melody and rhythm', () => {
  const rhythms = new Set();
  for (const { theme } of AREAS) {
    const song = KMusic[theme];
    assert.ok(song.bars.length * 4 * 60 / song.bpm >= 39, theme);
    for (const bar of song.bars) {
      assert.ok(bar.chord.every(Number.isFinite), theme);
      assert.ok(bar.melody.every(n => Number.isFinite(n.note) && n.step + n.length <= 8), theme);
    }
    const phrases = Array.from({ length: 4 }, (_, i) =>
      JSON.stringify(song.bars.slice(i * 4, i * 4 + 4).map(bar => bar.melody)));
    assert.equal(new Set(phrases).size, 4, theme);
    rhythms.add(JSON.stringify(song.bars.map(bar => bar.melody.map(n => [n.step, n.length]))));
  }
  assert.equal(rhythms.size, AREAS.length);
});
