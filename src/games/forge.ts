import { GameDef, LevelRun, LevelCtx, ShopItem } from '../engine/shell';
import { W, H, TAU, clamp, dist, mulberry32, rr, ri, pick, ease, Rng } from '../engine/util';
import { pal, sphere, drawHat, drawSnowman, rrect, sky, drawTree, village, stringLights } from '../engine/gfx';
import { text, panel, bar, wrap, Ui, stars, hudStrip } from '../engine/ui';
import { save } from '../engine/save';
import type { Engine } from '../engine/engine';

type Slot = 'hat' | 'scarf' | 'nose' | 'mood' | 'prop' | 'buttons' | 'ear' | 'glasses' | 'chest' | 'cape';
interface Acc { id: string; slot: Slot; name: string; v: string; color?: string; accent?: string; pack: string }
const A: Acc[] = [];
const add = (slot: Slot, id: string, name: string, v: string, pack: string, color?: string, accent?: string) => A.push({ id, slot, name, v, pack, color, accent });
// hats (16)
add('hat', 'top_black', 'black top hat', 'top', 'start', '#1a1f3a'); add('hat', 'top_red', 'red top hat', 'top', 'hats1', '#c92c44'); add('hat', 'top_teal', 'teal top hat', 'top', 'hats1', '#1fb9a0');
add('hat', 'bean_red', 'red beanie', 'beanie', 'start', '#e5384f'); add('hat', 'bean_green', 'green beanie', 'beanie', 'hats2', '#2f9e6a'); add('hat', 'bean_blue', 'blue beanie', 'beanie', 'hats2', '#3a6fe0'); add('hat', 'bean_gold', 'yellow beanie', 'beanie', 'hats2', '#f0b429');
add('hat', 'santa_red', 'Santa hat', 'santa', 'start', '#e5384f'); add('hat', 'santa_blue', 'blue Santa hat', 'santa', 'hats4', '#3a6fe0');
add('hat', 'crown', 'golden crown', 'crown', 'hats3', '#ffd36b'); add('hat', 'wiz_purple', 'purple wizard hat', 'wizard', 'hats3', '#6a3aa8'); add('hat', 'wiz_blue', 'blue wizard hat', 'wizard', 'hats3', '#2a4fb0');
add('hat', 'pirate_black', 'pirate hat', 'pirate', 'hats3', '#1a1f3a'); add('hat', 'pirate_red', 'red pirate hat', 'pirate', 'hats3', '#8a1f30'); add('hat', 'antlers', 'reindeer antlers', 'antlers', 'hats4', '#8a5a2b'); add('hat', 'flower', 'flower crown', 'flower', 'hats4', '#ff8fb8');
// scarves (9)
add('scarf', 'sc_red', 'red scarf', 'c', 'start', '#e5384f'); add('scarf', 'sc_green', 'green scarf', 'c', 'start', '#2f9e6a'); add('scarf', 'sc_blue', 'blue scarf', 'c', 'start', '#3a6fe0');
add('scarf', 'sc_gold', 'gold scarf', 'c', 'scarves', '#f0b429'); add('scarf', 'sc_pink', 'pink scarf', 'c', 'scarves', '#ff8fb8'); add('scarf', 'sc_purple', 'purple scarf', 'c', 'scarves', '#8a4fd0');
add('scarf', 'sc_cane', 'candy-striped scarf', 'c', 'scarves', '#e5384f', '#ffffff'); add('scarf', 'sc_holly', 'holly-striped scarf', 'c', 'scarves', '#2f9e6a', '#ffd36b'); add('scarf', 'sc_teal', 'teal scarf', 'c', 'scarves', '#1fb9a0');
// noses (3), moods (4)
add('nose', 'n_carrot', 'carrot nose', 'carrot', 'start'); add('nose', 'n_button', 'red button nose', 'button', 'start'); add('nose', 'n_coal', 'coal nose', 'coal', 'start');
add('mood', 'm_smile', 'a gentle smile', 'smile', 'start'); add('mood', 'm_grin', 'a big grin', 'grin', 'start'); add('mood', 'm_grump', 'a grumpy frown', 'grump', 'start'); add('mood', 'm_oh', 'a surprised "oh"', 'oh', 'start');
// props (10)
for (const [id, nm, pk] of [['broom', 'broom', 'props1'], ['lantern', 'lantern', 'props1'], ['gift', 'gift', 'props1'], ['cane', 'candy cane', 'props1'], ['wreath', 'wreath', 'props1'], ['bell', 'jingle bell', 'props2'], ['wand', 'star wand', 'props2'], ['mug', 'cocoa mug', 'props2'], ['ball', 'snowball', 'start'], ['orn', 'ornament', 'props2']]) add('prop', 'p_' + id, nm, id, pk);
// buttons (6)
for (let i = 0; i <= 5; i++) add('buttons', 'b_' + i, i === 0 ? 'no buttons' : i === 1 ? '1 button' : `${i} buttons`, String(i), 'start');
// ears, glasses, chest, cape (3+3+5+4)
add('ear', 'e_red', 'red earmuffs', 'ear', 'ears', '#e5384f'); add('ear', 'e_blue', 'blue earmuffs', 'ear', 'ears', '#3a6fe0'); add('ear', 'e_pink', 'pink earmuffs', 'ear', 'ears', '#ff8fb8');
add('glasses', 'g_round', 'round glasses', 'round', 'faces'); add('glasses', 'g_star', 'star glasses', 'star', 'faces'); add('glasses', 'g_sun', 'sunglasses', 'sun', 'faces');
add('chest', 'c_bow_red', 'red bow tie', 'bow', 'chest', '#e5384f'); add('chest', 'c_bow_blue', 'blue bow tie', 'bow', 'chest', '#3a6fe0'); add('chest', 'c_medal', 'gold medal', 'medal', 'chest', '#ffd36b'); add('chest', 'c_orn', 'ornament necklace', 'orn', 'chest', '#ff6f8f'); add('chest', 'c_bell', 'bell necklace', 'bell', 'chest', '#f0b429');
add('cape', 'cp_red', 'red cape', 'cape', 'capes', '#c92c44'); add('cape', 'cp_green', 'green cape', 'cape', 'capes', '#237d54'); add('cape', 'cp_blue', 'blue cape', 'cape', 'capes', '#2a4fb0'); add('cape', 'cp_gold', 'golden cape', 'cape', 'capes', '#d9a02a');
export const ACC_COUNT = A.length;
const byId = new Map(A.map((a) => [a.id, a]));
const PACKS: { id: string; name: string; desc: string; cost: number }[] = [
  { id: 'hats1', name: 'Top Hat Trio', desc: 'red & teal top hats', cost: 40 }, { id: 'hats2', name: 'Beanie Basket', desc: '3 more beanies', cost: 40 },
  { id: 'hats3', name: 'Royal Hats', desc: 'crown, wizard, pirate', cost: 90 }, { id: 'hats4', name: 'Festive Hats', desc: 'antlers, flowers, blue Santa', cost: 70 },
  { id: 'scarves', name: 'Scarf Collection', desc: '6 more scarves', cost: 60 }, { id: 'props1', name: 'Prop Box I', desc: 'broom, lantern, gift, cane, wreath', cost: 80 },
  { id: 'props2', name: 'Prop Box II', desc: 'bell, wand, mug, ornament', cost: 80 }, { id: 'ears', name: 'Earmuffs', desc: '3 colors', cost: 50 },
  { id: 'faces', name: 'Spectacles', desc: 'round, star, sun glasses', cost: 70 }, { id: 'chest', name: 'Chest Charms', desc: 'bows, medal, necklaces', cost: 90 },
  { id: 'capes', name: 'Capes', desc: '4 colors', cost: 100 },
];
const shop: ShopItem[] = PACKS.map((p) => ({ id: p.id, name: p.name, desc: p.desc, cost: p.cost, max: 1 }));
const has = (c: LevelCtx, a: Acc) => a.pack === 'start' || !!c.profile.owned[a.pack];

