// world.js — the star sector of Starfall Odyssey.
// Builds the whole galaxy from one fixed seed: nine star systems, their
// planets, hazards, outposts and the seven hidden Ancient Signals. Nothing
// here touches the DOM or the canvas; it only produces data that render.js
// draws and main.js plays with.

import { makeRng, pick, pickMany, randFloat, randInt } from './rng.js';

export const SECTOR_SEED = 1337;
export const SIGNAL_TOTAL = 7;

/** Paint data for each planet type: base colours, terrain, resources. */
export const PLANET_TYPES = {
  gas: {
    label: 'Gas Giant',
    colors: ['#e8a34c', '#c97b2e', '#f2c078', '#8a5a2b'],
    terrain: '#7a4a22',
    sky: '#2a1a3a',
    resources: ['Helium-3', 'Storm Crystals'],
    danger: 'Medium',
    blurb: 'A banded giant wrapped in storms. Rich gases, rough winds.',
  },
  ice: {
    label: 'Ice World',
    colors: ['#bfe8ff', '#7ec8f0', '#e8f6ff', '#5aa8d8'],
    terrain: '#cfe8f5',
    sky: '#1a2a4a',
    resources: ['Ice Cores', 'Rare Minerals'],
    danger: 'Low',
    blurb: 'A frozen planet with rare crystals under the ice.',
  },
  lava: {
    label: 'Volcanic World',
    colors: ['#ff5a2a', '#c22e0e', '#ffb347', '#5a1408'],
    terrain: '#3a1a12',
    sky: '#2a0a08',
    resources: ['Lava Gems', 'Obsidian'],
    danger: 'High',
    blurb: 'Active volcanoes detected. Molten rivers, priceless gems.',
  },
  ocean: {
    label: 'Ocean World',
    colors: ['#2a7fd8', '#1a5aa8', '#7ec8f0', '#123a5e'],
    terrain: '#1a4a6e',
    sky: '#0a2a4a',
    resources: ['Water Crystals', 'Kelp Pearls'],
    danger: 'Low',
    blurb: 'A beautiful planet with abundant water and quiet seas.',
  },
  desert: {
    label: 'Desert World',
    colors: ['#d8a05a', '#b87a3a', '#f0c078', '#8a5a28'],
    terrain: '#c89a5a',
    sky: '#3a2a4a',
    resources: ['Gold Ore', 'Ancient Relics'],
    danger: 'Medium',
    blurb: 'Endless dunes hide the bones of a vanished civilisation.',
  },
  crystal: {
    label: 'Crystal World',
    colors: ['#b48af0', '#7a4ad8', '#e0c8ff', '#4a2a8a'],
    terrain: '#8a6ab8',
    sky: '#1a0a3a',
    resources: ['Star Crystals', 'Energy Cores'],
    danger: 'Medium',
    blurb: 'A world grown from living crystal. It hums when you land.',
  },
};

const SYSTEM_NAMES = [
  'Aurora Gate', 'Orion Prime', 'Terra Nova', 'Nebula-7',
  'Volcanic Reach', 'Crystal Moon', 'Ice Haven', 'Ember Deep', 'The Far Signal',
];

const PLANET_NAMES = [
  'Terra Prime', 'Aqua World', 'Pyrrhos', 'Glaciem', 'Dune Arrakis', 'Quartz Reach',
  'Emberfall', 'Tidepool', 'Frostbite', 'Magma Prime', 'Sapphire Deep', 'Rustfall',
  'Halcyon', 'Stormwatch', 'Vesper', 'Kestrel', 'Aurora Minor', 'Cinder', 'Mistral',
  'Obsidian', 'Lumen', 'Thaw', 'Zephyr', 'Basalt', 'Nimbus', 'Solace', 'Riven',
  'Pale Blue', 'Horizon', 'Echo', 'Drift', 'Meridian',
];

/** Resource kinds the rover can haul, with their credit value each. */
export const RESOURCE_KINDS = {
  crystal: { label: 'Star Crystals', value: 25, color: '#b48af0', glyph: '◆' },
  gold: { label: 'Gold Ore', value: 20, color: '#f2c14e', glyph: '▲' },
  ice: { label: 'Ice Cores', value: 15, color: '#7ec8f0', glyph: '❄' },
  fuelcell: { label: 'Fuel Cells', value: 30, color: '#5aff8a', glyph: '▣' },
};

