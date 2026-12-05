import { W, H } from './util';

export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'fire' | 'alt' | 'pause';
export const ACTIONS: Action[] = ['left', 'right', 'up', 'down', 'jump', 'fire', 'alt', 'pause'];
export const DEFAULT_KEYS: Record<Action, string[]> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space'], fire: ['KeyJ', 'KeyZ'], alt: ['KeyK', 'KeyX', 'ShiftLeft'], pause: ['Escape', 'KeyP'],
};

export class Input {
  keys = new Set<string>();
  keyBuf = new Set<string>();
  bindings: Record<Action, string[]> = structuredClone(DEFAULT_KEYS);
  virt: Partial<Record<Action, boolean>> = {};
  pad: Partial<Record<Action, boolean>> = {};
  prev: Partial<Record<Action, boolean>> = {};
  edge: Partial<Record<Action, boolean>> = {};
  mx = W / 2; my = H / 2;
  mdown = false; mclick = false; mrelease = false; rdown = false; rclick = false;
  wheel = 0;
  rebinding: ((code: string) => void) | null = null;
  canvas: HTMLCanvasElement | null = null;
  lastKey = '';

  attach(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (this.rebinding) { e.preventDefault(); const f = this.rebinding; this.rebinding = null; f(e.code); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.keyBuf.add(e.code);
      this.keys.add(e.code); this.lastKey = e.code;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mdown = false; this.rdown = false; });
    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      this.mx = ((e.clientX - r.left) / r.width) * W; this.my = ((e.clientY - r.top) / r.height) * H;
    };
    canvas.addEventListener('pointerdown', (e) => {
      pos(e);
      if (e.button === 2) { this.rdown = true; this.rclick = true; } else { this.mdown = true; this.mclick = true; }
    });
    window.addEventListener('pointerup', (e) => { if (e.button === 2) this.rdown = false; else { this.mdown = false; this.mrelease = true; } });
    canvas.addEventListener('pointermove', pos);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    canvas.style.touchAction = 'none';
  }

  setBindings(custom: Record<string, string[]>) {
    this.bindings = structuredClone(DEFAULT_KEYS);
    for (const a of ACTIONS) if (custom[a]?.length) this.bindings[a] = custom[a];
  }

  down(a: Action): boolean {
    return this.bindings[a].some((k) => this.keys.has(k)) || !!this.virt[a] || !!this.pad[a];
  }
  pressed(a: Action): boolean {
    return this.bindings[a].some((k) => this.keyBuf.has(k)) || !!this.edge[a];
  }
  axisX() { return (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0); }
  axisY() { return (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0); }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    this.pad = {};
    if (p) {
      const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, b = (i: number) => !!p.buttons[i]?.pressed;
      this.pad = {
        left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), up: ay < -0.4 || b(12), down: ay > 0.4 || b(13),
        jump: b(0), fire: b(2) || b(7), alt: b(1) || b(3), pause: b(9),
      };
    }
  }
  beginTick() {
    this.pollPad();
    for (const a of ACTIONS) {
      const cur = !!this.virt[a] || !!this.pad[a];
      this.edge[a] = cur && !this.prev[a];
      this.prev[a] = cur;
    }
  }
  endTick() { this.keyBuf.clear(); this.mclick = false; this.rclick = false; this.mrelease = false; this.wheel = 0; }
}

export function keyName(code: string) {
  return code.replace('Key', '').replace('Arrow', '').replace('Digit', '').replace('Left', ' L').replace('Right', ' R');
}

/** On-screen controls for touch devices; they feed Input.virt. */
export function mountTouchControls(input: Input, root: HTMLElement) {
  if (!('ontouchstart' in window) && navigator.maxTouchPoints === 0) return;
  const bar = document.createElement('div');
  bar.className = 'touch';
  const mk = (label: string, a: Action, cls: string) => {
    const b = document.createElement('button');
    b.textContent = label; b.className = cls;
    const on = (v: boolean) => (e: Event) => { e.preventDefault(); input.virt[a] = v; };
    b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false));
    b.addEventListener('pointerleave', on(false)); b.addEventListener('pointercancel', on(false));
    bar.appendChild(b);
  };
  mk('◀', 'left', 'tl'); mk('▶', 'right', 'tr'); mk('▲', 'up', 'tu'); mk('▼', 'down', 'td');
  mk('A', 'jump', 'ta'); mk('B', 'fire', 'tb'); mk('C', 'alt', 'tc'); mk('❚❚', 'pause', 'tp');
  root.appendChild(bar);
}