const NAMES = ['Cobblestone Lane', 'Gingerbread Row', 'Market Square', 'Lantern Hill', 'Orchard Gardens', 'Frozen Harbor', 'Clocktower Plaza', 'Parade Avenue'];
const INTROS = [
  'Welcome to the village! Roll snow into balls, stack them biggest to smallest, then dress your snowman exactly as the neighbors ask.',
  'The bakers want festive snowmen for their windows. Powder snow grows balls fast, but icy patches barely stick.',
  'Market day brings picky customers and longer wish lists. Read each commission carefully.',
  'Lantern Hill wants tall snowmen with four balls. Mind the stack: smaller on top, centered carefully.',
  'The orchard keepers love props and extras. Bonus charm points for creative touches!',
  'Salty sailors want pirates, capes and bold looks. The harbor wind makes snow slushy.',
  'The old clocktower chimes noon. Precision matters now: tight size bands and long orders.',
  'The Christmas Eve parade! Finish the last commissions and watch every snowman you ever built march by.',
];
const CLIENTS = ['Mrs. Pemberton', 'Old Tom', 'Little Mina', 'Baker Dunn', 'Captain Ruddy', 'The Mayor', 'Nana Pearl', 'Sir Fizzwick', 'Elf Brindle', 'Mr. Okoro', 'Juniper', 'The Twins'];
const CLASSES = { S: [24, 34], M: [36, 47], L: [50, 62] } as const;
type SizeC = keyof typeof CLASSES;
interface Need { slot: Slot; id: string }
interface Order { client: string; sizes: SizeC[]; needs: Need[]; text: string; kind: 'normal' | 'rushed' | 'picky' | 'mystery' }
export interface Dress { [k: string]: string | undefined }
interface Gal { balls: number[]; dress: Dress }

