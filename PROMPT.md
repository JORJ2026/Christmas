# OneShotA — Autonomous Build Prompt: "Frostbound", a 5-Game Christmas Collection

> Paste this whole file as a single prompt into a Claude Code session opened in this repo. Work fully autonomously: do not ask questions, make decisions yourself, and keep going until every acceptance criterion at the bottom is met and the site is deployed.

## Mission
Design, build, polish and deploy **five original, Christmas-themed browser games**, each with **about 45 minutes of real gameplay**, and a hub site that launches them. Target "AAA feel": cohesive art direction, juicy game feel, dynamic audio, smooth 60 fps, and no rough edges. Everything must be original (own names, characters, art, music, levels). Do not recreate any existing commercial game.

## Hard constraints
- Stack: TypeScript + Vite, one shared engine package, one folder per game. Rendering with Canvas 2D or WebGL (PixiJS or Three.js are fine). No server needed; saves in localStorage.
- All art and audio are generated in code or authored as SVG/procedural assets (WebAudio synthesis for SFX and music). No copyrighted or downloaded assets. No external network calls at runtime.
- Works on desktop (keyboard/mouse) and mobile (touch), gamepad support is a bonus. Responsive, 16:9 letterboxing, pause on tab blur.
- Accessibility: remappable keys, colorblind-safe palette, reduced-motion and volume sliders, no flashing faster than 3 Hz.
- Deploy to GitHub Pages via a GitHub Actions workflow. Commit work in small logical commits on a branch, then merge to `main`.

## The five games (each ~45 min, each with a distinct genre and mechanic)
1. **Snowman Smash (snowball battle)** — Third-person arena action. Player is a snowman defending a snow fort against waves of rival snowmen across 10 maps. Throw, charge, ricochet and lob snowballs; build walls; unlock 12 ammo types (ice, glitter, sticky candy, etc.) and 3 boss duels.
2. **Frosty Forge (build a snowman)** — Creative-puzzle and sim hybrid. Roll snowballs, sculpt, and dress snowmen to fulfil villagers' commissions across 8 districts. Physics-based rolling, 60+ accessories, daily weather that changes snow quality, and a final snowman parade.
3. **North Pole Express (platformer)** — Side-scrolling precision platformer. A small snowman courier delivers gifts through 6 worlds (ice caves, candy forest, clockwork workshop, aurora peaks, etc.), 8 levels each, with a double-jump/slide/snow-glide move set and a boss at each world's end.
4. **Elf Defense (tower defense)** — Defend the toy workshop from mischievous goblin-gremlins over 30 waves on 5 maps. 8 tower types with upgrade trees, snowman hero unit with abilities, endless mode unlocked after the campaign.
5. **Midnight Sleigh (roguelite shooter / flight)** — Top-down sleigh flight with a snowman co-pilot. Procedural 12-minute runs, 4 biomes, meta-progression, ~4 runs to see the full story, with synergistic perks and a final boss run.

Give each game its own title screen, short story, tutorial, checkpoints/autosave, an ending, and a credits roll. Estimate play time honestly by counting content (levels × target minutes) and keep a `docs/content-budget.md` showing each game totals at least 45 minutes.

## Shared engine (build first)
Fixed-timestep loop, scene manager, input abstraction (keyboard/touch/gamepad), 2D physics helpers, particle system (snow, sparkles, breath), tweening, screen shake/hitstop, UI kit (menus, dialog, HUD, toasts), save system, localization-ready string table (English shipped), audio engine (procedural music layers that react to gameplay, SFX synth), post-processing (bloom/vignette) with a quality setting.

## Art direction
One shared bible in `docs/art-bible.md`: a warm-cold palette (deep navy, aurora teal, candy red, golden light), soft rim-lighting, chunky readable silhouettes, consistent UI typography. Every game must feel like part of the same world, with its own signature visual twist.

## Process (work in this order, autonomously)
1. Plan: write `docs/design/` with a one-page design doc per game and the content budget. Commit.
2. Build the engine and hub with tests for the engine core (loop, input, save, tweening).
3. Build games one at a time to a *finished* state (all content, tutorial, ending, polish) before starting the next. After each game: playtest with a headless browser (Playwright), fix console errors, check performance (frame time budget 16 ms), and commit.
4. Polish pass over all five: game feel, difficulty curve, audio mix, bug bash, accessibility checks, load time (each game under 5 MB, first paint under 2 s).
5. Write `README.md` (how to play, controls, dev setup, credits) and set up CI: typecheck, lint, unit tests, and a Playwright smoke test that boots each game and plays 30 seconds with scripted input.
6. Deploy to GitHub Pages, open the live URL with a headless browser, verify every game loads and runs, and record the URL in the README.

## Quality bar (self-review before finishing)
- No placeholder art, "TODO" text, dead buttons, or unreachable content.
- Difficulty ramps smoothly with an easy/normal/hard setting; nobody should get hard-stuck.
- Every action has feedback: animation, particles, sound.
- Fresh-load to playing in under 15 seconds; every game saves and resumes correctly.

## Acceptance criteria (finish only when all are true)
- [ ] Five distinct games, each launchable from the hub, each with ≥45 minutes of content documented in `docs/content-budget.md`
- [ ] CI green (typecheck, lint, unit tests, Playwright smoke tests)
- [ ] Deployed to GitHub Pages and verified live
- [ ] README with live link, controls, and credits
- [ ] All work merged to `main`

When done, reply with the live URL, a per-game summary, and anything you could not finish and why.
