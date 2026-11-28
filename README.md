<p align="center">
  <img src="docs/screenshots/banner.png" alt="Kingdom Defenders: Rise of the Empire" width="100%">
</p>

<p align="center">
  <b>An original fantasy tower defense game that runs in any modern browser.</b><br>
  Build and upgrade towers, cast spells and hold the road against goblins, trolls, wyverns, demons and an Ancient Dragon.
</p>

<p align="center">
  <img alt="Phaser 3" src="https://img.shields.io/badge/Phaser-3.90-8b5cf6">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-8-646cff">
  <img alt="Tests" src="https://img.shields.io/badge/tests-51%20passing-2ea44f">
  <img alt="No asset files" src="https://img.shields.io/badge/assets-100%25%20procedural-f59e0b">
</p>

<!-- After deploying, replace the URL below and remove these comment markers to show a Play button:
<p align="center"><a href="https://your-project.vercel.app"><b>▶ Play it in your browser</b></a></p>
-->

---

## Gameplay

<p align="center">
  <img src="docs/screenshots/gameplay.gif" alt="Gameplay: towers firing at a wave on Frozen Mountains" width="800">
</p>

<p align="center">
  <img src="docs/screenshots/battle.jpg" alt="Mid-game battle against the Lich King on Volcanic Lands" width="100%">
  <br><sub>Volcanic Lands, wave 12: the Lich King leads a skeleton horde past a full defensive line.</sub>
</p>

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/menu.jpg" alt="Main menu"><br><sub><b>Main menu.</b> Campaign, Endless, Challenges, Achievements, Settings.</sub></td>
    <td width="50%"><img src="docs/screenshots/level-select.jpg" alt="Campaign map"><br><sub><b>Campaign map.</b> Each map unlocks after the one before it is won, with up to 3 stars per map.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/tower-panel.jpg" alt="Tower upgrade panel"><br><sub><b>Tower panel.</b> Shows the stats you'd get before you pay for an upgrade, plus targeting and selling.</sub></td>
    <td width="50%"><img src="docs/screenshots/boss-dragon.jpg" alt="Ancient Dragon boss fight"><br><sub><b>Final boss.</b> The Ancient Dragon breathes fire on towers and enrages at half health.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/victory.jpg" alt="Victory screen"><br><sub><b>Victory.</b> Stars, XP, level-ups and achievements.</sub></td>
    <td width="50%"><img src="docs/screenshots/mobile.jpg" alt="Running on a phone in landscape"><br><sub><b>On a phone.</b> Touch controls, and the game scales to any screen.</sub></td>
  </tr>
</table>

## Five maps

<p align="center">
  <img src="docs/screenshots/maps.png" alt="The five campaign maps" width="100%">
</p>

Each map has its own look, road layout, castle position and 20 waves, with a boss halfway through and a bigger one at the end. Flying Wyverns take their own air route, so you need towers that can hit air.

## Features

### 8 towers, each with 3 upgrades

| Tower | Cost | Role | Final upgrade |
|---|---:|---|---|
| 🏹 Archer | 70 | Fast single-target, hits air | **Piercing Arrows**: pierce 2 extra enemies, ignore half of armor |
| 💣 Cannon | 110 | Area damage, ground only | **Cluster Bomb**: shells split into 3 bomblets |
| 🔮 Mage | 120 | Magic damage that cuts through armor, hits air | **Chain Spell**: bolts leap to 2 more enemies |
| ❄️ Frost | 90 | Slows, hits air | **Frozen Explosion**: area shatter, chance to freeze solid |
| 🧪 Poison | 100 | Damage over time, great vs high HP | **Plague**: poison spreads when enemies die |
| ⚡ Lightning | 150 | Chains between groups, hits air | **Thunderstorm**: chance to stun every enemy struck |
| 🎯 Sniper | 140 | Huge range, heavy single hits | **Headshot**: triple-damage crits, executes weak enemies |
| 🔥 Fire | 120 | Burning area, ground only | **Dragonfire**: searing 32/s burn |

