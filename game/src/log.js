// log.js — the Captain's Log (every discovery, dated), the mission
// board, the three challenge cards and the captains' leaderboard.

export class CaptainLog {
  constructor() {
    this.entries = [];
  }
  add({ type, title, line, date }) {
    this.entries.unshift({ type, title, line, date });
  }
  get discoveries() {
    return this.entries.length;
  }
}

// Mission progress reads game.stats counters by `metric` name.
export const MISSIONS = [
  { id: 'signals', icon: 'signal', title: 'Find 7 Ancient Signals', desc: 'Collect all ancient signals across the galaxy.', metric: 'signals', target: 7, reward: 1000 },
  { id: 'giant', icon: 'planet', title: 'Visit a Gas Giant', desc: 'Explore the ringed planet.', metric: 'gasGiants', target: 1, reward: 150 },
  { id: 'gather', icon: 'crystal', title: 'Gather 500 Resources', desc: 'Collect 500 resources from planetary surfaces.', metric: 'gathered', target: 500, reward: 300 },
  { id: 'worlds', icon: 'planet', title: 'Discover 3 Different Worlds', desc: 'Land on three different planets.', metric: 'worlds', target: 3, reward: 200 },
  { id: 'scan', icon: 'scan', title: 'Chart 10 Planets', desc: 'Complete scans of ten planets.', metric: 'scanned', target: 10, reward: 180 },
  { id: 'far', icon: 'signal', title: 'Reach the Far Rim', desc: 'Jump into a locked far-rim system.', metric: 'farJumps', target: 1, reward: 250 },
  { id: 'salvage', icon: 'wreck', title: 'Salvage 3 Derelicts', desc: 'Strip three drifting derelicts for parts.', metric: 'salvages', target: 3, reward: 220 },
  { id: 'sell', icon: 'coin', title: 'Earn 400 Credits', desc: 'Hold 400 credits at one time.', metric: 'richest', target: 400, reward: 160 },
];

export const CHALLENGES = [
  { id: 'survivor', icon: 'rock', title: 'Asteroid Survivor', desc: 'Survive 5 asteroid fields.', metric: 'fields', target: 5, reward: 100 },
  { id: 'treasure', icon: 'chest', title: 'Treasure Hunter', desc: 'Find 3 hidden treasures.', metric: 'treasures', target: 3, reward: 150 },
  { id: 'runner', icon: 'gauge', title: 'Speed Runner', desc: 'Reach the edge in under 2 min.', metric: 'speedRuns', target: 1, reward: 200 },
];

export const RIVALS = [
  { name: 'GalaxyHero', discoveries: 7 },
  { name: 'SpaceExplorer', discoveries: 6 },
  { name: 'StarHunter', discoveries: 6 },
  { name: 'AstroLegend', discoveries: 5 },
  { name: 'CosmicRider', discoveries: 5 },
  { name: 'VoidWalker', discoveries: 5 },
  { name: 'NebulaNora', discoveries: 4 },
  { name: 'CometChaser', discoveries: 4 },
  { name: 'OrbitOmar', discoveries: 3 },
  { name: 'PulsarPete', discoveries: 3 },
  { name: 'QuasarQueen', discoveries: 2 },
  { name: 'MeteorMax', discoveries: 2 },
];

// Rank the player among the rival captains by discoveries made.
export function leaderboardRows(playerDiscoveries) {
  const rows = RIVALS.map((r) => ({ name: r.name, discoveries: r.discoveries, you: false }));
  const mine = { name: 'You', discoveries: playerDiscoveries, you: true };
  const all = [...rows, mine].sort((a, b) => b.discoveries - a.discoveries);
  const rank = all.indexOf(mine) + 1;
  const top = all.slice(0, 5);
  return { top, rank, mine };
}

// In-game calendar: one "day" per 24 seconds of play, from 01/04.
export function starDate(elapsedSeconds) {
  const day = 1 + Math.floor(elapsedSeconds / 24);
  const d = ((day - 1) % 28) + 1;
  const m = 4 + Math.floor((day - 1) / 28);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}
