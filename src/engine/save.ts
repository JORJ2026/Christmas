const PREFIX = 'frostbound:';
let mem: Record<string, string> = {};
function store(): Storage | null { try { return window.localStorage; } catch { return null; } }
export const save = {
  get<T>(key: string, def: T): T {
    try {
      const s = store();
      const raw = s ? s.getItem(PREFIX + key) : mem[key];
      return raw == null ? def : (JSON.parse(raw) as T);
    } catch { return def; }
  },
  set<T>(key: string, val: T) {
    try {
      const raw = JSON.stringify(val);
      const s = store();
      if (s) s.setItem(PREFIX + key, raw); else mem[key] = raw;
    } catch { mem[key] = JSON.stringify(val); }
  },
  clear(key: string) { try { store()?.removeItem(PREFIX + key); } catch {} delete mem[key]; },
};

export interface Settings {
  master: number; music: number; sfx: number;
  reducedMotion: boolean; colorblind: boolean; quality: 'high' | 'low'; gfx: 'potato' | 'low' | 'medium' | 'high' | 'ultra' | 'super';
  difficulty: 'easy' | 'normal' | 'hard'; shake: boolean; showFps: boolean; clay: boolean; unlockAll: boolean;
  keys: Record<string, string[]>;
}
export const defaultSettings = (): Settings => ({
  master: 0.8, music: 0.6, sfx: 0.8, reducedMotion: false, colorblind: false, quality: 'high', gfx: 'medium',
  difficulty: 'normal', shake: true, showFps: false, clay: false, unlockAll: false, keys: {},
});
export function loadSettings(): Settings {
  const s = { ...defaultSettings(), ...save.get<Partial<Settings>>('settings', {}) };
  s.clay = save.get<boolean>('clay', s.clay); s.unlockAll = save.get<boolean>('unlockAll', s.unlockAll); // shared with the advent calendar
  if (!save.get<boolean>('gfxMedium', false)) { save.set('gfxMedium', true); if (s.gfx === 'ultra') { s.gfx = 'medium'; save.set('settings', s); } } // one-time move to the new Medium default
  return s;
}
export function saveSettings(s: Settings) { save.set('settings', s); }