You can set each tower's target priority to **First, Last, Strongest, Weakest or Closest**. Selling refunds 70%.

### Enemies and bosses
Goblin Scout · Skeleton · Orc Warrior · Wolf Rider · Armored Knight · Dark Mage (heals allies) · Troll (regenerates) · Flying Wyvern · Demon (resists everything)
**Bosses:** Troll Warlord (stomps stun towers) · Lich King (raises skeletons) · Ancient Dragon (fire breath, enrages)

### Spells
**Q** Meteor Strike · **W** Healing Spell · **E** Freeze Spell · **R** Reinforcements. Each costs gold and has a cooldown.

### Modes and progression
- **Campaign:** 5 maps from Beginner to Expert, with 1–3 stars each.
- **Endless:** waves keep getting harder, with a best-wave record for each map.
- **Challenges:** 5 rule sets, such as limited gold, a single life, Marksmen Only or no selling.
- **Progression:** XP and player levels, 12 achievements, and **Kingdom Upgrades** bought with stars (starting gold, castle lives, cheaper towers, faster cooldowns).
- **Auto-save:** progress is saved in the browser. Saves are versioned and recover from corrupted data.

### Built without any asset files
All the artwork (towers, enemies, terrain, castles, effects) is drawn in code when the game loads, and all music and sound effects are generated live with the Web Audio API. That means there are no image or sound files to download or license.

## Controls

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Build a tower | Tap a tower in the shop, then a green spot | `1`–`8` |
| Upgrade / sell / change target | Tap a tower | `U` / `S` / `T` |
| Cast a spell | Tap a spell (then the road, for Meteor and Reinforcements) | `Q` `W` `E` `R` |
| Start the next wave early (bonus gold) | Wave button at the top | `N` |
| Game speed 1× / 2× / 3× | Speed button | `F` |
| Pause | Pause button | `Space` / `P` |
| Cancel building / spell | Right-click | `Esc` |
| Build the same tower again | — | `Shift` + click |

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/Jeromesam10/Kingdom-Defenders-Game.git
cd Kingdom-Defenders-Game
npm install
npm run dev          # open http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the 51 unit tests (Vitest) |
| `npm run build:single` | Build the whole game as one HTML file in `dist-single/` |
| `npm run test:e2e` | Browser play-tests with Playwright (dev server must be running) |
| `npm run balance` | A bot plays all 5 maps headlessly and reports the results |

## Deploy

The repo is ready to deploy as it is:

- **Vercel:** import the repo at vercel.com and click **Deploy**. `vercel.json` already sets the build.
- **Netlify:** import the repo. `netlify.toml` already sets `npm run build` → `dist`.
- **itch.io:** run `npm run build:single`, zip `dist-single/`, and upload it as an HTML game.

## Project structure

```
src/
  core/          game rules with no Phaser dependency (unit-tested)
    data/        towers, enemies, maps, waves, spells, achievements, challenges
    GameSession.ts   the match: placement, waves, combat, economy, win/lose
    save.ts      versioned save/load with corruption recovery
  scenes/        Phaser scenes: Boot, Menu, LevelSelect, Game, Pause/Result/Settings overlays
  render/        procedural textures, map renderer, sprites/views, particle effects
  ui/            HUD, buttons and panels, menu backdrop
  audio/         Web Audio sound effects and music
tests/           Vitest unit tests + balance simulator
e2e/             Playwright browser tests + screenshot capture
docs/screenshots/  images used in this README
```

Phaser only draws the game and passes input to `src/core`, which runs all the rules. That's why the gameplay can be tested in milliseconds without opening a browser.

## Tech stack

**Phaser 3** (WebGL/Canvas) · **TypeScript** · **Vite** · **Web Audio API** · **Vitest** · **Playwright**

Works in current Chrome, Edge, Firefox and Safari (15+), on desktop and mobile.

---

<p align="center">Made by <a href="https://github.com/Jeromesam10">Jerome Sam J S</a></p>
