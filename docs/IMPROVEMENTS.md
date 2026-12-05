# Improvements pass (v1.1.0): 100 changes

Numbered for reference. Everything here is implemented and covered by typecheck, lint, unit tests and the scripted smoke test, but none of it has been playtested by a human.

## Hub, shell and engine (1 to 26)
1. M mutes all sound, with an on-screen indicator
2. F toggles fullscreen
3. F3 toggles an FPS and frame-time counter (also in Settings)
4. Hub shows total stars collected
5. "NEW" badge on games you haven't played
6. "Erase all progress" in Settings, with a two-click confirmation
7. Separate "Screen shake" toggle
8. Pause menu has "Restart level" (also R)
9. Pause screen shows level name and elapsed time
10. Pause screen shows game-specific lines (par time, perks) and key reminders
11. "New best stars!" notice on the result screen
12. Level-select hover tooltip with level name and best time
13. Lock icons on locked levels
14. Keyboard shortcuts: Enter/Space start, R retry, Enter/N next, Esc back, Enter continue
15. Typewriter text in story slides (click or Enter to finish a line)
16. Fade transitions between menu screens
17. Automatic drop to low quality if the frame rate stays under 38 fps
18. Audio suspends when the tab is hidden and resumes on return
19. Pointer cursor over buttons
20. Twinkling stars on the hub title
21. Best level times are saved per game
22. Toast notifications (mute, quality change, reset)
23. Error overlay if a scene keeps crashing (progress is safe)
24. Version number shown on the hub
25. Web app manifest (installable, fullscreen landscape)
26. Open Graph and theme-color tags, and the canvas is keyboard-focusable

## Snowman Smash (27 to 39)
27. Pulsing red vignette at low health
28. Heal one heart after each cleared wave
29. Heart pickups drop from defeated snowmen
30. "Perfect wave" coin bonus for taking no damage
31. Footprints in the snow
32. Popup with the ammo name when switching snowballs
33. Gentle aim assist toward enemies near your aim line
34. Snow piles respawn periodically
35. "Charged!" popup on a full-charge throw
36. Boss attack warning ring
37. Ammo name and cost in the HUD
38. Rising-pitch charge sound
39. Shimmering ice patches

## Frosty Forge (40 to 49)
40. Undo the last stacked ball (button or U)
41. Dashed ring showing the target ball size while rolling
42. "Surprise" button that randomly dresses the snowman
43. "Clear" button to remove all accessories
44. Client quote reacting to your score
45. Judge lists missing requirements and gives a tip
46. Snowman gently "breathes" in the dressing step
47. Hover label describing snow type under the cursor
48. "Perfect size!" popup when a ball is near the band center
49. Enter finishes the snowman

## North Pole Express (50 to 64)
50. Level progress bar
51. Fast-fall by holding Down in the air
52. Stomp combo with growing coin rewards
53. Confetti burst at the chimney goal
54. Pulsing glow on spike hazards
55. Large foreground snowflakes with parallax
56. Brief respawn invulnerability (with flicker)
57. Par time and gift count on the pause screen
58. Red warning flash near bottomless pits
59. "Streak" bonus every 10 gifts
60. Squash-stretch on stomps
61. Slide dust particles
62. Screen shake and snow puff after long falls
63. Checkpoint counter
64. Best time shown in the HUD

## Elf Defense (65 to 80)
65. Per-tower targeting mode: first, last, strongest, closest
66. Next-wave preview of enemy types and counts
67. Hover an enemy to see its health and armor
68. Early-call bonus gold for starting a wave sooner
69. Animated direction arrows along the road
70. Glow ring when upgrading a tower
71. Range ring when hovering a placed tower
72. Wave spawn progress bar
73. Red screen-edge flash when gremlins leak
74. Hotkeys: U upgrades, X sells the selected tower
75. Hero damage grows with total kills
76. DPS shown in the tower panel
77. T toggles auto-start for waves
78. "Sold +N" popup
79. Translucent tower preview while placing
80. First-appearance notes for each new enemy type

## Midnight Sleigh (81 to 97)
81. Graze bonus: near misses charge Star Burst
82. Magnet range ring
83. Boss "WARNING" banner
84. Dash speed lines
85. Dash ring while invulnerable
86. Steam synergy notification (Frostbite + Cocoa Splash)
87. Sleigh bobbing animation
88. Heart drops when a boss falls
89. Chimney guide arrow with a "SPACE!" prompt
90. Kill streak counter with coin bonus
91. T toggles auto-fire (accessibility)
92. "Region cleared!" banner
93. Perk cards show colored tag chips
94. Pause screen lists your perks
95. Red flash when hit
96. Shield recharge ring
97. Cannon recoil on the sleigh

## Quality and tooling (98 to 100)
98. Four new unit tests (data integrity for towers, ammo, shop and boss levels), 28 tests total
99. Smoke test also boots the final level or boss of every game
100. This document, plus README and content-budget kept in sync
