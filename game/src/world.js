// world.js — sector generation: 12 star systems, 45+ painted planets,
// stations, asteroid clusters and the 7 hidden Ancient Signals.
// Everything comes from one seed, so the galaxy is identical on every run.

import { Rng } from './rng.js';

export const SYSTEM_W = 4200;
export const SYSTEM_H = 3000;
export const SIGNALS_TOTAL = 7;

export const PLANET_TYPES = {
  ice: {
    name: 'Ice Planet', label: 'Frozen', danger: 0.25,
    colors: { hi: '#eaf7ff', mid: '#8fd0f5', lo: '#2c6fb4', glow: '#7fd4ff' },
    resources: [
      { name: 'Ice Crystals', icon: 'crystal', value: 18 },
      { name: 'Rare Minerals', icon: 'gem', value: 42 },
      { name: 'Energy Core', icon: 'core', value: 65 },
    ],
  },
  lava: {
    name: 'Volcanic World', label: 'Volcanic', danger: 0.8,
    colors: { hi: '#ffb37a', mid: '#e2542a', lo: '#571d10', glow: '#ff8a3c' },
    resources: [
      { name: 'Lava Gems', icon: 'gem', value: 48 },
      { name: 'Obsidian Shards', icon: 'shard', value: 22 },
      { name: 'Plasma Cells', icon: 'cell', value: 58 },
    ],
  },
  ocean: {
    name: 'Ocean World', label: 'Aquatic', danger: 0.2,
    colors: { hi: '#9fe8ff', mid: '#1e9be0', lo: '#0b3f7d', glow: '#4fc3ff' },
    resources: [
      { name: 'Water Crystals', icon: 'crystal', value: 20 },
      { name: 'Pearl Clusters', icon: 'pearl', value: 38 },
      { name: 'Bio Samples', icon: 'bio', value: 44 },
    ],
  },
  desert: {
    name: 'Desert Planet', label: 'Arid', danger: 0.45,
    colors: { hi: '#ffe9b0', mid: '#e0a83e', lo: '#8a5a1d', glow: '#ffcf6e' },
    resources: [
      { name: 'Gold Ore', icon: 'gold', value: 40 },
      { name: 'Sun Shards', icon: 'shard', value: 24 },
      { name: 'Ancient Coins', icon: 'coin', value: 52 },
    ],
  },
  gasgiant: {
    name: 'Gas Giant', label: 'Ringed Giant', danger: 0.55,
    colors: { hi: '#ffe3b3', mid: '#e8975a', lo: '#8a4b8f', glow: '#ffb37a' },
    resources: [
      { name: 'Helium Crystals', icon: 'crystal', value: 30 },
      { name: 'Storm Cells', icon: 'cell', value: 55 },
      { name: 'Ring Diamonds', icon: 'gem', value: 70 },
    ],
  },
  crystal: {
    name: 'Crystal World', label: 'Crystalline', danger: 0.6,
    colors: { hi: '#f3d9ff', mid: '#9a5ae0', lo: '#3c1d6e', glow: '#c99aff' },
    resources: [
      { name: 'Void Crystals', icon: 'crystal', value: 46 },
      { name: 'Rare Minerals', icon: 'gem', value: 42 },
      { name: 'Energy Core', icon: 'core', value: 65 },
    ],
  },
  jungle: {
    name: 'Jungle World', label: 'Verdant', danger: 0.5,
    colors: { hi: '#c8ffb0', mid: '#3fae4e', lo: '#14532a', glow: '#7fe07f' },
    resources: [
      { name: 'Bio Samples', icon: 'bio', value: 44 },
      { name: 'Glowfruit', icon: 'pearl', value: 26 },
      { name: 'Rare Minerals', icon: 'gem', value: 42 },
    ],
  },
  barren: {
    name: 'Barren Rock', label: 'Rocky', danger: 0.35,
    colors: { hi: '#d8cfc0', mid: '#8a7a68', lo: '#3d342a', glow: '#b8a888' },
    resources: [
      { name: 'Iron Ore', icon: 'gold', value: 16 },
      { name: 'Fuel Cells', icon: 'cell', value: 34 },
      { name: 'Salvage Parts', icon: 'shard', value: 28 },
    ],
  },
};

const SYSTEM_NAMES = [
  'Aurora Reach', 'Vesper Deep', 'Kite Verge', 'Solace Drift', 'Ember Hollow',
  'Threnody Expanse', 'Gilded Shoal', 'Umbral Crown', 'Zephyr Chain',
  'Obsidian Rim', 'Halcyon Waste', 'The Far Loom',
];
const TYPE_KEYS = Object.keys(PLANET_TYPES);
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

