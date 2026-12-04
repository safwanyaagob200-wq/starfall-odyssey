// rng.js — deterministic seeded random numbers for Starfall Odyssey.
// Every run of the game builds the same galaxy from the same seed, so
// screenshots and playtests are reproducible. mulberry32 is small, fast
// and good enough for world generation; it is not used for anything
// security-sensitive.

/** Create a new seeded generator. `seed` is any 32-bit integer. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] inclusive, from `rng`. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max), from `rng`. */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of `items` using `rng`. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Pick `count` distinct elements of `items` using `rng`. */
export function pickMany(rng, items, count) {
  const pool = items.slice();
  const out = [];
  while (pool.length > 0 && out.length < count) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}

/** A stable hash of a short string, for per-object deterministic jitter. */
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
