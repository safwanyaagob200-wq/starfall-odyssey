// state.js — the expedition's living record: resources, cargo, the Captain's
// Log, missions, challenges, upgrades and the captains' leaderboard.

import { GOODS } from './world.js';

export const UPGRADES = [
  { id: 'engine', name: 'Ion Engine', desc: 'Faster thrust, cheaper jumps.', base: 120 },
  { id: 'scanner', name: 'Deep Scanner', desc: 'Wider scan and radar reach.', base: 100 },
  { id: 'plating', name: 'Hull Plating', desc: '+25 max hull per level.', base: 110 },
  { id: 'hold', name: 'Cargo Hold', desc: '+6 cargo space per level.', base: 90 },
  { id: 'shield', name: 'Aegis Shield', desc: 'Storms and rocks hurt less.', base: 130 },
];
export const MAX_UPGRADE = 5;

export const MISSIONS = [
  { id: 'm-scan', icon: '🔭', name: 'First Light', desc: 'Scan 3 planets', goal: 3, reward: 120, stat: 'scanned' },
  { id: 'm-visit', icon: '🗺️', name: 'Chart the Verge', desc: 'Visit 4 star systems', goal: 4, reward: 180, stat: 'systemsVisited' },
  { id: 'm-rock', icon: '⛏️', name: 'Rockhound', desc: 'Collect 10 resources', goal: 10, reward: 150, stat: 'collected' },
  { id: 'm-signal', icon: '📡', name: 'Signal Hunter', desc: 'Recover 2 Ancient Signals', goal: 2, reward: 300, stat: 'signals' },
  { id: 'm-trade', icon: '💰', name: 'Free Trader', desc: 'Earn 300 credits selling cargo', goal: 300, reward: 200, stat: 'earnedFromCargo' },
  { id: 'm-explore', icon: '🚀', name: 'Trailblazer', desc: 'Explore 6 planets on foot', goal: 6, reward: 220, stat: 'explored' },
  { id: 'm-deep', icon: '🌌', name: 'Into the Dark', desc: 'Reach a tier-3 system', goal: 1, reward: 260, stat: 'reachedTier3' },
];

export const CHALLENGES = [
  { id: 'c-survivor', icon: '☄️', name: 'Asteroid Survivor', desc: 'Graze 25 asteroids without a scratch', goal: 25, reward: 100, stat: 'nearMisses' },
  { id: 'c-treasure', icon: '🧰', name: 'Treasure Hunter', desc: 'Find 3 hidden wreck sites', goal: 3, reward: 150, stat: 'wrecks' },
  { id: 'c-runner', icon: '⏱️', name: 'Speed Runner', desc: 'Spend 120 seconds at full burn', goal: 120, reward: 200, stat: 'fullBurnSeconds' },
];

export const RIVALS = [
  { name: 'GalaxyHero', discoveries: 7 },
  { name: 'SpaceExplorer', discoveries: 6 },
  { name: 'StarHunter', discoveries: 6 },
  { name: 'AstroLegend', discoveries: 5 },
  { name: 'CosmicRider', discoveries: 5 },
  { name: 'VoidWalker', discoveries: 3 },
  { name: 'NebulaNomad', discoveries: 2 },
];

export function createState() {
  return {
    day: 1,
    fuel: 100, fuelMax: 100,
    hull: 100, hullMax: 100,
    shield: 100,
    credits: 60,
    signals: 0,
    cargo: [], // {good, amount}
    upgrades: { engine: 0, scanner: 0, plating: 0, hold: 0, shield: 0 },
    log: [], // {title, sub, type, day}
    stats: {
      scanned: 0, explored: 0, collected: 0, signals: 0,
      systemsVisited: 1, earnedFromCargo: 0, nearMisses: 0,
      wrecks: 0, fullBurnSeconds: 0, reachedTier3: 0, discoveries: 0,
    },
    missionsDone: {},
    challengesDone: {},
    over: false,
    won: false,
  };
}

export function cargoCapacity(st) {
  return 12 + st.upgrades.hold * 6;
}

export function cargoUsed(st) {
  return st.cargo.reduce((sum, c) => sum + c.amount, 0);
}

export function addCargo(st, good, amount) {
  const room = cargoCapacity(st) - cargoUsed(st);
  const take = Math.max(0, Math.min(room, amount));
  if (take > 0) {
    const slot = st.cargo.find((c) => c.good === good);
    if (slot) slot.amount += take;
    else st.cargo.push({ good, amount: take });
    st.stats.collected += take;
  }
  return take;
}

export function addLog(st, title, sub, type) {
  st.log.unshift({ title, sub, type: type || 'barren', day: st.day });
  st.stats.discoveries += 1;
}

export function sellCargo(st) {
  let total = 0;
  for (const c of st.cargo) total += GOODS[c.good].value * c.amount;
  st.cargo = [];
  st.credits += total;
  st.stats.earnedFromCargo += total;
  return total;
}

export function upgradeCost(st, upg) {
  return Math.round(upg.base * (1 + st.upgrades[upg.id] * 0.7));
}

// Returns the list of newly completed missions/challenges after a stat change.
export function checkCompletions(st) {
  const done = [];
  for (const m of MISSIONS) {
    if (!st.missionsDone[m.id] && st.stats[m.stat] >= m.goal) {
      st.missionsDone[m.id] = true;
      st.credits += m.reward;
      done.push({ kind: 'Mission', name: m.name, reward: m.reward });
    }
  }
  for (const c of CHALLENGES) {
    if (!st.challengesDone[c.id] && st.stats[c.stat] >= c.goal) {
      st.challengesDone[c.id] = true;
      st.credits += c.reward;
      done.push({ kind: 'Challenge', name: c.name, reward: c.reward });
    }
  }
  return done;
}

export function leaderboard(st) {
  const rows = RIVALS.map((r) => ({ name: r.name, discoveries: r.discoveries, me: false }));
  rows.push({ name: 'You', discoveries: st.stats.discoveries, me: true });
  rows.sort((a, b) => b.discoveries - a.discoveries);
  return rows;
}
