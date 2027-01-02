# Design

Stepdex follows Soft Dex (the `soft-dex-style` skill). This file holds only what is its own.

- **App icon**: the Vs. Seeker, the item that finds trainers by walking, on the graphite circle.
- **Tabs**: Home (Vs. Seeker), Map (Town Map), Battles (Macho Brace), Boxes (Poké Ball), Pokédex (Scanner). Settings
  (Storage Key) opens from Home.
- **Emerald's pieces, in the app's shell**: boxes, a Pokémon, its attacks, the bag, the shop and battles use the game's
  drawings (`components/emerald`): small Pokémon, the hand, type and state labels, health bars and boxes, Poké Balls,
  bags and battlefields. A drawing keeps its own colours and font (`theme/emerald.ts`). Everything around it, like
  backgrounds, cards, buttons and letters, is the theme's.
- **Boxes**: 6×5 small Pokémon on Emerald's wallpapers, and above them a card with the one under the hand. The first tap
  points, the second opens, hold and drag moves, holding at a side turns to the next box. A star marks a shiny,
  because the small ones have no colours of their own.
- **A Pokémon**: three parts, as in the game's summary: info, data and attacks. Tapping two attacks swaps them.
- **Trainer card**: the first thing in Home. The user's character and the partner stand side by side on grass, and under them the
  user's level and the partner's. Both stand on the same ground, each on its shadow. Touching either opens it.
- **Secret base**: the room is Emerald's drawing, whole. A decoration is placed by touching the room and then confirming; its
  frame is in the primary colour where it fits and in the danger one where it does not. Everything in it is also in a list, for who cannot touch that finely.
- **Battles move** as in the game: trainers slide in and out, Pokémon come out of their ball, go for the other or throw
  something at it, shake with each blow, and drop when they faint; health goes down little by little. With "remove animations" on, nothing moves.
- **The app's own drawings** (`scripts/lib/drawings.mjs`): the tower (pale stone, teal roofs, a golden star), the clinic (white walls,
  green gable, a heart), one small piece for each type of attack, and the shadows. They are made for this app and come from no game.
- **Nothing looks blurred**: a drawing's file is always larger than what it takes on screen (`build-sprites.mjs`), and on the map people
  and Pokémon have dots of about the same size.
- **You**: any of Emerald's 93 trainers, in six groups, chosen at the start, in Home and in Settings. The one chosen walks on the map with the partner
  behind, throws the first Poké Ball in a battle, and decides the shape of the bag.
- **Map**: the city's real streets, quiet and in the theme's colours (`mapStyle.ts`), full screen. The
  game goes over them and under the street names: a dark veil on what is left to explore, a light
  green tint on what is done, a thick line between zones, and each zone's name with its percentage. A
  button shows the terrains instead, and then the legend names every colour. Your hexagon is outlined
  in the primary colour, the chosen one in red. Leaders, the trainers who wait for a battle,
  legendaries and items stand on their hexagon at every zoom, smaller from far away, on its shadow, which is green when there
  is nothing left to do there. The partner goes a step behind the user, looks where they go and hops along. Tapping a trainer's hexagon offers the battle.
- **Way finder**: one arrow, the metres left, and where you are. The arrow turns with the map, so it
  points at the place on screen; following the user turns the map the way the phone faces.
- **Boxes with equal ones**: the number on a dark chip, bottom right; with one there is none. The partner's mark is
  top left, so both fit. Tapping asks which, telling them apart by level, nature, ability and health.
- **Bag** (Soot Sack): its own screen, from the first card of Home that is always there. One pocket at a time, as in the games, and the drawing opens by that pocket.
- **What can be done here** (an item, a Pokémon Centre, a shop) shows on Home and in the map's panel only while the
  user is on that hexagon. An item is a Poké Ball until it is picked up.
- **Battle**: the games' layout, foe above seen from the front and yours below from behind, on the
  field of the terrain. The text is joined to the field: yours are drawn down to the waist, and its edge is where they end. The rival shows first, then each Pokémon; fight, bag, Pokémon or run, and the attacks after Fight. One thing is told at a time, a tap goes on; each attack says its type, points and effect on that foe. With "reduce motion" nothing shakes.
- **Shiny**: always the word as well as the colours.
- **Not met yet**: the shape only, in `textFaint`, and "???" for a name. Seen but not caught: dimmed.
- **New species**: a filled chip in the list, the only one of its kind there.
- **Evolution** is the user's decision, so it is a button and never happens alone.
- **Widgets**: the 2×2 is only the partner, as large as it fits, and today's steps. The 4×2, which
  can be made wider, adds level and EXP bar. Both use the app's palette. "System" follows the
  phone's night mode; a chosen palette does not change.
- **Notification icon**: a ball in two halves, one colour.
