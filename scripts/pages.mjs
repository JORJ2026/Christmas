// Arranges dist/ for GitHub Pages: the advent calendar is the site root and Frostbound lives in /frostbound/.
import { cpSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
const D = 'dist', G = `${D}/frostbound`;
const cal = readFileSync(`${D}/adventures/index.html`, 'utf8');
mkdirSync(G, { recursive: true });
for (const f of readdirSync(D)) if (f !== 'frostbound' && f !== 'adventures') renameSync(`${D}/${f}`, `${G}/${f}`);
cpSync(`${D}/adventures/shots`, `${D}/shots`, { recursive: true }); // calendar thumbnails
rmSync(`${D}/adventures`, { recursive: true, force: true });
if (!cal.includes('url: "../"')) throw new Error('calendar drawer 1 link not found');
writeFileSync(`${D}/index.html`, cal.replace('url: "../"', 'url: "frostbound/"'));
mkdirSync(`${D}/adventures`); writeFileSync(`${D}/adventures/index.html`, '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=../"><a href="../">Advent calendar</a>');
// calendar needs the shared icons/manifest only if it references them
cpSync(`${G}/icon-192.png`, `${D}/icon-192.png`); cpSync(`${G}/apple-touch-icon.png`, `${D}/apple-touch-icon.png`);
console.log('pages layout ready: / = calendar, /frostbound/ = game');
