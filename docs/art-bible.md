# Frostbound art bible

One shared look across all five games, drawn entirely in code (Canvas 2D). No external assets.

## Palette
| Role | Hex | Use |
|---|---|---|
| Night | `#0b1430` | Sky tops, HUD panels |
| Deep / Mid | `#14234d` / `#22397a` | Sky bottoms, buttons |
| Snow | `#f4f9ff` | Snowmen, ground caps |
| Ice | `#a8d8ff` | Rim light, secondary UI text |
| Aurora teal | `#3be3c5` | "Friendly" (player, good state) |
| Candy red | `#e5384f` | "Hostile" (enemies, danger) |
| Gold | `#ffd36b` | Rewards, highlights, stars |

Colorblind mode swaps teal/red for blue `#56b4e9` and orange `#e69f00`. Hostile things are also marked by shape (diamond markers, angry faces) and friendly things by rings, so meaning never relies on color alone.

## Shapes and light
- Chunky, readable silhouettes. Snowmen are three radial-gradient spheres with a cool shadow and a pale rim light.
- Soft vignette, drifting snow, aurora ribbons in skies.
- Every action has feedback: particles, sound, screen shake (disabled by reduced motion).

## Typography
System UI sans-serif, bold for headings, 14 to 22 px for UI text, outlined text for in-world labels.

## Audio
Procedural WebAudio: soft sine pad, triangle bass, bell melody from a seeded motif, sleigh-bell shaker, and layers that fade in with intensity. Each game has its own scale and tempo.

## Accessibility
Remappable keys, volume sliders, reduced motion, colorblind palette, no flashing faster than 3 Hz, touch controls and gamepad support.
