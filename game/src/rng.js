// rng.js — deterministic seeded randomness for Starfall Odyssey.
// The whole sector is generated from one seed so every captain who launches
// the game meets the same Verge, and the hand-in build stays reproducible.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) { return min + next() * (max - min); },
    int(min, max) { return Math.floor(min + next() * (max - min + 1)); },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; },
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

export const SYSTEM_NAMES = [
  'Aurora Prime', 'Vesper Reach', 'Kestrel Deep', 'Halcyon Verge', 'Obsidian Hollow',
  'Saffron Drift', 'Tidal Crown', 'Umbral Gate', 'Cinder Expanse', 'Verdant Scar',
  'Howling Dark', 'The Gilded Rim',
];

export const PLANET_PREFIX = [
  'Aurel', 'Bryn', 'Cato', 'Duna', 'Esker', 'Fenn', 'Glyth', 'Havar', 'Ilya', 'Joren',
  'Kessa', 'Lorn', 'Mira', 'Noll', 'Ostra', 'Pyre', 'Quill', 'Rhea', 'Sorin', 'Talv',
  'Umea', 'Vasko', 'Wren', 'Ysol', 'Zev', 'Orin', 'Selka', 'Thane', 'Vey', 'Ashra',
];

export const PLANET_SUFFIX = ['I', 'II', 'III', 'IV', 'V', 'VI', 'Prime', 'Minor', 'Major'];
