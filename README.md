# Frostbound: five Christmas games

Five original, snowman-starring Christmas games in the browser, built with TypeScript, Vite, Canvas 2D and WebAudio. Every sprite, sound and song is generated in code, with no external assets.

| Game | Genre |
|---|---|
| **Snowman Smash** | Top-down snowball arena battles |
| **Frosty Forge** | Roll, stack and dress snowmen (creative puzzle) |
| **North Pole Express** | Precision platformer, 48 levels |
| **Elf Defense** | Tower defense, 30 waves plus endless mode |
| **Midnight Sleigh** | Roguelite sleigh shooter |

**Play:** https://jackrose2029.github.io/OneShotA/ once GitHub Pages is enabled (repo Settings > Pages > Source: GitHub Actions). The `Deploy to GitHub Pages` workflow then publishes every push to `main`.

## Controls
Keyboard and mouse everywhere, touch buttons on mobile, gamepad (stick/d-pad, A/B/X, Start). Keys are remappable in Settings on the hub. Esc or P pauses.

## Develop
```bash
npm install
npm run dev        # local dev server
npm run typecheck && npm run lint && npm test
npm run build      # outputs dist/
node tests/smoke.mjs http://localhost:5173/   # boots each game with scripted input (needs Playwright + Chrome)
```
Deep links: `/#smash`, `/#forge`, `/#express`, `/#defense`, `/#sleigh`.

## Layout
- `src/engine/`: loop, input, audio, particles, UI kit, save, shared game shell
- `src/games/`: one file per game
- `docs/`: art bible, content budget, per-game design notes
- `tests/`: unit tests (Vitest) and the Playwright smoke test

## Improvements
See `docs/IMPROVEMENTS.md` for the 100-item v1.1 pass.

## Honest status
The playtime numbers in `docs/content-budget.md` are design estimates from level counts, not measured human playtests, and the games were tested with scripted bots and screenshots rather than long human sessions. Expect balance tuning to be needed.

## Credits
Design, code, procedural art and music by Claude (Anthropic) with JECK. Merry Christmas!
