// Usage: node tests/smoke.mjs <url> [game ...]   — boots each game, starts level 0, plays with scripted input, reports errors.
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5199/';
const games = process.argv.slice(3).length ? process.argv.slice(3) : ['smash', 'forge', 'express', 'defense', 'sleigh'];
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const shots = process.env.SHOTS ?? '/tmp/shots';
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
for (const id of games) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url + '#' + id);
  await page.waitForFunction(() => window.__frostbound?.shell, null, { timeout: 15000 }).catch(() => errors.push('shell never loaded'));
  await page.screenshot({ path: `${shots}/${id}-title.png` });
  const level = Number(process.env.LEVEL ?? 0);
  await page.evaluate((lv) => { const s = window.__frostbound.shell; s.profile.unlocked = 99; s.startLevel(lv); }, level);
  const secs = Number(process.env.SECS ?? 8);
  // also boot the last level of each game (boss / finale) briefly to catch generator errors
  await page.evaluate(() => { const s = window.__frostbound.shell; s.startLevel(s.def.campaignLevels - 1); });
  await page.waitForTimeout(800);
  await page.evaluate((lv) => { const s = window.__frostbound.shell; s.startLevel(lv); }, level);
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < secs * 1000) {
    n++;
    await page.mouse.move(300 + (n * 37) % 700, 200 + (n * 53) % 400);
    await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up();
    const keys = ['KeyD', 'KeyA', 'KeyW', 'KeyS', 'Space'];
    const k = keys[n % keys.length];
    await page.keyboard.down(k); await page.waitForTimeout(150); await page.keyboard.up(k);
    if (n % 6 === 0) await page.keyboard.press('KeyJ');
  }
  await page.screenshot({ path: `${shots}/${id}-play.png` });
  const info = await page.evaluate(() => ({ mode: window.__frostbound.shell.mode, fps: Math.round(window.__frostbound.engine.fps), ms: window.__frostbound.engine.frameMs.toFixed(1), state: window.__frostbound.shell.run?.state }));
  console.log(id, JSON.stringify(info), errors.length ? errors.slice(0, 5) : 'no errors');
  if (errors.length || info.mode === 'title') failed++;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
