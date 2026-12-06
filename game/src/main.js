// main.js — Starfall Odyssey: the game state machine. Title, Galaxy
// Map, in-system flight and planetary surfaces; input from keyboard,
// mouse and the on-screen D-pad; scanning, docking, collecting, random
// deep-space events, missions and the win/lose conditions.

import { Rng } from './rng.js';
import { generateSector, systemState, jumpCost, PLANET_TYPES, SYSTEM_W, SYSTEM_H, SIGNALS_TOTAL } from './world.js';
import { Ship, UPGRADES } from './ship.js';
import { CaptainLog, MISSIONS, CHALLENGES, starDate } from './log.js';
import { renderTitle, renderMap, renderFlight, renderSurface, renderRadar, VIEW_W, VIEW_H, SURF_W } from './render.js';
import { UI, icon } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

class Game {
  constructor() {
    this.ui = new UI(document.getElementById('ui'), this);
    this.keys = new Set();
    this.touchInput = { up: false, down: false, left: false, right: false };
    this.panelOpen = false;
    this.docked = false;
    this.time = 0;
    this.lastTs = 0;
    this.initState();
    this.bindInput();
    const shot = new URLSearchParams(location.search).get('shot');
    if (shot) this.stageShot(shot);
    this.ui.syncState();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  initState() {
    this.sector = generateSector('starfall-odyssey-v3');
    this.ship = new Ship();
    this.log = new CaptainLog();
    this.stats = { signals: 0, gasGiants: 0, gathered: 0, worlds: 0, scanned: 0, farJumps: 0, salvages: 0, richest: 0, fields: 0, treasures: 0, speedRuns: 0 };
    this.claimed = new Set();
    this.state = 'title';
    this.sysIndex = 0;
    this.selectedSys = null;
    this.cam = { x: 0, y: 0 };
    this.surface = null;
    this.event = null;
    this.eventTimer = 16;
    this.rng = new Rng('runtime-' + Date.now());
    this.scanTarget = null;
    this.scanProgress = 0;
    this.activePlanet = null;
    this.nearestPlanet = null;
    this.nearStation = false;
    this.elapsed = 0;
    this.speedTimer = 0;
    this.edgeCounted = false;
    this.fieldsInside = null;
    this.rockHitAt = new Map();
    this.hazardTimer = 7;
    this.victoryShown = false;
    this.over = false;
    this.frozen = false;
    this.panelOpen = false;
    this.docked = false;
  }

  get currentSystem() {
    return this.sector.systems[this.sysIndex];
  }
  sysStateOf(sys) {
    return systemState(sys, this);
  }
  jumpCostTo(sys) {
    return jumpCost(this.currentSystem, sys);
  }

  // ---------- flow ----------
  start() {
    this.enterSystem(0);
    this.state = 'flight';
    this.ui.syncState();
    this.ui.toast('Starfall Odyssey', 'Find the 7 Ancient Signals. Good hunting, Captain.', 'signal');
  }

  enterSystem(index) {
    this.sysIndex = index;
    const sys = this.currentSystem;
    sys.visited = true;
    this.ship.x = sys.station ? sys.stationX : SYSTEM_W / 2;
    this.ship.y = (sys.station ? sys.stationY : SYSTEM_H / 2) + 330;
    this.ship.vx = 0;
    this.ship.vy = 0;
    this.ship.angle = -Math.PI / 2;
    this.event = null;
    this.eventTimer = this.rng.range(14, 22);
    this.speedTimer = 0;
    this.edgeCounted = false;
    this.fieldsInside = null;
    this.scanTarget = null;
    this.scanProgress = 0;
  }

  travel() {
    const target = this.selectedSys;
    if (!target || target === this.currentSystem) return;
    if (this.sysStateOf(target) === 'locked') return;
    const cost = this.jumpCostTo(target);
    if (this.ship.fuel < cost) {
      this.ui.toast('Not Enough Fuel', `This jump needs ${cost} fuel. Refuel at an outpost.`, 'fuel');
      return;
    }
    this.ship.fuel -= cost;
    if (target.tier === 'far') this.stats.farJumps = 1;
    this.enterSystem(target.id);
    this.state = 'flight';
    this.selectedSys = null;
    this.ui.syncState();
    this.ui.toast(target.name, target.station ? 'An outpost orbits here — dock to trade.' : 'New system. Scan the planets.', 'planet');
  }

  land(planet) {
    const first = !planet.landed;
    planet.landed = true;
    this.ship.fuel = Math.max(0, this.ship.fuel - 2);
    if (first) {
      this.stats.worlds++;
      if (planet.type === 'gasgiant') this.stats.gasGiants = 1;
    }
    this.surface = {
      planet,
      roverX: SURF_W * 0.32,
      dir: 1,
      camX: 0,
      nearSite: null,
      collectProgress: 0,
      collecting: false,
    };
    this.state = 'surface';
    this.docked = false;
    this.ui.syncState();
  }

  takeOff() {
    const planet = this.surface.planet;
    this.ship.x = planet.x + planet.radius + 90;
    this.ship.y = planet.y;
    this.ship.vx = 60;
    this.ship.vy = 0;
    this.surface = null;
    this.state = 'flight';
    this.ui.syncState();
  }

  dock() {
    this.docked = true;
    this.ui.stationTab = 'services';
    this.ui.stationPanel();
  }

  gameOver(reason) {
    if (this.over) return;
    this.over = true;
    this.ui.gameOverPanel(reason);
  }

  applyDamage(amount) {
    if (this.ship.damage(amount)) this.gameOver('Your hull broke apart in the dark between the stars.');
  }

  logDiscovery(planet, line) {
    this.log.add({ type: planet.type, planetId: planet.id, title: planet.name, line, date: starDate(this.elapsed) });
  }

  checkClaims() {
    this.stats.richest = Math.max(this.stats.richest, Math.floor(this.ship.credits));
    for (const m of MISSIONS) {
      if (!this.claimed.has(m.id) && (this.stats[m.metric] ?? 0) >= m.target) {
        this.claimed.add(m.id);
        this.ship.credits += m.reward;
        this.ui.toast('Mission Complete', `${m.title} · +${m.reward} cr`, 'trophy');
      }
    }
    for (const c of CHALLENGES) {
      const id = 'ch-' + c.id;
      if (!this.claimed.has(id) && (this.stats[c.metric] ?? 0) >= c.target) {
        this.claimed.add(id);
        this.ship.credits += c.reward;
        this.ui.toast('Challenge Complete', `${c.title} · +${c.reward} cr`, 'gauge');
      }
    }
  }

  // ---------- input ----------
  get input() {
    const k = this.keys;
    return {
      up: k.has('KeyW') || k.has('ArrowUp') || this.touchInput.up,
      down: k.has('KeyS') || k.has('ArrowDown') || this.touchInput.down,
      left: k.has('KeyA') || k.has('ArrowLeft') || this.touchInput.left,
      right: k.has('KeyD') || k.has('ArrowRight') || this.touchInput.right,
    };
  }

  bindInput() {
    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyE') this.contextPress();
      if (e.code === 'KeyM') {
        if (this.state === 'map') this.handleAction('returnToShip', {});
        else if (this.state === 'flight' || this.state === 'surface') this.handleAction('openMap', {});
      }
      if (e.code === 'KeyL' && !this.panelOpen) this.ui.logPanel();
      if (e.code === 'KeyI' && !this.panelOpen) this.ui.inventoryPanel();
      if (e.code === 'Escape') {
        if (this.panelOpen) this.handleAction('closePanel', {});
        else if (this.state === 'map') this.handleAction('returnToShip', {});
        else if (this.state === 'flight' || this.state === 'surface') this.ui.pausePanel();
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => this.onCanvasClick(e));
  }

  canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  onCanvasClick(e) {
    if (this.panelOpen || this.over) return;
    const p = this.canvasPos(e);
    if (this.state === 'map') {
      for (const sys of this.sector.systems) {
        const x = 90 + (sys.mx / 100) * 1100;
        const y = 92 + (sys.my / 100) * 520;
        if (Math.hypot(p.x - x, p.y - y) < 36) {
          this.selectedSys = sys;
          return;
        }
      }
      return;
    }
    if (this.state !== 'flight') return;
    const wx = p.x + this.cam.x;
    const wy = p.y + this.cam.y;
    for (const planet of this.currentSystem.planets) {
      if (Math.hypot(wx - planet.x, wy - planet.y) < planet.radius + 34) {
        const d = Math.hypot(this.ship.x - planet.x, this.ship.y - planet.y);
        if (planet.scanned) {
          this.activePlanet = planet;
          this.ui.scanPanel(planet);
        } else if (d <= this.ship.scanRange) {
          this.scanTarget = planet;
          this.scanProgress = 0.01;
        } else {
          this.ui.toast('Out of Scan Range', 'Fly closer to scan this world.', 'scan');
        }
        return;
      }
    }
  }

  contextPress() {
    if (this.panelOpen || this.over) return;
    if (this.state === 'flight') {
      if (this.nearStation) return this.dock();
      const planet = this.nearestPlanet;
      if (planet && Math.hypot(this.ship.x - planet.x, this.ship.y - planet.y) < planet.radius + 150) {
        if (planet.scanned) return this.land(planet);
        if (Math.hypot(this.ship.x - planet.x, this.ship.y - planet.y) <= this.ship.scanRange) {
          this.scanTarget = planet;
          this.scanProgress = 0.01;
        }
      }
    } else if (this.state === 'surface') {
      if (this.surface.nearSite) this.surface.collecting = true;
      else this.takeOff();
    }
  }

  contextAction() {
    if (this.state === 'flight') {
      if (this.nearStation) return { label: `${icon('crate')} Dock at Outpost` };
      const p = this.nearestPlanet;
      if (p && Math.hypot(this.ship.x - p.x, this.ship.y - p.y) < p.radius + 150) {
        return { label: p.scanned ? `${icon('planet')} Land on ${p.name}` : `${icon('scan')} Scan ${p.name}` };
      }
      return null;
    }
    if (this.state === 'surface') {
      if (this.surface.nearSite) return { label: `${icon('crate')} Collect Resources...` };
      return { label: `${icon('play')} Take Off` };
    }
    return null;
  }

  currentHint() {
    if (this.panelOpen || this.over) return null;
    if (this.state === 'flight') {
      if (this.scanTarget) return 'Scanning… hold position';
      if (this.nearStation) return 'E — Dock at the Outpost';
      const p = this.nearestPlanet;
      if (p && Math.hypot(this.ship.x - p.x, this.ship.y - p.y) < p.radius + 150) {
        return p.scanned ? 'E — Land and explore' : 'Click the planet or press E to scan';
      }
      return 'Click a planet to scan it · M — Galaxy Map';
    }
    if (this.state === 'surface') {
      if (this.surface.nearSite) return 'Hold E or tap Collect at the glowing site';
      return 'A / D — drive the rover · find the glowing sites';
    }
    return null;
  }

  // ---------- actions from the UI ----------
  handleAction(action, data = {}) {
    switch (action) {
      case 'start': this.start(); break;
      case 'help': this.ui.helpPanel(); break;
      case 'creditsScreen': this.ui.creditsPanel(); break;
      case 'closePanel':
        this.ui.closePanel();
        this.docked = false;
        break;
      case 'pause': this.ui.pausePanel(); break;
      case 'resume': this.ui.closePanel(); break;
      case 'restart':
        this.ui.closePanel();
        this.initState();
        this.start();
        break;
      case 'toTitle':
        this.ui.closePanel();
        this.initState();
        this.ui.syncState();
        break;
      case 'openMap':
        if (this.state === 'surface') this.takeOff();
        this.selectedSys = this.currentSystem;
        this.state = 'map';
        this.ui.syncState();
        break;
      case 'returnToShip':
        this.state = 'flight';
        this.ui.syncState();
        break;
      case 'travel': this.travel(); break;
      case 'openLog': this.ui.logPanel(); break;
      case 'openBag': this.ui.inventoryPanel(); break;
      case 'openMissions': this.ui.missionsPanel(); break;
      case 'openChallenges': this.ui.challengesPanel(); break;
      case 'openLeaderboard': this.ui.leaderboardPanel(); break;
      case 'selectCargo':
        this.ui.selectedCargo = data.name;
        this.ui.inventoryPanel();
        break;
      case 'sellCargo': {
        const gained = this.ship.sellCargo();
        if (gained > 0) this.ui.toast('Cargo Sold', `+${gained} cr from your discoveries.`, 'coin');
        if (this.docked) this.ui.stationPanel();
        else this.ui.inventoryPanel();
        break;
      }
      case 'explore':
        this.ui.closePanel();
        if (this.activePlanet) this.land(this.activePlanet);
        break;
      case 'stationTab':
        this.ui.stationTab = data.tab;
        this.ui.stationPanel();
        break;
      case 'refuel': {
        const need = Math.ceil(this.ship.fuelMax - this.ship.fuel);
        const cost = Math.ceil(need / 2);
        if (need > 0 && this.ship.credits >= cost) {
          this.ship.credits -= cost;
          this.ship.fuel = this.ship.fuelMax;
        }
        this.ui.stationPanel();
        break;
      }
      case 'repair': {
        const need = Math.ceil(this.ship.hullMax - this.ship.hull);
        const cost = need * 2;
        if (need > 0 && this.ship.credits >= cost) {
          this.ship.credits -= cost;
          this.ship.hull = this.ship.hullMax;
        }
        this.ui.stationPanel();
        break;
      }
      case 'recharge':
        if (this.ship.credits >= 10) {
          this.ship.credits -= 10;
          this.ship.shield = this.ship.shieldMax;
        }
        this.ui.stationPanel();
        break;
      case 'upgrade': {
        const def = UPGRADES.find((u) => u.key === data.key);
        const lvl = this.ship.upgrades[data.key];
        if (def && lvl < def.costs.length && this.ship.credits >= def.costs[lvl]) {
          this.ship.credits -= def.costs[lvl];
          this.ship.upgrades[data.key] = lvl + 1;
          this.ui.toast('Upgrade Installed', `${def.name} is now level ${lvl + 1}.`, 'wrench');
        }
        this.ui.stationPanel();
        break;
      }
      case 'contextAction': this.contextPress(); break;
      case 'victoryReturn':
        this.ui.closePanel();
        this.selectedSys = this.currentSystem;
        this.state = 'map';
        this.ui.syncState();
        break;
    }
  }

  // ---------- update ----------
  loop(ts) {
    const dt = Math.min(0.033, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    this.time += dt;
    if (!this.panelOpen && !this.over && !this.frozen) {
      if (this.state === 'flight') this.updateFlight(dt);
      else if (this.state === 'surface') this.updateSurface(dt);
    }
    if (this.state === 'flight') {
      this.cam.x = Math.max(0, Math.min(SYSTEM_W - VIEW_W, this.ship.x - VIEW_W / 2));
      this.cam.y = Math.max(0, Math.min(SYSTEM_H - VIEW_H, this.ship.y - VIEW_H / 2));
    }
    if (this.state === 'surface' && this.surface) {
      this.surface.camX = Math.max(0, Math.min(SURF_W - VIEW_W, this.surface.roverX - VIEW_W / 2));
    }
    if (this.state === 'title') renderTitle(ctx, this);
    else if (this.state === 'map') renderMap(ctx, this);
    else if (this.state === 'flight') renderFlight(ctx, this);
    else if (this.state === 'surface') renderSurface(ctx, this);
    if (this.state === 'flight' || this.state === 'surface') renderRadar(this.ui.radarCtx, this);
    this.ui.update();
    requestAnimationFrame((t) => this.loop(t));
  }

  updateFlight(dt) {
    this.elapsed += dt;
    const ship = this.ship;
    const sys = this.currentSystem;
    ship.update(dt, this.input);
    ship.x = Math.max(30, Math.min(SYSTEM_W - 30, ship.x));
    ship.y = Math.max(30, Math.min(SYSTEM_H - 30, ship.y));

    // Speed Runner: reach a system edge within two minutes of arrival.
    this.speedTimer += dt;
    const nearEdge = ship.x < 70 || ship.x > SYSTEM_W - 70 || ship.y < 70 || ship.y > SYSTEM_H - 70;
    if (nearEdge && this.speedTimer <= 120 && !this.edgeCounted) {
      this.edgeCounted = true;
      this.stats.speedRuns = 1;
    }

    // Asteroid fields: collisions bite, crossing a field counts.
    let inside = null;
    for (const cluster of sys.clusters) {
      if (Math.hypot(ship.x - cluster.x, ship.y - cluster.y) < 270) inside = cluster;
      for (const rock of cluster.rocks) {
        const d = Math.hypot(ship.x - rock.x, ship.y - rock.y);
        if (d < rock.r + 15) {
          const last = this.rockHitAt.get(rock.seed) ?? -9;
          if (this.time - last > 0.9) {
            this.rockHitAt.set(rock.seed, this.time);
            this.applyDamage(7);
            this.ui.toast('Hull Impact', 'Asteroid strike! Shields and hull took the hit.', 'rock');
          }
          const push = (rock.r + 18 - d) || 4;
          const nx = (ship.x - rock.x) / (d || 1);
          const ny = (ship.y - rock.y) / (d || 1);
          ship.x += nx * push;
          ship.y += ny * push;
          ship.vx += nx * 60;
          ship.vy += ny * 60;
        }
      }
    }
    if (inside && inside !== this.fieldsInside) this.fieldsInside = inside;
    if (!inside && this.fieldsInside) {
      this.fieldsInside = null;
      this.stats.fields++;
    }

    // Proximity.
    this.nearStation = sys.station && Math.hypot(ship.x - sys.stationX, ship.y - sys.stationY) < 175;
    let best = null, bestD = Infinity;
    for (const planet of sys.planets) {
      const d = Math.hypot(ship.x - planet.x, ship.y - planet.y);
      if (d < bestD) { bestD = d; best = planet; }
    }
    this.nearestPlanet = best;

    // Scanning.
    if (this.scanTarget) {
      const d = Math.hypot(ship.x - this.scanTarget.x, ship.y - this.scanTarget.y);
      if (d > this.ship.scanRange + 60) {
        this.scanTarget = null;
        this.scanProgress = 0;
      } else {
        this.scanProgress += dt / 1.2;
        if (this.scanProgress >= 1) {
          const planet = this.scanTarget;
          this.scanTarget = null;
          this.scanProgress = 0;
          planet.scanned = true;
          this.stats.scanned++;
          this.activePlanet = planet;
          this.ui.scanPanel(planet);
        }
      }
    }

    this.updateEvent(dt);

    if (ship.fuel <= 0 && !this.nearStation) this.gameOver('Your tanks ran dry, far from any outpost.');
    this.checkClaims();
  }

  updateEvent(dt) {
    const ship = this.ship;
    if (!this.event) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        const kind = this.rng.pick(['beacon', 'derelict', 'storm']);
        const ang = this.rng.range(0, Math.PI * 2);
        const dist = this.rng.range(850, 1250);
        this.event = {
          kind,
          x: Math.max(150, Math.min(SYSTEM_W - 150, ship.x + Math.cos(ang) * dist)),
          y: Math.max(150, Math.min(SYSTEM_H - 150, ship.y + Math.sin(ang) * dist)),
          life: kind === 'storm' ? 14 : 26,
        };
        const names = { beacon: 'Distress Beacon', derelict: 'Derelict Sighting', storm: 'Solar Storm Warning' };
        this.ui.toast(names[kind], kind === 'storm' ? 'Radiation front approaching — keep your distance.' : 'Follow the pink marker on your radar.', 'signal');
      }
      return;
    }
    const ev = this.event;
    ev.life -= dt;
    const d = Math.hypot(ship.x - ev.x, ship.y - ev.y);
    if (ev.kind === 'storm') {
      if (d < 280) this.applyDamage(7 * dt);
    } else if (d < 105) {
      if (ev.kind === 'beacon') {
        const reward = this.rng.int(60, 120);
        this.ship.credits += reward;
        this.ui.toast('Beacon Answered', `The stranded crew pays you ${reward} cr.`, 'coin');
      } else {
        this.ship.credits += 45;
        this.stats.salvages++;
        const res = this.rng.pick(this.currentSystem.planets[0].resources);
        const added = this.ship.addCargo(res, 2);
        this.ui.toast('Derelict Salvaged', `+45 cr${added ? ` and ${added} × ${res.name}` : ''}.`, 'wreck');
      }
      this.event = null;
      this.eventTimer = this.rng.range(20, 32);
      return;
    }
    if (ev.life <= 0) {
      this.event = null;
      this.eventTimer = this.rng.range(18, 30);
    }
  }

