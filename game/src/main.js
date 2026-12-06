// main.js — Starfall Odyssey's game loop and state machine.
// Modes: title, space flight, surface exploration, galaxy map, and the
// DOM overlays (station, log, missions) that pause the world. Everything
// is deterministic: the sector comes from one seed and screenshot scenes
// are staged through the same code paths real play uses.

import { Rng, clamp, dist } from './rng.js';
import {
  SECTOR_SEED, WORLD, PLANET_TYPES, DANGER_WORDS,
  generateSector, systemState, jumpCost,
} from './world.js';
import { CaptainLog, CargoHold, RunStats, MissionBoard, RESOURCES, MISSIONS } from './log.js';
import { Ship, Rover } from './ship.js';
import {
  createBackdrop, drawBackdrop, drawPlanet, drawStar, drawStation,
  drawAsteroidField, drawShip, drawScanPulse, drawSurface, drawGalaxyMap,
  drawMinimap, drawVignette, drawBar,
} from './render.js';
import { Interface } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const LAND_RANGE = 175;
const DOCK_RANGE = 120;

const sector = generateSector(SECTOR_SEED);
const backdrop = createBackdrop(SECTOR_SEED);
const home = sector.systems[0];

const game = {
  mode: 'title', // title | space | surface | map | end
  started: false,
  over: false,
  t: 0,
  ship: new Ship(home.x + 190, home.y + 120),
  log: new CaptainLog(),
  hold: new CargoHold(20),
  stats: new RunStats(),
  board: new MissionBoard(),
  currentSystem: home,
  selected: null,
  course: null,
  scanAnim: null, // {planet, progress}
  events: { nextAt: 50, active: null }, // random deep-space events
  beacon: null, // {x, y, kind} a point of interest spawned by an event
  particles: [],
  surfacePlanet: null,
  rover: new Rover(),
  hazardTimer: 0,
  missionTimer: 0,
  cam: { x: 0, y: 0 },
  mouse: { x: 0, y: 0, wx: 0, wy: 0 },
  keys: new Set(),
  shotMode: new URLSearchParams(window.location.search).get('shot'),
};

const ui = new Interface(document.getElementById('ui'), {
  start: () => startVoyage(),
  land: () => landOnPlanet(),
  closePanel: () => ui.closeOverlay(),
  refuel: () => doRefuel(),
  repair: () => doRepair(),
  sell: () => doSell(),
  upgrade: (track) => doUpgrade(track),
});

// ---------------------------------------------------------------- setup

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function startVoyage() {
  if (game.started) return;
  game.started = true;
  game.mode = 'space';
  game.log.add('voyage', 'Departed ' + home.station.name + ' aboard the survey ship Starfall.');
  game.log.add('voyage', 'Orders: catalogue the 7 Ancient Signals hidden across the sector.');
  ui.updateFeed(game.log);
}

function currentSystemOf(x, y) {
  let best = sector.systems[0];
  let bestD = Infinity;
  for (const s of sector.systems) {
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

// ---------------------------------------------------------------- input

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  game.keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (!game.started || game.over) return;
  if (k === 'escape') {
    if (ui.overlayOpen) ui.closeOverlay();
    else if (game.mode === 'map') game.mode = 'space';
    else if (ui.scanOpen) ui.hideScan();
    return;
  }
  if (ui.overlayOpen) return;
  if (k === 'm') game.mode = game.mode === 'map' ? 'space' : 'map';
  if (k === 'l') ui.openLog(game.log, game.stats);
  if (k === 'j') ui.openMissions(game.board, game.stats);
  if (k === 'e') interact();
  if (k === ' ') tryScanAtCursor();
});

window.addEventListener('keyup', (e) => game.keys.delete(e.key.toLowerCase()));

canvas.addEventListener('mousemove', (e) => {
  game.mouse.x = e.clientX;
  game.mouse.y = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (!game.started || game.over || ui.overlayOpen) return;
  if (game.mode === 'map') {
    mapClick(e.clientX, e.clientY);
    return;
  }
  if (game.mode !== 'space') return;
  const wx = game.cam.x + e.clientX;
  const wy = game.cam.y + e.clientY;
  const planet = planetAt(wx, wy);
  if (planet) {
    game.selected = planet;
    if (dist(game.ship.x, game.ship.y, planet.x, planet.y) <= game.ship.scanRange() + planet.radius) {
      startScan(planet);
    } else {
      game.course = planet;
      game.log.add('nav', 'Course laid in for ' + planet.name + ' — too far to scan yet.');
      ui.updateFeed(game.log);
    }
  }
});