/**
 * Build the sector. Returns:
 *   { seed, systems: [...], signals: [planetIds...] }
 * A system: { id, name, mx, my, state, danger, starColor, planets, station,
 *   asteroids, radiation, explored }
 * A planet: { id, name, type, systemId, orbitR, orbitAngle, orbitSpeed, size,
 *   resources, danger, blurb, signal, scanned, discovered, surfaceSeed }
 */
export function buildSector(seed = SECTOR_SEED) {
  const rng = makeRng(seed);
  const names = pickMany(rng, PLANET_NAMES, 32);
  let nameIdx = 0;

  // Fixed map positions (fractions of the map), so the Galaxy Map always
  // reads the same way. States: home explored, near ones available, far
  // ones dangerous, the last one locked until 4 signals are found.
  const layout = [
    { mx: 0.16, my: 0.62, state: 'explored', danger: 'Safe' },
    { mx: 0.34, my: 0.34, state: 'available', danger: 'Safe' },
    { mx: 0.42, my: 0.72, state: 'available', danger: 'Safe' },
    { mx: 0.55, my: 0.22, state: 'available', danger: 'Mild' },
    { mx: 0.62, my: 0.58, state: 'dangerous', danger: 'High' },
    { mx: 0.72, my: 0.78, state: 'dangerous', danger: 'High' },
    { mx: 0.80, my: 0.34, state: 'available', danger: 'Mild' },
    { mx: 0.88, my: 0.62, state: 'dangerous', danger: 'Extreme' },
    { mx: 0.93, my: 0.16, state: 'locked', danger: 'Unknown' },
  ];
  const starColors = ['#ffd27a', '#ff9a5a', '#7ec8f0', '#b48af0', '#ff7a7a', '#ffe9a8', '#8affc8', '#ff8ad8', '#ffffff'];

  const systems = layout.map((spot, i) => {
    const planetCount = i === 0 ? 3 : randInt(rng, 3, 4);
    const planets = [];
    for (let p = 0; p < planetCount; p++) {
      const type = pick(rng, Object.keys(PLANET_TYPES));
      const kind = pick(rng, Object.keys(RESOURCE_KINDS));
      planets.push({
        id: `p${i}-${p}`,
        name: names[nameIdx++] || `World ${i}-${p}`,
        type,
        systemId: `s${i}`,
        orbitR: 170 + p * 130 + randFloat(rng, -20, 20),
        orbitAngle: randFloat(rng, 0, Math.PI * 2),
        orbitSpeed: randFloat(rng, 0.02, 0.06) * (rng() < 0.5 ? 1 : -1),
        size: type === 'gas' ? randInt(rng, 64, 84) : randInt(rng, 30, 48),
        resources: [PLANET_TYPES[type].resources[0], PLANET_TYPES[type].resources[1]],
        resourceKind: kind,
        danger: PLANET_TYPES[type].danger,
        blurb: PLANET_TYPES[type].blurb,
        signal: false,
        scanned: false,
        discovered: false,
        surfaceSeed: randInt(rng, 1, 999999),
      });
    }
    return {
      id: `s${i}`,
      name: SYSTEM_NAMES[i],
      mx: spot.mx,
      my: spot.my,
      state: spot.state,
      danger: spot.danger,
      starColor: starColors[i],
      planets,
      station: i === 0 || i === 3 || i === 6,
      asteroids: i === 4 || i === 7 || i === 1,
      radiation: i === 7 || i === 4,
      explored: i === 0,
      signalCount: 0,
    };
  });

  // Hide the seven Ancient Signals on far-system planets: one each in
  // systems 3..8, plus one extra in the locked system so the finale matters.
  const signalHomes = [3, 4, 5, 6, 7, 8, 8];
  const signals = [];
  signalHomes.forEach((sysIdx, k) => {
    const sys = systems[sysIdx];
    const planet = sys.planets[k % sys.planets.length];
    planet.signal = true;
    planet.signalIndex = k + 1;
    sys.signalCount++;
    signals.push(planet.id);
  });

  return { seed, systems, signals };
}

/** Find a planet anywhere in the sector by id. */
export function findPlanet(sector, planetId) {
  for (const sys of sector.systems) {
    const p = sys.planets.find((pl) => pl.id === planetId);
    if (p) return { planet: p, system: sys };
  }
  return null;
}

/** Count how many systems have been fully explored. */
export function exploredSystemCount(sector) {
  return sector.systems.filter((s) => s.explored).length;
}