function dailyWeather(): { name: string; powder: number; slush: number; ice: number } {
  const d = new Date(); const s = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
  const k = ['Clear and crisp', 'Fresh powder day', 'Wet slushy thaw', 'Bright icy morning'][s % 4];
  return k.startsWith('Fresh') ? { name: k, powder: 0.55, slush: 0.1, ice: 0.05 } : k.startsWith('Wet') ? { name: k, powder: 0.15, slush: 0.5, ice: 0.1 } : k.startsWith('Bright') ? { name: k, powder: 0.2, slush: 0.1, ice: 0.35 } : { name: k, powder: 0.3, slush: 0.15, ice: 0.1 };
}
export function makeOrder(c: LevelCtx, idx: number, r: Rng): Order {
  const L = c.level;
  const nBalls = idx === 0 && L === 0 ? 2 : L >= 3 && r() < 0.4 ? 4 : L >= 6 ? 3 + ri(r, 0, 1) : 3;
  const sizes: SizeC[] = nBalls === 2 ? ['L', 'S'] : nBalls === 3 ? ['L', 'M', 'S'] : r() < 0.5 ? ['L', 'M', 'M', 'S'] : ['L', 'L', 'M', 'S'];
  const avail = A.filter((a) => has(c, a));
  const order: Slot[] = ['hat', 'scarf', 'nose', 'mood', 'buttons', 'prop', 'glasses', 'ear', 'chest', 'cape'];
  const want = Math.min(order.length, 1 + Math.floor(L / 2) + Math.min(idx, 1) + (L === 0 ? 0 : 1));
  const slots: Slot[] = []; let guard = 0;
  while (slots.length < want && guard++ < 50) { const s = order[Math.min(order.length - 1, Math.floor(Math.pow(r(), 1.2) * (3 + L * 1.1)))]; if (!slots.includes(s) && avail.some((a) => a.slot === s)) slots.push(s); }
  if (!slots.length) slots.push('hat');
  const needs = slots.map((s) => ({ slot: s, id: pick(r, avail.filter((a) => a.slot === s)).id }));
  const parts = needs.map((n) => { const a = byId.get(n.id)!; return n.slot === 'buttons' || n.slot === 'mood' ? (n.slot === 'mood' ? `with ${a.name}` : `with ${a.name}`) : `with ${/^[aeiou]/i.test(a.name) ? 'an' : 'a'} ${a.name}`; });
  const client = CLIENTS[(L * 3 + idx * 5 + ri(r, 0, 2)) % CLIENTS.length];
  const kr = r(), kind: Order['kind'] = idx === 0 && L === 0 ? 'normal' : kr < 0.2 ? 'rushed' : kr < 0.4 ? 'picky' : kr < 0.55 && needs.length >= 2 ? 'mystery' : 'normal';
  const base = `I'd love a ${sizes.length}-ball snowman ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
  const text = kind === 'rushed' ? `"RUSH ORDER! ${base} Be quick for a bonus!"` : kind === 'picky' ? `"${base} Every detail must be exact, I am very particular."` : kind === 'mystery' ? `"Surprise me! I want something for: ${needs.map((n) => n.slot).join(', ')}. Pick what you think suits."` : `"${base} Make it lovely!"`;
  return { client, sizes, needs, text, kind };
}

// ---------------- drawing a dressed, custom-sized snowman
export function drawFrosty(g: CanvasRenderingContext2D, x: number, gy: number, balls: number[], d: Dress, s: number, t = 0, wob = 0) {
  if (!balls.length) { g.fillStyle = 'rgba(10,20,60,.25)'; g.beginPath(); g.ellipse(x, gy + 4, 40 * s, 10 * s, 0, 0, TAU); g.fill(); return; }
  g.save(); g.translate(x, gy); g.scale(s, s); g.rotate(wob);
  const n = balls.length; let y = 0; const cs: { y: number; r: number }[] = [];
  for (let i = 0; i < n; i++) { const r = balls[i]; y -= r * (i === 0 ? 1 : 1.55); cs.push({ y, r }); y -= i === 0 ? r * 0.3 : r * 0.1; if (i === 0) y += r * 0.3; }
  const head = cs[n - 1], torso = cs[Math.max(0, n - 2)];
  g.fillStyle = 'rgba(10,20,60,.25)'; g.beginPath(); g.ellipse(0, 4, balls[0] * 1.1, balls[0] * 0.3, 0, 0, TAU); g.fill();
  const acc = (slot: string) => (d[slot] ? byId.get(d[slot]!) : undefined);
  const cape = acc('cape'); if (cape) { g.fillStyle = cape.color!; g.beginPath(); g.moveTo(-head.r * 0.8, head.y + head.r * 0.9); g.lineTo(head.r * 0.8, head.y + head.r * 0.9); g.lineTo(balls[0] * 1.3, cs[0].y + balls[0] * 0.9); g.lineTo(-balls[0] * 1.3, cs[0].y + balls[0] * 0.9); g.closePath(); g.fill(); }
  // arms
  g.strokeStyle = '#6b4423'; g.lineWidth = 3.5; g.lineCap = 'round';
  const arm = torso;
  for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * arm.r * 0.85, arm.y); g.lineTo(sx * (arm.r + 28), arm.y - 22 + (sx === 1 ? Math.sin(t * 3) * 3 : 0)); g.moveTo(sx * (arm.r + 15), arm.y - 12); g.lineTo(sx * (arm.r + 24), arm.y - 4); g.stroke(); }
  for (let i = 0; i < n; i++) sphere(g, 0, cs[i].y, cs[i].r);
  // buttons
  const nb = d.buttons ? +byId.get(d.buttons)!.v : 2;
  g.fillStyle = pal.ink; const by = torso.y - torso.r * 0.4;
  for (let i = 0; i < nb; i++) { g.beginPath(); g.arc(0, by + i * (torso.r * 0.8 / Math.max(1, nb - 1 || 1)) * (nb > 1 ? 1 : 0) + (nb === 1 ? torso.r * 0.2 : 0), 2.6, 0, TAU); g.fill(); }
  // face
  const hr = head.r, hy = head.y;
  const gl = acc('glasses');
  g.fillStyle = pal.ink; g.beginPath(); g.arc(-hr * 0.35, hy - hr * 0.15, hr * 0.09, 0, TAU); g.arc(hr * 0.35, hy - hr * 0.15, hr * 0.09, 0, TAU); g.fill();
  if (gl) { g.strokeStyle = gl.v === 'sun' ? '#111' : pal.gold; g.lineWidth = 2.2; g.fillStyle = gl.v === 'sun' ? '#111' : 'rgba(180,220,255,.35)'; for (const sx of [-1, 1]) { g.beginPath(); if (gl.v === 'star') { for (let k = 0; k < 10; k++) { const rr2 = k % 2 ? hr * 0.12 : hr * 0.28, a = (k / 10) * TAU - Math.PI / 2; g.lineTo(sx * hr * 0.35 + Math.cos(a) * rr2, hy - hr * 0.15 + Math.sin(a) * rr2); } g.closePath(); } else g.arc(sx * hr * 0.35, hy - hr * 0.15, hr * 0.24, 0, TAU); g.fill(); g.stroke(); } g.beginPath(); g.moveTo(-hr * 0.11, hy - hr * 0.15); g.lineTo(hr * 0.11, hy - hr * 0.15); g.stroke(); }
  const nose = acc('nose') ?? byId.get('n_carrot')!;
  if (nose.v === 'carrot') { g.fillStyle = pal.orange; g.beginPath(); g.moveTo(0, hy + hr * 0.05); g.lineTo(hr * 0.75, hy + hr * 0.22); g.lineTo(0, hy + hr * 0.32); g.closePath(); g.fill(); }
  else { g.fillStyle = nose.v === 'button' ? pal.red : pal.ink; g.beginPath(); g.arc(0, hy + hr * 0.2, hr * 0.13, 0, TAU); g.fill(); }
  g.strokeStyle = pal.ink; g.lineWidth = 2; g.beginPath(); const mood = acc('mood')?.v ?? 'smile', my = hy + hr * 0.5;
  if (mood === 'smile') g.arc(0, my - 4, hr * 0.32, 0.2, Math.PI - 0.2); else if (mood === 'grin') { g.arc(0, my - 6, hr * 0.38, 0.05, Math.PI - 0.05); g.closePath(); g.fillStyle = pal.ink; g.fill(); } else if (mood === 'grump') g.arc(0, my + 8, hr * 0.3, Math.PI + 0.3, -0.3); else g.arc(0, my, hr * 0.14, 0, TAU);
  g.stroke();
  const sc = acc('scarf');
  if (sc) { const ny = head.y + hr * 0.92; g.fillStyle = sc.color!; g.beginPath(); g.ellipse(0, ny, hr * 0.95, 7, 0, 0, TAU); g.fill(); g.fillRect(hr * 0.25, ny, 9, hr * 1.1); if (sc.accent) { g.fillStyle = sc.accent; for (let i = -3; i <= 3; i++) g.fillRect(i * hr * 0.26 - 3, ny - 6, 5, 12); g.fillRect(hr * 0.25, ny + 8, 9, 4); g.fillRect(hr * 0.25, ny + 20, 9, 4); } }
  const ch = acc('chest');
  if (ch) { const cy = torso.y - torso.r * 0.55; g.fillStyle = ch.color!; if (ch.v === 'bow') { g.beginPath(); g.moveTo(0, cy); g.lineTo(-14, cy - 8); g.lineTo(-14, cy + 8); g.closePath(); g.moveTo(0, cy); g.lineTo(14, cy - 8); g.lineTo(14, cy + 8); g.closePath(); g.fill(); } else if (ch.v === 'medal') { g.fillRect(-3, cy - 12, 6, 12); g.beginPath(); g.arc(0, cy + 4, 8, 0, TAU); g.fill(); } else { g.beginPath(); g.arc(0, cy + 6, 7, 0, TAU); g.fill(); g.strokeStyle = ch.color!; g.lineWidth = 2; g.beginPath(); g.arc(0, cy - 10, 16, 0.3, Math.PI - 0.3); g.stroke(); } }
  const ear = acc('ear');
  if (ear) { g.fillStyle = ear.color!; for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * hr * 0.98, hy, hr * 0.28, 0, TAU); g.fill(); } g.strokeStyle = ear.color!; g.lineWidth = 4; g.beginPath(); g.arc(0, hy, hr * 0.98, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
  const hat = acc('hat'); if (hat) drawHat(g, hat.v, hat.color!, 0, hy - hr * 0.72, hr / 14);
  const pr = acc('prop');
  if (pr) { const px = arm.r + 30, py = arm.y - 24; g.save(); g.translate(px, py); switch (pr.v) {
    case 'broom': g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 30); g.lineTo(0, -34); g.stroke(); g.fillStyle = '#d9a02a'; g.fillRect(-9, 20, 18, 18); break;
    case 'lantern': g.strokeStyle = '#555'; g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 0); g.stroke(); g.fillStyle = '#ffd36b'; g.shadowColor = '#ffd36b'; g.shadowBlur = 12; g.fillRect(-7, 0, 14, 18); g.shadowBlur = 0; break;
    case 'gift': g.fillStyle = pal.red; g.fillRect(-10, -6, 20, 18); g.fillStyle = pal.gold; g.fillRect(-2, -6, 4, 18); g.fillRect(-10, 1, 20, 4); break;
    case 'cane': g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 20); g.lineTo(0, -16); g.arc(6, -16, 6, Math.PI, 0.2 * Math.PI); g.stroke(); g.strokeStyle = pal.red; g.setLineDash([4, 5]); g.stroke(); g.setLineDash([]); break;
    case 'wreath': g.strokeStyle = pal.green; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.stroke(); g.fillStyle = pal.red; g.beginPath(); g.arc(8, -8, 3, 0, TAU); g.fill(); break;
    case 'bell': g.fillStyle = '#f0b429'; g.beginPath(); g.arc(0, 4, 9, Math.PI, 0); g.lineTo(11, 12); g.lineTo(-11, 12); g.closePath(); g.fill(); break;
    case 'wand': g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 20); g.lineTo(0, -12); g.stroke(); g.fillStyle = pal.gold; g.beginPath(); for (let k = 0; k < 10; k++) { const r2 = k % 2 ? 4 : 10, a = (k / 10) * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * r2, -18 + Math.sin(a) * r2); } g.fill(); break;
    case 'mug': g.fillStyle = '#c4522c'; g.fillRect(-8, 0, 16, 16); g.strokeStyle = '#c4522c'; g.lineWidth = 3; g.beginPath(); g.arc(9, 8, 5, -1.5, 1.5); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -3, 5, 0, TAU); g.fill(); break;
    case 'ball': sphere(g, 0, 4, 9); break;
    case 'orn': g.fillStyle = pal.pink; g.beginPath(); g.arc(0, 8, 9, 0, TAU); g.fill(); g.fillStyle = pal.gold; g.fillRect(-3, -3, 6, 5); break;
  } g.restore(); }
  g.restore();
}

type Phase = 'roll' | 'stack' | 'dress' | 'judge' | 'parade';
const CELL = 40, GX = W / CELL, GY = Math.ceil((H - 70) / CELL);
interface Cell { q: number; kind: 'powder' | 'packed' | 'slush' | 'ice'; amt: number }

class Level implements LevelRun {
  state: 'playing' | 'won' | 'lost' = 'playing'; coins = 0; stars = 0; summary: string[] = [];
  e: Engine; c: LevelCtx; rng: Rng; ui = new Ui();
  commissions: number; idx = 0; order!: Order; phase: Phase = 'roll'; t = 0; scores: number[] = []; weather = dailyWeather();
  grid: Cell[] = []; bx = W / 2; by = H / 2 + 30; br = 14; ballT = 0; rolled: number[] = []; rollDist = 0; lastX = 0; lastY = 0; ballSnd = 0;
  tray: { r: number; placed: boolean; x: number; y: number }[] = []; drag = -1; stack: number[] = []; stab: number[] = []; wob = 0; wobT = 0; msg = ''; msgT = 0;
  dress: Dress = {}; tab: Slot = 'hat'; judge = { size: 0, stab: 0, req: 0, creat: 0, total: 0, lines: [] as string[] }; judgeT = 0;
  gridCv: HTMLCanvasElement | null = null; bloom = 0.12; placedIdx: number[] = []; gallery: Gal[] = []; parX = -200; parT = 0; confetti = false; hint = '';
  constructor(c: LevelCtx) {
    this.c = c; this.e = c.engine; this.rng = mulberry32(c.seed + 99);
    this.commissions = c.level === 7 ? 4 : 3;
    this.gallery = save.get<Gal[]>('forge:gallery', []);
    this.nextOrder(); this.e.music('forge', 0.25);
  }
  nextOrder() {
    this.order = makeOrder(this.c, this.idx, this.rng); this.phase = 'roll'; this.ot = 0; this.rolled = []; this.tray = []; this.stack = []; this.stab = []; this.placedIdx = []; this.dress = {};
    this.genGrid(); this.resetBall(); this.tab = 'hat';
    this.hint = this.c.level === 0 && this.idx === 0 ? 'Move the mouse (or WASD) to roll a snowball over fresh snow. It grows as it picks up snow. Press Space or click "Bank ball" when it reaches the green band.' : '';
  }
  genGrid() {
    const r = this.rng, w = this.weather; this.grid = [];
    const jitter = [0.9, 1, 1.1, 1.2][Math.min(3, this.c.level >> 1)];
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      const nz = Math.sin(x * 0.45 + this.c.level) * Math.cos(y * 0.5 + this.idx * 2) + (r() - 0.5) * 0.6, p = r();
      let kind: Cell['kind'] = 'packed';
      if (nz > 0.35 - w.powder * 0.4) kind = 'powder'; else if (nz < -0.55 + w.slush * 0.5 && p < 0.8) kind = 'slush'; if (nz < -0.85 + w.ice * 0.9 && p < 0.9 * jitter) kind = 'ice';
      this.grid.push({ kind, q: kind === 'powder' ? 1.25 : kind === 'packed' ? 1.0 : kind === 'slush' ? 1.5 : 0.3, amt: 1 });
    }
  }
  resetBall() { this.bx = W / 2; this.by = H / 2 + 30; this.br = 14; this.lastX = this.bx; this.lastY = this.by; }
  cls() { return this.order.sizes[this.rolled.length]; }
  say(m: string) { this.msg = m; this.msgT = 2.5; }

  ot = 0;
  update(dt: number) {
    if (this.phase !== 'judge') this.ot += dt;
    const e = this.e, inp = e.input; this.t += dt; this.msgT = Math.max(0, this.msgT - dt);
    const id = this.ui.clicked(e);
    if (this.phase === 'roll') {
      let tx = inp.mx, ty = clamp(inp.my, 90, H - 20); const ax = inp.axisX(), ay = inp.axisY();
      if (ax || ay) { tx = this.bx + ax * 120; ty = this.by + ay * 120; }
      const dx = tx - this.bx, dy = ty - this.by, dd = Math.hypot(dx, dy);
      const sp = (inp.mdown ? 330 : 250) * (this.br < 20 ? 1 : 0.9);
      const step = Math.min(dd, sp * dt) * (dd > 6 ? 1 : 0);
      if (dd > 1) { this.bx += (dx / dd) * step; this.by += (dy / dd) * step; }
      this.bx = clamp(this.bx, 20, W - 20); this.by = clamp(this.by, 80, H - 20);
      if (step > 0) {
        const cx = clamp(Math.floor(this.bx / CELL), 0, GX - 1), cy = clamp(Math.floor((this.by - 70) / CELL), 0, GY - 1), cell = this.grid[cy * GX + cx];
        const rich = clamp(cell.amt * 2, 0, 1); const grow = step * 0.8 * cell.q * rich;
        this.br = Math.sqrt(this.br * this.br + grow); cell.amt = Math.max(0, cell.amt - step / 55);
        this.ballSnd -= dt; if (rich > 0.3 && this.ballSnd <= 0) { this.ballSnd = 0.14; e.audio.sfx('land'); e.fx.snowPuff(this.bx, this.by + this.br, 2, 3); }
      }
      if ((id === 'bank' || inp.pressed('jump')) && this.br > 18) { this.bank(); }
      if (id === 'reset' || inp.pressed('alt')) { this.resetBall(); e.audio.sfx('error'); }
    } else if (this.phase === 'stack') { if ((id === 'undo' || inp.keyBuf.has('KeyU')) && this.stack.length) { this.stack.pop(); this.stab.pop(); const ti = this.placedIdx.pop()!; this.tray[ti].placed = false; e.audio.sfx('error'); this.say('Undid the last ball'); } this.updateStack(id); }
    else if (this.phase === 'dress') {
      if (id?.startsWith('tab:')) this.tab = id.slice(4) as Slot;
      else if (id?.startsWith('acc:')) { const a = byId.get(id.slice(4))!; this.dress[a.slot] = this.dress[a.slot] === a.id ? undefined : a.id; e.audio.sfx('place'); e.fx.sparkle(W / 2, 300, pal.gold, 4); }
      else if (id === 'finish' || inp.keyBuf.has('Enter')) this.doJudge();
      else if (id === 'clear') { this.dress = {}; e.audio.sfx('error'); }
      else if (id === 'rand') { const r = Math.random; for (const s of ['hat', 'scarf', 'nose', 'mood', 'buttons', 'prop', 'glasses', 'ear', 'chest', 'cape'] as Slot[]) { const opts = A.filter((a) => a.slot === s && has(this.c, a)); if (opts.length && r() < 0.6) this.dress[s] = opts[Math.floor(r() * opts.length)].id; } e.audio.sfx('upgrade'); e.fx.sparkle(W / 2 - 40, 300, pal.gold, 16); }
    } else if (this.phase === 'judge') { this.judgeT += dt; if (id === 'cont') this.advance(); }
    else if (this.phase === 'parade') {
      this.parT += dt; this.parX += dt * 110;
      if (Math.random() < 0.3) e.fx.burst(rr(this.rng, 0, W), -10, 1, { color: pick(this.rng, [pal.red, pal.gold, pal.teal, pal.pink]), shape: 'square', speed: 30, grav: 160, max: 3, size: 4, drag: 0.2 });
      if (id === 'done' || this.parT > 50) this.finishLevel();
    }
    if (this.wobT > 0) { this.wobT -= dt; this.wob = Math.sin(this.wobT * 25) * 0.04 * this.wobT; } else this.wob = 0;
  }
  bank() {
    const c = this.cls(), [lo, hi] = CLASSES[c]; this.rolled.push(this.br);
    this.e.audio.sfx(this.br >= lo && this.br <= hi ? 'upgrade' : 'place'); if (Math.abs(this.br - (lo + hi) / 2) < (hi - lo) * 0.15) this.e.fx.popup(this.bx, this.by - this.br - 10, 'Perfect size!', pal.gold, 22); this.e.fx.sparkle(this.bx, this.by, this.br >= lo && this.br <= hi ? pal.gold : '#fff', 10);
    if (this.rolled.length >= this.order.sizes.length) {
      this.tray = this.rolled.map((r, i) => ({ r, placed: false, x: 150, y: 150 + i * 120 })).sort((a, b) => a.r - b.r).map((b, i) => ({ ...b, y: 160 + i * 115 }));
      this.phase = 'stack'; this.hint = this.c.level === 0 && this.idx === 0 ? 'Drag the BIGGEST ball onto the glowing spot first, then stack smaller ones on top. Drop near the center to stay balanced.' : '';
    } else this.resetBall();
  }
  stackTop() { return this.stack.length ? this.stack[this.stack.length - 1] : Infinity; }
  stackHeight() { let y = 0; this.stack.forEach((r, i) => { y += i === 0 ? r : r * 1.55; }); return y; }
  updateStack(_id: string | null) {
    const inp = this.e.input, SX = W / 2 + 80, SY = H - 90;
    if (inp.mclick && this.drag < 0) { for (let i = 0; i < this.tray.length; i++) { const b = this.tray[i]; if (!b.placed && dist(inp.mx, inp.my, b.x, b.y) < b.r * 1.3 + 8) { this.drag = i; break; } } }
    if (this.drag >= 0) {
      const b = this.tray[this.drag]; b.x = inp.mx; b.y = inp.my;
      if (inp.mrelease || !inp.mdown && !inp.mclick) {
        const top = this.stack.length ? SY - this.stackHeight() - b.r : SY - b.r, tgtY = top;
        if (Math.abs(b.x - SX) < 110 && b.y > tgtY - 150) {
          const ref = this.stack.length ? this.stackTop() : b.r;
          if (b.r > ref * 1.08) { this.say('Too big! Biggest balls go on the bottom.'); this.e.audio.sfx('error'); this.e.shake(6); this.tray[this.drag] = { ...b, x: 150, y: 160 + this.drag * 115 }; }
          else {
            const off = Math.abs(b.x - SX), lim = (this.stack.length ? ref : b.r) * 0.6;
            if (this.stack.length && off > lim) { this.say('It toppled! Drop it closer to the center.'); this.e.audio.sfx('hurt'); this.e.shake(6); this.tray[this.drag] = { ...b, x: 150, y: 160 + this.drag * 115 }; this.wobT = 0.8; }
            else { this.placedIdx.push(this.drag); this.stack.push(b.r); this.stab.push(this.stack.length > 1 ? 1 - off / lim : 1 - Math.min(1, off / 100)); b.placed = true; this.wobT = 0.5; this.e.audio.sfx('place', 0.8 + this.stack.length * 0.1); this.e.fx.snowPuff(SX, tgtY + b.r, 8); }
          }
        } else { this.tray[this.drag] = { ...b, x: 150, y: 160 + this.drag * 115 }; }
        this.drag = -1;
        if (this.tray.every((t) => t.placed)) { this.phase = 'dress'; this.hint = this.c.level === 0 && this.idx === 0 ? 'Pick a category tab, then click an accessory to wear it. Match the commission checklist, then press Finish.' : ''; }
      }
    }
  }
  doJudge() {
    const sizes = this.order.sizes, actual = [...this.stack];
    let sz = 0; sizes.forEach((c, i) => { const [lo, hi] = CLASSES[c], ctr = (lo + hi) / 2, half = (hi - lo) / 2, r = actual[i] ?? 0, err = Math.abs(r - ctr) / half; sz += err <= 1 ? 1 : Math.max(0, 1 - (err - 1) * 0.6); }); sz /= sizes.length;
    const st = this.stab.length ? this.stab.reduce((a, b) => a + b, 0) / this.stab.length : 1;
    const met = this.order.needs.filter((n) => this.dress[n.slot] === n.id).length, req = met / this.order.needs.length;
    const extras = Object.keys(this.dress).filter((k) => this.dress[k] && !this.order.needs.some((n) => n.slot === k)).length, cr = Math.min(1, extras / 3);
    const total = Math.round(sz * 35 + st * 20 + req * 35 + cr * 10);
    const miss = this.order.needs.filter((n) => this.dress[n.slot] !== n.id).map((n) => byId.get(n.id)!.name);
    const lines: string[] = [];
    lines.push(total >= 85 ? `${this.order.client}: "It's perfect! Exactly what I imagined."` : total >= 65 ? `${this.order.client}: "Lovely work, thank you!"` : `${this.order.client}: "Hmm, it's... a snowman."`);
    if (miss.length) lines.push(`Missing: ${miss.join(', ')}`); if (sz < 0.7) lines.push('Tip: aim for the green band when rolling.'); else if (st < 0.6) lines.push('Tip: drop balls closer to the center.');
    this.judge = { size: sz, stab: st, req, creat: cr, total, lines };
    let bonus = 0;
    if (this.order.kind === 'rushed' && this.ot < 55 && total >= 60) { bonus = Math.round(40 + (55 - this.ot)); lines.push(`Rush bonus: +${bonus} coins`); }
    else if (this.order.kind === 'picky' && req === 1 && sz >= 0.85) { bonus = 50; lines.push('Picky customer delighted: +50 coins'); }
    else if (this.order.kind === 'mystery' && req >= 0.99) { bonus = 45; lines.push('You read their mind: +45 coins'); }
    if (this.order.kind === 'mystery' && req < 0.99) lines.push('Mystery order: pick the items that match each slot');
    this.scores.push(total); this.coins += Math.round(total * 0.6) + 10 + bonus;
    this.gallery.push({ balls: [...actual], dress: { ...this.dress } }); this.gallery = this.gallery.slice(-24); save.set('forge:gallery', this.gallery);
    this.phase = 'judge'; this.judgeT = 0; this.e.audio.sfx(total >= 80 ? 'win' : 'upgrade'); this.e.fx.sparkle(W / 2, 320, pal.gold, 20);
    this.hint = '';
  }
  advance() {
    this.idx++;
    if (this.idx >= this.commissions) {
      if (this.c.level === 7) { this.phase = 'parade'; this.parX = -200; this.parT = 0; this.e.audio.sfx('jingle'); this.e.music('forge', 0.8); } else this.finishLevel();
    } else this.nextOrder();
  }
  finishLevel() {
    const avg = this.scores.reduce((a, b) => a + b, 0) / this.scores.length;
    this.stars = avg >= 80 ? 3 : avg >= 60 ? 2 : 1; this.coins += this.stars * 20; this.state = 'won';
    this.summary = [`${this.scores.length} snowmen built · average score ${Math.round(avg)}`, `Best snowman: ${Math.max(...this.scores)}/100`];
  }

  draw(g: CanvasRenderingContext2D) {
    const e = this.e, t = this.t; this.ui.begin();
    if (this.phase === 'roll') this.drawRoll(g);
    else {
      sky(g, 'forge', '#0f1f4a', '#355aa6', t);
      village(g, H - 130, t, 21, 1.2);
      stringLights(g, t, 70, 1);
      { const fg = g.createLinearGradient(0, H - 130, 0, H); fg.addColorStop(0, '#f2f8ff'); fg.addColorStop(1, '#b9cff0'); g.fillStyle = fg; g.fillRect(0, H - 120, W, 120); }
      for (let i = 0; i < 9; i++) drawTree(g, 80 + i * 150, H - 120 + (i % 2) * 14, 0.9 + (i % 3) * 0.2, true, true, t);
      g.fillStyle = '#f7fbff'; g.fillRect(0, H - 100, W, 100);
      if (this.phase === 'stack') this.drawStack(g); else if (this.phase === 'dress') this.drawDress(g); else if (this.phase === 'judge') this.drawJudge(g); else this.drawParade(g);
    }
    e.fx.draw(g); e.snow.draw(g, 50);
    // top bar
    hudStrip(g, 0, 62);
    text(g, `${this.order.client} · Commission ${Math.min(this.idx + 1, this.commissions)}/${this.commissions}`, 20, 28, 22, '#fff', 'left', true);
    text(g, this.phase === 'parade' ? 'The Great Parade' : this.order.text, 20, 52, 15, pal.ice, 'left');
    if (this.order.kind === 'rushed' && this.phase !== 'judge' && this.phase !== 'parade') text(g, `Rush bonus ${Math.max(0, Math.ceil(55 - this.ot))}s`, W - 20, 100, 18, this.ot < 40 ? pal.gold : '#ff8a8a', 'right', true);
    text(g, `Weather: ${this.weather.name}`, W - 20, 28, 16, pal.gold, 'right');
    text(g, `${['roll', 'stack', 'dress', 'judge', 'parade'].indexOf(this.phase) + 1 > 4 ? '' : `Step ${['roll', 'stack', 'dress', 'judge'].indexOf(this.phase) + 1}/4: ${this.phase === 'roll' ? 'Roll' : this.phase === 'stack' ? 'Stack' : this.phase === 'dress' ? 'Dress' : 'Judging'}`}`, W - 20, 52, 16, '#fff', 'right', true);
    if (this.hint) { const hw = this.phase === 'dress' ? 720 : W - 120; panel(g, 20, H - 76, hw, 52, 0.85); wrap(g, this.hint, 36, H - 56, hw - 32, 20, 15, '#fff'); }
    if (this.msgT > 0) text(g, this.msg, W / 2, 130, 28, pal.gold, 'center', true, true);
  }
  drawRoll(g: CanvasRenderingContext2D) {
    g.fillStyle = '#c9d6ea'; g.fillRect(0, 0, W, H);
    const col = { powder: '#f4f9ff', packed: '#dfe9f7', slush: '#c3cbd8', ice: '#aee3ff' };
    if (!this.gridCv) { this.gridCv = document.createElement('canvas'); this.gridCv.width = GX; this.gridCv.height = GY; }
    { const gc = this.gridCv.getContext('2d')!, img = gc.createImageData(GX, GY), rgb = { powder: [236, 244, 255], packed: [208, 223, 245], slush: [180, 194, 216], ice: [140, 212, 250] };
      for (let k = 0; k < this.grid.length; k++) { const c = this.grid[k], b = rgb[c.kind], d = 1 - clamp(c.amt * 3, 0, 1), o = k * 4; img.data[o] = b[0] + (120 - b[0]) * d; img.data[o + 1] = b[1] + (138 - b[1]) * d; img.data[o + 2] = b[2] + (112 - b[2]) * d; img.data[o + 3] = 255; }
      gc.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(this.gridCv, 0, 70, W, GY * CELL); }
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const c = this.grid[y * GX + x]; if (c.kind === 'ice' && c.amt > 0.5 && (x * 7 + y * 3) % 3 === 0) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x * CELL + 8, 70 + y * CELL + 10, 12, 3); } else if (c.amt > 0.6 && (x * 13 + y * 7) % 5 === 0) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x * CELL + 14, 70 + y * CELL + 18, 2, 2); } }
    // legend
    text(g, 'Snow types:', 20, H - 18, 14, '#223', 'left', true);
    ([['powder', 'Powder'], ['packed', 'Packed'], ['slush', 'Slush (fast)'], ['ice', 'Ice (slow)']] as const).forEach(([k, n], i) => { g.fillStyle = col[k]; g.fillRect(120 + i * 130, H - 32, 18, 18); g.strokeStyle = '#223'; g.strokeRect(120 + i * 130, H - 32, 18, 18); text(g, n, 144 + i * 130, H - 18, 14, '#223'); });
    // ball
    g.fillStyle = 'rgba(10,20,60,.25)'; g.beginPath(); g.ellipse(this.bx, this.by + this.br * 0.85, this.br * 0.95, this.br * 0.3, 0, 0, TAU); g.fill();
    sphere(g, this.bx, this.by, this.br);
    { const [lo2, hi2] = CLASSES[this.cls()], ctr = (lo2 + hi2) / 2; g.setLineDash([6, 6]); g.strokeStyle = this.br >= lo2 && this.br <= hi2 ? pal.good : 'rgba(30,40,80,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(this.bx, this.by, ctr, 0, TAU); g.stroke(); g.setLineDash([]); }
    { const mx2 = this.e.input.mx, my2 = this.e.input.my; if (my2 > 70) { const cell = this.grid[clamp(Math.floor((my2 - 70) / CELL), 0, GY - 1) * GX + clamp(Math.floor(mx2 / CELL), 0, GX - 1)]; const nm = ({ powder: 'Powder: grows well', packed: 'Packed: steady', slush: 'Slush: grows fast', ice: 'Ice: barely grows' } as Record<string, string>)[cell.kind] + (cell.amt < 0.25 ? ' (used up!)' : ''); text(g, nm, mx2 + 14, my2 - 8, 13, '#223', 'left', true); } }
    // band meter
    const c = this.cls(), [lo, hi] = CLASSES[c], mx = W / 2 - 220, my = 96;
    panel(g, mx - 14, my - 6, 468, 52, 0.85);
    const toX = (r: number) => mx + ((r - 10) / 60) * 440;
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(mx, my + 20, 440, 10); g.fillStyle = pal.good; g.fillRect(toX(lo), my + 14, toX(hi) - toX(lo), 22);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(toX(this.br), my + 14); g.lineTo(toX(this.br) - 7, my + 2); g.lineTo(toX(this.br) + 7, my + 2); g.fill();
    text(g, `Ball ${this.rolled.length + 1}/${this.order.sizes.length}: roll a ${c === 'L' ? 'LARGE' : c === 'M' ? 'MEDIUM' : 'SMALL'} ball (green band)`, mx, my - 8 + 0.1, 14, '#fff');
    const inBand = this.br >= lo && this.br <= hi;
    this.ui.button(g, this.e, 'bank', W - 250, 90, 220, 54, 'Bank ball', { enabled: this.br > 18, color: inBand ? '#1f9a6a' : '#2d4aa8', sub: inBand ? 'In the band!' : undefined });
    this.ui.button(g, this.e, 'reset', W - 250, 152, 220, 40, 'Re-roll ball (K)', { size: 16, color: '#3a3f7a' });
  }
  slotPos() { return { x: W / 2 + 80, y: H - 90 }; }
  drawStack(g: CanvasRenderingContext2D) {
    const { x: SX, y: SY } = this.slotPos();
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 4);
    g.strokeStyle = pal.gold; g.globalAlpha = 0.4 + pulse * 0.5; g.lineWidth = 4; g.beginPath(); g.ellipse(SX, SY, 80, 18, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
    text(g, 'Drop here', SX, SY + 44, 16, '#fff', 'center', true, true);
    drawFrosty(g, SX, SY, this.stack, {}, 1, this.t, this.wob);
    text(g, 'Ball tray (biggest first!)', 150, 108, 16, '#fff', 'center', true, true);
    this.tray.forEach((b, i) => { if (b.placed) return; if (i !== this.drag) { b.x = 150; b.y = 160 + i * 115; } sphere(g, b.x, b.y, b.r); text(g, `${Math.round(b.r)}`, b.x, b.y + 5, 14, '#334', 'center', true); });
    this.ui.button(g, this.e, 'undo', W - 250, 90, 220, 46, 'Undo last ball (U)', { enabled: this.stack.length > 0, size: 17, color: '#3a3f7a' });
  }
  drawDress(g: CanvasRenderingContext2D) {
    const bs = this.stack, h = this.stackHeight(), sc = clamp(300 / (h + 60), 0.9, 2.0);
    drawFrosty(g, W / 2 - 40, H - 100, bs, this.dress, sc * (1 + Math.sin(this.t * 2) * 0.008), this.t);
    panel(g, 16, 76, 330, 40 + this.order.needs.length * 30 + 30);
    text(g, `${this.order.client} wants:${this.order.kind === 'normal' ? '' : ' (' + this.order.kind + ')'}`, 30, 104, 18, pal.gold, 'left', true);
    this.order.needs.forEach((n, i) => { const a = byId.get(n.id)!, ok = this.dress[n.slot] === n.id; text(g, `${ok ? '✔' : '○'} ${this.order.kind === 'mystery' && !ok ? '? (' + n.slot + ')' : a.name}`, 30, 136 + i * 30, 17, ok ? pal.good : '#fff'); });
    const tabs: Slot[] = ['hat', 'scarf', 'nose', 'mood', 'buttons', 'prop', 'glasses', 'ear', 'chest', 'cape'];
    const names: Record<Slot, string> = { hat: 'Hats', scarf: 'Scarves', nose: 'Noses', mood: 'Mouths', buttons: 'Buttons', prop: 'Props', glasses: 'Glasses', ear: 'Earmuffs', chest: 'Chest', cape: 'Capes' };
    const px = 760, pw = 500; panel(g, px - 10, 76, pw + 20, 520);
    tabs.forEach((s, i) => { const owned = A.filter((a) => a.slot === s && has(this.c, a)).length; this.ui.button(g, this.e, `tab:${s}`, px + (i % 5) * 100, 86 + Math.floor(i / 5) * 40, 96, 34, names[s], { size: 14, color: this.tab === s ? '#1f9a6a' : '#2d4aa8', enabled: owned > 0 }); });
    const items = A.filter((a) => a.slot === this.tab);
    items.forEach((a, i) => { const ok = has(this.c, a), on = this.dress[a.slot] === a.id; this.ui.button(g, this.e, 'acc:' + a.id, px + (i % 2) * 250, 180 + Math.floor(i / 2) * 44, 244, 38, a.name, { size: 15, enabled: ok, color: on ? '#1f9a6a' : '#2d4aa8', sub: ok ? undefined : `locked · ${PACKS.find((p) => p.id === a.pack)?.name}` }); });
    this.ui.button(g, this.e, 'finish', 1000, 612, 250, 60, 'Finish (Enter)', { color: '#1f9a6a' });
    this.ui.button(g, this.e, 'rand', 770, 612, 110, 60, 'Surprise', { size: 16, color: '#7a3a9a' });
    this.ui.button(g, this.e, 'clear', 886, 612, 108, 60, 'Clear', { size: 16, color: '#8a2a3a' });
  }
  drawJudge(g: CanvasRenderingContext2D) {
    drawFrosty(g, 300, H - 100, this.stack, this.dress, clamp(300 / (this.stackHeight() + 60), 0.9, 2.0), this.t);
    panel(g, 560, 120, 660, 470); const j = this.judge, k = ease.outCubic(clamp(this.judgeT / 1.5, 0, 1));
    text(g, 'Judging…', 590, 168, 34, '#fff', 'left', true);
    const rows: [string, number, number][] = [['Ball sizes', j.size, 35], ['Stability', j.stab, 20], ['Commission match', j.req, 35], ['Creative touches', j.creat, 10]];
    rows.forEach(([n, v, mx], i) => { text(g, n, 590, 230 + i * 56, 20, '#fff'); bar(g, 790, 214 + i * 56, 320, 22, v * k, pal.good); text(g, `${Math.round(v * mx * k)}/${mx}`, 1190, 232 + i * 56, 18, pal.gold, 'right', true); });
    j.lines.forEach((l, i) => text(g, l, 590, 440 + i * 20 - (j.lines.length - 1) * 0, i === 0 ? 15 : 14, i === 0 ? '#fff' : l.startsWith('Missing') ? pal.bad : pal.ice));
    text(g, `Score ${Math.round(j.total * k)}/100`, 590, 520, 44, pal.gold, 'left', true);
    stars(g, 1000, 510, Math.floor(clamp(k * (j.total >= 80 ? 3 : j.total >= 60 ? 2 : 1), 0, 3) + 0.001), 3, 18);
    text(g, `+${Math.round(j.total * 0.6) + 10} coins`, 590, 560, 20, '#fff');
    this.ui.button(g, this.e, 'cont', 940, 530, 250, 50, this.idx + 1 >= this.commissions ? (this.c.level === 7 ? 'To the parade!' : 'Finish district') : 'Next commission', { enabled: this.judgeT > 1.2 });
  }
  drawParade(g: CanvasRenderingContext2D) {
    const list = this.gallery.length ? this.gallery : [];
    list.forEach((s, i) => { const x = this.parX - i * 170; if (x > -150 && x < W + 150) { const bob = Math.abs(Math.sin(this.t * 6 + i)) * 8; drawFrosty(g, x, H - 70 - bob, s.balls.map((r) => r * 0.75), s.dress, 0.9, this.t + i); } });
    text(g, 'The Christmas Eve Parade', W / 2, 150, 44, '#fff', 'center', true, true);
    text(g, `${list.length} snowmen you built are marching through the village!`, W / 2, 190, 22, pal.gold, 'center');
    this.ui.button(g, this.e, 'done', W - 250, 90, 220, 50, this.parT > 12 ? 'Finish' : 'Watch…', { enabled: this.parT > 12 });
    for (let i = 0; i < 12; i++) drawTree(g, 60 + i * 110, H - 40, 0.5, true, true, this.t);
    void rrect; void drawSnowman;
  }
}

const def: GameDef = {
  id: 'forge', title: 'Frosty Forge', tagline: 'Roll, stack and dress snowmen for the whole village.', color: '#1a5a66', theme: 'forge',
  story: [
    'Every Christmas, the villagers of Frostbound Valley order snowmen for their porches, bakeries and windows. This year, the Forge has only one snowman-maker: you.',
    'Roll snow into balls, stack them from biggest to smallest, and dress each snowman exactly as the neighbors ask. Words matter: a "top hat" is not a "beanie".',
    'Do well, and the village will let you build the finest snowmen for the Christmas Eve parade.',
  ],
  ending: [
    'The parade begins at dusk, and every snowman you have ever built marches down Parade Avenue to cheers and lantern light.',
    'Mrs. Pemberton waves her scarf. Old Tom wipes a tear. Little Mina asks if you could build one that waves back.',
    'You smile and reach for the snow. Merry Christmas, Master Snowman-Maker!',
  ],
  controls: ['Roll: mouse or WASD, click to push faster', 'Space / click: bank the ball', 'Stack: drag balls (biggest first)', 'Dress: click tabs and accessories', 'Esc / P: pause'],
  goal: () => 'Build the ordered snowman: stack balls biggest first, then dress it.',
  campaignLevels: 8, levelName: (i) => NAMES[i], levelIntro: (i) => INTROS[i], levelMinutes: (i) => (i === 7 ? 8 : 6.5) + (i >= 3 ? 1 : 0),
  shop, createLevel: (c) => new Level(c),
  emblem(g, x, y, t) { drawFrosty(g, x, y + 120, [34, 26, 19], { hat: 'top_black', scarf: 'sc_cane', nose: 'n_carrot', mood: 'm_grin', prop: 'p_broom', buttons: 'b_3' }, 2.3, t); },
};
export default def;