function planetAt(wx, wy) {
  let best = null;
  let bestD = 90;
  for (const p of sector.planets) {
    const d = dist(wx, wy, p.x, p.y);
    if (d < p.radius + 46 && d < bestD + p.radius) { best = p; bestD = d; }
  }
  return best;
}

function tryScanAtCursor() {
  if (game.mode !== 'space') return;
  const planet = planetAt(game.mouse.wx, game.mouse.wy) || nearestPlanet(game.ship.scanRange());
  if (planet) {
    game.selected = planet;
    startScan(planet);
  }
}

function nearestPlanet(range) {
  let best = null;
  let bestD = range;
  for (const p of sector.planets) {
    const d = dist(game.ship.x, game.ship.y, p.x, p.y) - p.radius;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function nearestStation() {
  const s = game.currentSystem.station;
  if (!s) return null;
  return dist(game.ship.x, game.ship.y, s.x, s.y) <= DOCK_RANGE ? s : null;
}

/** The E key: dock, land, or return to orbit, by context. */
function interact() {
  if (game.mode === 'surface') {
    returnToOrbit();
    return;
  }
  if (game.mode !== 'space') return;
  if (nearestStation()) {
    ui.openStation(game.currentSystem.station, game.ship, game.hold, game.board, game.stats);
    return;
  }
  const planet = nearestPlanet(LAND_RANGE);
  if (planet && planet.scanned && PLANET_TYPES[planet.type].landable) {
    game.selected = planet;
    landOnPlanet();
  }
}

// ---------------------------------------------------------------- scanning

function startScan(planet) {
  if (planet.scanned || game.scanAnim) return;
  game.scanAnim = { planet, progress: 0 };
}

function completeScan(planet) {
  planet.scanned = true;
  planet.systemName = sector.systems[planet.systemId].name;
  game.stats.planetsScanned++;
  game.stats.typesScanned.add(planet.type);
  const type = PLANET_TYPES[planet.type];
  game.log.add('scan', `Scanned ${planet.name}: ${type.label}, danger ${DANGER_WORDS[planet.danger].toLowerCase()}, ${planet.resources} units of ${RESOURCES[type.yieldKind].label.toLowerCase()}.`);
  if (planet.signalHere) {
    game.log.add('discovery', `A patterned signal pulses beneath ${planet.name}'s surface — an Ancient Signal sleeps here.`);
    ui.toast('SIGNAL TRACED', planet.name + ' — an Ancient Signal sleeps below', true);
  }
  ui.updateFeed(game.log);
  ui.showScan(planet, dist(game.ship.x, game.ship.y, planet.x, planet.y) <= LAND_RANGE + planet.radius);
}

// ---------------------------------------------------------------- surface

function landOnPlanet() {
  const planet = game.selected;
  if (!planet || !PLANET_TYPES[planet.type].landable) return;
  game.mode = 'surface';
  game.surfacePlanet = planet;
  game.rover = new Rover();
  game.hazardTimer = 4;
  if (!planet.landed) {
    planet.landed = true;
    game.stats.planetsLanded++;
    if (planet.danger >= 2) game.stats.dangerLandings++;
  }
  game.log.add('voyage', `Rover away on ${planet.name} (${PLANET_TYPES[planet.type].label}). ${planet.sites.filter((s) => !s.found).length} sites ping on the ground scanner.`);
  ui.hideScan();
  ui.updateFeed(game.log);
}

function returnToOrbit() {
  game.log.add('voyage', `Rover recovered. The Starfall holds orbit over ${game.surfacePlanet.name}.`);
  game.surfacePlanet = null;
  game.mode = 'space';
  ui.updateFeed(game.log);
}

function collectSite(site) {
  const planet = game.surfacePlanet;
  const type = PLANET_TYPES[planet.type];
  site.found = true;
  const rng = new Rng(planet.seed ^ (site.x * 1e5 | 0) ^ 0xc011ec7);
  if (site.kind === 'signal') {
    planet.signalTaken = true;
    game.stats.signalsFound++;
    game.log.discover('Ancient Signal ' + game.stats.signalsFound + ' of 7', planet.name, 'A chord of patterned starlight, pressed into crystal', 'signal');
    ui.toast('ANCIENT SIGNAL ' + game.stats.signalsFound + ' / 7', 'Catalogued beneath ' + planet.name, true);
    if (game.stats.signalsFound >= 7) {
      setTimeout(() => endVoyage(true), 1400);
    }
  } else if (site.kind === 'ruins') {
    const got = game.hold.add('artifact', rng.int(1, 2));
    game.ship.credits += 25;
    game.stats.creditsEarned += 25;
    game.log.discover(site.name, planet.name, `Pre-human stonework; ${got} artifact(s) crated, survey bounty 25 cr`, 'ruins');
    ui.toast('DISCOVERY', site.name + ' — ' + planet.name, false);
  } else if (site.kind === 'lifeform') {
    const got = game.hold.add('organics', rng.int(2, 4));
    game.stats.samplesGathered += got;
    game.log.discover(site.name, planet.name, `Undocumented life, gently sampled: ${got} units of xeno organics`, 'life');
    ui.toast('NEW LIFE', site.name + ' — ' + planet.name, false);
  } else if (site.kind === 'wreck') {
    const salvage = rng.int(30, 70);
    game.ship.credits += salvage;
    game.stats.creditsEarned += salvage;
    const cells = game.hold.add('fuelcell', rng.int(1, 2));
    game.log.discover(site.name, planet.name, `Salvaged ${salvage} cr of parts and ${cells} fuel cell(s)`, 'wreck');
    ui.toast('SALVAGE', site.name + ' — ' + salvage + ' cr recovered', false);
  } else {
    const kind = site.kind === 'crystals' ? 'crystal' : type.yieldKind;
    const want = Math.min(rng.int(3, 6), Math.max(0, planet.resources));
    const got = game.hold.add(kind, want);
    planet.resources -= got;
    game.stats.samplesGathered += got;
    game.log.add('gather', `Gathered ${got} units of ${RESOURCES[kind].label.toLowerCase()} at ${site.name} (${planet.name}).`);
    if (got < want) ui.toast('HOLD FULL', 'The cargo hold can carry no more', false);
  }
  ui.updateFeed(game.log);
}

// ---------------------------------------------------------------- stations

function doRefuel() {
  const cost = game.ship.refuelCost();
  if (cost <= 0 || game.ship.credits < cost) return;
  game.ship.credits -= cost;
  game.ship.fuel = game.ship.maxFuel;
  game.log.add('station', `Refuelled at ${game.currentSystem.station.name} for ${cost} cr.`);
  ui.updateFeed(game.log);
}

function doRepair() {
  const cost = game.ship.repairCost();
  if (cost <= 0 || game.ship.credits < cost) return;
  game.ship.credits -= cost;
  game.ship.hull = game.ship.maxHull;
  game.log.add('station', `Hull repaired at ${game.currentSystem.station.name} for ${cost} cr.`);
  ui.updateFeed(game.log);
}

function doSell() {
  const gained = game.hold.sellAll(game.ship);
  if (gained <= 0) return;
  game.ship.credits += gained;
  game.stats.creditsEarned += gained;
  game.log.add('station', `Cargo sold at ${game.currentSystem.station.name} for ${gained} cr.`);
  ui.updateFeed(game.log);
}

function doUpgrade(track) {
  const cost = game.ship.upgradeCost(track);
  if (game.ship.level(track.id) >= 3 || game.ship.credits < cost) return;
  game.ship.credits -= cost;
  game.ship.applyUpgrade(track.id, game.hold);
  game.log.add('station', `${track.label} upgraded to level ${game.ship.level(track.id)} at ${game.currentSystem.station.name}.`);
  ui.updateFeed(game.log);
}

// ---------------------------------------------------------------- galaxy map

function mapClick(mx, my) {
  const w = canvas.width;
  const h = canvas.height;
  const scale = Math.min(w, h) / 9800;
  const ox = w / 2 - 4500 * scale;
  const oy = h / 2 - 4500 * scale;
  for (const s of sector.systems) {
    const sx = ox + s.x * scale;
    const sy = oy + s.y * scale;
    if (dist(mx, my, sx, sy) > 26) continue;
    if (s.id === game.currentSystem.id) { game.mode = 'space'; return; }
    if (systemState(s, game.stats.signalsFound) === 'locked') {
      ui.toast('SYSTEM LOCKED', s.name + ' lies beyond the Choir Veil — catalogue 3 Ancient Signals to chart a course', false);
      return;
    }
    const cost = jumpCost(game.currentSystem, s);
    if (game.ship.fuel < cost) {
      ui.toast('NOT ENOUGH FUEL', 'The jump to ' + s.name + ' needs ' + cost + ' fuel', false);
      return;
    }
    game.ship.fuel -= cost;
    game.currentSystem = s;
    if (!s.visited) {
      s.visited = true;
      game.stats.systemsVisited++;
    }
    game.ship.x = s.x + 230;
    game.ship.y = s.y + 90;
    game.ship.vx = 0;
    game.ship.vy = 0;
    game.course = null;
    game.log.add('nav', `Jumped to ${s.name} (−${cost} fuel). ${s.planets.length} worlds on the scope.`);
    ui.updateFeed(game.log);
    game.mode = 'space';
    return;
  }
}

// ---------------------------------------------------------------- random events

/**
 * Deep space is not empty. Every so often something finds the Starfall:
 * a solar storm to ride out, a stranger's distress beacon, or a derelict
 * drifting with her cargo intact. Events are seeded off the ship's clock
 * so a run stays deterministic in structure, varied in timing.
 */
function updateEvents(dt) {
  const ev = game.events;
  if (ev.active) {
    if (ev.active.kind === 'storm') {
      // The storm chews at the hull until it passes; shields help.
      game.ship.hull = clamp(game.ship.hull - 1.5 * dt * game.ship.damageFactor(), 0, game.ship.maxHull);
      if (game.t >= ev.active.until) {
        ev.active = null;
        game.stats.eventsSurvived++;
        game.log.add('voyage', 'The solar storm breaks. The Starfall sails on, scorched but whole.');
        ui.updateFeed(game.log);
      }
    }
    return;
  }
  ev.nextAt -= dt;
  if (ev.nextAt > 0) return;
  ev.nextAt = 55 + Math.random() * 50;
  const roll = Math.random();
  if (roll < 0.34) {
    ev.active = { kind: 'storm', until: game.t + 12 };
    game.log.add('danger', 'WARNING — a solar storm is breaking over ' + game.currentSystem.name + '. Hull integrity falling.');
    ui.toast('SOLAR STORM', 'Radiation front inbound — ride it out', false);
  } else if (roll < 0.67) {
    spawnBeacon('distress');
    game.log.add('discovery', 'A distress beacon crackles on the emergency band, close by. Someone is asking for help.');
    ui.toast('DISTRESS BEACON', 'A survivor pod drifts nearby — investigate', false);
  } else {
    spawnBeacon('derelict');
    game.log.add('discovery', 'Long-range scope catches a drifting derelict, transponder dark, hold possibly intact.');
    ui.toast('DERELICT DRIFTING', 'An unmarked wreck tumbles nearby — salvage awaits', false);
  }
  ui.updateFeed(game.log);
}

/** Place an event point of interest a short flight from the ship. */
function spawnBeacon(kind) {
  const a = Math.random() * Math.PI * 2;
  const d = 420 + Math.random() * 260;
  game.beacon = {
    kind,
    x: clamp(game.ship.x + Math.cos(a) * d, 80, WORLD.w - 80),
    y: clamp(game.ship.y + Math.sin(a) * d, 80, WORLD.h - 80),
  };
}

/** Resolve a beacon the ship has flown to. */
function resolveBeacon() {
  const b = game.beacon;
  game.beacon = null;
  if (b.kind === 'distress') {
    const reward = 45 + Math.floor(Math.random() * 40);
    game.ship.credits += reward;
    game.stats.creditsEarned += reward;
    game.stats.eventsSurvived++;
    game.log.discover('Survivor Pod', game.currentSystem.name, `Crew of a lost survey skiff, grateful and generous: ${reward} cr in thanks`, 'rescue');
    ui.toast('RESCUE', 'Survivors recovered — ' + reward + ' cr in thanks', true);
  } else {
    const salvage = 55 + Math.floor(Math.random() * 60);
    const cells = game.hold.add('fuelcell', 2);
    game.ship.credits += salvage;
    game.stats.creditsEarned += salvage;
    game.stats.eventsSurvived++;
    game.log.discover('Drifting Derelict', game.currentSystem.name, `Hold breached and stripped: ${salvage} cr of salvage, ${cells} fuel cell(s)`, 'wreck');
    ui.toast('SALVAGE', 'Derelict stripped — ' + salvage + ' cr', false);
  }
  ui.updateFeed(game.log);
}

// ---------------------------------------------------------------- endings

function endVoyage(win) {
  if (game.over) return;
  game.over = true;
  game.mode = 'end';
  ui.showEnd(win, game.stats, game.log);
}

// ---------------------------------------------------------------- update

function thrustInput() {
  const k = game.keys;
  return {
    tx: (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0),
    ty: (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0),
    brake: k.has('shift'),
  };
}

function update(dt) {
  game.t += dt;
  game.log.tick(dt * 0.015);
  game.mouse.wx = game.cam.x + game.mouse.x;
  game.mouse.wy = game.cam.y + game.mouse.y;
  const paused = ui.overlayOpen || game.mode === 'map' || game.mode === 'end' || !game.started;

  if (!paused && game.mode === 'space') updateSpace(dt);
  if (!paused && game.mode === 'surface') updateSurface(dt);

  // Scan animation runs even while the panel is open.
  if (game.scanAnim) {
    game.scanAnim.progress += dt / 0.9;
    if (game.scanAnim.progress >= 1) {
      completeScan(game.scanAnim.planet);
      game.scanAnim = null;
    }
  }
  // Mission payouts.
  game.missionTimer += dt;
  if (game.missionTimer > 0.5 && game.started && !game.over) {
    game.missionTimer = 0;
    for (const m of game.board.newlyCompleted(game.stats)) {
      game.board.claim(m);
      game.ship.credits += m.reward;
      game.stats.creditsEarned += m.reward;
      game.log.add('mission', `Mission complete: ${m.title} — ${m.reward} cr paid by Deep Survey Command.`);
      ui.toast('MISSION COMPLETE', m.title + '  ·  +' + m.reward + ' cr', false);
    }
    ui.updateFeed(game.log);
  }
  // Camera follows the ship in space; on the surface it rests.
  if (game.mode === 'space' || game.mode === 'title') {
    game.cam.x = clamp(game.ship.x - canvas.width / 2, 0, Math.max(0, WORLD.w - canvas.width));
    game.cam.y = clamp(game.ship.y - canvas.height / 2, 0, Math.max(0, WORLD.h - canvas.height));
  }
  // Particles always settle.
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) { game.particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function updateSpace(dt) {
  const ship = game.ship;
  ship.update(dt, thrustInput(), game.mouse.wx, game.mouse.wy);
  ship.x = clamp(ship.x, 30, WORLD.w - 30);
  ship.y = clamp(ship.y, 30, WORLD.h - 30);
  if (ship.thrusting && game.particles.length < 240) {
    const back = ship.angle + Math.PI;
    game.particles.push({
      x: ship.x + Math.cos(back) * 14,
      y: ship.y + Math.sin(back) * 14,
      vx: Math.cos(back + (Math.random() - 0.5) * 0.5) * 90 - ship.vx * 0.2,
      vy: Math.sin(back + (Math.random() - 0.5) * 0.5) * 90 - ship.vy * 0.2,
      life: 0.55, maxLife: 0.55, size: 3.2, color: '#59c8ff',
    });
  }
  game.currentSystem = currentSystemOf(ship.x, ship.y);
  updateEvents(dt);
  if (game.beacon && dist(ship.x, ship.y, game.beacon.x, game.beacon.y) < 64) resolveBeacon();
  // Star heat.
  const sys = game.currentSystem;
  if (dist(ship.x, ship.y, sys.x, sys.y) < sys.starRadius + 20) {
    if (ship.hurt(16 * dt * 4)) { /* continuous burn handled below */ }
    ship.hull = clamp(ship.hull - 10 * dt * ship.damageFactor(), 0, ship.maxHull);
    pushOut(ship, sys.x, sys.y, sys.starRadius + 26);
  }
  // Planet bodies are solid.
  for (const p of sys.planets) {
    if (dist(ship.x, ship.y, p.x, p.y) < p.radius + 14) pushOut(ship, p.x, p.y, p.radius + 16);
  }
  // Asteroid strikes.
  for (const field of sys.fields) {
    for (const rock of field.rocks) {
      const rx = field.x + rock.dx;
      const ry = field.y + rock.dy;
      if (dist(ship.x, ship.y, rx, ry) < rock.r + 13) {
        const taken = ship.hurt(9);
        if (taken > 0) {
          game.log.add('danger', `Asteroid strike in ${sys.name} — hull takes ${taken.toFixed(0)} damage.`);
          ui.updateFeed(game.log);
        }
        pushOut(ship, rx, ry, rock.r + 18);
      }
    }
  }
  // Context prompt.
  updatePrompt();
  // Endings.
  if (ship.hull <= 0) endVoyage(false);
  if (ship.fuel <= 0 && ship.speed() < 4) endVoyage(false);
}

function pushOut(ship, cx, cy, radius) {
  const d = dist(ship.x, ship.y, cx, cy) || 1;
  ship.x = cx + ((ship.x - cx) / d) * radius;
  ship.y = cy + ((ship.y - cy) / d) * radius;
  ship.vx *= 0.4;
  ship.vy *= 0.4;
}

function updatePrompt() {
  const station = nearestStation();
  if (station) {
    ui.setPrompt('[E] Dock at ' + station.name + ' — fuel, repairs, trade, upgrades');
    return;
  }
  const planet = nearestPlanet(LAND_RANGE);
  if (planet) {
    if (!planet.scanned) ui.setPrompt('Click or press SPACE to scan ' + 'this world');
    else if (PLANET_TYPES[planet.type].landable) ui.setPrompt('[E] Land the rover on ' + planet.name);
    else ui.setPrompt(planet.name + ' — a gas giant; no surface to land on');
    return;
  }
  ui.setPrompt(null);
}

function updateSurface(dt) {
  const planet = game.surfacePlanet;
  const k = game.keys;
  const dir = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  game.rover.update(dt, dir);
  for (const site of planet.sites) {
    if (!site.found && Math.abs(game.rover.x - site.x) < 0.035) collectSite(site);
  }
  // Surface hazards gnaw at the ship waiting in orbit / the rover team.
  game.hazardTimer -= dt;
  if (game.hazardTimer <= 0) {
    game.hazardTimer = Math.max(2.2, 6.5 - planet.danger * 1.3);
    if (planet.danger >= 1 && Math.random() < 0.75) {
      const hazardName = { vent: 'a lava vent erupts', radiation: 'a radiation squall rolls in', storm: 'a storm front hits', blizzard: 'a blizzard white-out', heat: 'a heat shimmer buckles the ground', spores: 'spore clouds choke the filters' }[PLANET_TYPES[planet.type].hazard] || 'the surface turns hostile';
      const taken = game.ship.hurt(planet.danger * 2.2);
      if (taken > 0) {
        game.log.add('danger', `On ${planet.name}, ${hazardName} — expedition damage ${taken.toFixed(0)}.`);
        ui.updateFeed(game.log);
      }
    }
  }
  if (game.ship.hull <= 0) endVoyage(false);
}

// ---------------------------------------------------------------- drawing

function draw() {
  const w = canvas.width;
  const h = canvas.height;
  if (game.mode === 'surface' && game.surfacePlanet) {
    drawSurface(ctx, game.surfacePlanet, game.rover, game.t, w, h);
    drawSurfaceHud(w, h);
    drawVignette(ctx, w, h);
    return;
  }
  drawBackdrop(ctx, backdrop, game.cam, w, h, game.t);
  ctx.save();
  ctx.translate(-game.cam.x, -game.cam.y);
  const view = { x0: game.cam.x - 120, y0: game.cam.y - 120, x1: game.cam.x + w + 120, y1: game.cam.y + h + 120 };
  for (const sys of sector.systems) {
    for (const f of sys.fields) {
      if (f.x + f.radius > view.x0 && f.x - f.radius < view.x1 && f.y + f.radius > view.y0 && f.y - f.radius < view.y1) {
        drawAsteroidField(ctx, f, game.t);
      }
    }
    drawStar(ctx, sys, game.t);
    if (sys.station) drawStation(ctx, sys.station, game.t);
    for (const p of sys.planets) {
      if (p.x + p.radius * 2 > view.x0 && p.x - p.radius * 2 < view.x1 && p.y + p.radius * 2 > view.y0 && p.y - p.radius * 2 < view.y1) {
        drawPlanet(ctx, p, game.t, { selected: game.selected === p });
      }
    }
  }
  if (game.course) {
    ctx.strokeStyle = 'rgba(255,217,77,0.55)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(game.ship.x, game.ship.y);
    ctx.lineTo(game.course.x, game.course.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(game.course.x, game.course.y, game.course.radius + 22, 0, Math.PI * 2);
    ctx.stroke();
    if (dist(game.ship.x, game.ship.y, game.course.x, game.course.y) < game.course.radius + 30) game.course = null;
  }
  if (game.scanAnim) {
    const a = game.scanAnim;
    drawScanPulse(ctx, a.planet.x, a.planet.y, a.progress * game.ship.scanRange() * 0.6 + a.planet.radius, 1 - a.progress * 0.5);
  }
  if (game.beacon) {
    const b = game.beacon;
    const pulse = 0.5 + 0.5 * Math.sin(game.t * 3.4);
    ctx.strokeStyle = b.kind === 'distress' ? `rgba(255,150,90,${0.4 + pulse * 0.5})` : `rgba(190,200,215,${0.4 + pulse * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 20 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = b.kind === 'distress' ? '#ff965a' : '#c8d4e2';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.kind === 'distress' ? 'DISTRESS BEACON' : 'DERELICT', b.x, b.y - 34);
  }
  drawShip(ctx, game.ship, game.t, game.particles);
  ctx.restore();

  if (game.mode === 'map') {
    drawGalaxyMap(ctx, sector, game.currentSystem.id, game.stats.signalsFound, w, h, -1);
    drawMapHeader(w);
  } else if (game.started) {
    drawHud(w, h);
    if (game.events.active && game.events.active.kind === 'storm') {
      const flicker = 0.05 + 0.03 * Math.sin(game.t * 9);
      ctx.fillStyle = `rgba(255,120,40,${flicker})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,190,120,0.95)';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ SOLAR STORM — HULL INTEGRITY FALLING ⚠', w / 2, 76);
    }
  }
  drawVignette(ctx, w, h);
}

function drawHud(w, h) {
  const ship = game.ship;
  ctx.save();
  // Resource panel, top-left.
  ctx.fillStyle = 'rgba(4,10,24,0.78)';
  ctx.strokeStyle = 'rgba(125,249,255,0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(14, 14, 252, 118, 10);
  ctx.fill();
  ctx.stroke();
  drawBar(ctx, 26, 26, 228, 17, ship.fuel / ship.maxFuel, ship.fuel < 25 ? '#ff7d6b' : '#37b6f0', 'FUEL', Math.round(ship.fuel) + ' / ' + ship.maxFuel);
  drawBar(ctx, 26, 50, 228, 17, ship.hull / ship.maxHull, ship.hull < 30 ? '#ff7d6b' : '#57d977', 'HULL', Math.round(ship.hull) + ' / ' + ship.maxHull);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CREDITS  ' + ship.credits + ' cr', 26, 88);
  ctx.fillStyle = '#e6f6ff';
  ctx.fillText('CARGO  ' + game.hold.load() + ' / ' + game.hold.capacity, 26, 110);
  ctx.fillStyle = '#ffd94d';
  ctx.textAlign = 'right';
  ctx.fillText('SIGNALS ◆ ' + game.stats.signalsFound + ' / 7', 254, 110);
  // System name, top-center.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(230,246,255,0.95)';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(game.currentSystem.name, w / 2, 34);
  ctx.font = '11.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(170,205,235,0.85)';
  const state = systemState(game.currentSystem, game.stats.signalsFound);
  ctx.fillText('Danger ' + DANGER_WORDS[game.currentSystem.danger] + ' · ' + state.toUpperCase() + ' SYSTEM', w / 2, 52);
  // Controls hint, bottom-center.
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(170,205,235,0.8)';
  ctx.fillText('WASD thrust · Mouse aim · Click / SPACE scan · E land / dock · M galaxy map · L log · J missions', w / 2, h - 16);
  ctx.restore();
  drawMinimap(ctx, sector, ship, game.currentSystem, w - 164, h - 164, 150);
}

function drawSurfaceHud(w, h) {
  const planet = game.surfacePlanet;
  const type = PLANET_TYPES[planet.type];
  ctx.save();
  ctx.fillStyle = 'rgba(4,10,24,0.78)';
  ctx.strokeStyle = 'rgba(125,249,255,0.45)';
  ctx.beginPath();
  ctx.roundRect(14, 14, 300, 84, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e6f6ff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(planet.name + ' — ' + type.label, 26, 40);
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(170,205,235,0.9)';
  const left = planet.sites.filter((s) => !s.found).length;
  ctx.fillText('Sites remaining: ' + left + ' · Danger: ' + DANGER_WORDS[planet.danger], 26, 62);
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('CARGO ' + game.hold.load() + ' / ' + game.hold.capacity + ' · SIGNALS ◆ ' + game.stats.signalsFound + ' / 7', 26, 84);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230,246,255,0.9)';
  ctx.textAlign = 'center';
  ctx.fillText('◀ ▶ / A D — drive the rover · drive onto a glowing site to investigate · E — return to orbit', w / 2, h - 16);
  ctx.restore();
}

function drawMapHeader(w) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('GALAXY MAP — THE STARFALL SECTOR', w / 2, 44);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(190,225,250,0.9)';
  ctx.fillText('Click a system to jump (fuel by distance) · ■ station · M or Esc to close', w / 2, 66);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = '#7df9ff';
  ctx.fillText('● AVAILABLE', w / 2 - 260, 92);
  ctx.fillStyle = '#ff9a5c';
  ctx.fillText('● DANGEROUS', w / 2 - 130, 92);
  ctx.fillStyle = '#8dff9a';
  ctx.fillText('● EXPLORED', w / 2 + 10, 92);
  ctx.fillStyle = '#5e6d80';
  ctx.fillText('● LOCKED', w / 2 + 130, 92);
  ctx.restore();
}

