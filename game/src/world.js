// world.js — builds the Verge: 12 star systems, 45+ painted worlds, their
// surface sites, stations and asteroid fields, all from one fixed seed.

import { makeRng, SYSTEM_NAMES, PLANET_PREFIX, PLANET_SUFFIX } from './rng.js';

export const WORLD_W = 4400;
export const WORLD_H = 3200;
export const SURF_W = 2500;
export const SURF_H = 1600;
export const SECTOR_SEED = 20261204;

export const GOODS = {
  icecrystal: { icon: '💠', name: 'Ice Crystals', value: 14, blurb: 'Cold-fused lattice, prized by drive engineers.' },
  rarem: { icon: '🔮', name: 'Rare Mineral', value: 26, blurb: 'Valuable resource for advanced upgrades.' },
  energy: { icon: '🔋', name: 'Energy Core', value: 34, blurb: 'Still humming with ancient charge.' },
  lavagem: { icon: '🔥', name: 'Lava Gems', value: 22, blurb: 'Born in magma, cut by pressure.' },
  watercrystal: { icon: '💧', name: 'Water Crystals', value: 12, blurb: 'Pure water locked in crystal form.' },
  goldore: { icon: '🪙', name: 'Gold Ore', value: 18, blurb: 'Heavy, bright, and always in demand.' },
  starshard: { icon: '💎', name: 'Starshard Crystal', value: 30, blurb: 'It refracts light that is not there.' },
  xenobloom: { icon: '🌿', name: 'Xenobloom Sample', value: 20, blurb: 'Alive, curious, and faintly glowing.' },
  scrap: { icon: '⚙️', name: 'Salvaged Scrap', value: 9, blurb: 'Someone else’s loss, your spare parts.' },
  coresample: { icon: '🪨', name: 'Core Sample', value: 8, blurb: 'A billion years in a stone tube.' },
};

export const TYPE_INFO = {
  gasgiant: { label: 'Gas Giant', pool: ['energy', 'goldore'], danger: 1 },
  ice: { label: 'Frozen', pool: ['icecrystal', 'energy'], danger: 1 },
  lava: { label: 'Volcanic', pool: ['lavagem', 'energy'], danger: 3 },
  ocean: { label: 'Oceanic', pool: ['watercrystal', 'xenobloom'], danger: 0 },
  desert: { label: 'Arid', pool: ['goldore', 'coresample'], danger: 1 },
  crystal: { label: 'Crystalline', pool: ['starshard', 'rarem'], danger: 2 },
  jungle: { label: 'Verdant', pool: ['xenobloom', 'rarem'], danger: 2 },
  barren: { label: 'Barren', pool: ['coresample', 'scrap'], danger: 0 },
  goldring: { label: 'Gilded Ring World', pool: ['goldore', 'starshard', 'rarem'], danger: 2 },
};

const TYPE_KEYS = Object.keys(TYPE_INFO);

// Map layout: hand-placed fractions so routes read like a spiral arm.
const MAP_SPOTS = [
  [0.16, 0.52], [0.30, 0.30], [0.33, 0.72], [0.45, 0.46], [0.52, 0.16],
  [0.56, 0.78], [0.65, 0.34], [0.72, 0.60], [0.80, 0.20], [0.84, 0.82],
  [0.90, 0.48], [0.50, 0.60],
];

function planetName(rng, used) {
  for (let tries = 0; tries < 40; tries++) {
    const n = rng.pick(PLANET_PREFIX) + ' ' + rng.pick(PLANET_SUFFIX);
    if (!used.has(n)) { used.add(n); return n; }
  }
  return 'World ' + rng.int(100, 999);
}

function makeSites(rng, planet) {
  const info = TYPE_INFO[planet.type];
  const sites = [];
  const count = rng.int(3, 5);
  for (let i = 0; i < count; i++) {
    const kind = rng.pick(['crystals', 'ruins', 'samples', 'wreck', 'crystals', 'samples']);
    sites.push({
      id: planet.id + '-s' + i,
      kind,
      x: rng.range(180, SURF_W - 180),
      y: rng.range(180, SURF_H - 180),
      good: rng.pick(info.pool),
      amount: rng.int(1, 3),
      found: false,
    });
  }
  if (planet.hasSignal) {
    sites.push({
      id: planet.id + '-sig', kind: 'signal',
      x: rng.range(400, SURF_W - 400), y: rng.range(300, SURF_H - 300),
      good: null, amount: 0, found: false,
    });
  }
  return sites;
}

