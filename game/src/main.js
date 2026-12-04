// main.js — Starfall Odyssey: game loop, input, screens and screenshot scenes.
// Owns the game state machine (title → map → flight → surface → victory /
// game over) and wires the canvas (render.js) to the panels (ui.js). The
// world is deterministic: one fixed seed, one fixed galaxy.

import { buildSector, findPlanet, SIGNAL_TOTAL, RESOURCE_KINDS, PLANET_TYPES } from './world.js';
import { makeRng } from './rng.js';
import {
  newShip, stepShip, damageHull, addCargo, buyUpgrade, canBuyUpgrade,
  jumpFuelCost, cargoUsed,
} from './ship.js';
import { newLogState, addLogEntry, newlyCompletedMissions, logDate } from './log.js';
import { drawFlight, drawSurface, drawGalaxyMap, drawRadar, drawBackground, drawPlanet, drawShip } from './render.js';
import * as ui from './ui.js';

const W = 1280;
const H = 720;
const STATION_POS = { x: 330, y: -260 };
const RADIATION_POS = { x: -420, y: 320 };

const canvas = document.getElementById('cv');
const ctx = canvas.getContext('2d');
const radarCanvas = document.getElementById('radarCanvas');
const radarCtx = radarCanvas.getContext('2d');

/** World position of a planet at time `t` (system centre is 0,0). */
function planetPos(p, t) {
  const a = p.orbitAngle + t * p.orbitSpeed;
  return [Math.cos(a) * p.orbitR, Math.sin(a) * p.orbitR];
}

function makeState() {
  const sector = buildSector();
  return {
    sector,
    system: sector.systems[0],
    ship: newShip(),
    log: newLogState(),
    screen: 'title', // title | flight | surface | map | victory | gameover
    overlay: null, // scan | shop | missions | inv | logscreen | null
    input: { thrust: false, left: false, right: false, brake: false },
    keys: {},
    time: 0,
    courseTarget: null,
    scannedPlanet: null,
    selectedSystem: null,
    landedPlanet: null,
    roverX: 300,
    surfaceFeatures: [],
    scanPulse: 0,
    scanCooldown: 0,
    asteroidFieldsSurvived: 0,
    treasuresFound: 0,
    paidMissions: new Set(),
    nearStation: false,
    inRadiation: false,
    shotMode: null,
    frozenTime: 14,
    gameOverReason: '',
    actions: {},
  };
}

const state = makeState();

/* ------------------------------ screens ------------------------------ */

function startJourney() {
  state.screen = 'flight';
  ui.showScreen('game');
  ui.hidePanels();
  state.overlay = null;
  ui.updateHUD(state);
  ui.renderLogDock(state);
  ui.showToast('Welcome to the Aurora Gate system, Captain. Scan a planet (click it) to begin.');
}

function openMap() {
  state.screen = 'map';
  state.selectedSystem = state.system;
  ui.showMap(state);
}

function closeMap() {
  state.screen = 'flight';
  ui.hidePanels();
  state.overlay = null;
}

function openLogScreen() {
  ui.renderLogScreen(state);
  $('logScreen').classList.remove('hidden');
  state.overlay = 'logscreen';
}

function closeOverlays() {
  ui.hidePanels();
  state.overlay = null;
  if (state.screen === 'map') state.screen = 'flight';
}

/* --------------------------- flight mechanics ------------------------ */

