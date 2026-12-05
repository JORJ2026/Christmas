import type { Engine } from '../engine/engine';
import type { Mode3D } from './core';

const MODES: Record<string, () => Promise<Mode3D>> = {
  smash: async () => (await import('./smash3d')).smash3d(),
  forge: async () => (await import('./forge3d')).forge3d(),
  express: async () => (await import('./express3d')).express3d(),
  defense: async () => (await import('./defense3d')).defense3d(),
  sleigh: async () => (await import('./sleigh3d')).sleigh3d(),
};
export const MODES_3D = Object.keys(MODES);

/** Launch the 3D open-world version of a game. Calls onExit when the player leaves. */
export async function start3d(e: Engine, id: string, onExit: () => void) {
  const [{ World }, mode] = await Promise.all([import('./core'), MODES[id]()]);
  const cv = e.canvas; if (cv) cv.style.visibility = 'hidden';
  e.audio.stopMusic?.();
  const w = new World(e, mode, () => { if (cv) cv.style.visibility = 'visible'; onExit(); });
  w.restart = () => { w.dispose(); void start3d(e, id, onExit).then(() => { (window as unknown as { __w3d: { resume(): void } }).__w3d.resume(); }); };
  (window as unknown as { __w3d?: unknown }).__w3d = w;
  return w;
}
