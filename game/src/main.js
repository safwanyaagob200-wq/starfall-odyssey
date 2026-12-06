// main.js — Starfall Odyssey bootstrap: loads the painted art, builds the
// sector, and runs the expedition: title → flight → surface → the long road
// to the seventh signal.

import { loadArt } from './art.js';
import { buildSector, systemDistance, GOODS } from './world.js';
import { createState, addCargo, addLog, sellCargo, checkCompletions } from './state.js';
import { createFlight } from './flight.js';
import { createSurface } from './surface.js';
import { createUI } from './ui.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d');
const radarCtx = $('radar').getContext('2d');

const systems = buildSector();
const state = createState();
const keys = { up: false, down: false, left: false, right: false };

let mode = 'title';
let sysIndex = 0;
let surfacePlanet = null;
let paused = false;
let strandedTimer = 0;

const G = {
  ctx, art: null, state, systems, keys,
  get mode() { return mode; },
  get surfacePlanet() { return surfacePlanet; },
  currentSystem: () => systems[sysIndex],
  promptTarget: null,
  feed: (t, c) => ui.feed(t, c),
  toast: (t, w) => ui.toast(t, w),
  hooks: null, // filled below
};

const flight = createFlight(G);
const surface = createSurface(G);
const ui = createUI(G);

/* ---------------- completions & endings ---------------- */
function celebrate() {
  for (const done of checkCompletions(state)) {
    ui.toast('🏆 ' + done.kind + ' complete: ' + done.name + ' · +' + done.reward + ' cr');
    ui.feed('🏆 ' + done.kind + ' complete: ' + done.name + ' (+' + done.reward + ' cr)', 'gold');
  }
}

function gameOver(reason) {
  if (state.over) return;
  state.over = true;
  ui.openEnd(false, reason);
}

function victory() {
  if (state.won) return;
  state.won = true;
  state.credits += 500;
  ui.openEnd(true);
}

/* ---------------- hooks used by flight / surface / ui ---------------- */
G.hooks = {
  onScanned(planet) {
    planet.scanned = true;
    state.stats.scanned += 1;
    ui.feed('🛰️ Scanned ' + planet.name + ' — ' + planet.sites.length + ' sites found', '');
    ui.openScan(planet);
    celebrate();
  },
  land(planet) {
    mode = 'surface';
    surfacePlanet = planet;
    surface.enter(planet);
    if (!planet.explored) {
      planet.explored = true;
      state.stats.explored += 1;
    }
    $('surface-bar').classList.remove('hidden');
    $('surface-name').textContent = planet.name + ' — ' + planet.label;
    ui.feed('🛬 Landed on ' + planet.name, 'gold');
    celebrate();
  },
  takeoff() {
    mode = 'flight';
    surfacePlanet = null;
    $('surface-bar').classList.add('hidden');
    ui.feed('🚀 Back in orbit', '');
  },
  sellCargo() {
    const v = sellCargo(state);
    ui.feed('💰 Sold the hold for ' + v + ' credits', 'gold');
    celebrate();
    return v;
  },
  jumpCost(target) {
    const base = 6 + systemDistance(systems[sysIndex], target) * 40;
    return Math.round(base * Math.pow(0.92, state.upgrades.engine));
  },
  travelTo(target) {
    const cost = G.hooks.jumpCost(target);
    if (state.fuel < cost) { ui.toast('Not enough fuel for that jump', true); return; }
    state.fuel -= cost;
    state.day += 1;
    sysIndex = systems.indexOf(target);
    if (!target.visited) {
      target.visited = true;
      state.stats.systemsVisited += 1;
    }
    if (target.tier === 3) state.stats.reachedTier3 = 1;
    flight.enter(sysIndex);
    ui.feed('🌌 Jumped to ' + target.name + ' (−' + cost + ' fuel)', 'gold');
    celebrate();
  },
  restart() {
    Object.assign(state, createState());
    const fresh = buildSector();
    systems.splice(0, systems.length, ...fresh);
    sysIndex = 0;
    surfacePlanet = null;
    mode = 'flight';
    paused = false;
    $('pause-veil').classList.add('hidden');
    $('surface-bar').classList.add('hidden');
    $('title-screen').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('logfeed').innerHTML = '';
    flight.enter(0);
    ui.feed('🚀 A new expedition leaves Aurora Prime', 'gold');
  },
  quitToTitle() {
    mode = 'title';
    $('hud').classList.add('hidden');
    $('title-screen').classList.remove('hidden');
  },
};

