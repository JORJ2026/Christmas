import { GameDef } from '../engine/shell';
const def: GameDef = { id: 'forge', title: 'forge', tagline: 'wip', color: '#335', theme: 'forge', story: ['wip'], ending: ['done'], controls: [], campaignLevels: 1, levelName: () => 'x', levelIntro: () => 'x', levelMinutes: () => 1, createLevel: () => { throw new Error('wip'); } };
export default def;
