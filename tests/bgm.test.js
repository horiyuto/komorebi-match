'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { KBgm } = require('../js/bgm.js');
const { AREAS } = require('../js/levels.js');

// MPEG-1 Layer III のフレームを数えて、デコード後の長さ（秒）を出す
function mp3Info(file) {
  const buf = fs.readFileSync(path.join(__dirname, '..', file));
  const rates = [44100, 48000, 32000];
  const kbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  let i = 0, frames = 0, sampleRate = 0, channels = 0;
  if (buf.toString('latin1', 0, 3) === 'ID3') {
    i = 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f));
  }
  while (i + 4 <= buf.length) {
    assert.equal(buf[i], 0xff, `${file}: frame sync at ${i}`);
    assert.equal(buf[i + 1] & 0xfe, 0xfa, `${file}: MPEG-1 Layer III`);
    sampleRate = rates[(buf[i + 2] >> 2) & 3];
    channels = (buf[i + 3] >> 6) === 3 ? 1 : 2;
    i += Math.floor(144000 * kbps[buf[i + 2] >> 4] / sampleRate) + ((buf[i + 2] >> 1) & 1);
    frames++;
  }
  return { seconds: frames * 1152 / sampleRate, sampleRate, channels, bytes: buf.length };
}

test('the looping BGM files cover the loop window with room for decoder delay', () => {
  const { track } = KBgm;
  const main = mp3Info(track.url), lift = mp3Info(track.liftUrl);
  assert.equal(main.channels, 2);
  assert.equal(lift.channels, 1);
  assert.equal(main.seconds, lift.seconds, 'the lift layer stays aligned with the main track');
  assert.ok(track.loopLength > 120, 'a long piece that does not wear out quickly');
  assert.ok(track.loopStart >= 0.5);
  assert.ok(main.seconds >= track.loopStart + track.loopLength + 0.5);
  for (const rate of [44100, 48000]) {
    const samples = track.loopLength * rate;
    assert.ok(Math.abs(samples - Math.round(samples)) < 1e-6, `whole samples at ${rate} Hz`);
  }
  assert.ok(main.bytes < 4e6 && lift.bytes < 2e6);
});

test('every scene enters the piece at a real section and keeps effects in the key of the BGM', () => {
  const { track, scenes, entry } = KBgm;
  const dMajor = new Set([2, 4, 6, 7, 9, 11, 1]);
  for (const name of ['menu', ...AREAS.map((a) => a.theme)]) {
    const scene = scenes[name];
    assert.ok(scene, name);
    for (const section of scene.entries) {
      assert.ok(track.sections[section] >= 0 && track.sections[section] < track.loopLength, `${name}: ${section}`);
    }
    const scale = scene.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    assert.ok(scale.every((s) => dMajor.has((scene.key + s) % 12)), `${name}: effects stay in D major`);
  }
  const starts = AREAS.map((a) => entry(a.theme, 0));
  assert.equal(new Set(starts).size, AREAS.length, 'each area starts from its own part of the piece');
  assert.notEqual(entry('path', 0), entry('path', 1), 'later stages in an area enter elsewhere');
});
