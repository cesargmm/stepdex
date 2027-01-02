# Stepdex

Walk your real city and Generation I–III Pokémon appear, depending on the zone you are in. A step
counter in the spirit of HeartGold and SoulSilver's Pokéwalker, for Android, with Nothing glyphs.

Sister app of TrainDex, Petal and Notedex: React Native (Expo), TypeScript, with the whole game on the
phone. The network is used to download a city from OpenStreetMap, once, and to draw its streets on the
map (OpenFreeMap, without a key or an account). Without a connection the game goes on and the map shows
only its hexagons, and the streets the phone has kept.

## Getting started

```bash
npm install
npm run sprites      # once per clone: downloads and builds the sprites
npm run icon         # once per clone: builds the app icon from them
npm run glyph-sdk    # once per clone: downloads Nothing's Glyph SDK
```

```bash
npm run typecheck
npm test
```

It needs Android 13 or later, which is what the Glyph SDK asks for. Expo Go cannot count steps in the background, so the app needs its APK:

```bash
npx eas-cli build -p android --profile preview
```

The first build creates the EAS project and the keystore. Keep both for ever, and never change the
package `com.stepdex.app`: the phone would lose the data.

## Roadmap

| Phase | What | State |
|---|---|---|
| 0 | Trial on the phone: steps, location, glyph with the screen off, vibration | done; battery still to measure |
| 1 | City, zones, starter, sprites of the three generations | written, waiting for the phone |
| 2 | Encounters, catches, levels, evolutions | written, waiting for the phone |
| 3 | Boxes and Pokédex | written, waiting for the phone |
| 4 | Map, stones, legendaries | written, waiting for the phone |
| 5 | Widgets 2×2 and 4×2, backup | written, waiting for the phone |
| 5b | Street map, way finder, battles, gyms, shiny Pokémon | written, waiting for the phone |
| 5c | Bag, shops, Pokémon Centres, attacks, abilities, items on the map, TrainDex | written, waiting for the phone |
| 6 | Glyph Matrix of Phone (3) and Phone (4a) Pro | needs one of those phones |
| 7 | Trainer level, secret bases, Battle Tower | written, waiting for the phone |

## Rules of the game

Agreed on 2026-12-24; encounters, legendaries and battles changed on 2026-12-25, and everything about
items, attacks and health on 2026-12-27.

- **City**: any in Spain, chosen at the start; more can be added, with one Pokédex for all. Outside
  them the partner earns EXP but nothing appears.
- **Zones**: neighbourhoods, plus the real terrain, which decides the types. Every city holds every
  species: without a river or the sea, Water types go to ponds, fountains or pools, else to parks.
- **Encounters**: every 100 steps in the city there is an 11.5 % chance of one: 11.5 in 10,000 steps
  on average, usually between 8 and 15. It comes from the zone where most of the steps since the last
  one were walked. Everything that appears is caught. A species the Pokédex no longer asks for comes
  less often.
- **Shiny Pokémon**: 1 in 512. 1 in 256 for a legendary, drawn again each time its
  battle starts.
- **Levels**: the partner earns 1 EXP per step, and each species grows on its own curve of the games, from
  600,000 to 1,640,000 EXP for level 100. Well-explored zones bring
  out rarer Pokémon and evolved forms.
- **Trainer level**: the user's own, from every step ever taken, in a city or not. It starts at 1 and has no end, and
  each ten levels cost more than the ten before: 10,000 steps a day give level 45 after three months, and
  12,000 give level 150 after two years.
- **Secret bases**: one from the start, another at trainer level 20 and another at 50, in any hexagon, by
  being there. Inside there is healing and a shop, as in a Pokémon Centre. Decorating works from
  anywhere, with Emerald's 120 decorations and up to 16 in each. Removing a base gives everything back.
- **Battle Tower**: one in each city, in the free hexagon nearest to its centre, better among shops or theatres. Rivals
  of the team's level, one after another, for points that buy decorations. Everyone goes in healed and comes out as it was,
  without bag, EXP or money. Every seventh rival is a strong one; streaks of 7, 21 and 49 give a trophy.
- **Evolution**: by level; trades and friendship, 20 levels after the previous stage; stones are
  found on the map or bought.
- **Starters**: one of the nine at the start; the other eight are very rare, in particular zones.
- **Legendaries**: at landmarks all over the city. Each wakes up when 100 % of its zone is explored,
  and is caught by beating it, at level 70. The battle can be restarted at any time, also after
  winning, until it comes out shiny. A hexagon nobody can walk on can be marked so, and stops counting:
  its gym or legendary moves to a random hexagon of the same zone, one not discovered yet if there is any.
- **Battles**: by turns, up to three against three, with the rules of Emerald: 354
  attacks with points, accuracy and priority, conditions, stat stages, weather, natures, abilities and
  held items. Health, points and conditions stay after it. Winning gives the whole team EXP, and money
  unless it was a legendary. Leaving halfway loses it.
- **Trainers**: up to five a day while walking in the city. Each zone has its levels, from 3–10 to
  55–65. They wait in Battles until they are beaten.
- **Health**: comes back with items, in the Pokémon Centre of each zone (once there), or walking: a
  tenth of it every 500 steps.
- **Attacks**: any that the species has learnt by its level can be put back at any time, for free.
  Machines teach others and are spent; hidden machines are not.
- **Money**: half a coin per step in any place, and from battles. The shop opens in commercial hexagons and Pokémon
  Centres, and sells more with each badge. All potions but the Max are there from the first day.
