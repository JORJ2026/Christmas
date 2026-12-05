// Usage: node tests/previews.mjs [url] [clip ...]  — records short gameplay clips of every game in 2D and 3D into /tmp/preview-frames/<id>-<mode>/NNN.jpg.
// public/previews/*.gif are then built from those frames with tools/make_gifs.py.
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://localhost:5199/';
const only = process.argv.slice(3);
const exe = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const out = process.env.FRAMES ?? '/tmp/preview-frames';
const FRAMES = Number(process.env.NFRAMES ?? 24), GAP = Number(process.env.GAP ?? 90);
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LEVELS = { smash: 2, forge: 1, express: 4, defense: 1, sleigh: 0 };

async function capture(page, name, bg) {
  const dir = `${out}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let stop = false; const driver = bg(() => stop);
  for (let i = 0; i < FRAMES; i++) { const t = Date.now(); fs.writeFileSync(`${dir}/${String(i).padStart(3, '0')}.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); await sleep(Math.max(0, GAP - (Date.now() - t))); }
  stop = true; await driver;
}
const want = (n) => !only.length || only.includes(n);

for (const id of ['smash', 'forge', 'express', 'defense', 'sleigh']) {
  if (want(`${id}-2d`)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(`${url}#${id}`); await page.waitForFunction(() => window.__frostbound?.shell, null, { timeout: 30000 });
    await page.evaluate((lv) => { const s = window.__frostbound.shell; s.profile.unlocked = 99; s.startLevel(lv); }, LEVELS[id]); await sleep(1500);
    await capture(page, `${id}-2d`, async (stopped) => {
      let n = 0; while (!stopped()) {
        n++; await page.mouse.move(300 + ((n * 97) % 700), 200 + ((n * 53) % 300));
        if (id === 'forge') { await page.mouse.down(); await page.mouse.move(400 + ((n * 41) % 300), 300 + ((n * 23) % 150), { steps: 6 }); await page.mouse.up(); }
        else { await page.mouse.down(); await sleep(90); await page.mouse.up(); }
        const k = ['KeyD', 'KeyD', 'Space', 'KeyA', 'KeyD', 'KeyW'][n % 6]; await page.keyboard.down(k); await sleep(id === 'express' ? 260 : 140); await page.keyboard.up(k);
      }
    });
    console.log('recorded', `${id}-2d`); await page.close();
  }
  if (want(`${id}-3d`)) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url); await page.waitForFunction(() => window.__fbReady); await page.evaluate((g) => { window.__frostbound.engine.settings.gfx = g; }, process.env.GFXREC ?? 'ultra');
    await page.evaluate((i) => { location.hash = `${i}3d`; }, id); await page.waitForFunction(() => window.__w3d, null, { timeout: 90000 });
    page.setDefaultTimeout(120000);
    await page.evaluate(() => { window.__w3d.testMode = true; window.__w3d.warned = true; }); await page.click('button:has-text("Play")'); await sleep(600);
    const ev = (f) => page.evaluate(f);
    if (id === 'express') await ev(() => { const w = window.__w3d, p = w.dbg.pl(), a = 0.4, R = 130; p.pos.set(Math.cos(a) * R + 2, w.height(Math.cos(a) * R, Math.sin(a) * R) + 3, Math.sin(a) * R); p.vel.set(0, 0, 0); w.camYaw = 1.0; });
    if (id === 'defense') { await page.keyboard.press('Space'); await sleep(300); for (const [x, y] of [[470, 300], [560, 400], [700, 330], [760, 450], [380, 380]]) { await page.mouse.click(x, y); await sleep(250); } }
    await sleep(id === 'smash' ? 6500 : id === 'defense' ? 6000 : 2500);
    await capture(page, `${id}-3d`, async (stopped) => {
      let n = 0; while (!stopped()) {
        n++;
        if (id === 'smash') { await ev(() => { const w = window.__w3d; w.lookX += 18; w.mouse[0] = true; }); await page.keyboard.down(n % 8 < 4 ? 'KeyW' : 'KeyA'); await sleep(110); await page.keyboard.up(n % 8 < 4 ? 'KeyW' : 'KeyA'); }
        else if (id === 'forge') { if (n === 1) await page.keyboard.press('KeyE'); await ev(() => { window.__w3d.lookX += 10; }); await page.keyboard.down('KeyW'); await sleep(120); await page.keyboard.up('KeyW'); }
        else if (id === 'express') { await page.keyboard.down('KeyW'); if (n % 6 === 0) await page.keyboard.press('Space'); await sleep(130); await page.keyboard.up('KeyW'); }
        else if (id === 'defense') { await page.mouse.wheel(0, n < 6 ? -120 : 0); await ev(() => { window.__w3d.lookX += 4; }); await sleep(120); }
        else { await ev(() => { const w = window.__w3d; w.lookX += Math.sin(Date.now() / 700) * 14; w.mouse[0] = true; }); await sleep(120); }
      }
    });
    console.log('recorded', `${id}-3d`); await page.close();
  }
}
await browser.close();