// ---------------------------------------------------------------- loop

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- screenshot staging

/** Mark every already-satisfied mission claimed, so staged scenes stay clean. */
function silenceMissions() {
  for (const m of MISSIONS) {
    const [have, goal] = m.progress(game.stats);
    if (have >= goal) game.board.claim(m);
  }
}

/** Stage a deterministic scene for the maker's screenshots (?shot=...). */
function stageShot(kind) {
  game.started = true;
  document.querySelector('.title-screen').classList.add('hidden');
  game.mode = 'space';
  game.log.add('voyage', 'Departed ' + home.station.name + ' aboard the survey ship Starfall.');
  game.log.add('voyage', 'Orders: catalogue the 7 Ancient Signals hidden across the sector.');
  const giant = sector.planets.find((p) => p.type === 'gasgiant' && p.systemId > 0) || sector.planets.find((p) => p.type === 'gasgiant');

  if (kind === 'cover') {
    const sys = sector.systems[giant.systemId];
    game.currentSystem = sys;
    sys.visited = true;
    game.ship.x = giant.x - giant.radius - 118;
    game.ship.y = giant.y + 34;
    game.ship.vx = 42;
    game.ship.vy = -8;
    game.ship.fuel = 78;
    game.ship.hull = 92;
    game.ship.credits = 185;
    game.hold.goods.crystal = 6;
    game.hold.goods.ore = 4;
    game.stats.signalsFound = 2;
    game.stats.planetsScanned = 5;
    for (const p of sys.planets) {
      if (p !== giant) { p.scanned = true; p.systemName = sys.name; }
    }
    giant.scanned = true;
    giant.systemName = sys.name;
    game.selected = giant;
    game.log.discover('The Listening Arch', sys.planets[0].name, 'Pre-human stonework humming at 1420 MHz', 'ruins');
    game.log.discover('Glowcap Grove', sys.planets[1] ? sys.planets[1].name : sys.name, 'Bioluminescent fungi, gently sampled', 'life');
    game.log.add('scan', 'Scanned ' + giant.name + ': ringed gas giant, fuel-rich upper atmosphere.');
    game.scanAnim = { planet: giant, progress: 0.45 };
    silenceMissions();
    ui.showScan(giant, false);
    ui.toast('DISCOVERY', 'The Listening Arch — ' + sys.name, false);
  }

  if (kind === 'map') {
    game.stats.signalsFound = 2;
    game.stats.systemsVisited = 4;
    game.stats.planetsScanned = 11;
    game.stats.planetsLanded = 3;
    for (const s of sector.systems.slice(0, 3)) {
      s.visited = true;
      for (const p of s.planets) { p.scanned = true; p.systemName = s.name; }
    }
    sector.systems[3].visited = true;
    game.mode = 'map';
    silenceMissions();
  }

  if (kind === 'surface') {
    const rich = (p) => PLANET_TYPES[p.type].landable && p.sites.some((s) => s.kind === 'ruins') && p.sites.some((s) => s.kind === 'crystals');
    const host = sector.planets.find((p) => p.type === 'desert' && rich(p))
      || sector.planets.find((p) => p.type === 'crystal' && rich(p))
      || sector.planets.find(rich)
      || sector.planets.find((p) => PLANET_TYPES[p.type].landable);
    host.scanned = true;
    host.systemName = sector.systems[host.systemId].name;
    host.landed = true;
    game.surfacePlanet = host;
    game.mode = 'surface';
    game.stats.planetsLanded = 2;
    game.stats.signalsFound = 1;
    const crystals = host.sites.find((s) => s.kind === 'crystals');
    if (crystals) crystals.found = true;
    game.hold.goods.crystal = 5;
    game.rover.x = 0.47;
    game.rover.facing = 1;
    silenceMissions();
    game.log.discover('Starshard Seam', host.name, 'Crystals crated for the hold', 'crystals');
    game.log.add('voyage', 'Rover away on ' + host.name + ' (' + PLANET_TYPES[host.type].label + ').');
    ui.toast('DISCOVERY', 'Starshard Seam — crystals crated', false);
  }

  if (kind === 'log') {
    game.stats.signalsFound = 5;
    game.stats.planetsScanned = 14;
    game.stats.planetsLanded = 6;
    game.stats.systemsVisited = 5;
    game.stats.creditsEarned = 740;
    game.log.discover('Ancient Signal 5 of 7', 'Threnody', 'A chord of patterned starlight, pressed into crystal', 'signal');
    game.log.discover('The Listening Arch', 'Anthem A', 'Pre-human stonework humming at 1420 MHz', 'ruins');
    game.log.discover('Glowcap Grove', 'Juniper C', 'Bioluminescent fungi, gently sampled', 'life');
    game.log.discover('Derelict Colony Ark', 'Sable B', 'Salvaged 64 cr of parts and 2 fuel cells', 'wreck');
    game.log.discover('Whisper Reef', 'Iris D', 'Undocumented life singing below the ice', 'life');
    game.log.discover('Sunken Obelisk', 'Garnet A', 'An obelisk older than its star', 'ruins');
    game.log.add('mission', 'Mission complete: Signal Hunter — 200 cr paid by Deep Survey Command.');
    game.log.add('station', 'Cargo sold at Ondine Reach Station for 212 cr.');
    game.ship.credits = 265;
    silenceMissions();
    ui.openLog(game.log, game.stats);
  }
  ui.updateFeed(game.log);
}

if (game.shotMode) stageShot(game.shotMode);
requestAnimationFrame(frame);
if (game.shotMode) {
  setTimeout(() => { window.__shotReady = true; }, 350);
}

window.__game = game;
