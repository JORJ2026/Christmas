# Game design one-pagers

Each game uses the shared shell (title, story, level select, intro cards, result screen, shop, ending, credits, autosave) and supplies a `GameDef` with its own level runner.

## 1. Snowman Smash (top-down snowball arena)
- **Loop:** survive 3 to 6 waves of rival snowmen per arena, using charged throws, snow walls and 12 snowball types.
- **Enemies:** grunt, lobber (telegraphed arcs), dasher, shielder (hit from behind), sprayer, plus 3 bosses (arenas 3, 6, 10).
- **Resources:** snow meter (throws, walls), hearts, coins to buy ammo and upgrades.
- **Tutorial:** arena 1 hints advance as you move, throw and build.

## 2. Frosty Forge (creative puzzle)
- **Loop:** read a commission, roll balls to target size bands over snow of varying quality, stack biggest first, dress from 63 accessories, get judged on size, stability, matching and creativity.
- **Progression:** 8 districts, accessory packs bought with coins, daily weather changes snow quality. Finale parade shows every snowman you built.

## 3. North Pole Express (precision platformer)
- **Moves:** run, variable jump, double jump, slide, scarf glide, stomp.
- **Worlds:** Ice Caves, Candy Forest, Clockwork Workshop, Aurora Peaks, Frozen Lake, North Pole Village. Each adds mechanics (ice, bounce pads, conveyors and saws, wind, crumbling ice).
- **Levels:** procedural from seeded chunks, with checkpoints, 80% gift star and par-time star. A boss ends every world.

## 4. Elf Defense (tower defense)
- **Loop:** build and upgrade 8 towers (2 branches, 3 tiers), command a hero with 3 abilities, survive 30 waves over 5 maps, then Endless Blizzard.
- **Enemies:** imp, runner, armored brute, healer, splitter, flyer, Mega Gremlin boss.

## 5. Midnight Sleigh (roguelite shooter)
- **Loop:** four 12-minute-class runs, each four regions with a boss. Pick a perk after every region (16 perks with synergies). Aim with the mouse, steer, dash, drop gifts on chimneys, charge Star Burst.
- **Meta:** coins from each run buy permanent upgrades.