function nearestPlanet(maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const p of state.system.planets) {
    const [px, py] = planetPos(p, state.time);
    const d = Math.hypot(px - state.ship.x, py - state.ship.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function tryScan() {
  if (state.scanCooldown > 0) return;
  const p = nearestPlanet(state.ship.scanRange + 80);
  if (!p) {
    ui.showToast('No planet in scan range — fly closer, or upgrade your scanner.');
    return;
  }
  state.scanCooldown = 1.2;
  state.scanPulse = 1;
  p.scanned = true;
  state.scannedPlanet = p;
  ui.showScan(state, p);
  state.overlay = 'scan';
  if (p.signal && !p.discovered) {
    ui.showToast('◈ Strange readings… an Ancient Signal is here. Land to investigate!');
  }
}

function tryLand() {
  const p = nearestPlanet(140);
  if (!p || !p.scanned) {
    ui.showToast('Fly close to a scanned planet and press E to land.');
    return;
  }
  enterSurface(p);
}

function enterSurface(planet) {
  state.landedPlanet = planet;
  state.screen = 'surface';
  state.roverX = 300;
  $('hints').classList.add('hidden');
  const rngSeed = planet.surfaceSeed;
  // Deterministic feature layout from the planet's seed.
  let s = rngSeed;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const features = [];
  const kinds = ['crystal', 'crystal', 'crystal', 'ruin', 'ruin'];
  for (let i = 0; i < 5; i++) {
    features.push({
      kind: kinds[i],
      x: 180 + next() * 900,
      y: 618,
      collected: false,
    });
  }
  if (planet.signal && !planet.discovered) {
    features.push({ kind: 'signal', x: 640, y: 618, collected: false });
  }
  state.surfaceFeatures = features;
  ui.hidePanels();
  $('surfaceBar').classList.remove('hidden');
  $('surfacePlanet').textContent = `${planet.name} — ${PLANET_TYPES[planet.type].label}`;
  state.overlay = null;
  ui.showToast(`Landed on ${planet.name}. Drive the rover with A / D and collect what glows.`);
}

function collectFeature(f) {
  if (f.collected) return;
  f.collected = true;
  const kind = f.kind === 'ruin' ? 'gold' : f.kind === 'signal' ? 'crystal' : 'crystal';
  const gained = f.kind === 'signal' ? 0 : addCargo(state.ship, kind, f.kind === 'ruin' ? 6 : 4);
  state.log.resourcesGathered += gained;
  if (f.kind === 'ruin') state.treasuresFound++;
  if (f.kind === 'signal') {
    const planet = state.landedPlanet;
    planet.discovered = true;
    state.log.signalsFound++;
    state.log.planetsDiscovered.add(planet.id);
    state.ship.credits += 500;
    addLogEntry(state.log, `Ancient Signal ${state.log.signalsFound} — ${planet.name}`,
      `The signal was real. An old machine, still singing. +500 credits.`, 'signal');
    ui.showBanner('Major Discovery!', `Ancient Signal ${state.log.signalsFound} Found!`, '◉ +500  ★ +100 XP  ◈ +1');
    ui.renderLogDock(state);
    checkMissions();
    if (state.log.signalsFound >= SIGNAL_TOTAL) {
      setTimeout(() => victory(), 1800);
    }
    return;
  }
  const reward = f.kind === 'ruin' ? 150 : 120;
  state.ship.credits += reward;
  ui.showBanner('Discovery!', f.kind === 'ruin' ? 'Ancient Ruins' : 'Crystal Cluster', `◉ +${reward} Credits`);
  ui.updateHUD(state);
}

function returnToOrbit() {
  const planet = state.landedPlanet;
  if (planet && !planet.discovered) {
    planet.discovered = true;
    state.log.planetsDiscovered.add(planet.id);
    if (planet.type === 'gas') state.log.gasGiantsVisited++;
    const typeNames = { gas: 'Gas Giant', ice: 'Ice World', lava: 'Volcanic World', ocean: 'Ocean World', desert: 'Desert World', crystal: 'Crystal World' };
    addLogEntry(state.log, `Discovered: ${planet.name}`,
      `${typeNames[planet.type]} — ${planet.resources.join(', ')}.`, 'planet');
    ui.renderLogDock(state);
    checkMissions();
  }
  state.screen = 'flight';
  state.landedPlanet = null;
  $('surfaceBar').classList.add('hidden');
  $('hints').classList.remove('hidden');
  ui.updateHUD(state);
  ui.showToast(`Back in orbit around ${planet ? planet.name : 'the system'}. The log is updated.`);
}

function travelTo(sys) {
  if (sys.state === 'locked') {
    ui.showToast('🔒 That system is locked. Find 4 Ancient Signals to open it.');
    return;
  }
  if (sys.id === state.ship.systemId) return;
  const cost = jumpFuelCost(state.system, sys);
  if (state.ship.fuel < cost) {
    ui.showToast(`Not enough fuel to jump there (needs ⛽ ${cost}). Refuel at an outpost.`);
    return;
  }
  state.ship.fuel -= cost;
  state.ship.systemId = sys.id;
  state.system = sys;
  state.ship.x = 0;
  state.ship.y = 220;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = -Math.PI / 2;
  sys.explored = true;
  state.courseTarget = null;
  closeMap();
  ui.updateHUD(state);
  ui.showToast(`Jumped to the ${sys.name} system. ⛽ -${cost}`);
  if (sys.state === 'locked') sys.state = 'available';
  if (state.log.signalsFound >= 4) {
    const far = state.sector.systems[8];
    if (far.state === 'locked') {
      far.state = 'dangerous';
      ui.showBanner('New System Unlocked!', 'The Far Signal is open — the last signals wait there.', '');
    }
  }
}

function checkMissions() {
  for (const m of newlyCompletedMissions(state, state.paidMissions)) {
    state.paidMissions.add(m.id);
    state.ship.credits += m.reward;
    ui.showBanner('Mission Complete!', m.title, `◉ +${m.reward.toLocaleString('en-US')} Credits`);
  }
  ui.updateHUD(state);
}

function victory() {
  state.screen = 'victory';
  ui.showVictory(state);
}

function gameOver(reason) {
  state.gameOverReason = reason;
  state.screen = 'gameover';
  ui.showGameOver(state, reason);
}

/* ------------------------------ update ------------------------------- */

function updateFlight(dt) {
  const ship = state.ship;
  stepShip(ship, state.input, dt);
  state.scanCooldown = Math.max(0, state.scanCooldown - dt);
  state.scanPulse = Math.max(0, state.scanPulse - dt * 0.8);

  // Station proximity: refuel / repair / shop.
  const sd = Math.hypot(ship.x - STATION_POS.x, ship.y - STATION_POS.y);
  state.nearStation = sd < 240;
  if (state.nearStation && ship.fuel < ship.fuelMax) {
    ship.fuel = Math.min(ship.fuelMax, ship.fuel + 6 * dt);
  }

  // Asteroid collisions. Positions come from the same seeded sequence
  // render.js draws them from, so what you see is what hits you.
  if (state.system.asteroids) {
    const rng = makeRng(99);
    for (let i = 0; i < 14; i++) {
      const ax = (rng() - 0.5) * 900 + 260;
      const ay = (rng() - 0.5) * 700 - 40;
      const d = Math.hypot(ship.x - ax, ship.y - ay);
      if (d < 26) {
        damageHull(ship, 20 * dt);
        ship.vx *= -0.4;
        ship.vy *= -0.4;
        if (Math.random() < 0.02) ui.showToast('☄️ Asteroid impact! Hull damaged.');
      }
    }
  }

  // Radiation zone drains hull.
  const rd = Math.hypot(ship.x - RADIATION_POS.x, ship.y - RADIATION_POS.y);
  state.inRadiation = state.system.radiation && rd < 150;
  if (state.inRadiation) {
    damageHull(ship, 3 * dt);
  }

  // End conditions.
  if (ship.hull <= 0) {
    gameOver('Your ship has been destroyed!');
    return;
  }
  if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 5) {
    if (!state.nearStation) {
      gameOver('Out of fuel, adrift in the dark.');
      return;
    }
  }
  checkMissions();
}

function updateSurface(dt) {
  const speed = 180;
  if (state.keys['a'] || state.keys['arrowleft']) state.roverX -= speed * dt;
  if (state.keys['d'] || state.keys['arrowright']) state.roverX += speed * dt;
  state.roverX = Math.max(90, Math.min(W - 90, state.roverX));
  // Auto-collect anything the rover drives over (not in staged shots).
  if (!state.shotMode) {
    for (const f of state.surfaceFeatures) {
      if (!f.collected && Math.abs(f.x - state.roverX) < 46) collectFeature(f);
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, 0.016);
  if (!state.shotMode) state.time += dt;
  const t = state.shotMode ? state.frozenTime : state.time;

  if (state.screen === 'flight') updateFlight(dt);
  else if (state.screen === 'surface') updateSurface(dt);

  // Draw the scene.
  ctx.clearRect(0, 0, W, H);
  if (state.screen === 'title') {
    drawBackground(ctx, W, H, t);
    // A hero planet and the ship on the title backdrop.
    const hero = state.sector.systems[1].planets.find((p) => p.type === 'gas') || state.sector.systems[1].planets[0];
    drawPlanet(ctx, { ...hero, size: 150 }, W * 0.74, H * 0.40, t);
    drawShip(ctx, W * 0.30, H * 0.58, -0.6, t, true);
  } else if (state.screen === 'map') {
    drawGalaxyMap(ctx, W, H, state.sector, state, t);
  } else if (state.screen === 'surface') {
    drawSurface(ctx, W, H, state, t);
  } else if (state.screen === 'victory' || state.screen === 'gameover') {
    drawBackground(ctx, W, H, t);
  } else {
    drawFlight(ctx, W, H, state, t);
  }

  // Radar in flight, hidden while a panel is open.
  if (state.screen === 'flight' && !state.overlay) {
    drawRadar(radarCtx, 75, 75, 62, state, t);
    radarCanvas.style.display = 'block';
  } else {
    radarCanvas.style.display = 'none';
  }
}

/* ------------------------------ input -------------------------------- */

function $(id) {
  return document.getElementById(id);
}

function keyName(e) {
  return e.key.toLowerCase();
}

window.addEventListener('keydown', (e) => {
  const k = keyName(e);
  state.keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  state.input.thrust = !!(state.keys['w'] || state.keys['arrowup']);
  state.input.left = !!(state.keys['a'] || state.keys['arrowleft']);
  state.input.right = !!(state.keys['d'] || state.keys['arrowright']);
  state.input.brake = !!(state.keys['s'] || state.keys['arrowdown']);

  if (k === 'e') {
    if (state.screen === 'flight') {
      if (state.overlay === 'scan' && state.scannedPlanet) tryLand();
      else tryScan();
    } else if (state.screen === 'surface') {
      const f = state.surfaceFeatures.find((x) => !x.collected && Math.abs(x.x - state.roverX) < 140);
      if (f) collectFeature(f);
    }
  }
  if (k === 'm') {
    if (state.screen === 'flight') openMap();
    else if (state.screen === 'map') closeMap();
  }
  if (k === 'l') {
    if (state.overlay === 'logscreen') closeOverlays();
    else openLogScreen();
  }
  if (k === 'i') {
    if (state.overlay === 'inv') closeOverlays();
    else {
      ui.showInventory(state);
      state.overlay = 'inv';
    }
  }
  if (k === 'u') {
    if (state.nearStation) {
      ui.showShop(state);
      state.overlay = 'shop';
    } else {
      ui.showToast('Dock at an outpost (⛽ marker) to use the Upgrade Shop.');
    }
  }
  if (k === 'escape') {
    if (state.screen === 'surface') returnToOrbit();
    else closeOverlays();
  }
  if (k === 'enter' && state.screen === 'title') startJourney();
});

window.addEventListener('keyup', (e) => {
  const k = keyName(e);
  state.keys[k] = false;
  state.input.thrust = !!(state.keys['w'] || state.keys['arrowup']);
  state.input.left = !!(state.keys['a'] || state.keys['arrowleft']);
  state.input.right = !!(state.keys['d'] || state.keys['arrowright']);
  state.input.brake = !!(state.keys['s'] || state.keys['arrowdown']);
});

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const cx = ((e.clientX - rect.left) / rect.width) * W;
  const cy = ((e.clientY - rect.top) / rect.height) * H;
  if (state.screen === 'flight') {
    const ship = state.ship;
    const wx = cx - W / 2 + ship.x;
    const wy = cy - H / 2 + ship.y;
    // Station?
    if (Math.hypot(wx - STATION_POS.x, wy - STATION_POS.y) < 60) {
      if (state.nearStation) {
        ui.showShop(state);
        state.overlay = 'shop';
      } else {
        ui.showToast('Fly to the outpost to dock and trade.');
      }
      return;
    }
    // Planet?
    let best = null;
    let bestD = 60;
    for (const p of state.system.planets) {
      const [px, py] = planetPos(p, state.time);
      const d = Math.hypot(px - wx, py - wy);
      if (d < bestD + p.size) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      const [px, py] = planetPos(best, state.time);
      const dist = Math.hypot(px - ship.x, py - ship.y);
      if (dist <= ship.scanRange + 80) {
        state.courseTarget = best;
        tryScan();
      } else {
        state.courseTarget = best;
        ui.showToast(`${best.name} is out of scan range — follow the gold course line.`);
      }
    }
  } else if (state.screen === 'map') {
    const mapX = 60;
    const mapY = 40;
    const mapW = W - 220;
    const mapH = H - 140;
    let best = null;
    let bestD = 46;
    for (const sys of state.sector.systems) {
      const x = mapX + sys.mx * mapW;
      const y = mapY + sys.my * mapH;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestD) {
        bestD = d;
        best = sys;
      }
    }
    if (best) ui.updateMapCard(state, best);
  } else if (state.screen === 'surface') {
    const f = state.surfaceFeatures.find((x) => !x.collected && Math.abs(x.x - cx) < 60);
    if (f) {
      state.roverX = Math.max(90, Math.min(W - 90, f.x));
      collectFeature(f);
    }
  }
});

