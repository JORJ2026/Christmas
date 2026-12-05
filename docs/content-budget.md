# Content budget

These are **design estimates** of first-clear playtime, computed from level counts and target minutes per level in each game's definition (`levelMinutes`). A unit test (`tests/games.test.ts`) fails if any game drops below 45 minutes. They have **not** been measured with human playtesters; real times will vary with skill, retries and shop grinding.

| Game | Campaign content | Est. minutes | Bonus |
|---|---|---|---|
| Snowman Smash | 10 arenas, 3 boss duels, 12 snowball types, 4 upgrade lines | ~48 | none |
| Frosty Forge | 8 districts x 3 commissions (finale has 4 plus the parade), 63 accessories | ~58 | daily weather changes snow |
| North Pole Express | 6 worlds x 8 levels (42 platforming levels, 6 bosses) | ~64 | none |
| Elf Defense | 5 maps x 6 waves (30 waves), 8 towers with 2 upgrade branches each, hero with 3 abilities | ~48 | Endless Blizzard mode |
| Midnight Sleigh | 4 runs x 4 regions (about 12.5 min each), 16 perks | ~50 | meta shop between runs |

## How the estimates are built
- **Smash:** 3.2 min base per arena, plus extra for later arenas and bosses.
- **Forge:** each commission takes roughly 2 to 2.5 minutes (roll, stack, dress, judge).
- **Express:** levels are procedural, 140 to 210 tiles long (about 1 min each at par), bosses about 2 min.
- **Defense:** each wave is about 90 seconds (spawn time plus road travel time plus a build break).
- **Sleigh:** each region is a 155 second timeline plus a boss fight, with perk choices between regions.