- **Items on the map**: every eight hours each zone hides one for every 6 hexagons, in new places. There is a bit
  of everything, rare candies too (about one in twenty-five). Nothing
  shows them: a notification says so on entering the hexagon, and they are picked up from there. What
  is not picked up is gone with the next eight hours. The stones the Pokédex still needs come more often.
- **TrainDex** gives EXP to the Pokémon chosen there, for the weight moved in each workout. It only reads the
  list and gives EXP: catching, items and evolutions are here.
- **Gyms**: eight in each city, with the leaders of one region drawn by lot (Kanto, Johto or Hoenn) and
  the last three of their real teams and one or two potions. To challenge one, walk to it first; then from anywhere, in any
  order.
- **Steps**: the phone's sensor, app closed or not. Those of today from before counting began or
  while it was paused come from Health Connect, and give only EXP: nobody knows where they were.
- **Boxes**: 20 of 30. Equal Pokémon (species and colours) share a place, with their number.
- **You**: any of Emerald's 93 trainers; the one chosen walks on the map and goes to the battles. Trainers who want to
  fight stand in the zone where they were met, always on the same hexagon until the battle.
- **Sprites**: Generation I, II or III mode; a species newer than the mode uses its own generation's.
- **Glyph**: for a species that is new to the Pokédex. It stays lit until the app is opened or the
  notification dismissed. Settings chooses which of the three zones.

The figures behind them are constants with a comment, next to the rule they belong to
(`src/domain/game`, `src/domain/city`, `src/domain/battle`, `WalkEngine.kt`).

## How a city is made

1. Nominatim finds the municipality and its limits; Overpass gives the map around its centre, up to
   11 km. Public servers are often full for a few seconds, so it keeps asking two of them, with
   longer and longer waits, for a few minutes.
2. `buildCity` paints that map on hexagons 260 m across, with ten kinds of terrain, and keeps the ones
   with a street or a path to walk on.
3. Zones are the official neighbourhoods where OpenStreetMap has their limits. Where it does not
   (Burgos), each cell joins the nearest named neighbourhood, and the old town, which is where the
   best-known sights are, is "Centro" if no name is near it. A town without names is split by compass.
4. `spreadSpecies` gives every species that starts a line a home on a terrain of its types: common
   ones in all zones, uncommon ones in a quarter of them, rare ones and starters in one.
5. The 21 legendaries spread over the city: the best-known place of each zone first, as far from one
   another as they fit. A zone without sights uses a park, or any corner of it.

6. The eight gyms go to the middle of zones far from one another.

The same city always comes out the same. When the way of making maps changes (`MAP_VERSION`), the Map tab
offers to update the ones already here; what was explored is kept.

## The step service

`modules/walk-tracker` (Kotlin) is a foreground service that keeps going with the app closed and
starts again with the phone or after an update. It resolves encounters by itself.

- **Steps** come from the phone's own counter in batches of up to 30 s, so the phone can sleep.
- **Location** is on only while steps arrive: each request lasts 3 minutes and expires by itself.
  Positions faster than a run, or vaguer than 100 m, are ignored.
- **The app tells it how the game stands** (`world.ts` → `World.kt`): the city, what can appear
  where, what the Pokédex asks for, the items that can be found, the partner, the words and the colours.
- **It hands back batches** of steps, cells, encounters and items. The app adds each one once, in a
  transaction, and confirms it; until then the service keeps it, so nothing is lost or repeated.
- **Trainers are only a number** (`seed`) until the app looks: `trainers.ts` makes the same rival from it
  every time.
- **Its notification** is one Android demands while steps are counted. It does not change nor come back
  once swiped away, and Settings opens the switch that removes it for good; the count goes on.
- **`PokemonProvider`** answers TrainDex and nobody else: the list of Pokémon, and EXP for one of them, kept in a file
  until the app adds it. Each workout counts once.
- **Kotlin never opens the app's SQLite.** Both sides are tested against the same files, in
  `modules/walk-tracker/contract`.
- **Measurements** (Settings → Battery measurement): steps, battery level and time with the location
  on. They never hold a position. "Battery used" is the whole phone's while the service ran off the
  charger, so compare it with an ordinary day.

## Architecture

```
src/
├── screens/       Onboarding, Home, Map, Battle, Boxes, Bag (and shop), Pokedex, Pokemon, Settings
├── navigation/    five tabs and a stack over them
├── domain/        pure rules: pokedex, game, city, battle, boxes, walkLog
├── data/          SQLite (Drizzle), migrations, repositories; a city's hexagons are read once and kept until one changes
├── services/      city download, walk (sync with the service), backup, sprites, sound
├── state/         settings and the level-up to show (zustand)
├── components/    Soft Dex kit
├── theme/  i18n/
modules/walk-tracker/   native service, glyph, widgets
scripts/                sprites, wallpapers, Pokédex, icon, glyph SDK
test/                   a small town for the tests
```

`npm test` covers the rules, the database against its migrations, backups, both languages, palettes
and that every screen draws. Only the screen on top reads again when something changes; the ones behind catch up on coming back (`useSeen.ts`). The step service has its own JUnit tests, which Gradle runs
(`:walk-tracker:testDebugUnitTest`).

`npm run pokedex` and `npm run battledex` rebuild `pokedex.json` and `battledex.json` (attacks, abilities, natures and stats)
from PokéAPI; both are in git, so there is no need to.

## Not in git

- **Sprites, box wallpapers, battlefields, interface, font and icons**: © Nintendo / Game Freak / The Pokémon Company, fetched for personal use. The tower, the clinic, the
  pieces of each attack and the shadows are this app's own, and are drawn by `scripts/lib/drawings.mjs`.
- **Glyph SDK**: © Nothing. Its licence allows non-commercial apps and forbids redistributing it.

`.easignore` does include them, because the build needs them.
