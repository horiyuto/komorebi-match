// ブラウザでの動作確認 (GitHub Pagesと同じサブパス配信を再現)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = '/komorebi-match/';
const OUT = path.join(ROOT, 'artifacts');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (!url.startsWith(PREFIX)) { res.writeHead(404); res.end('outside base path'); return; }
  const rel = url.slice(PREFIX.length) || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}${PREFIX}`;

const errors = [];
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
  // ページの再読み込みで取得中の音源が打ち切られるのは失敗ではない
  page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`${label} requestfailed: ${r.url()}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${label} HTTP ${r.status()}: ${r.url()}`); });
}

async function idle(page, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(() => !window.__komorebi.busy || window.__komorebi.ended)) return true;
    await sleep(100);
  }
  return false;
}

async function cellCenter(page, r, c) {
  return page.evaluate((r, c) => {
    const rect = document.getElementById('board').getBoundingClientRect();
    const cs = window.__komorebi.cellSize;
    return { x: rect.left + (c + 0.5) * cs, y: rect.top + (r + 0.5) * cs };
  }, r, c);
}

async function swipe(page, a, b, touch) {
  const p = await cellCenter(page, a.r, a.c), q = await cellCenter(page, b.r, b.c);
  if (touch) {
    await page.touchscreen.touchStart(p.x, p.y);
    await page.touchscreen.touchMove((p.x + q.x) / 2, (p.y + q.y) / 2);
    await page.touchscreen.touchMove(q.x, q.y);
    await page.touchscreen.touchEnd();
  } else {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(q.x, q.y, { steps: 5 });
    await page.mouse.up();
  }
}

const findMove = (page) => page.evaluate(() => window.KEngine.findMove(window.__komorebi.state));
const moves = (page) => page.evaluate(() => window.__komorebi.state.moves);
const boardConsistent = (page) => page.evaluate(() => {
  const st = window.__komorebi.state;
  let n = 0, ok = true;
  st.cells.forEach((row) => row.forEach((c) => {
    if (c.void || c.rock) { if (c.piece) ok = false; } else if (!c.piece) ok = false; else n++;
  }));
  const dom = document.querySelectorAll('#pieces .piece:not(.pop)').length;
  return ok && dom === n;
});

/* ---------- スマホ縦 ---------- */
{
  const page = await browser.newPage();
  watch(page, 'mobile');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  // 操作テストの途中で偶然の大連鎖によってクリアしないよう、初面だけ盤面を固定する。
  await page.evaluate(() => {
    const createGame = window.KEngine.createGame;
    window.KEngine.createGame = (level, opts) => createGame(level, level.id === 0 ? { seed: 124 } : opts);
    const resolveStep = KEngine.resolveStep, play = KSound.play;
    const run = window.testRun = { best: 0, won: false, bonus: 0, stars: 0 };
    KEngine.resolveStep = (st) => {
      const step = resolveStep(st);
      if (step && !run.won) run.best = Math.max(run.best, step.chain);
      if (step && run.won) run.bonus = step.chain += 20;
      return step;
    };
    KSound.play = (name, arg) => {
      if (name === 'win') run.won = true;
      if (name === 'star') run.stars++;
      return play(name, arg);
    };
  });
  await sleep(600);
  check(await page.evaluate(() => !!document.querySelector('#pc0') && !!window.__komorebi), 'game scripts and SVG sprite loaded under subpath');
  await page.screenshot({ path: `${OUT}/01-title-mobile.png` });

  await page.tap('#btn-play');
  await sleep(500);
  check(await page.evaluate(() => document.querySelectorAll('.node').length === 27 && document.querySelectorAll('.area-title').length === 5), 'map shows all 27 stages and 5 areas');
  check(await page.evaluate(() => document.querySelectorAll('.node.locked').length === KLevels.LEVELS.length - 1), 'only stage 1 unlocked at start');
  await page.screenshot({ path: `${OUT}/02-map-mobile.png` });

  await page.tap('.node[data-level="0"]');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/03-intro-mobile.png` });
  await page.tap('#m-start');
  await sleep(1300);
  await page.screenshot({ path: `${OUT}/04-game-mobile.png` });
  check(await boardConsistent(page), 'board rendered with a piece in every cell');
  const fits = await page.evaluate(() => {
    const r = document.getElementById('board-frame').getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > 0;
  });
  check(fits, 'board fits inside the phone viewport');

  // スワイプで有効手
  let m0 = await moves(page);
  await page.tap('#btn-hint');
  let mv = await page.evaluate(() => Array.from(document.querySelectorAll('.piece.hint'), el => ({
    r: Number(el.style.getPropertyValue('--y')), c: Number(el.style.getPropertyValue('--x'))
  })));
  check(mv.length === 2 && await moves(page) === m0, 'hint highlights two pieces for free');
  await swipe(page, mv[0], mv[1], true);
  await sleep(200);
  await page.screenshot({ path: `${OUT}/05-clearing-mobile.png` });
  await idle(page);
  check((await moves(page)) === m0 - 1, 'valid swipe consumes one move');
  check(await page.evaluate(() => !document.querySelector('.piece.hint')), 'swiping the suggested pair dismisses the hint');
  check(await boardConsistent(page), 'board consistent after cascade');

  // 無効手
  m0 = await moves(page);
  const bad = await page.evaluate(() => {
    const E = window.KEngine, st = window.__komorebi.state;
    const valid = E.findMoves(st);
    for (let r = 0; r < st.rows; r++) for (let c = 0; c + 1 < st.cols; c++) {
      const a = { r, c }, b = { r, c: c + 1 };
      if (!E.canSwap(st, a, b)) continue;
      if (st.cells[r][c].piece.special || st.cells[r][c + 1].piece.special) continue;
      if (!valid.some((m) => m[0].r === r && m[0].c === c && m[1].r === r && m[1].c === c + 1)) return [a, b];
    }
    return null;
  });
  if (bad) {
    await swipe(page, bad[0], bad[1], true);
    await sleep(450);
    await idle(page);
    check((await moves(page)) === m0, 'invalid swipe is reverted without using a move');
  }

  // タップ2回で入れかえ
  m0 = await moves(page);
  mv = await findMove(page);
  let p = await cellCenter(page, mv[0].r, mv[0].c);
  await page.touchscreen.tap(p.x, p.y);
  await sleep(150);
  p = await cellCenter(page, mv[1].r, mv[1].c);
  await page.touchscreen.tap(p.x, p.y);
  await sleep(300);
  await idle(page);
  check((await moves(page)) === m0 - 1, 'tap-tap selection swaps pieces');

  // クリア演出と保存
  await page.evaluate(() => {
    window.__komorebi.state.score = window.__komorebi.state.level.stars[2] - 10;
    window.testRun.result = new Promise((resolve) => {
      const body = document.getElementById('modal-body');
      const observer = new MutationObserver(() => {
        const retry = body.querySelector('#m-retry');
        if (!body.querySelector('#result-stars')) return;
        observer.disconnect();
        const { best, bonus, stars } = window.testRun;
        const shown = body.querySelector('.chain-record').textContent.includes(best + '連鎖');
        retry.click();
        resolve({ best, bonus, stars, shown });
      });
      observer.observe(body, { childList: true });
    });
  });
  mv = await findMove(page);
  await swipe(page, mv[0], mv[1], true);
  await sleep(1700);
  await page.screenshot({ path: `${OUT}/06-clear-banner-mobile.png` });
  await page.waitForFunction(() => window.testRun.won && !window.__komorebi.ended, { timeout: 35000 });
  const record = await page.evaluate(() => window.testRun.result);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('komorebi-match-v1') || '{}'));
  check(saved.stars && saved.stars['0'] >= 1, 'progress saved to localStorage');
  check(record.shown && record.bonus > record.best && saved.bestChain?.['0'] === record.best, 'only the longest pre-bonus chain counts toward the result record');
  await sleep(1200);
  check(record.stars < saved.stars['0'] && await page.evaluate(() => testRun.stars) === record.stars, 'leaving the result for retry cancels pending star cues');
  check(await page.$eval('#chain-record', el => el.textContent.includes('今回 –') && /ベスト [0-9]+/.test(el.textContent)), 'retry starts a fresh chain count with the saved best');
  await page.tap('#btn-pause');
  await sleep(320);
  await page.tap('#m-quit');
  await page.waitForSelector('#screen-map.active');
  await sleep(600);
  check(await page.evaluate(() => !document.querySelector('.node[data-level="1"]').classList.contains('locked')), 'stage 2 unlocked on the map');
  await page.screenshot({ path: `${OUT}/08-map-after-mobile.png` });

  // 負け
  await page.evaluate(() => window.__komorebi.startLevel(1));
  await sleep(1200);
  await page.evaluate(() => { window.__komorebi.state.moves = 1; });
  mv = await findMove(page);
  await swipe(page, mv[0], mv[1], true);
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate(() => document.getElementById('modal').classList.contains('show'))) break;
    await sleep(200);
  }
  await sleep(500);
  check(await page.evaluate(() => (document.querySelector('#modal h2') || {}).textContent.includes('手数')), 'lose dialog appears when out of moves');
  await page.screenshot({ path: `${OUT}/09-lose-mobile.png` });

  // しかけのあるステージ
  for (const lv of [6, 12, 23, 24, 25, 26]) {
    await page.evaluate((lv) => { document.getElementById('modal').classList.remove('show'); window.__komorebi.startLevel(lv); }, lv);
    await sleep(1300);
    check(await boardConsistent(page), `stage ${lv + 1} renders consistently`);
    mv = await findMove(page);
    await swipe(page, mv[0], mv[1], true);
    await sleep(350);
    await page.screenshot({ path: `${OUT}/10-stage${lv + 1}-mobile.png` });
    await idle(page);
    check(await boardConsistent(page), `stage ${lv + 1} consistent after a move`);
    check(await page.evaluate(() => Array.from(document.querySelectorAll('#goals .goal')).every((chip, i) => {
      const st = window.__komorebi.state;
      const remaining = KEngine.goalRemaining(st, st.goals[i]);
      return chip.querySelector('svg') && chip.querySelector('.remaining').textContent === String(remaining || '✓');
    })), `stage ${lv + 1} keeps goal icons and updates counters`);
  }
  // つるのアイコンにも span があるため、残数だけが更新されることを確認。
  check(await page.evaluate(() => {
    window.__komorebi.startLevel(6);
    const st = window.__komorebi.state;
    const chip = document.querySelector('#goals .goal[title="つるをほどく"]');
    const cell = st.cells.flat().find(c => c.vine);
    if (!cell) return false;
    const count = Number(chip.querySelector('.remaining').textContent);
    cell.vine = 0;
    window.__komorebi.refresh();
    return chip.querySelectorAll('svg').length === 2 && chip.querySelector('.remaining').textContent === String(count - 1 || '✓');
  }), 'vine progress preserves both layers of the icon');
  await page.close();
}

