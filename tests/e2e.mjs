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
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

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
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed = true; };

function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`${label} requestfailed: ${r.url()}`));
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
  });
  await sleep(600);
  check(await page.evaluate(() => !!document.querySelector('#pc0') && !!window.__komorebi), 'game scripts and SVG sprite loaded under subpath');
  await page.screenshot({ path: `${OUT}/01-title-mobile.png` });

  await page.tap('#btn-play');
  await sleep(500);
  check(await page.evaluate(() => document.querySelectorAll('.node').length) >= 20, 'map shows all stages');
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
  await page.evaluate(() => { window.__komorebi.state.score = 2990; });
  mv = await findMove(page);
  await swipe(page, mv[0], mv[1], true);
  await sleep(1700);
  await page.screenshot({ path: `${OUT}/06-clear-banner-mobile.png` });
  for (let i = 0; i < 100; i++) {
    if (await page.evaluate(() => !!document.getElementById('result-stars'))) break;
    await sleep(300);
  }
  await sleep(1500);
  check(await page.evaluate(() => !!document.getElementById('result-stars')), 'result dialog appears after clearing');
  await page.screenshot({ path: `${OUT}/07-result-mobile.png` });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('komorebi-match-v1') || '{}'));
  check(saved.stars && saved.stars['0'] >= 1, 'progress saved to localStorage');
  await page.tap('#m-map');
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
