'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSave, memoryStorage } = require('../js/save.js');

test('progress unlocks the next stage and keeps the best result', () => {
  const storage = memoryStorage();
  const s = createSave(storage, 'k');
  assert.equal(s.isUnlocked(0), true);
  assert.equal(s.isUnlocked(1), false);
  let r = s.recordResult(0, 2, 3000);
  assert.equal(r.firstClear, true);
  assert.equal(s.isUnlocked(1), true);
  r = s.recordResult(0, 1, 1000);
  assert.equal(r.newBest, false);
  assert.equal(s.stars(0), 2);
  assert.equal(s.best(0), 3000);
  s.setSetting('sfx', false);

  const again = createSave(storage, 'k');
  assert.equal(again.stars(0), 2);
  assert.equal(again.best(0), 3000);
  assert.equal(again.setting('sfx'), false);
  assert.equal(again.setting('bgm'), true);
  assert.equal(again.highestUnlocked(24), 1);
  assert.equal(again.totalStars(), 2);
  again.reset();
  assert.equal(createSave(storage, 'k').stars(0), 0);
  assert.equal(createSave(storage, 'k').setting('sfx'), false);
});

test('corrupted or unavailable storage falls back to defaults', () => {
  const storage = memoryStorage();
  storage.setItem('k', '{not json');
  assert.equal(createSave(storage, 'k').stars(0), 0);
  storage.setItem('k', JSON.stringify({ stars: { 0: 'x', 1: 3 }, settings: null }));
  const s = createSave(storage, 'k');
  assert.equal(s.stars(0), 0);
  assert.equal(s.stars(1), 3);
  assert.equal(s.setting('bgm'), true);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const b = createSave(broken, 'k');
  b.recordResult(0, 3, 10);
  assert.equal(b.stars(0), 3);
});

test('a v1 save keeps old progress and settings while adding per-stage chain records', () => {
  const storage = memoryStorage();
  storage.setItem('k', JSON.stringify({
    v: 1, stars: { 23: 3 }, best: { 23: 12000 }, settings: { sfx: false, bgm: true }, seenTips: { intro: true }
  }));
  const save = createSave(storage, 'k');
  assert.equal(save.bestChain(23), 0);
  assert.equal(save.isUnlocked(24), true);
  assert.equal(save.recordResult(23, 0, 1000, 25).chainImproved, false);
  assert.equal(save.recordResult(23, 2, 6000, 5).chainImproved, true);
  assert.equal(save.recordResult(23, 3, 11000, 4).chainImproved, false);
  assert.equal(save.recordResult(23, 3, 11000, 4.5).chainImproved, false);
  assert.equal(save.recordResult(24, 1, 2000, 3).chainImproved, true);

  const again = createSave(storage, 'k');
  assert.equal(again.data.v, 1);
  assert.equal(again.stars(23), 3);
  assert.equal(again.best(23), 12000);
  assert.equal(again.bestChain(23), 5);
  assert.equal(again.bestChain(24), 3);
  assert.equal(again.setting('sfx'), false);
  assert.equal(again.setting('bgm'), true);
  assert.equal(again.seenTip('intro'), true);
  again.reset();
  assert.equal(createSave(storage, 'k').bestChain(23), 0);
  assert.equal(createSave(storage, 'k').setting('sfx'), false);
});