/* ---------- PC ---------- */
{
  const page = await browser.newPage();
  watch(page, 'desktop');
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(BASE, { waitUntil: 'load' });
  await sleep(500);
  await page.screenshot({ path: `${OUT}/20-title-desktop.png` });
  await page.click('#btn-howto');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/21-howto-desktop.png` });
  await page.click('#m-ok');
  await page.evaluate(() => window.__komorebi.startLevel(8));
  await sleep(1300);
  const m0 = await moves(page);
  const mv = await findMove(page);
  await swipe(page, mv[0], mv[1], false);
  await sleep(250);
  await page.screenshot({ path: `${OUT}/22-game-desktop.png` });
  await idle(page);
  check((await moves(page)) === m0 - 1, 'mouse drag swaps pieces on desktop');
  await page.click('#btn-pause');
  await sleep(300);
  await page.screenshot({ path: `${OUT}/23-pause-desktop.png` });

  // とくべつなピースの見た目と合体技
  await page.evaluate(() => {
    document.getElementById('modal').classList.remove('show');
    window.__komorebi.startLevel(1);
  });
  await sleep(1300);
  await page.evaluate(() => {
    const st = window.__komorebi.state;
    st.cells[3][2].piece.special = 'row';
    st.cells[3][3].piece.special = 'col';
    st.cells[5][5].piece.special = 'bomb';
    st.cells[5][4].piece.special = 'rainbow';
    st.cells[5][4].piece.color = -1;
    window.__komorebi.refresh();
  });
  await sleep(500);
  await page.screenshot({ path: `${OUT}/24-specials-desktop.png` });
  const m1 = await moves(page);
  await swipe(page, { r: 5, c: 4 }, { r: 5, c: 5 }, false);
  await sleep(380);
  await page.screenshot({ path: `${OUT}/25-combo-desktop.png` });
  await idle(page);
  check((await moves(page)) === m1 - 1, 'rainbow + bomb combo resolves');
  check(await boardConsistent(page), 'board consistent after combo');
  await page.close();
}

/* ---------- Web Audio（スマホ縦・タッチ） ---------- */
// 出力の手前にアナライザを挟み、長い音源（BGM）の再生・停止をすべて記録する
function installAudioProbe() {
  const a = window.audioTest = { ctx: null, analyser: null, out: null, sources: [], seekNearEnd: 0 };
  const AC = AudioContext, connect = AudioNode.prototype.connect;
  window.AudioContext = class extends AC {
    constructor(...args) {
      super(...args);
      a.ctx = this;
      a.analyser = this.createAnalyser();
    }
  };
  AudioNode.prototype.connect = function (destination, ...args) {
    if (a.ctx && destination === a.ctx.destination && !a.out) {
      a.out = this;
      connect.call(this, a.analyser);
    }
    return connect.call(this, destination, ...args);
  };
  const start = AudioBufferSourceNode.prototype.start, stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, ...rest) {
    if (this.buffer && this.buffer.duration > 30) {
      if (a.seekNearEnd) offset = this.loopEnd - a.seekNearEnd;
      this.stopAt = Infinity;
      a.sources.push({ node: this, when: Math.max(when, this.context.currentTime), offset, channels: this.buffer.numberOfChannels });
    }
    return start.call(this, when, offset, ...rest);
  };
  AudioBufferSourceNode.prototype.stop = function (when = 0) {
    this.stopAt = Math.max(when, this.context.currentTime);
    return stop.call(this, when);
  };
  a.playing = (channels) => a.sources.filter((s) => s.channels === channels && s.node.stopAt > a.ctx.currentTime).length;
  a.main = () => a.sources.filter((s) => s.channels === 2).at(-1);
  a.peak = () => {
    if (!a.analyser) return 0;
    const data = new Float32Array(a.analyser.fftSize);
    a.analyser.getFloatTimeDomainData(data);
    return data.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  };
  // 実際の出力（マスター）をそのまま録る
  a.record = (seconds) => new Promise((resolve) => {
    const ctx = a.ctx, proc = ctx.createScriptProcessor(1024, 2, 2), mute = ctx.createGain();
    const left = [], right = [];
    let total = 0, t0 = null;
    mute.gain.value = 0;
    proc.onaudioprocess = (e) => {
      if (t0 === null) t0 = e.playbackTime;
      left.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      right.push(new Float32Array(e.inputBuffer.getChannelData(1)));
      total += e.inputBuffer.length;
      if (total < seconds * ctx.sampleRate) return;
      proc.onaudioprocess = null;
      a.out.disconnect(proc);
      proc.disconnect();
      const x = new Float32Array(total);
      let i = 0;
      left.forEach((chunk, k) => { for (let j = 0; j < chunk.length; j++) x[i++] = (chunk[j] + right[k][j]) / 2; });
      resolve({ t0, sampleRate: ctx.sampleRate, x });
    };
    connect.call(a.out, proc);
    connect.call(proc, mute);
    connect.call(mute, ctx.destination);
  });
  // ブラウザがデコードした音源で、ループの継ぎ目の段差を測る
  a.seam = () => {
    const s = a.main().node, b = s.buffer, sr = b.sampleRate;
    const ls = Math.round(s.loopStart * sr), le = Math.round(s.loopEnd * sr), n = Math.round(0.5 * sr);
    let err = 0, sig = 0;
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) { const e = d[ls + i] - d[le + i]; err += e * e; sig += d[le + i] * d[le + i]; }
    }
    const d = b.getChannelData(0), steps = [];
    for (let i = le - sr; i < le; i++) steps.push(Math.abs(d[i] - d[i - 1]));
    steps.sort((p, q) => p - q);
    return {
      sampleRate: sr, seconds: b.duration, errDb: 10 * Math.log10(err / sig),
      jump: Math.abs(d[ls] - d[le - 1]), typical: steps[steps.length >> 1], p99: steps[Math.floor(steps.length * 0.99)]
    };
  };
  // 録音した出力のうち、ループの継ぎ目のまわりだけが不自然にとがったり途切れたりしていないか
  a.wrapReport = (x, sampleRate, wrapIndex) => {
    const win = Math.round(0.15 * sampleRate), skip = Math.round(0.5 * sampleRate);
    let near = 0, far = 0;
    for (let i = skip; i < x.length; i++) {
      const e = Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]);
      if (Math.abs(i - wrapIndex) <= win) near = Math.max(near, e); else far = Math.max(far, e);
    }
    const frame = Math.round(0.02 * sampleRate), rms = [];
    for (let s = wrapIndex - 15 * frame; s < wrapIndex + 15 * frame; s += frame) {
      let sum = 0;
      for (let i = s; i < s + frame; i++) sum += x[i] * x[i];
      rms.push(Math.sqrt(sum / frame));
    }
    const sorted = [...rms].sort((p, q) => p - q);
    return { near, far, minRatio: sorted[0] / sorted[sorted.length >> 1], rmsDb: 20 * Math.log10(sorted[sorted.length >> 1]) };
  };
}

{
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  watch(page, 'audio');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(installAudioProbe);
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('komorebi-match-v1', JSON.stringify({
    v: 1, stars: { 23: 3 }, best: { 23: 12000 }, settings: { sfx: false, bgm: true }
  })));
  await page.reload();
  check(await page.evaluate(() => !audioTest.ctx), 'audio waits for the first user gesture');
  await page.tap('#btn-settings');
  const peak = () => page.evaluate(() => audioTest.peak());
  async function audible(ms = 1500) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await peak() > 0.002) return true;
      await sleep(35);
    }
    return false;
  }
  const bgmCount = () => page.evaluate(() => audioTest.playing(2));
  const liftCount = () => page.evaluate(() => audioTest.playing(1));
  check(await audible(8000) && await bgmCount() === 1, 'the first tap on a phone starts the recorded BGM, even with SE muted');

  const seam = await page.evaluate(() => audioTest.seam());
  console.log(`     decoded ${seam.seconds.toFixed(3)}s at ${seam.sampleRate} Hz: seam step ${seam.jump.toExponential(2)} ` +
    `(typical ${seam.typical.toExponential(2)}, p99 ${seam.p99.toExponential(2)}), wrap vs continuation ${seam.errDb.toFixed(1)} dB`);
  check(seam.jump <= seam.p99 && seam.errDb < -20, 'the decoded loop points join without a step');
  await page.evaluate(() => { audioTest.seekNearEnd = 2; KSound.setBgm(false); KSound.setBgm(true); audioTest.seekNearEnd = 0; });
  const wrap = await page.evaluate(async () => {
    const src = audioTest.main();
    const wrapAt = src.when + (src.node.loopEnd - src.offset);
    const rec = await audioTest.record(4);
    return { ...audioTest.wrapReport(rec.x, rec.sampleRate, Math.round((wrapAt - rec.t0) * rec.sampleRate)), playing: audioTest.playing(2) };
  });
  console.log(`     loop wrap in the real output: sharpest change ${wrap.near.toFixed(4)} (elsewhere ${wrap.far.toFixed(4)}), ` +
    `quietest 20 ms ${(100 * wrap.minRatio).toFixed(0)}% of median, level ${wrap.rmsDb.toFixed(1)} dBFS`);
  check(wrap.playing === 1 && wrap.near <= wrap.far && wrap.minRatio > 0.3, 'playback crosses the loop point with no click or gap');

  await page.click('#t-bgm');
  await sleep(230);
  check(await peak() < 0.0001 && await bgmCount() === 0, 'BGM mute silences the track right away');
  await page.click('#t-sfx');
  await page.evaluate(() => KSound.play('rainbow'));
  check(await audible() && await bgmCount() === 0, 'special effects remain audible with BGM muted');
  await page.click('#t-sfx');
  await sleep(230);
  check(await peak() < 0.0001, 'SE mute cancels a multi-note cue');

  const cues = ['tap', 'swap', 'invalid', 'match', 'goal', 'create', 'line', 'bomb',
    'rainbow', 'rock', 'vine', 'shuffle', 'star', 'win', 'lose', 'bonus'];
  const silent = [];
  for (const cue of cues) {
    await page.evaluate(() => KSound.setSfx(false));
    await sleep(80);
    await page.evaluate((name) => {
      KSound.setSfx(true);
      KSound.play(name, 3);
    }, cue);
    await sleep(60);
    if (!await audible()) silent.push(cue);
  }
  await page.evaluate(() => KSound.setSfx(false));
  check(silent.length === 0, `all ${cues.length} effect cues emit audio${silent.length ? ': silent ' + silent.join(', ') : ''}`);

  await page.click('#t-bgm');
  await page.click('#m-close');
  await page.click('#btn-play');
  await page.click('.node[data-level="24"]');
  await page.click('#m-start');
  check(await page.$eval('#area-label', el => el.textContent.includes('あけぼのの丘')), 'a v1 save still unlocks the dawn area at stage 25');
  const entered = await page.evaluate(() => ({
    offset: audioTest.main().offset, expected: KBgm.track.loopStart + KBgm.entry('dawn', 0) - 0.3
  }));
  check(Math.abs(entered.offset - entered.expected) < 0.01, 'stage 25 enters the piece at the dawn section');
  await page.click('#btn-pause');
  await page.click('#m-resume');
  await page.click('#btn-pause');
  await page.click('#m-restart');
  await sleep(900);
  check(await audible() && await bgmCount() === 1, 'pause, resume and retry keep just one BGM track');

  await page.evaluate(() => KSound.setLift(true));
  await page.waitForFunction(() => audioTest.playing(1) === 1, { timeout: 10000 });
  const aligned = await page.evaluate(() => {
    const main = audioTest.main(), lift = audioTest.sources.filter((s) => s.channels === 1).at(-1);
    const loop = KBgm.track.loopLength, start = KBgm.track.loopStart;
    const expected = start + ((main.offset - start + lift.when - main.when) % loop);
    return Math.abs(lift.offset - expected);
  });
  check(aligned < 0.002 && await bgmCount() === 1, 'the xylophone lift layer joins in step with the track');
  await page.click('#btn-pause');
  await page.click('#m-restart');
  await sleep(900);
  check(await bgmCount() === 1 && await liftCount() <= 1, 'retrying never doubles the track or the lift layer');

  const visibility = (hidden) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(true);
  await page.waitForFunction(() => audioTest.ctx?.state === 'suspended');
  check(await bgmCount() === 0 && await liftCount() === 0, 'a hidden page suspends Web Audio and stops the BGM');
  await sleep(450);
  await visibility(false);
  await page.waitForFunction(() => audioTest.ctx?.state === 'running' && audioTest.playing(2) === 1);
  await sleep(400);
  check(await audible() && await bgmCount() === 1, 'returning to the page restores a single audible track');
  await page.click('#btn-pause');
  await page.click('#m-set');
  await page.click('#t-bgm');
  await visibility(true);
  await visibility(false);
  await page.waitForFunction(() => audioTest.ctx?.state === 'running');
  await sleep(230);
  check(await peak() < 0.0001 && await bgmCount() === 0, 'returning to the page respects the BGM mute setting');
  await page.reload();
  await page.click('#btn-settings');
  check(await page.$eval('#t-bgm', el => el.getAttribute('aria-pressed') === 'false') &&
    await page.$eval('#t-sfx', el => el.getAttribute('aria-pressed') === 'false'), 'both mute settings survive reloading');
  await context.close();
}

/* ---------- 音源が取得できないとき ---------- */
{
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) problems.push(m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.setRequestInterception(true);
  page.on('request', (req) => (req.url().endsWith('.mp3') ? req.abort() : req.continue()));
  await page.evaluateOnNewDocument(installAudioProbe);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.tap('#btn-play');
  await sleep(300);
  await page.tap('.node[data-level="0"]');
  await sleep(300);
  await page.tap('#m-start');
  await sleep(1300);
  const m0 = await moves(page);
  const mv = await findMove(page);
  await swipe(page, mv[0], mv[1], true);
  await sleep(300);
  await idle(page);
  check((await moves(page)) === m0 - 1 && await boardConsistent(page), 'the game stays playable when the music cannot be fetched');
  await page.evaluate(() => KSound.play('match'));
  await sleep(60);
  check(await page.evaluate(() => audioTest.peak() > 0.002 && audioTest.playing(2) === 0), 'effects still sound without the music file');
  check(problems.length === 0, `a missing music file only logs a warning${problems.length ? ': ' + problems.join(' / ') : ''}`);
  await context.close();
}
/* ---------- スマホ横 ---------- */
{
  const page = await browser.newPage();
  watch(page, 'landscape');
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.evaluate(() => window.__komorebi.startLevel(18));
  await sleep(1300);
  const fits = await page.evaluate(() => {
    const r = document.getElementById('board-frame').getBoundingClientRect();
    return r.bottom <= innerHeight + 1 && r.right <= innerWidth;
  });
  check(fits, 'board fits in landscape phone viewport');
  await page.screenshot({ path: `${OUT}/30-game-landscape.png` });
  await page.close();
}

await browser.close();
server.close();
if (errors.length) { console.log('Errors:\n' + errors.join('\n')); failed = true; }
if (failed) { console.log('E2E FAILED'); process.exit(1); }
console.log('E2E PASSED');
