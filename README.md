# Starfall Odyssey

[![Bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/safwanyaagob200-wq/starfall-odyssey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/safwanyaagob200-wq/starfall-odyssey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**Explore · Discover · Conquer** — a 2D space exploration game, built for the
[make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Pilot the survey ship *Starfall* across a seeded star sector. Scan strange
worlds, land your rover on their surfaces, catalogue alien ruins, crystals and
lifeforms in your Captain's Log, dodge asteroid fields and radiation storms,
trade discoveries for fuel and upgrades at outposts — and find all
**7 Ancient Signals** hidden in the far systems before your fuel or hull runs out.

## Play

Serve `game/` with any static server and open `index.html` in a desktop browser:

```sh
node serve.ts   # then open http://localhost:8080
```

- **W / ↑** thrust · **A / D** or **← / →** turn · **S / ↓** brake
- **Mouse** — click a planet to scan it, click a system on the Galaxy Map to travel
- **E** — land / explore a scanned planet · **M** — Galaxy Map · **L** — Captain's Log
- **I** — Inventory · **U** — Upgrade Shop (at a station) · **Esc** — back / pause

## The game

- **A living sector**: 9 star systems, 30+ planets in 6 painted types —
  ringed gas giants, ice worlds, lava worlds, ocean worlds, deserts and
  crystal worlds — plus asteroid fields, radiation zones and fuel outposts,
  all generated from one fixed seed so every run explores the same galaxy.
- **Scan, land, discover**: scanning reveals a planet's type, resources and
  danger. Landing opens a surface scene where your rover collects crystals,
  gold, ice cores and fuel cells and uncovers artifacts, ruins and lifeforms.
- **Captain's Log**: every discovery is written down with its date, and the
  log tracks your progress toward the 7 Ancient Signals.
- **Missions & challenges**: find the signals, visit a gas giant, gather
  500 resources, discover 3 different worlds — each pays credits.
- **Upgrade shop**: stronger hull, bigger tanks, a longer-range scanner and
  ship stats (Speed, Shield, Cargo, Fuel Efficiency) bought with credits
  earned from discoveries.
- **Real stakes**: thrust burns fuel, asteroids and radiation chew your hull.
  Run dry or break apart far from help and the run ends.

## Screenshots

Deterministic scenes, rendered from the game itself at 1280×720
(`?shot=cover|map|surface|log`):

1. `1-cover.jpg` — flight past the ringed giant, HUD and Captain's Log
2. `2-map.jpg` — the Galaxy Map with system states and routes
3. `3-surface.jpg` — surface exploration mid-discovery
4. `4-log.jpg` — the Captain's Log, all 7 Ancient Signals found

## Structure

```
game/
  index.html        the page: canvas + UI shell
  style.css         neon-cyan / gold interface styling
  src/
    rng.js          seeded random numbers (mulberry32)
    world.js        sector generation: systems, planets, hazards, signals
    ship.js         ship state, flight physics, upgrades
    log.js          Captain's Log, missions, inventory
    render.js       canvas drawing: space, planets, ship, surface, map
    ui.js           HUD and panels (DOM): scan, shop, log, missions
    main.js         game loop, input, screens, screenshot scenes
main.ts             hands the game in: copies game/ + screenshots/, writes dossier.json
```

Vanilla canvas + DOM, no libraries, no network requests. Licensed MIT.

## V2 — the deep-sector rebuild

Rebuilt richer for the later rounds: **12 star systems and 45+ worlds in 8
painted types** (jungle and barren worlds join the original six), a
three-layer parallax starfield with nebulae, cached per-planet portraits
with atmosphere rims, rotating asteroid fields and blinking stations.
Depth grew too: a costed **upgrade shop** (engine, scanner, plating, hold,
shield), an **8-mission board** that pays out on completion, cargo you
gather, haul and sell, jump fuel that makes every route a decision — and
**random deep-space events**: solar storms to ride out, distress beacons
to answer, and derelicts to salvage.

## V3 — the board-cut redesign

Rebuilt around the captain's own design board, panel for panel: the
glossy title screen with its gold **ODYSSEY** wordmark, the spiral
**Galaxy Map** with state rings and a location pin, icon stat bars
(heart / shield / battery) and a circular radar on the flight deck, the
**Scan Results** panel with its glowing planet portrait, an **Inventory**
grid with item details, the **Captain's Log**, **Missions** with gold
medallions, the segmented-bar **Upgrade Your Ship** screen, the three
**Challenges** cards, a **Leaderboard** of rival captains that ranks you
by discoveries, and the three-star **Discovery Complete!** victory
screen. Same proven loop underneath — 12 systems, 46 worlds in 8 painted
types, 7 Ancient Signals — wearing the board's navy, cyan and gold.

## V4 — the painted-art edition

The board's look, painted for real this time: V4 embeds original painted
artwork as game assets — a glossy key-art **title screen**, a spiral
**galaxy** behind the map, a top-down painted **ship sprite**, and nine
painted **planet portraits** (gas giant, ice, lava, ocean, desert,
crystal, jungle, barren, and the rare gilded ring world) that appear
everywhere a world does: in flight, on the Galaxy Map, in Scan Results,
in the Captain's Log and hanging in the sky of its own surface. The loop
deepened again: an **Aegis shield** that drinks hits and recharges in
calm sky, **46 worlds across 12 systems**, costed jumps, a five-track
upgrade shop, 7 missions, 3 challenges, a rival-captain leaderboard —
and the same 7 Ancient Signals waiting in the far dark.