/* --------------------------- buttons --------------------------------- */

function wireButtons() {
  $('btnStart').addEventListener('click', startJourney);
  $('btnHow').addEventListener('click', () => $('howto').classList.toggle('hidden'));
  $('btnMap').addEventListener('click', openMap);
  $('btnLog').addEventListener('click', openLogScreen);
  $('btnInv').addEventListener('click', () => {
    ui.showInventory(state);
    state.overlay = 'inv';
  });
  $('btnMissions').addEventListener('click', () => {
    ui.showMissions(state);
    state.overlay = 'missions';
  });
  $('btnShop').addEventListener('click', () => {
    if (state.nearStation) {
      ui.showShop(state);
      state.overlay = 'shop';
    } else {
      ui.showToast('Dock at an outpost (⛽ marker) to use the Upgrade Shop.');
    }
  });
  $('btnCloseScan').addEventListener('click', closeOverlays);
  $('btnExplore').addEventListener('click', () => {
    if (state.scannedPlanet) {
      closeOverlays();
      tryLand();
    }
  });
  $('btnAddLog').addEventListener('click', () => {
    if (state.scannedPlanet && !state.scannedPlanet.discovered) {
      state.scannedPlanet.discovered = true;
      state.log.planetsDiscovered.add(state.scannedPlanet.id);
      addLogEntry(state.log, `Scanned: ${state.scannedPlanet.name}`,
        `${PLANET_TYPES[state.scannedPlanet.type].label} — ${state.scannedPlanet.resources.join(', ')}.`, 'planet');
      ui.renderLogDock(state);
      checkMissions();
      ui.showToast(`${state.scannedPlanet.name} added to the Captain's Log.`);
    }
    closeOverlays();
  });
  $('btnCloseShop').addEventListener('click', closeOverlays);
  $('btnRefuel').addEventListener('click', () => {
    const ship = state.ship;
    const missing = Math.ceil(ship.fuelMax - ship.fuel);
    const cost = Math.ceil(missing * 0.5);
    if (missing <= 0) return ui.showToast('Fuel tank is already full.');
    if (ship.credits < cost) return ui.showToast(`Refuel costs ◉ ${cost} — not enough credits.`);
    ship.credits -= cost;
    ship.fuel = ship.fuelMax;
    ui.showShop(state);
    ui.updateHUD(state);
    ui.showToast(`Refuelled. ◉ -${cost}`);
  });
  $('btnRepair').addEventListener('click', () => {
    const ship = state.ship;
    const missing = Math.ceil(ship.hullMax - ship.hull);
    const cost = Math.ceil(missing * 0.5);
    if (missing <= 0) return ui.showToast('Hull is already at full strength.');
    if (ship.credits < cost) return ui.showToast(`Repairs cost ◉ ${cost} — not enough credits.`);
    ship.credits -= cost;
    ship.hull = ship.hullMax;
    ui.showShop(state);
    ui.updateHUD(state);
    ui.showToast(`Hull repaired. ◉ -${cost}`);
  });
  $('btnCloseMissions').addEventListener('click', closeOverlays);
  $('btnCloseInv').addEventListener('click', closeOverlays);
  $('btnSell').addEventListener('click', () => ui.sellInventory(state));
  $('btnCloseMap').addEventListener('click', closeMap);
  $('mapExploreBtn').addEventListener('click', () => {
    if (state.selectedSystem) travelTo(state.selectedSystem);
  });
  $('btnCloseLog').addEventListener('click', closeOverlays);
  $('btnReturnOrbit').addEventListener('click', returnToOrbit);
  $('btnCollect').addEventListener('click', () => {
    const f = state.surfaceFeatures.find((x) => !x.collected && Math.abs(x.x - state.roverX) < 140);
    if (f) collectFeature(f);
    else ui.showToast('Drive the rover (A / D) to a glowing feature to collect it.');
  });
  $('btnVictoryLog').addEventListener('click', () => {
    ui.showScreen('game');
    state.screen = 'flight';
    openLogScreen();
  });
  $('btnPlayAgain').addEventListener('click', () => window.location.reload());
  $('btnRetry').addEventListener('click', () => window.location.reload());
  $('btnMenu').addEventListener('click', () => window.location.reload());
  $('logDockToggle').addEventListener('click', () => $('logDock').classList.toggle('collapsed'));
}

