// Usage: node tests/mobile.mjs [url] — emulates an iPhone (landscape, touch, DPR 3) and exercises the hub, a 2D game and every 3D mode with touch input.
import { chromium, devices } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5199/';
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const shots = process.env.SHOTS ?? '/tmp/shots'; fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const phone = devices['iPhone 13 landscape'];
let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function touch(cdp, type, pts) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) }); }
async function drag(cdp, from, to, ms = 600) {
  await touch(cdp, 'touchStart', [from]); const n = 10;
  for (let i = 1; i <= n; i++) { await touch(cdp, 'touchMove', [[from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]]); await sleep(ms / n); }
  await touch(cdp, 'touchEnd', []);
}
for (const id of ['smash', 'forge', 'express', 'defense', 'sleigh']) {
  const ctx = await browser.newContext({ ...phone }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  try {
    await page.goto(`${url}#${id}3d`); await page.waitForFunction(() => window.__w3d, null, { timeout: 60000 });
    const info0 = await page.evaluate(() => ({ touch: window.__w3d.touch, mobile: window.__w3d.mobile, gfx: window.__w3d.gl, w: innerWidth, h: innerHeight }));
    await page.screenshot({ path: `${shots}/m-${id}-0.png` });
    await page.tap('button:has-text("Play")'); await sleep(600);
    if (id === 'defense') {
      await page.tap('#nw'); await sleep(300); await page.touchscreen.tap(420, 200); await sleep(300);
      await drag(cdp, [500, 250], [380, 220]);
      await touch(cdp, 'touchStart', [[300, 200], [500, 200]]); for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[300 - i * 10, 200], [500 + i * 10, 200]]); await touch(cdp, 'touchEnd', []);
    } else {
      await touch(cdp, 'touchStart', [[120, 280]]); await touch(cdp, 'touchMove', [[120, 230]]); await sleep(700); await touch(cdp, 'touchEnd', []);
      await drag(cdp, [600, 150], [680, 140], 300);
      await page.touchscreen.tap(780, 330); await sleep(200);
    }
    await sleep(800); await page.screenshot({ path: `${shots}/m-${id}-1.png` });
    const info = await page.evaluate(() => ({ running: window.__w3d.running, fps: window.__w3d.fps, ps: +window.__w3d.prScale.toFixed(2), canvas: [window.__w3d.renderer.domElement.width, window.__w3d.renderer.domElement.height] }));
    const ok = info0.touch && info0.mobile && info.running && errs.length === 0; if (!ok) failed++;
    console.log(`${id}3d`, JSON.stringify(info0), JSON.stringify(info), errs.length ? errs.slice(0, 3) : 'no errors', ok ? 'OK' : 'FAIL');
  } catch (err) { failed++; console.log(`${id}3d FAIL`, String(err).slice(0, 300), errs.slice(0, 3)); }
  await ctx.close();
}
{
  const ctx = await browser.newContext({ ...phone }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(url); await page.waitForFunction(() => window.__fbReady); await sleep(800); await page.screenshot({ path: `${shots}/m-hub.png` });
  const box = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(); return { x: c.x, y: c.y, w: c.width, h: c.height }; });
  const tapG = async (gx, gy) => page.touchscreen.tap(box.x + (gx / 1280) * box.w, box.y + (gy / 720) * box.h);
  await tapG(215, 280); await sleep(1200); await page.screenshot({ path: `${shots}/m-2d-0.png` });
  for (let i = 0; i < 4; i++) { await tapG(640, 600); await sleep(500); }
  await page.screenshot({ path: `${shots}/m-2d-1.png` });
  console.log('hub+2d', errs.length ? errs : 'no errors'); if (errs.length) failed++; await ctx.close();
}
await browser.close(); process.exit(failed ? 1 : 0);
