// world.js — sector generation for Starfall Odyssey.
// Builds the whole galaxy from one seed: 12 star systems, 45+ painted
// planets in 8 world types, asteroid fields, stations, surface sites and
// the 7 Ancient Signals the voyage exists to catalogue.

import { Rng, clamp, dist } from './rng.js';

/** The sector seed: one fixed galaxy, learnable across runs. */
export const SECTOR_SEED = 'starfall-odyssey-v2';

/** World size in units; the camera roams all of it. */
export const WORLD = { w: 9000, h: 9000 };

/**
 * The eight painted world types. `base/deep/rim` drive the space portrait,
 * `ground/groundDark/sky` drive the surface scene, `yieldKind` is what the
 * rover mostly gathers there, and `hazard` names the surface danger.
 */
export const PLANET_TYPES = {
  gasgiant: {
    label: 'Ringed Gas Giant', base: '#c98a4b', deep: '#7a4a21', rim: '#ffd9a0',
    band: '#e8b06a', ground: '#8a5a2e', groundDark: '#5e3c1c', sky: '#2a1608',
    yieldKind: 'fuelcell', hazard: 'storm', danger: 2, landable: false,
  },
  ice: {
    label: 'Ice World', base: '#a8d8f0', deep: '#4a7fb8', rim: '#ffffff',
    band: '#d8f2ff', ground: '#cfe9f7', groundDark: '#8fb8d8', sky: '#0a2038',
    yieldKind: 'ice', hazard: 'blizzard', danger: 1, landable: true,
  },
  lava: {
    label: 'Lava World', base: '#8a3a20', deep: '#2e0d06', rim: '#ff9a3c',
    band: '#c85a24', ground: '#3a1a10', groundDark: '#1c0a05', sky: '#380d04',
    yieldKind: 'ore', hazard: 'vent', danger: 3, landable: true,
  },
  ocean: {
    label: 'Ocean World', base: '#2a7fd4', deep: '#0d3a6e', rim: '#9adcff',
    band: '#4aa8e8', ground: '#1d5e8f', groundDark: '#0e3a5c', sky: '#06283f',
    yieldKind: 'organics', hazard: 'storm', danger: 1, landable: true,
  },
  desert: {
    label: 'Desert World', base: '#e0b96a', deep: '#9a7434', rim: '#ffe9b0',
    band: '#cfa64f', ground: '#d9b264', groundDark: '#a37f3a', sky: '#33230a',
    yieldKind: 'crystal', hazard: 'heat', danger: 2, landable: true,
  },
  crystal: {
    label: 'Crystal World', base: '#7a4fd0', deep: '#341a6e', rim: '#c9a6ff',
    band: '#9a74e8', ground: '#4a2f86', groundDark: '#2a1850', sky: '#180a38',
    yieldKind: 'crystal', hazard: 'radiation', danger: 3, landable: true,
  },
  jungle: {
    label: 'Jungle World', base: '#3fae5a', deep: '#14532a', rim: '#b6ffc4',
    band: '#57c474', ground: '#2c7a40', groundDark: '#17522a', sky: '#07280f',
    yieldKind: 'organics', hazard: 'spores', danger: 2, landable: true,
  },
  barren: {
    label: 'Barren Rock', base: '#9a958c', deep: '#4c463f', rim: '#e8e2d5',
    band: '#7d776d', ground: '#6e675e', groundDark: '#453f38', sky: '#1c1a17',
    yieldKind: 'ore', hazard: 'radiation', danger: 2, landable: true,
  },
};

const TYPE_KEYS = Object.keys(PLANET_TYPES);

const SYSTEM_NAMES = [
  'Aurora Verge', 'Kestrel Deep', 'Vela Crossing', 'Ondine Reach',
  'Pyralis Gate', 'The Hollow Choir', 'Sable Expanse', 'Ithaca Drift',
  'Cinder Marches', 'Lumen Hollow', 'Threnody', 'The Starfall Deep',
];

const PLANET_WORDS = [
  'Anthem', 'Beryl', 'Cinder', 'Dagger', 'Ember', 'Fable', 'Garnet', 'Harbor',
  'Iris', 'Juniper', 'Karma', 'Lantern', 'Madrigal', 'Nomad', 'Onyx', 'Pilgrim',
  'Quill', 'Riddle', 'Sable', 'Talon', 'Umbra', 'Vesper', 'Willow', 'Xenon',
  'Yonder', 'Zenith', 'Alto', 'Bramble', 'Cobalt', 'Dune', 'Echo', 'Flint',
  'Gale', 'Hollow', 'Indigo', 'Jasper', 'Kindred', 'Lyric', 'Monolith', 'Nadir',
  'Opal', 'Parallax', 'Rune', 'Solace', 'Tempest', 'Ulmar', 'Vigil', 'Wraith',
];