function makePlanet(rng, usedNames, sysId, idx, forcedType) {
  const type = forcedType || rng.pick(TYPE_KEYS.filter((t) => t !== 'goldring'));
  const info = TYPE_INFO[type];
  const big = type === 'gasgiant' || type === 'goldring';
  const planet = {
    id: sysId + 'p' + idx,
    name: planetName(rng, usedNames),
    type,
    label: info.label,
    x: 0, y: 0, // placed by the system builder
    radius: big ? rng.range(120, 165) : rng.range(58, 105),
    danger: info.danger,
    scanned: false,
    explored: false,
    hasSignal: false,
    sites: [],
  };
  planet.sites = makeSites(rng, planet);
  return planet;
}

export function buildSector() {
  const rng = makeRng(SECTOR_SEED);
  const usedNames = new Set();
  const systems = [];

  for (let s = 0; s < 12; s++) {
    const tier = s === 0 ? 1 : s < 5 ? 1 : s < 9 ? 2 : 3;
    const sys = {
      id: 'sys' + s,
      name: SYSTEM_NAMES[s],
      mx: MAP_SPOTS[s][0], my: MAP_SPOTS[s][1],
      tier,
      danger: tier === 3 ? rng.int(2, 3) : tier === 2 ? rng.int(1, 2) : rng.int(0, 1),
      starColor: rng.pick(['#ffd98a', '#9fd0ff', '#ffb35c', '#e8f4ff', '#ffc9a3']),
      hasStation: s === 0 || s === 3 || s === 5 || s === 7 || s === 10,
      station: null,
      planets: [],
      fields: [],
      visited: s === 0,
    };
    const nPlanets = s === 0 ? 3 : rng.int(3, 5);
    for (let p = 0; p < nPlanets; p++) {
      let forced = null;
      if (s === 0 && p === 0) forced = 'gasgiant';
      if (s === 0 && p === 1) forced = 'ice';
      if (s === 0 && p === 2) forced = 'ocean';
      if (s === 9 && p === 0) forced = 'goldring';
      const planet = makePlanet(rng, usedNames, sys.id, p, forced);
      // Ring the planets through the system's flight space, clear of each other.
      const ang = (p / nPlanets) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const dist = rng.range(620, 1500);
      planet.x = WORLD_W / 2 + Math.cos(ang) * dist;
      planet.y = WORLD_H / 2 + Math.sin(ang) * dist * 0.78;
      sys.planets.push(planet);
    }
    if (sys.hasStation) {
      sys.station = {
        name: sys.name + ' Station',
        x: WORLD_W / 2 + rng.range(-500, 500),
        y: WORLD_H / 2 + rng.range(-420, 420),
      };
    }
    const nFields = rng.int(1, 3);
    for (let f = 0; f < nFields; f++) {
      const cx = rng.range(500, WORLD_W - 500);
      const cy = rng.range(400, WORLD_H - 400);
      const rocks = [];
      const nRocks = rng.int(9, 15);
      for (let r = 0; r < nRocks; r++) {
        rocks.push({
          x: cx + rng.range(-260, 260), y: cy + rng.range(-200, 200),
          r: rng.range(14, 42), spin: rng.range(0, Math.PI * 2), drift: rng.range(2, 9),
        });
      }
      sys.fields.push({ x: cx, y: cy, rocks });
    }
    systems.push(sys);
  }

  // Scatter the 7 Ancient Signals: none at home, weighted to the far systems.
  const candidates = [];
  systems.forEach((sys, si) => {
    if (si === 0) return;
    sys.planets.forEach((pl) => candidates.push({ pl, weight: sys.tier * 10 + rng.int(0, 9) }));
  });
  candidates.sort((a, b) => b.weight - a.weight);
  const chosen = [];
  const usedSystems = new Set();
  for (const c of candidates) {
    if (chosen.length >= 7) break;
    const sysOf = systems.find((s) => s.planets.includes(c.pl));
    if (usedSystems.has(sysOf.id) && chosen.length < 5) continue;
    usedSystems.add(sysOf.id);
    chosen.push(c.pl);
  }
  for (const pl of chosen) {
    pl.hasSignal = true;
    pl.sites = makeSites(rng, pl);
  }
  return systems;
}

export function systemDistance(a, b) {
  const dx = a.mx - b.mx, dy = a.my - b.my;
  return Math.sqrt(dx * dx + dy * dy);
}
