# Frostbound: five Christmas games

Five original, snowman-starring Christmas games in the browser, built with TypeScript, Vite, Canvas 2D and WebAudio. Every sprite, sound and song is generated in code, with no external assets.

| Game | Genre |
|---|---|
| **Snowman Smash** | Top-down snowball arena battles |
| **Frosty Forge** | Roll, stack and dress snowmen (creative puzzle) |
| **North Pole Express** | Precision platformer, 48 levels |
| **Elf Defense** | Tower defense, 30 waves plus endless mode |
| **Midnight Sleigh** | Roguelite sleigh shooter |

**Play:** https://jackrose2029.github.io/Christmas/ once GitHub Pages is enabled (repo Settings > Pages > Source: GitHub Actions). The `Deploy to GitHub Pages` workflow then publishes every push to `main`.

## Hover previews

Hovering a game card on the hub plays a looping GIF of that game's gameplay (the card's default mode; hover the small 2D/3D button to preview the other mode). The clips live in `public/previews/` and are regenerated with `node tests/previews.mjs` followed by `python3 tools/make_gifs.py`. The UI uses square corners throughout.

## 3D open-world mode

Every game card on the hub has a **3D ◆** button (or open `/#smash3d`, `/#forge3d`, `/#express3d`, `/#defense3d`, `/#sleigh3d`). Each game is reimagined as a third-person, open-world experience built on Three.js with procedural terrain, a moonlit sky with aurora, villages, trees and falling snow, and no external assets.

| Game | 3D version |
|---|---|
| Snowman Smash | Free-roaming snowfield with forts, ammo piles and 8 waves of snowmen, brutes and the Frost King |
| Frosty Forge | Roll snowballs across the world, stack them on customer plots, then fetch hats and scarves to fill the orders |
| North Pole Express | Six sky-courses (moving, crumbling and bounce platforms, double jump) ringing a station with a train loop; recover every Present Cache |
| Elf Defense | RTS camera over a 15-wave map with two paths, four tower types with upgrades, and three boss waves |
| Midnight Sleigh | Free flight over a 1700 m world: follow golden beams to chimneys, drop gifts, and shoot storm wraiths |

**Graphics modes:** Potato, Low, Medium, High, Ultra (default) and Supercomputer. Change them in Settings (hub) or from the 3D pause menu. Ultra is about 10x the terrain geometry and ground clutter of the original map (tufts, pebbles, ice shards, drifts, bushes, candy canes, gift piles, snowmen, frozen ponds, snow glints, bump-mapped snow) plus bloom; Supercomputer pushes it further.

Controls: WASD move, mouse look (click to capture), Space jump or gift, Shift sprint or boost, click to fire, E interact, Esc menu. Touch controls appear on touch devices. `node tests/smoke3d.mjs <url>` boots every 3D mode.

## Mobile (iPhone and Android)

Open the site in landscape. Touch controls appear automatically: a floating left-thumb stick, drag-to-look on the right, and per-game buttons in 3D; a d-pad and A/B/C buttons in the 2D games (only during play). Elf Defense 3D uses tap to build, drag to pan, pinch to zoom and two-finger twist to rotate. On first launch a phone defaults to Medium graphics and the 3D renderer lowers its resolution automatically if the frame rate drops. Safe-area insets (notch and home bar) are respected, pinch/double-tap zoom is blocked, and iOS audio is unlocked on first touch. For full-screen play on iPhone use Share, then Add to Home Screen. `node tests/mobile.mjs <url>` runs an iPhone-landscape touch emulation.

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

## The Lost Toys (v1.7)

Seventeen original characters (a lantern fawn, banjo snowman, patchwork fox, wind-up mouse, tin robot, jug-band critters and more) are scattered through all five 3D modes. Walk up to one to meet it: it is saved to your collection (`Lost toys n/17` in the HUD), and in the walking modes up to five follow you. Characters now have contact shadows, outlines and slope-aligned feet so they sit on the snow instead of blending into it.

## v1.8: iPhone-style UI and detailed sprites

- All 2D and 3D menus now use an iOS look with square corners: frosted-glass sheets, hairline separators, filled and tinted buttons, switches, grouped Settings lists with chevron rows, navigation bars with a back button, an iOS-style hub with a status bar and app-icon tiles.
- 3D pause/start sheet, HUD pills, toasts, touch buttons and the tower bar are glass panels.
- Sprites were redrawn at much higher detail: cached 2x snow spheres with grain and rim light, snowmen with pebble eyes, brows, ridged carrots, coal smiles, knit scarves and mittenless twig arms, detailed hats, trees with ornaments and a star, gifts with bows, faceted stars, candy canes, and a shared creature kit (shaded bodies, horns, wings, fangs, eyes) used by every enemy and boss.

## v1.9