/* ---------------- collecting on the surface ---------------- */
const SITE_TITLES = {
  crystals: 'Crystal Cluster', ruins: 'Ancient Ruins', samples: 'Sample Field', wreck: 'Old Wreck',
};

function collectSite(site) {
  const planet = surfacePlanet;
  if (site.kind === 'signal') {
    site.found = true;
    state.signals += 1;
    state.stats.signals += 1;
    addLog(state, '◈ Ancient Signal recovered', planet.name + ' — ' + systems[sysIndex].name, planet.type);
    ui.toast('◈ Ancient Signal ' + state.signals + ' of 7 recovered!');
    ui.feed('◈ Ancient Signal recovered on ' + planet.name + ' (' + state.signals + '/7)', 'gold');
    celebrate();
    if (state.signals >= 7) setTimeout(victory, 900);
    return;
  }
  const take = addCargo(state, site.good, site.amount);
  if (take <= 0) {
    ui.toast('📦 Cargo hold full — sell at a station first', true);
    return;
  }
  site.found = true;
  if (site.kind === 'wreck') {
    state.stats.wrecks += 1;
    state.credits += 15;
  }
  const good = GOODS[site.good];
  addLog(state, 'Discovered: ' + good.name, planet.name + ' · ' + SITE_TITLES[site.kind], planet.type);
  ui.feed(good.icon + ' +' + take + ' ' + good.name + ' — ' + planet.name, '');
  celebrate();
}

/* ---------------- the action button (E / click / ◎) ---------------- */
function act() {
  if (ui.panelOpen() || paused || state.over) return;
  const t = G.promptTarget;
  if (!t) return;
  if (mode === 'flight') {
    if (t.kind === 'scan') flight.startScan(t.planet);
    else if (t.kind === 'land') G.hooks.land(t.planet);
    else if (t.kind === 'dock') ui.openStation();
    else if (t.kind === 'event') {
      const ev = flight.resolveEvent();
      if (ev && ev.kind === 'beacon') {
        state.credits += 40;
        addLog(state, 'Distress beacon answered', systems[sysIndex].name + ' — a crew owes you their lives', 'ocean');
        ui.feed('📡 Beacon answered — rescued crew paid 40 cr', 'gold');
      } else if (ev) {
        addCargo(state, 'scrap', 2);
        state.credits += 25;
        ui.feed('🛰 Derelict salvaged — scrap + 25 cr', 'gold');
      }
      celebrate();
    }
  } else if (mode === 'surface') {
    if (t.kind === 'site') collectSite(t.site);
    else if (t.kind === 'takeoff') G.hooks.takeoff();
  }
}

function promptText() {
  const t = G.promptTarget;
  if (!t) return null;
  if (mode === 'flight') {
    if (t.kind === 'scan') return '<b>E</b> · Scan ' + t.planet.name;
    if (t.kind === 'land') return '<b>E</b> · Land on ' + t.planet.name;
    if (t.kind === 'dock') return '<b>E</b> · Dock at the station';
    if (t.kind === 'event') return '<b>E</b> · Investigate the ' + (t.event.kind === 'beacon' ? 'distress beacon' : 'derelict');
  } else if (mode === 'surface') {
    if (t.kind === 'site') return t.site.kind === 'signal' ? '<b>E</b> · Recover the ◈ Ancient Signal' : '<b>E</b> · Collect — ' + SITE_TITLES[t.site.kind];
    if (t.kind === 'takeoff') return '<b>E</b> · Return to ship';
  }
  return null;
}

