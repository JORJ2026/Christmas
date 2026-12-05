import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
for (const id of ['smash','forge','express','sleigh']) {
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:5199/#'+id+'3d'); await p.waitForFunction(()=>window.__w3d,null,{timeout:40000});
await p.evaluate(()=>{window.__w3d.testMode=true;window.__w3d.warned=true});
await p.click('button:has-text("Play")'); await p.waitForTimeout(1500);
if(id==='smash'){ await p.evaluate(()=>{const w=window.__w3d; const pl=w.dbg.pl(); const o=w.scene.children.find(c=>c.type==='Group'&&c.children.length>6&&c.position.y>-1000&&c.children.some(k=>k.geometry&&k.geometry.type==='CylinderGeometry'&&k.geometry.parameters.height===12)); if(o){pl.pos.set(o.position.x-9,w.height(o.position.x-9,o.position.z),o.position.z); w.camYaw=-Math.PI/2;}}); await p.waitForTimeout(1500);}
await p.screenshot({path:`/tmp/shots/di-${id}.png`});
console.log(id,errs); await p.close(); }
await b.close();