- Redrawn tower art (all 8 towers with metal shading, bells, beacon glow, barracks windows), tile art (strata, stones, ice facets and icicles, spikes, spring pad, riveted blocks, conveyor belts), chimneys, workshop, toy-soldier guards and shaded projectiles.
- Glass HUD strips in every game, shaded hearts, glossy bars with hairlines, glass toasts and FPS pill, an iOS-style pause sheet, Esc closes Settings, page dots on story slides, grouped result stats, glass tooltips.
- 3D: sheet and fade-in animations, button press feedback, haptic ticks on supported phones, tabular numbers in the HUD.

## v2.0: onboarding and clarity

- Every 3D mode opens with a short tutorial card (move, jump, act, first success) with a golden arrow and light beam to the target, then keeps a live OBJECTIVE card. It pulses if you idle for 10 seconds. Press T to skip.
- 2D games show a goal chip while playing, a Goal line and controls on each level intro, and the goal plus controls in the pause menu. 3D pause sheets show the controls too.
- Floating feedback numbers for hits, kills, gifts, deliveries and coin spending in 3D; Difficulty (Easy/Normal/Hard) now also affects the 3D modes.
- First launch shows a welcome sheet with a difficulty choice, the hub has a How to play page and a Continue shortcut to your last game.

## v2.1 — Variety pass
- Snowman Smash 3D: per-wave twists (blizzard, ambush, swarm, heavy hitters, whiteout) and a pick-one upgrade after every wave.
- 3D modes: frost shards, landmark obelisks with treasure chests, and a rotating minimap in every mode.
- North Pole Express: trimmed from 48 to 30 levels (4 levels + a boss per world), tighter pacing.

## v2.2 — More variety
- Elf Defense 3D: 10 waves (bosses on 5 and 10) with a pick-one perk every 3 waves.
- Midnight Sleigh 3D: random events every ~30 s (gift rain, wraith ambush, elf rescue).
- Frosty Forge: rushed, picky and mystery customers with bonus coins.

## v2.3 — Cozy pass
- 3D graphics now default to Medium (existing Ultra saves move to Medium once).
- Warmer lamplight and dusk fog, matte felt-like materials (less shiny/CG), soft vignette and film grain in every 3D mode.

### v2.3.1
- Hand-painted brush-stroke and felt texture applied to 3D materials for a less CG look.

## Adventures (advent calendar)

`public/adventures/index.html` is **Adventures**, a 3D advent-calendar cabinet by the fire with 20 drawers that unlock December 5 to 24. Each drawer links to a game; drawer 1 opens Frostbound. It is a single self-contained HTML file, copied as-is into the build, and is served at https://jackrose2029.github.io/Christmas/adventures/.
### v2.3.2
- Box-shaped parts in 3D scenes get bevelled edges.

## Site layout
The advent calendar is the site root (`/`) and Frostbound is drawer 1 at `/frostbound/`. `scripts/pages.mjs` rearranges `dist/` after the build in the deploy workflow. Local `npm run dev` / `preview` still serve the game at the root.

## v2.4 — Claymation + Unlock all
- Claymation mode (🧸 button and a setting in both the calendar and the game): matte saturated plasticine colour, thumbprint-textured 3D materials, soft shadows, grain and an 8 fps stop-motion wobble. It is a stylised approximation of a clay render, not a real Blender render.
- Unlock all (calendar panel and game Settings): every drawer, every level, free shop items. The two settings are shared between the calendar and the game via localStorage.

### v2.4.1
- Calendar day 2: Pet Simulator, with a link to each of its five games on the drawer card.

### v2.4.2
- Calendar day 3: six 3D print and build simulators, each linked from the drawer card.

### v2.4.3
- Calendar day 3 also links The Grumble of Jollywobble Hollow.

### v2.4.4
- Calendar day 4: Frostbite Frenzy.

### v2.4.5
- Calendar day 5: 'Tis the Season.

### v2.4.6
- Calendar day 6: Animation Studios (Clay Studio, Clay Studio Max, Clay Studio Max PC, Origami Studio).

### v2.4.7
- Calendar day 7: Jingle Jungle Jam.

## v2.5.0 — Every calendar day filled
Days 1 to 19 each hold one or two games (the earlier multi-game drawers were split up), and day 20 says I Love You.

### v2.5.1
- Calendar drawer 20 (I Love You) now opens on December 25.

## v2.6 — Calendar polish
- Claymation mode is on by default; the camera starts a little closer (still framing the cats, fireplace and drawers).
- Music box is now a small dancing Santa on the mantel (click for the next carol). Ten carols shuffle: Silent Night plus nine melodies converted from published ABC transcriptions (Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, O Christmas Tree, Auld Lang Syne, Greensleeves, The First Noel, God Rest Ye Merry Gentlemen, O Come All Ye Faithful).
- Gear panel > "All games: master list" shows every game with a screenshot. The Frostbound shot is bundled; the others load from the WordPress mshots screenshot service and fall back to an icon.

### v2.6.1
- Master list uses static cards (no live screenshot service). Add a screenshot at public/adventures/shots/<game-name>.jpg to show a real image.
- Added Arena Duel (day 4), Plush Valley (day 5) and Stuffing Showdown (day 7).