  updateSurface(dt) {
    this.elapsed += dt;
    const s = this.surface;
    const input = this.input;
    const speed = 265;
    if (input.left) { s.roverX -= speed * dt; s.dir = -1; }
    if (input.right) { s.roverX += speed * dt; s.dir = 1; }
    s.roverX = Math.max(50, Math.min(SURF_W - 50, s.roverX));

    s.nearSite = null;
    for (const site of s.planet.sites) {
      if (!site.found && Math.abs(site.t * SURF_W - s.roverX) < 70) s.nearSite = site;
    }
    const wantCollect = s.collecting || this.keys.has('KeyE');
    if (s.nearSite && wantCollect) {
      s.collectProgress += dt / 1.4;
      if (s.collectProgress >= 1) {
        this.collectSite(s.planet, s.nearSite);
        s.collectProgress = 0;
        s.collecting = false;
      }
    } else {
      s.collectProgress = Math.max(0, s.collectProgress - dt * 2);
      if (!s.nearSite) s.collecting = false;
    }

    // Surface hazards: vents, storms and worse, scaled by planet danger.
    this.hazardTimer -= dt;
    if (this.hazardTimer <= 0) {
      this.hazardTimer = this.rng.range(6, 11);
      if (this.rng.chance(s.planet.danger * 0.55)) {
        this.applyDamage(4);
        this.ui.toast('Surface Hazard', 'The planet bites back — hull damage taken.', 'rock');
      }
    }
    this.checkClaims();
  }

