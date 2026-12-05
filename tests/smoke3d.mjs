// Usage: node tests/smoke3d.mjs [url] [mode ...] — boots each 3D open-world mode, plays scripted input, reports errors.
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5199/';
const modes = process.argv.slice(3).length ? process.argv.slice(3) : ['smash', 'forge', 'express', 'defense', 'sleigh'];
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const shots = process.env.SHOTS ?? '/tmp/shots'; fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
for (const id of modes) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  try {
    await page.goto(`${url}#${id}3d`); await page.waitForFunction(() => window.__w3d, null, { timeout: 40000 });
    await page.evaluate(() => { window.__w3d.testMode = true; });
    await page.click('button:has-text("Play")'); await page.waitForTimeout(400);
    for (const k of ['KeyW', 'KeyD', 'Space', 'KeyE', 'KeyA', 'KeyS']) { await page.keyboard.down(k); await page.waitForTimeout(450); await page.keyboard.up(k); }
    await page.mouse.click(640, 300); await page.mouse.click(500, 400); await page.evaluate(() => { const w = window.__w3d; w.lookX = 120; w.mouse[0] = true; }); await page.waitForTimeout(1500); await page.evaluate(() => { window.__w3d.mouse[0] = false; });
    await page.screenshot({ path: `${shots}/smoke3d-${id}.png` });
    const info = await page.evaluate(() => ({ fps: window.__w3d.fps, running: window.__w3d.running, gfx: window.__w3d.gl, verts: window.__w3d.terrain.geometry.attributes.position.count, objects: window.__w3d.scene.children.length }));
    const ok = info.running && info.verts > 1000 && errs.length === 0; if (!ok) failed++;
    console.log(`${id}3d`, JSON.stringify(info), errs.length ? errs.slice(0, 3) : 'no errors', ok ? 'OK' : 'FAIL');
  } catch (err) { failed++; console.log(`${id}3d FAIL`, String(err).slice(0, 200), errs.slice(0, 3)); }
  await page.close();
}
await browser.close(); process.exit(failed ? 1 : 0);