/** What a surface site can be; each kind pays out differently. */
export const SITE_KINDS = ['ruins', 'crystals', 'samples', 'wreck', 'lifeform', 'signal'];

/** Danger words for the scan panel, indexed by planet danger 0..3. */
export const DANGER_WORDS = ['Tranquil', 'Uneasy', 'Hazardous', 'Deadly'];

/**
 * One star system: a star, its planets, an optional station and the local
 * asteroid fields. `state` is computed by the game as play unfolds:
 * 'start' | 'available' | 'dangerous' | 'explored' | 'locked'.
 */
export function generateSector(seedText) {
  const rng = new Rng(seedText);
  const systems = [];
  const cx = WORLD.w / 2;
  const cy = WORLD.h / 2;

  // Systems on three rough rings around the sector heart, jittered.
  const ringDefs = [
    { count: 1, radius: 0 },
    { count: 4, radius: 1900 },
    { count: 4, radius: 3100 },
    { count: 3, radius: 4050 },
  ];
  let nameIdx = 0;
  const placed = [];
  for (const ring of ringDefs) {
    for (let i = 0; i < ring.count; i++) {
      const ang = (i / Math.max(1, ring.count)) * Math.PI * 2 + rng.range(-0.4, 0.4) + ring.radius * 0.001;
      const r = ring.radius + rng.range(-260, 260);
      const x = clamp(cx + Math.cos(ang) * r, 700, WORLD.w - 700);
      const y = clamp(cy + Math.sin(ang) * r, 700, WORLD.h - 700);
      placed.push({ x, y, ring: ring.radius });
      nameIdx++;
    }
  }

  const allPlanets = [];
  placed.forEach((pos, si) => {
    const sysRng = rng.fork('system-' + si);
    const tier = pos.ring === 0 ? 0 : pos.ring <= 2000 ? 1 : pos.ring <= 3200 ? 2 : 3;
    const system = {
      id: si,
      name: SYSTEM_NAMES[si % SYSTEM_NAMES.length],
      x: pos.x,
      y: pos.y,
      tier,
      starColor: sysRng.pick(['#ffd9a0', '#a8d8ff', '#ffb35c', '#e8f2ff', '#ff9a7d']),
      starRadius: sysRng.range(26, 40),
      danger: tier === 0 ? 0 : clamp(tier - 1 + sysRng.int(0, 1), 0, 3),
      hasStation: si === 0 || sysRng.chance(0.45),
      visited: si === 0,
      planets: [],
      fields: [],
    };
    if (system.hasStation) {
      const a = sysRng.range(0, Math.PI * 2);
      system.station = {
        x: system.x + Math.cos(a) * 300,
        y: system.y + Math.sin(a) * 300,
        angle: 0,
        name: system.name + ' Station',
      };
    }
    const planetCount = sysRng.int(3, 5);
    for (let pi = 0; pi < planetCount; pi++) {
      const typeKey = pickTypeForTier(sysRng, tier);
      const type = PLANET_TYPES[typeKey];
      const orbit = 190 + pi * 150 + sysRng.range(-30, 40);
      const oa = sysRng.range(0, Math.PI * 2);
      const planet = {
        id: allPlanets.length,
        systemId: si,
        name: PLANET_WORDS[(si * 5 + pi * 3) % PLANET_WORDS.length] + ' ' + 'ABCDE'[pi],
        type: typeKey,
        x: system.x + Math.cos(oa) * orbit,
        y: system.y + Math.sin(oa) * orbit,
        radius: typeKey === 'gasgiant' ? sysRng.range(64, 84) : sysRng.range(30, 52),
        danger: clamp(type.danger + (tier >= 3 ? 1 : 0) + sysRng.int(-1, 0), 0, 3),
        seed: sysRng.int(1, 0xffffff),
        scanned: false,
        landed: false,
        signalHere: false,
        signalTaken: false,
        resources: Math.round(sysRng.range(6, 16) * (1 + tier * 0.3)),
        sites: [],
      };
      planet.sites = makeSites(sysRng.fork('sites-' + planet.id), planet);
      system.planets.push(planet);
      allPlanets.push(planet);
    }
    const fieldCount = tier === 0 ? 0 : sysRng.int(1, 3);
    for (let fi = 0; fi < fieldCount; fi++) {
      const fa = sysRng.range(0, Math.PI * 2);
      const fd = sysRng.range(420, 760);
      const field = {
        x: system.x + Math.cos(fa) * fd,
        y: system.y + Math.sin(fa) * fd,
        radius: sysRng.range(120, 210),
        rocks: [],
      };
      const rockRng = sysRng.fork('field-' + si + '-' + fi);
      for (let ri = 0; ri < 14; ri++) {
        field.rocks.push({
          dx: rockRng.range(-field.radius, field.radius) * 0.85,
          dy: rockRng.range(-field.radius, field.radius) * 0.85,
          r: rockRng.range(9, 26),
          spin: rockRng.range(-0.6, 0.6),
          phase: rockRng.range(0, Math.PI * 2),
          jag: rockRng.int(6, 9),
        });
      }
      system.fields.push(field);
    }
    systems.push(system);
  });

  // The 7 Ancient Signals: one in the home system, the rest spread across
  // the outer tiers so the voyage must push further and further out.
  const signalHosts = chooseSignalHosts(rng, systems, allPlanets);
  for (const planet of signalHosts) {
    planet.signalHere = true;
    const srng = rng.fork('signal-site-' + planet.id);
    planet.sites.push({
      kind: 'signal',
      x: srng.range(0.18, 0.82),
      y: srng.range(0.6, 0.78),
      found: false,
      name: 'Ancient Signal',
    });
  }

  return { systems, planets: allPlanets, signalTotal: 7 };
}