  collectSite(planet, site) {
    site.found = true;
    const firstDiscovery = !planet.discovered;
    if (site.kind === 'signal') {
      planet.discovered = true;
      this.stats.signals++;
      this.logDiscovery(planet, 'Ancient Signal recovered from the spire');
      this.ui.toast('Ancient Signal Found', `${this.stats.signals} of ${SIGNALS_TOTAL} signals recovered.`, 'signal');
      if (this.stats.signals >= SIGNALS_TOTAL && !this.victoryShown) {
        this.victoryShown = true;
        this.ship.credits += 600;
        this.ui.victoryPanel();
      }
      return;
    }
    if (site.kind === 'wreck') {
      this.ship.credits += 45;
      if (site.treasure) {
        this.stats.treasures++;
        this.ship.credits += 120;
        this.ui.toast('Hidden Treasure!', 'A smuggler cache: +120 cr.', 'chest');
      } else {
        this.ui.toast('Wreck Salvaged', '+45 cr of stripped parts.', 'wreck');
      }
      if (firstDiscovery) {
        planet.discovered = true;
        this.logDiscovery(planet, 'Derelict wreck catalogued on the surface');
      }
      return;
    }
    if (site.kind === 'ruins') {
      this.ship.credits += 25;
      const added = this.ship.addCargo(site.resource, Math.max(1, site.amount - 2));
      this.stats.gathered += added;
      if (firstDiscovery) {
        planet.discovered = true;
        this.logDiscovery(planet, 'Ancient ruins catalogued');
      }
      this.ui.toast('Ruins Catalogued', `+25 cr${added ? ` · +${added} × ${site.resource.name}` : ''}.`, 'book');
      return;
    }
    // crystals / samples
    const added = this.ship.addCargo(site.resource, site.amount);
    this.stats.gathered += added;
    if (firstDiscovery) {
      planet.discovered = true;
      this.logDiscovery(planet, `Resources: ${site.resource.name}`);
    }
    this.ui.toast(
      site.kind === 'crystals' ? 'Crystals Collected' : 'Samples Collected',
      added > 0 ? `+${added} × ${site.resource.name} in the cargo hold.` : 'Cargo hold is full!',
      site.resource.icon,
    );
  }