/* ------------------------ screenshot scenes -------------------------- */

function fillDemoLog(entries) {
  for (const e of entries) {
    addLogEntry(state.log, e.title, e.text, e.kind);
  }
}

function setupShot(shot) {
  state.shotMode = shot;
  state.time = state.frozenTime;
  // Screenshot scenes are staged, not played: no mission banners or
  // credit grants while the camera is running.
  state.paidMissions = new Set(['signals', 'gas', 'resources', 'planets', 'asteroids', 'treasure']);
  ui.showScreen('game');
  $('hud').classList.remove('hidden');
  $('hints').classList.remove('hidden');

  if (shot === 'cover') {
    // Flight near a ringed gas giant, log full of discoveries.
    state.screen = 'flight';
    const gas = state.sector.systems.flatMap((s) => s.planets).find((p) => p.type === 'gas');
    const sys = state.sector.systems.find((s) => s.planets.includes(gas));
    state.system = sys;
    state.ship.systemId = sys.id;
    const [gx, gy] = planetPos(gas, state.frozenTime);
    // Put the ringed giant big on the left of the frame, the ship centre.
    state.ship.x = gx + 380;
    state.ship.y = gy - 40;
    state.ship.angle = -0.5;
    state.ship.fuel = 92;
    state.ship.hull = 100;
    state.ship.credits = 1240;
    gas.scanned = true;
    state.courseTarget = gas;
    state.log.signalsFound = 4;
    state.log.planetsDiscovered = new Set(['d1', 'd2', 'd3', 'd4']);
    fillDemoLog([
      { title: 'Ocean World', text: 'Discovered on sector B-7.', kind: 'planet' },
      { title: 'Ancient Ruins', text: 'Found mysterious ruins.', kind: 'ruin' },
      { title: 'Crystalline Planet', text: 'Rich in rare crystals.', kind: 'planet' },
      { title: 'Volcanic World', text: 'Active volcano detected.', kind: 'planet' },
    ]);
    ui.updateHUD(state);
    ui.renderLogDock(state);
    $('logDock').classList.remove('hidden');
    $('logDock').classList.remove('collapsed');
  } else if (shot === 'map') {
    state.screen = 'map';
    state.ship.fuel = 85;
    state.ship.hull = 100;
    state.ship.credits = 750;
    state.sector.systems[0].explored = true;
    state.sector.systems[1].explored = true;
    state.sector.systems[2].explored = true;
    state.selectedSystem = state.sector.systems[1];
    ui.updateHUD(state);
    ui.showMap(state);
    $('hud').classList.add('hidden');
    $('hints').classList.add('hidden');
  } else if (shot === 'surface') {
    const crystal = state.sector.systems.flatMap((s) => s.planets).find((p) => p.type === 'crystal');
    state.system = state.sector.systems.find((s) => s.planets.includes(crystal));
    state.ship.fuel = 70;
    state.ship.hull = 95;
    state.ship.credits = 1040;
    state.ship.cargo.crystal = 6;
    enterSurface(crystal);
    state.roverX = 150;
    state.surfaceFeatures[0].collected = true;
    state.log.signalsFound = 1;
    ui.showBanner('Discovery!', 'Crystal Cluster', '◉ +120 Credits');
    clearTimeout(ui.showBanner._t);
    ui.updateHUD(state);
    $('surfaceBar').classList.remove('hidden');
    $('toast').classList.add('hidden');
  } else if (shot === 'log') {
    state.screen = 'flight';
    state.ship.fuel = 100;
    state.ship.hull = 100;
    state.ship.credits = 5000;
    state.log.signalsFound = 7;
    state.log.planetsDiscovered = new Set(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']);
    fillDemoLog([
      { title: 'Ancient Signal 7 — The Far Signal', text: 'The last signal. The map is complete.', kind: 'signal' },
      { title: 'Ancient Signal 6 — Ember Deep', text: 'A machine older than the stars.', kind: 'signal' },
      { title: 'Ice Planet', text: 'Discovered: Ice Cores, Rare Minerals.', kind: 'planet' },
      { title: 'Volcanic World', text: 'Discovered: Lava Gems, Obsidian.', kind: 'planet' },
      { title: 'Ocean World', text: 'Discovered: Water Crystals, Kelp Pearls.', kind: 'planet' },
      { title: 'Desert Planet', text: 'Discovered: Gold Ore, Ancient Relics.', kind: 'planet' },
      { title: 'Terra Prime', text: 'Discovered on sector A-1. First world logged.', kind: 'planet' },
    ]);
    ui.updateHUD(state);
    ui.renderLogScreen(state);
    $('logScreen').classList.remove('hidden');
    $('logVictory').classList.remove('hidden');
    state.overlay = 'logscreen';
    $('hints').classList.add('hidden');
  }
}

/* ------------------------------ boot --------------------------------- */

function boot() {
  // Actions the UI panels call back into.
  state.actions.buyUpgrade = (key) => {
    if (buyUpgrade(state.ship, key)) {
      ui.showShop(state);
      ui.updateHUD(state);
      ui.showToast(`${SHIP_UPGRADES_NAME(key)} installed.`);
    } else {
      ui.showToast(canBuyUpgrade(state.ship, key) ? 'Cannot buy that right now.' : 'Not enough credits.');
    }
  };
  wireButtons();
  ui.updateHUD(state);
  ui.renderLogDock(state);
  // Debug hook for the headless play-test driver (not used by the game).
  window.__starfall = state;
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    setupShot(shot);
  } else {
    ui.showScreen('title');
  }
  requestAnimationFrame(frame);
}

function SHIP_UPGRADES_NAME(key) {
  const names = {
    hull: 'Stronger Hull', tank: 'More Fuel', scanner: 'Better Scanner',
    speed: 'Engine Power', shield: 'Shield Strength', cargo: 'Cargo Capacity',
    efficiency: 'Fuel Efficiency',
  };
  return names[key] || key;
}

boot();