/** Type weighting by ring tier: calm worlds inside, wild worlds outside. */
function pickTypeForTier(rng, tier) {
  const calm = ['ocean', 'ice', 'desert', 'jungle', 'gasgiant'];
  const wild = ['lava', 'crystal', 'barren', 'gasgiant', 'desert'];
  const pool = tier <= 1 ? calm.concat(['barren']) : tier === 2 ? calm.concat(wild) : wild.concat(['jungle']);
  return rng.pick(pool);
}

/** Surface sites for one planet, laid out across its ground scene. */
function makeSites(rng, planet) {
  const type = PLANET_TYPES[planet.type];
  const sites = [];
  const count = rng.int(3, 5);
  const kinds = ['ruins', 'crystals', 'samples', 'wreck', 'lifeform'];
  for (let i = 0; i < count; i++) {
    const kind = rng.pick(kinds);
    sites.push({
      kind,
      x: 0.1 + (i / Math.max(1, count - 1)) * 0.8 + rng.range(-0.04, 0.04),
      y: rng.range(0.6, 0.8),
      found: false,
      name: siteName(rng, kind, type),
    });
  }
  return sites;
}

function siteName(rng, kind, type) {
  const ruinNames = ['Sunken Obelisk', 'Choir Ruins', 'The Listening Arch', 'Fallen Observatory', 'Gate of Teeth'];
  const lifeNames = ['Glowcap Grove', 'Whisper Reef', 'Amber Colony', 'The Singing Burrow', 'Sky-Jelly Drift'];
  if (kind === 'ruins') return rng.pick(ruinNames);
  if (kind === 'lifeform') return rng.pick(lifeNames);
  if (kind === 'wreck') return 'Derelict ' + rng.pick(['Hauler', 'Survey Skiff', 'Colony Ark', 'Ore Barge']);
  if (kind === 'crystals') return type.yieldKind === 'crystal' ? 'Starshard Seam' : 'Crystal Outcrop';
  return 'Sample Field';
}

/** Seven signal hosts: home first, then ever deeper systems. */
function chooseSignalHosts(rng, systems, planets) {
  const hosts = [];
  const home = systems[0].planets.filter((p) => PLANET_TYPES[p.type].landable);
  hosts.push(rng.pick(home));
  const byTier = [[], [], [], []];
  for (const s of systems) byTier[s.tier].push(s);
  const picks = [
    [byTier[1], 1], [byTier[2], 2], [byTier[3], 2], [byTier[2], 1],
  ];
  for (const [tierSystems, n] of picks) {
    const candidates = rng.shuffled(
      tierSystems.flatMap((s) => s.planets).filter((p) => PLANET_TYPES[p.type].landable && !hosts.includes(p)),
    );
    for (let i = 0; i < n && i < candidates.length; i++) hosts.push(candidates[i]);
  }
  // Top up from anywhere landable if a tier ran dry.
  const rest = rng.shuffled(planets.filter((p) => PLANET_TYPES[p.type].landable && !hosts.includes(p)));
  while (hosts.length < 7 && rest.length) hosts.push(rest.pop());
  return hosts.slice(0, 7);
}

/** System state for the galaxy map, from progress so far. */
export function systemState(system, signalsFound) {
  if (system.tier === 3 && signalsFound < 3) return 'locked';
  if (system.planets.every((p) => p.scanned) && system.visited) return 'explored';
  if (system.danger >= 2) return 'dangerous';
  return 'available';
}

/** Jump fuel cost between two systems. */
export function jumpCost(a, b) {
  return Math.max(4, Math.round(dist(a.x, a.y, b.x, b.y) / 260));
}