function makeSites(rng, planet) {
  const sites = [];
  const kinds = ['crystals', 'samples', 'ruins', 'wreck'];
  const count = rng.int(3, 4);
  const used = [];
  for (let i = 0; i < count; i++) {
    let t = 0.12 + (i / count) * 0.76 + rng.range(-0.04, 0.04);
    t = Math.max(0.06, Math.min(0.94, t));
    used.push(t);
    sites.push({
      kind: kinds[i % kinds.length],
      t,
      found: false,
      treasure: false,
      resource: planet.resources[i % planet.resources.length],
      amount: rng.int(2, 5),
    });
  }
  if (planet.hasSignal) {
    sites.push({ kind: 'signal', t: rng.range(0.3, 0.7), found: false, treasure: false, resource: null, amount: 0 });
  }
  // Three wrecks across the sector hide treasure for the Treasure Hunter challenge.
  return sites.sort((a, b) => a.t - b.t);
}

export function generateSector(seedText) {
  const rng = new Rng(seedText);
  const systems = [];
  let planetId = 0;

  for (let s = 0; s < 12; s++) {
    const tier = s < 4 ? 'near' : s < 8 ? 'mid' : 'far';
    // Spiral layout on the galaxy map (0..100 space).
    const ang = 0.6 + s * 0.62;
    const rad = 10 + s * 3.4;
    const mx = 50 + Math.cos(ang) * rad * 1.18;
    const my = 50 + Math.sin(ang) * rad * 0.82;

    const planetCount = rng.int(3, 5);
    const planets = [];
    for (let p = 0; p < planetCount; p++) {
      const typeKey = TYPE_KEYS[(s * 3 + p * 2 + rng.int(0, 2)) % TYPE_KEYS.length];
      let x = 0, y = 0, ok = false, tries = 0;
      while (!ok && tries++ < 40) {
        x = rng.range(320, SYSTEM_W - 320);
        y = rng.range(300, SYSTEM_H - 300);
        ok = planets.every((q) => Math.hypot(q.x - x, q.y - y) > 620);
      }
      const type = PLANET_TYPES[typeKey];
      const planet = {
        id: planetId++,
        systemId: s,
        name: `${SYSTEM_NAMES[s]} ${ROMAN[p]}`,
        type: typeKey,
        x, y,
        radius: typeKey === 'gasgiant' ? rng.range(105, 130) : rng.range(58, 88),
        resources: type.resources,
        danger: type.danger,
        scanned: false,
        landed: false,
        discovered: false,
        hasSignal: false,
        sites: [],
      };
      planets.push(planet);
    }

    const clusters = [];
    const clusterCount = rng.int(2, 4) + (tier === 'far' ? 1 : 0);
    for (let c = 0; c < clusterCount; c++) {
      const cx = rng.range(300, SYSTEM_W - 300);
      const cy = rng.range(300, SYSTEM_H - 300);
      const rocks = [];
      const rockCount = rng.int(6, 11);
      for (let r = 0; r < rockCount; r++) {
        rocks.push({
          x: cx + rng.range(-190, 190),
          y: cy + rng.range(-150, 150),
          r: rng.range(13, 34),
          rot: rng.range(0, Math.PI * 2),
          vr: rng.range(-0.25, 0.25),
          seed: rng.range(0, 100),
        });
      }
      clusters.push({ x: cx, y: cy, rocks, visited: false });
    }

    systems.push({
      id: s,
      name: SYSTEM_NAMES[s],
      mx, my, tier,
      station: s % 3 === 0,
      stationX: SYSTEM_W / 2, stationY: 420,
      planets,
      clusters,
      visited: false,
    });
  }

  // Hide the 7 Ancient Signals: one each in seven of the mid/far systems.
  const signalSystems = [4, 5, 6, 8, 9, 10, 11];
  for (const s of signalSystems) {
    const sys = systems[s];
    const planet = sys.planets[rng.int(0, sys.planets.length - 1)];
    planet.hasSignal = true;
  }
  for (const sys of systems) {
    for (const planet of sys.planets) planet.sites = makeSites(rng, planet);
  }
  // Mark three wreck sites as hidden treasures.
  const wrecks = [];
  for (const sys of systems) for (const p of sys.planets) for (const site of p.sites) if (site.kind === 'wreck') wrecks.push(site);
  const chosen = rng.shuffle(wrecks).slice(0, 3);
  for (const site of chosen) site.treasure = true;

  const totalPlanets = systems.reduce((n, s) => n + s.planets.length, 0);
  return { systems, totalPlanets };
}

// Travel lock rule: far systems stay Locked until enough signals are found.
export function systemState(sys, game) {
  if (sys.visited) return 'explored';
  if (sys.tier === 'far' && game.stats.signals < 3) return 'locked';
  if (sys.tier === 'mid' || sys.tier === 'far') return 'dangerous';
  return 'available';
}

export function jumpCost(from, to) {
  const d = Math.hypot(from.mx - to.mx, from.my - to.my);
  return Math.max(4, Math.round(d * 0.55));
}
