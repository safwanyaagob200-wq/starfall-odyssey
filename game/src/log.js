// log.js — the Captain's Log, the missions board and the inventory.
// Every discovery the player makes is written into the log with its date;
// missions track progress toward credit rewards; the inventory holds the
// raw resources the rover hauls, which "Add to Cargo" turns into credits.

import { RESOURCE_KINDS } from './world.js';

/** In-game expedition date: the expedition starts 12/04/2026 and a new
 *  log day passes with each discovery, so the log reads like a journal. */
export function logDate(day) {
  const d = 4 + (day - 1);
  return `12/${String(d).padStart(2, '0')}/2026`;
}

/** Fresh log state. */
export function newLogState() {
  return {
    entries: [],
    day: 1,
    signalsFound: 0,
    planetsDiscovered: new Set(),
    resourcesGathered: 0,
    gasGiantsVisited: 0,
  };
}

/** Write a discovery into the log. Returns the entry. */
export function addLogEntry(log, title, text, kind = 'planet') {
  const entry = {
    day: log.day,
    date: logDate(log.day),
    title,
    text,
    kind,
  };
  log.entries.unshift(entry);
  log.day++;
  return entry;
}

/** Mission definitions. `check` reads the game state; progress is derived. */
export function missionList(state) {
  const { log, ship } = state;
  const distinctPlanets = log.planetsDiscovered.size;
  return [
    {
      id: 'signals',
      icon: '📡',
      title: 'Find 7 Ancient Signals',
      desc: 'Collect all ancient signals across the galaxy.',
      progress: log.signalsFound,
      target: 7,
      reward: 5000,
    },
    {
      id: 'gas',
      icon: '🪐',
      title: 'Visit a Gas Giant',
      desc: 'Explore the ringed planet.',
      progress: Math.min(1, log.gasGiantsVisited),
      target: 1,
      reward: 500,
    },
    {
      id: 'resources',
      icon: '◆',
      title: 'Gather 500 Resources',
      desc: 'Collect 500 resources.',
      progress: Math.min(500, log.resourcesGathered),
      target: 500,
      reward: 800,
    },
    {
      id: 'planets',
      icon: '🌍',
      title: 'Discover 3 different planets',
      desc: 'Log three different worlds.',
      progress: Math.min(3, distinctPlanets),
      target: 3,
      reward: 500,
    },
    {
      id: 'asteroids',
      icon: '☄️',
      title: 'Asteroid Survivor',
      desc: 'Survive 5 asteroid fields.',
      progress: Math.min(5, state.asteroidFieldsSurvived || 0),
      target: 5,
      reward: 100,
    },
    {
      id: 'treasure',
      icon: '🏆',
      title: 'Treasure Hunter',
      desc: 'Find 3 hidden treasures.',
      progress: Math.min(3, state.treasuresFound || 0),
      target: 3,
      reward: 150,
    },
  ];
}

/** Missions that just completed (progress hit target and reward unpaid). */
export function newlyCompletedMissions(state, paidSet) {
  return missionList(state).filter(
    (m) => m.progress >= m.target && !paidSet.has(m.id),
  );
}

/** Sell everything in the hold. Returns credits earned. */
export function sellCargo(ship) {
  let earned = 0;
  for (const [kind, count] of Object.entries(ship.cargo)) {
    earned += count * RESOURCE_KINDS[kind].value;
    ship.cargo[kind] = 0;
  }
  ship.credits += earned;
  return earned;
}

/** Summary line for the log screen footer. */
export function logSummary(log) {
  return `Total Discoveries: ${log.signalsFound} / 7 Ancient Signals · ${log.entries.length} log entries`;
}