/* ---------------- starting, staging, input ---------------- */
function startGame() {
  $('title-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  mode = 'flight';
  flight.enter(0);
  ui.feed('🚀 Expedition launched — recover the 7 Ancient Signals', 'gold');
  ui.feed('🛰️ Scan planets with E, land, and work their sites', '');
}

function stageShot(kind) {
  if (kind === 'flight') {
    startGame();
    const home = systems[0];
    const giant = home.planets[0];
    addCargo(state, 'icecrystal', 3);
    state.credits = 185;
    addLog(state, 'Discovered: Ice Crystals', 'Esker II — Aurora Prime', 'ice');
    addLog(state, 'Discovered: Ancient Ruins', 'Aurel Prime — Aurora Prime', 'ocean');
    flight.ship.x = giant.x - giant.radius - 108;
    flight.ship.y = giant.y + 36;
    flight.ship.heading = 0;
    ui.toast('💎 Discovered: Starshard Crystal');
  } else if (kind === 'map') {
    startGame();
    state.signals = 2;
    systems[1].visited = true; systems[3].visited = true;
    ui.openMap();
  } else if (kind === 'surface') {
    startGame();
    const ice = systems[0].planets[1];
    ice.scanned = true;
    G.hooks.land(ice);
    const site = ice.sites.find((s) => s.kind === 'crystals') || ice.sites[0];
    surface.rover.x = site.x - 130;
    surface.rover.y = site.y + 26;
    addCargo(state, 'icecrystal', 2);
  }
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};
window.addEventListener('keydown', (ev) => {
  if (KEYMAP[ev.code]) { keys[KEYMAP[ev.code]] = true; ev.preventDefault(); }
  if (ev.code === 'KeyE') act();
  if (ev.code === 'KeyM' && mode === 'flight') ui.panelOpen() ? ui.closePanel() : ui.openMap();
  if (ev.code === 'KeyL' && mode !== 'title') ui.openLog();
  if (ev.code === 'KeyI' && mode !== 'title') ui.openInventory();
  if (ev.code === 'Escape') {
    if (ui.panelOpen()) ui.closePanel();
    else if (mode !== 'title') togglePause();
  }
});
window.addEventListener('keyup', (ev) => {
  if (KEYMAP[ev.code]) keys[KEYMAP[ev.code]] = false;
});
canvas.addEventListener('click', () => { if (mode !== 'title') act(); });
$('prompt-chip').addEventListener('click', act);

document.querySelectorAll('.dp-btn').forEach((btn) => {
  const k = btn.dataset.key;
  const on = (e) => { e.preventDefault(); btn.classList.add('held'); if (k === 'act') act(); else keys[k] = true; };
  const off = () => { btn.classList.remove('held'); if (k !== 'act') keys[k] = false; };
  btn.addEventListener('pointerdown', on);
  btn.addEventListener('pointerup', off);
  btn.addEventListener('pointerleave', off);
});

function togglePause() {
  paused = !paused;
  $('pause-veil').classList.toggle('hidden', !paused);
}
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-restart').addEventListener('click', () => G.hooks.restart());
$('btn-quit-title').addEventListener('click', () => { paused = false; $('pause-veil').classList.add('hidden'); G.hooks.quitToTitle(); });

$('btn-start').addEventListener('click', startGame);
$('btn-how').addEventListener('click', () => ui.openHelp());
$('btn-credits').addEventListener('click', () => ui.openCredits());
$('panel-close').addEventListener('click', () => ui.closePanel());
$('btn-map').addEventListener('click', () => { if (mode === 'flight') ui.openMap(); });
$('btn-log').addEventListener('click', () => ui.openLog());
$('btn-missions').addEventListener('click', () => ui.openMissions());
$('btn-inventory').addEventListener('click', () => ui.openInventory());
$('btn-board').addEventListener('click', () => ui.openBoard());
$('btn-collect').addEventListener('click', () => {
  const t = G.promptTarget;
  if (t && t.kind === 'site') collectSite(t.site);
  else ui.toast('Drive the rover to a glowing site first', true);
});
$('btn-takeoff').addEventListener('click', () => { if (mode === 'surface') G.hooks.takeoff(); });

/* ---------------- the loop ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === 'title' || paused) return;
  const frozen = ui.panelOpen() || state.over || state.won;
  if (mode === 'flight') {
    if (!frozen) flight.update(dt);
    flight.render();
    flight.drawRadar(radarCtx);
    // Stranded check: no fuel and barely moving.
    const spd = Math.hypot(flight.ship.vx, flight.ship.vy);
    if (state.fuel <= 0 && spd < 6 && !frozen) {
      strandedTimer += dt;
      if (strandedTimer > 4) gameOver('Out of fuel, adrift in the dark — the Verge keeps its secrets, and one more ship.');
    } else strandedTimer = 0;
  } else if (mode === 'surface') {
    if (!frozen) surface.update(dt);
    surface.render();
    flight.drawRadar(radarCtx);
  }
  if (state.hull <= 0 && !state.over) gameOver('Your hull gave way among the stars. The expedition is lost — but the log remains.');
  ui.setPrompt(frozen ? null : promptText());
  ui.refreshHUD();
}

async function boot() {
  G.art = await loadArt();
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot && shot !== 'title') stageShot(shot);
  requestAnimationFrame(frame);
}
boot();
