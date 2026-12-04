// Pale Seam Survey — play test + screenshot capture (legs/sol/r2/test.mjs).
// Run: node test.mjs
// 1. node --check on every game/*.js (index.html is NOT checked: node --check
//    on HTML reports an ESM parse error, which is not a real problem).
// 2. Serves game/ locally, loads it in headless Chromium (cached build),
//    collects console errors / page errors / failed + external requests.
// 3. Drives the real keyboard path (Enter, hold thrust) and checks the game
//    is live: fuel falls, speed rises, zero JS errors, zero network requests.
// 4. Stages the four design-doc frames via the game's own window.__pale
//    hook (plain game state — no drawing faked), verifies each frame's
//    fuel / fixes / clock against the design, and writes the screenshots
//    to screenshots/ (01-cover first by name). Any PNG over the 256 KiB
//    cap is re-encoded as JPEG (same stem) via ffmpeg.
// Exits 0 only if every check passes.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const require = createRequire('/home/hatch/workspace/make-fun/racing-work/browser-test/package.json');
const { chromium: pwChromium } = require('playwright-core');

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
const port = 8902;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures.push(name);
};

// ---- 1. syntax: node --check on every *.js under game/ ----
const jsFiles = ['chart.js', 'flight.js', 'survey.js', 'audio.js', 'input.js', 'render.js', 'main.js'];
for (const f of jsFiles) {
  const r = spawnSync('node', ['--check', join(gameDir, f)], { encoding: 'utf8' });
  check(`node --check ${f}`, r.status === 0, r.status === 0 ? '' : (r.stderr || '').trim().split('\n')[0]);
}
check('game/index.html <= 1 MiB', statSync(join(gameDir, 'index.html')).size <= 1048576,
  `${statSync(join(gameDir, 'index.html')).size} bytes`);
check('game/ total <= 48 MiB', (() => {
  let total = 0;
  for (const f of ['index.html', ...jsFiles]) total += statSync(join(gameDir, f)).size;
  return total <= 50331648;
})());

// ---- 2. serve + browser ----
const server = createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = join(gameDir, p === '/' ? 'index.html' : p);
  if (!existsSync(file) || !file.startsWith(gameDir)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(port, r));

const browser = await pwChromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
const badRequests = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('requestfailed', (r) => badRequests.push(r.url() + ' ' + (r.failure()?.errorText || '')));
page.on('request', (r) => {
  if (!r.url().startsWith(`http://localhost:${port}`) && !r.url().startsWith('data:')) badRequests.push('EXTERNAL ' + r.url());
});

await page.goto(`http://localhost:${port}/`, { waitUntil: 'load', timeout: 20000 });
await page.waitForTimeout(1200);
check('canvas present', await page.evaluate(() => !!document.querySelector('canvas')));
check('title screen', await page.evaluate(() => document.title.includes('Pale Seam')));

// ---- 3. real keyboard play: launch, thrust, fuel must fall, speed must rise ----
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
const before = await page.evaluate(() => window.__pale.state());
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(2500);
await page.keyboard.up('ArrowUp');
const after = await page.evaluate(() => window.__pale.state());
check('gameplay live: fuel falls on thrust', after.fuel < before.fuel, `${before.fuel} -> ${after.fuel}`);
check('gameplay live: speed rises on thrust', after.speed > 0, `${after.speed} u/s`);
check('zero JS errors', errors.length === 0, errors.join(' | ').slice(0, 300));
check('zero external/failed requests', badRequests.length === 0, badRequests.join(' | ').slice(0, 300));

// ---- 4. stage the four design-doc frames and screenshot them ----
mkdirSync(shotsDir, { recursive: true });
const frames = [
  { name: 'cover', file: '01-cover.png', expect: { fuel: 88, fixes: 2, timeLeft: 78 } },
  { name: 'scan', file: '02-scan.png', expect: { fuel: 78, fixes: 2, timeLeft: 65 } },
  { name: 'discovery', file: '03-discovery.png', expect: { fuel: 73, fixes: 4, timeLeft: 58 } },
  { name: 'filed', file: '04-filed.png', expect: { fuel: 56, fixes: 4, timeLeft: 25 } },
];
for (const f of frames) {
  const st = await page.evaluate((n) => { window.__pale.stage(n); return window.__pale.state(); }, f.name);
  await page.waitForTimeout(400);
  const ok = st.fuel === f.expect.fuel && st.fixes === f.expect.fixes && st.timeLeft === f.expect.timeLeft;
  check(`stage ${f.name}: fuel ${f.expect.fuel} / fixes ${f.expect.fixes} / ${f.expect.timeLeft}s`,
    ok, `got fuel ${st.fuel}, fixes ${st.fixes}, ${st.timeLeft}s`);
  const outPath = join(shotsDir, f.file);
  await page.screenshot({ path: outPath });
  // PNG size cap: 256 KiB. Re-encode as JPEG (same stem) if over.
  let size = statSync(outPath).size;
  if (size > 262144) {
    const jpg = outPath.replace(/\.png$/, '.jpg');
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', outPath, '-q:v', '5', jpg], { encoding: 'utf8' });
    if (r.status === 0) { rmSync(outPath); size = statSync(jpg).size; }
  }
  // Read PNG/JPEG dimensions from the file header.
  const buf = readFileSync(size <= 262144 && existsSync(outPath) ? outPath : outPath.replace(/\.png$/, '.jpg'));
  const isPng = buf[0] === 0x89 && buf[1] === 0x50;
  const w = isPng ? buf.readUInt32BE(16) : null;
  const h = isPng ? buf.readUInt32BE(20) : null;
  check(`screenshot ${f.file} <= 256 KiB`, size <= 262144, `${size} bytes`);
  if (w !== null) check(`screenshot ${f.file} 1280x800`, w === 1280 && h === 800, `${w}x${h}`);
}

await browser.close();
server.close();

console.log(failures.length === 0 ? '\nALL CHECKS PASSED' : `\n${failures.length} CHECK(S) FAILED: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
