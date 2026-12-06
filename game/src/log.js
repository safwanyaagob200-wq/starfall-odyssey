// log.js — the Captain's Log, the cargo hold, run statistics and the
// mission board. Everything the player finds is written down here; the log
// is the game's memory and the judge's "log of what was found".

import { clamp } from './rng.js';

/** Cargo resource kinds and their station sale prices (credits per unit). */
export const RESOURCES = {
  crystal: { label: 'Starshard Crystal', price: 14, color: '#7df9ff' },
  ore: { label: 'Void Ore', price: 8, color: '#ffb35c' },
  ice: { label: 'Comet Ice', price: 5, color: '#bfe9ff' },
  organics: { label: 'Xeno Organics', price: 11, color: '#8dff9a' },
  artifact: { label: 'Ancient Artifact', price: 40, color: '#ffd94d' },
  fuelcell: { label: 'Fuel Cell', price: 0, color: '#ff7d9c' },
};

/** The running written record of the voyage. */
export class CaptainLog {
  constructor() {
    this.entries = []; // {stardate, kind, text}
    this.discoveries = []; // {name, where, detail, kind}
    this.stardate = 4401.0;
  }

  /** Advance the ship's clock; every entry is stamped. */
  tick(days) {
    this.stardate += days;
  }

  add(kind, text) {
    this.entries.push({ stardate: this.stardate, kind, text });
    if (this.entries.length > 220) this.entries.splice(0, this.entries.length - 220);
  }

  /** Record a discovery both in the log text and the discovery ledger. */
  discover(name, where, detail, kind) {
    this.discoveries.push({ name, where, detail, kind });
    this.add('discovery', `${name} — ${detail} (${where})`);
  }

  recent(n) {
    return this.entries.slice(-n);
  }
}

/** What the hold carries, and the run's tallies. */
export class CargoHold {
  constructor(capacity) {
    this.capacity = capacity;
    this.goods = { crystal: 0, ore: 0, ice: 0, organics: 0, artifact: 0, fuelcell: 0 };
  }

  load() {
    let n = 0;
    for (const k of Object.keys(this.goods)) n += this.goods[k];
    return n;
  }

  free() {
    return this.capacity - this.load();
  }

  /** Add up to `amount` units; returns how many actually fit. */
  add(kind, amount) {
    const fit = Math.max(0, Math.min(amount, this.free()));
    this.goods[kind] += fit;
    return fit;
  }

  /** Total credits the current load would fetch at a station. */
  value() {
    let v = 0;
    for (const k of Object.keys(this.goods)) v += this.goods[k] * RESOURCES[k].price;
    return v;
  }

  /** Sell everything saleable; fuel cells are burned, not sold. Returns credits gained. */
  sellAll(ship) {
    let gained = 0;
    for (const k of Object.keys(this.goods)) {
      if (k === 'fuelcell') continue;
      gained += this.goods[k] * RESOURCES[k].price;
      this.goods[k] = 0;
    }
    if (this.goods.fuelcell > 0) {
      const burn = this.goods.fuelcell;
      ship.fuel = clamp(ship.fuel + burn * 6, 0, ship.maxFuel);
      this.goods.fuelcell = 0;
    }
    return gained;
  }
}

/** Tallies the missions and the log screen read. */
export class RunStats {
  constructor() {
    this.planetsScanned = 0;
    this.planetsLanded = 0;
    this.systemsVisited = 1;
    this.samplesGathered = 0;
    this.creditsEarned = 0;
    this.signalsFound = 0;
    this.typesScanned = new Set();
    this.dangerLandings = 0;
    this.eventsSurvived = 0;
  }
}

/**
 * The mission board. Each mission reads the run's stats and pays out once.
 * `progress(stats)` returns [done, goal] for the board's progress bars.
 */
export const MISSIONS = [
  {
    id: 'first-survey',
    title: 'First Survey',
    brief: 'Scan 5 planets anywhere in the sector.',
    reward: 60,
    progress: (s) => [s.planetsScanned, 5],
  },
  {
    id: 'world-walker',
    title: 'World Walker',
    brief: 'Land on 4 different planets and explore their surfaces.',
    reward: 90,
    progress: (s) => [s.planetsLanded, 4],
  },
  {
    id: 'rainbow-chart',
    title: 'Rainbow Chart',
    brief: 'Scan planets of 6 different world types.',
    reward: 120,
    progress: (s) => [s.typesScanned.size, 6],
  },
  {
    id: 'deep-prospector',
    title: 'Deep Prospector',
    brief: 'Gather 40 units of samples and resources into the hold.',
    reward: 140,
    progress: (s) => [s.samplesGathered, 40],
  },
  {
    id: 'far-reach',
    title: 'The Far Reach',
    brief: 'Visit 6 different star systems.',
    reward: 110,
    progress: (s) => [s.systemsVisited, 6],
  },
  {
    id: 'danger-pay',
    title: 'Danger Pay',
    brief: 'Land on 2 planets rated hazardous or worse.',
    reward: 160,
    progress: (s) => [s.dangerLandings, 2],
  },
  {
    id: 'signal-hunter',
    title: 'Signal Hunter',
    brief: 'Recover 3 of the 7 Ancient Signals.',
    reward: 200,
    progress: (s) => [s.signalsFound, 3],
  },
  {
    id: 'self-made',
    title: 'Self-Made Captain',
    brief: 'Earn 600 credits from sales, missions and salvage.',
    reward: 150,
    progress: (s) => [s.creditsEarned, 600],
  },
];

/** Tracks which missions are done and pays their rewards exactly once. */
export class MissionBoard {
  constructor() {
    this.claimed = new Set();
  }

  /** Newly completed missions since the last check; pays nothing itself. */
  newlyCompleted(stats) {
    const done = [];
    for (const m of MISSIONS) {
      if (this.claimed.has(m.id)) continue;
      const [have, goal] = m.progress(stats);
      if (have >= goal) done.push(m);
    }
    return done;
  }

  claim(mission) {
    this.claimed.add(mission.id);
  }

  isClaimed(id) {
    return this.claimed.has(id);
  }
}
