# Design

Stepdex follows Soft Dex (the `soft-dex-style` skill). This file holds only what is its own.

- **App icon**: the Vs. Seeker, the item that finds trainers by walking, on the graphite circle.
- **Tabs**: Home (Vs. Seeker), Map (Town Map), Battles (Macho Brace), Boxes (Poké Ball), Pokédex (Scanner). Settings
  (Storage Key) opens from Home.
- **Boxes** are the one screen that looks like the games: 6×5 on Emerald's own wallpapers. Tap opens,
  hold and drag moves, holding at a side turns to the next box. The rest stays in the calm shell.
- **Map**: the city's real streets, quiet and in the theme's colours (`mapStyle.ts`), full screen. The
  game goes over them and under the street names: a dark veil on what is left to explore, a light
  green tint on what is done, a thick line between zones, and each zone's name with its percentage. A
  button shows the terrains instead, and then the legend names every colour. Your hexagon is outlined
  in the primary colour, the chosen one in red. Gyms and landmarks are round portraits, with a green
  ring when there is nothing left to do there; from far away they are only dots.
- **Way finder**: one arrow, the metres left, and where you are. The arrow turns with the map, so it
  points at the place on screen; following the user turns the map the way the phone faces.
- **Boxes with equal ones**: the number on a dark chip, bottom right; with one there is none. The partner's mark is
  top left, so both fit. Tapping asks which, telling them apart by level, nature, ability and health.
- **Bag** (Soot Sack): its own screen, from the first card of Home that is always there. By pocket, as in the games.
- **What can be done here** (an item, a Pokémon Centre, a shop) shows on Home and in the map's panel only while the
  user is on that hexagon. An item is a Poké Ball until it is picked up.
- **Battle**: the games' layout, foe above seen from the front and yours below from behind, in the calm
  shell. One thing is told at a time, a tap goes on; each attack says its type, points and effect on that foe. With "reduce motion" nothing shakes.
- **Shiny**: always the word as well as the colours.
- **Not met yet**: the shape only, in `textFaint`, and "???" for a name. Seen but not caught: dimmed.
- **New species**: a filled chip in the list, the only one of its kind there.
- **Evolution** is the user's decision, so it is a button and never happens alone.
- **Widgets**: the 2×2 is only the partner, as large as it fits, and today's steps. The 4×2, which
  can be made wider, adds level and EXP bar. Both use the app's palette. "System" follows the
  phone's night mode; a chosen palette does not change.
- **Notification icon**: a ball in two halves, one colour.