  // ---------- screenshot staging (?shot=cover|map|surface|log) ----------
  stageShot(kind) {
    this.frozen = true;
    this.initState();
    if (kind === 'map') {
      this.sector.systems[0].visited = true;
      this.sector.systems[1].visited = true;
      this.sysIndex = 0;
      this.selectedSys = this.sector.systems[5];
      this.state = 'map';
      return;
    }
    // Flight-based scenes share a stocked ship and a written log.
    // Prefer a gas giant near the middle of its system so the cover
    // framing keeps both ship and planet comfortably in view.
    let giant = null;
    for (const sys of this.sector.systems) {
      for (const p of sys.planets) {
        if (p.type !== 'gasgiant') continue;
        const central = p.x > 1100 && p.x < 3100 && p.y > 800 && p.y < 2200;
        if (central && !giant) giant = { sys, p };
      }
    }
    if (!giant) {
      for (const sys of this.sector.systems) {
        for (const p of sys.planets) if (p.type === 'gasgiant' && !giant) giant = { sys, p };
      }
    }
    const home = giant ?? { sys: this.sector.systems[0], p: this.sector.systems[0].planets[0] };
    this.sysIndex = home.sys.id;
    home.sys.visited = true;
    this.state = 'flight';
    this.ship.credits = 340;
    this.ship.upgrades.hold = 2; // room for the full staged cargo manifest
    this.ship.addCargo({ name: 'Ice Crystals', icon: 'crystal', value: 18 }, 12);
    this.ship.addCargo({ name: 'Gold Ore', icon: 'gold', value: 40 }, 8);
    this.ship.addCargo({ name: 'Energy Core', icon: 'core', value: 65 }, 5);
    this.ship.addCargo({ name: 'Fuel Cells', icon: 'cell', value: 34 }, 3);
    const samplePlanets = this.sector.systems.slice(0, 4).map((s) => s.planets[0]);
    const lines = ['Resources: Ice Crystals', 'Resources: Lava Gems', 'Resources: Water Crystals', 'Resources: Gold Ore'];
    samplePlanets.forEach((p, i) => {
      p.discovered = true;
      this.log.add({ type: p.type, planetId: p.id, title: p.name, line: lines[i], date: '12/04' });
    });
    if (kind === 'cover') {
      const p = home.p;
      p.scanned = true;
      this.ship.x = p.x - p.radius - 185;
      this.ship.y = p.y + 55;
      this.ship.angle = -0.18;
      this.ship.thrusting = true;
    } else if (kind === 'surface') {
      // An ice world with a crystal site, searched across the whole sector.
      let ice = null;
      for (const sys of this.sector.systems) {
        for (const p of sys.planets) {
          if (p.type === 'ice' && p.sites.some((s) => s.kind === 'crystals') && !ice) ice = { sys, p };
        }
      }
      if (!ice) {
        for (const sys of this.sector.systems) {
          for (const p of sys.planets) if ((p.type === 'ice' || p.type === 'crystal') && !ice) ice = { sys, p };
        }
      }
      const target = ice ?? home;
      this.sysIndex = target.sys.id;
      target.p.scanned = true;
      this.stats.signals = 2;
      this.land(target.p);
      this.frozen = true; // land() does not freeze; re-assert after staging
      const site = target.p.sites.find((s) => s.kind === 'crystals') ?? target.p.sites[0];
      this.surface.roverX = site.t * SURF_W - 120;
      this.surface.nearSite = site;
    } else if (kind === 'log') {
      this.stats.signals = 4;
      const p = home.p;
      this.ship.x = p.x - 500;
      this.ship.y = p.y + 320;
      this.ui.logPanel();
    }
  }
}

new Game();
