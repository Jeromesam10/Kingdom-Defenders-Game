# Kingdom Defenders: Rise of the Empire

An original fantasy tower defense game built with **Phaser 3 + TypeScript + Vite**. All art is drawn procedurally at runtime, and all music and sound effects are synthesized with the Web Audio API, so there are no external asset files.

## Quick start

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build at http://localhost:4173
npm test           # 51 Vitest unit tests
npm run build:single   # one self-contained HTML file in dist-single/ (easy to share)
```

Browser tests (needs Playwright + Chrome, with the dev server running):

```bash
npm run test:e2e   # smoke (real mouse/keyboard UI), full campaign flow, boss showcase
npm run balance    # headless bot plays all 5 campaign maps
```

## What's in the game

| Area | Content |
|---|---|
| Towers (8) | Archer, Cannon, Mage, Frost, Poison, Lightning, Sniper, Fire. Each has a base level plus 3 upgrades, with named specials (e.g. Piercing Arrows, Cluster Bomb, Chain Spell, Frozen Explosion). Sell refunds 70%. |
| Targeting | First, Last, Strongest, Weakest, Closest (press T or use the tower panel). Ground/air rules are respected. |
| Enemies (9 + 3 bosses) | Goblin Scout, Skeleton, Orc Warrior, Wolf Rider, Armored Knight, Dark Mage (heals allies), Troll (regenerates), Flying Wyvern (own air route), Demon (dual resist). Bosses: Troll Warlord (stuns towers), Lich King (raises skeletons), Ancient Dragon (fire breath, enrages). |
| Maps (5) | Green Valley, Dark Forest, Frozen Mountains, Volcanic Lands, Dragon Kingdom. Each is unlocked by completing the one before it. 20 waves each, with a mid-boss and a final boss. |
| Abilities (4) | Meteor Strike (Q), Healing Spell (W), Freeze Spell (E), Reinforcements (R). Each has a gold cost and a cooldown. |
| Modes | Campaign, Endless (scaling waves, high scores), Challenges (5 rule sets: limited gold or towers, 1 life, no selling). |
| Progression | XP and player levels, 1–3 stars per map, 12 achievements, and star-funded Kingdom Upgrades (starting gold, lives, discounts, cooldowns). |
| Save | Saves automatically to localStorage. The save format is versioned and migrates older versions, recovers from corrupted data (keeping a backup), works when storage is unavailable, and has a reset option with confirmation. |
| Input | Mouse, touch and keyboard. The game scales to any screen size while keeping its 1280×720 internal coordinates. |

### Keyboard shortcuts
`1–8` build tower · `Q W E R` spells · `U` upgrade · `S` sell · `T` target priority · `F` speed (1×/2×/3×) · `N` next wave (early-call gold bonus) · `Space`/`P` pause · `Esc` cancel/pause · `Shift+click` build again

## Project layout

```
src/
  core/        pure, engine-independent game logic (fully unit-tested)
    data/      towers, enemies, maps, waves, abilities, achievements, challenges
    GameSession.ts  the match simulation (placement, waves, combat, economy, win/lose)
    save.ts    versioned save/load with corruption handling
  scenes/      Phaser scenes: Boot, Menu, LevelSelect, Game, overlays (pause/victory/defeat/settings…)
  render/      procedural textures, map renderer, views, particle effects
  ui/          HUD, buttons/panels, menu backdrop
  audio/       Web Audio synthesized SFX + music
tests/         Vitest unit tests + balance simulator
e2e/           Playwright browser play-tests
```

The simulation in `src/core` has no Phaser dependency. Phaser only renders it and forwards input to it, which is why the game rules can be tested quickly in Node.

## Deploy

- **Netlify:** connect the repo; `netlify.toml` already sets `npm run build` → `dist`.
- **Vercel:** import the repo; `vercel.json` sets the Vite framework and `dist` output.
- **Anywhere else:** upload `dist/` to any static host, or share the single file `dist-single/index.html`.

Requires a modern browser with WebGL or Canvas (Chrome, Edge, Firefox, Safari 15+).

## Balance notes

The headless bot (no spells, capped at 18 towers) wins maps 1–4. With 24 towers it also wins Dragon Kingdom with 3 lives left, so the final map is meant to be tight.
