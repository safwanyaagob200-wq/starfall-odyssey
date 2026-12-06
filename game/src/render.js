// render.js — every canvas scene: the title vista, the spiral Galaxy
// Map, in-system flight, planetary surfaces and the radar scope.
// DOM panels and HUD live in ui.js; this file only paints the world.

import { Rng } from './rng.js';
import { PLANET_TYPES, SYSTEM_W, SYSTEM_H, systemState } from './world.js';
import { paintPlanetBody, drawRings } from './paint.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SURF_W = 2600;
export const GROUND_Y = 505;

const rockVerts = new Map();
function rockPath(ctx, rock) {
  if (!rockVerts.has(rock.seed)) {
    const rng = new Rng('rock-' + rock.seed);
    const pts = [];
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = rock.r * (0.72 + rng.next() * 0.4);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    rockVerts.set(rock.seed, pts);
  }
  const pts = rockVerts.get(rock.seed);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

export function drawSpaceBackdrop(ctx, camX, camY, sysId, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#040818');
  grad.addColorStop(0.55, '#071233');
  grad.addColorStop(1, '#0a1440');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Nebula washes, parallax 0.25.
  const rng = new Rng('nebula-' + sysId);
  const hues = ['#3b1d7a', '#123a7a', '#5e1d6e', '#0d4a6e'];
  for (let i = 0; i < 5; i++) {
    const nx = rng.range(0, SYSTEM_W);
    const ny = rng.range(0, SYSTEM_H);
    const nr = rng.range(420, 760);
    const sx = nx - camX * 0.25;
    const sy = ny - camY * 0.25;
    if (sx < -nr || sx > VIEW_W + nr || sy < -nr || sy > VIEW_H + nr) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, nr);
    const col = hues[i % hues.length];
    g.addColorStop(0, col + '3d');
    g.addColorStop(1, col + '00');
    ctx.fillStyle = g;
    ctx.fillRect(sx - nr, sy - nr, nr * 2, nr * 2);
  }

  // Three star layers on a tile, parallax 0.4 / 0.7 / 1.
  const layers = [
    { f: 0.4, n: 70, s: 1.1, a: 0.5 },
    { f: 0.7, n: 55, s: 1.7, a: 0.75 },
    { f: 1.0, n: 40, s: 2.3, a: 1 },
  ];
  const TW = 1600, TH = 1100;
  for (const layer of layers) {
    const srng = new Rng('stars-' + sysId + '-' + layer.f);
    ctx.fillStyle = '#dfefff';
    for (let i = 0; i < layer.n; i++) {
      const wx = srng.range(0, TW);
      const wy = srng.range(0, TH);
      let sx = (wx - camX * layer.f) % TW;
      let sy = (wy - camY * layer.f) % TH;
      if (sx < 0) sx += TW;
      if (sy < 0) sy += TH;
      const tw = 0.75 + 0.25 * Math.sin(t * 2 + i * 1.7);
      ctx.globalAlpha = layer.a * tw;
      ctx.fillRect(sx, sy, layer.s, layer.s);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawShip(ctx, x, y, angle, thrusting, t, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (thrusting) {
    const flick = 0.8 + Math.sin(t * 42) * 0.25;
    const flame = ctx.createRadialGradient(-18, 0, 0, -18, 0, 34 * flick);
    flame.addColorStop(0, '#bff3ff');
    flame.addColorStop(0.35, '#37b6ffcc');
    flame.addColorStop(1, '#0066ff00');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-20 - 26 * flick, 0);
    ctx.lineTo(-14, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Wings.
  ctx.fillStyle = '#7f8fb3';
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(-20, -19);
  ctx.lineTo(-13, -3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(-20, 19);
  ctx.lineTo(-13, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff9f43';
  ctx.fillRect(-19, -19, 5, 5);
  ctx.fillRect(-19, 14, 5, 5);
  // Fuselage.
  const body = ctx.createLinearGradient(0, -9, 0, 9);
  body.addColorStop(0, '#f4f8ff');
  body.addColorStop(0.5, '#b9c8e4');
  body.addColorStop(1, '#5f7195');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(6, -8);
  ctx.lineTo(-16, -6);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-16, 6);
  ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();
  // Canopy.
  ctx.fillStyle = '#39d2ff';
  ctx.beginPath();
  ctx.ellipse(9, 0, 8, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dff8ff';
  ctx.beginPath();
  ctx.ellipse(11, -1.4, 3.4, 1.6, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStation(ctx, x, y, t, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#5f86b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();
  const rot = t * 0.15;
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * Math.PI * 2) / 3;
    ctx.strokeStyle = '#7fa8d8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.stroke();
  }
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b6cb0';
  ctx.fillRect(-26, -64, 52, 13);
  ctx.fillStyle = '#ffd94d';
  const blink = Math.sin(t * 4) > 0 ? 1 : 0.15;
  ctx.globalAlpha = blink;
  ctx.beginPath();
  ctx.arc(0, -56, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (label) {
    ctx.font = 'bold 13px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('O U T P O S T', 0, 74);
  }
  ctx.restore();
}

export function renderFlight(ctx, game) {
  const sys = game.currentSystem;
  const cam = game.cam;
  drawSpaceBackdrop(ctx, cam.x, cam.y, sys.id, game.time);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // System edge frame + beacons.
  ctx.strokeStyle = '#19c8f833';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, SYSTEM_W - 12, SYSTEM_H - 12);
  ctx.fillStyle = '#19c8f8';
  const mids = [[SYSTEM_W / 2, 6], [SYSTEM_W / 2, SYSTEM_H - 6], [6, SYSTEM_H / 2], [SYSTEM_W - 6, SYSTEM_H / 2]];
  for (const [bx, by] of mids) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }

  // Asteroid clusters.
  for (const cluster of sys.clusters) {
    for (const rock of cluster.rocks) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rot + game.time * rock.vr);
      rockPath(ctx, rock);
      const g = ctx.createRadialGradient(-rock.r * 0.3, -rock.r * 0.3, 2, 0, 0, rock.r);
      g.addColorStop(0, '#a89a86');
      g.addColorStop(1, '#4c4238');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#2c251e';
      ctx.stroke();
      ctx.restore();
    }
  }

  // Planets.
  for (const planet of sys.planets) {
    if (planet.type === 'gasgiant') drawRings(ctx, planet.x, planet.y, planet.radius, true);
    paintPlanetBody(ctx, planet.x, planet.y, planet.radius, planet);
    if (planet.type === 'gasgiant') drawRings(ctx, planet.x, planet.y, planet.radius, false);
    if (game.scanTarget === planet && game.scanProgress > 0) {
      ctx.strokeStyle = '#19c8f8';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const rr = planet.radius + 14 + i * 16 + Math.sin(game.time * 6) * 4;
        ctx.globalAlpha = 0.8 - i * 0.22;
        ctx.beginPath();
        ctx.arc(planet.x, planet.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    const d = Math.hypot(game.ship.x - planet.x, game.ship.y - planet.y);
    if (d < 760) {
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      const label = planet.scanned ? `${planet.name} · ${PLANET_TYPES[planet.type].name}` : planet.name;
      const w = ctx.measureText(label).width + 18;
      ctx.fillStyle = '#04122bd9';
      ctx.beginPath();
      ctx.roundRect(planet.x - w / 2, planet.y - planet.radius - 42, w, 22, 8);
      ctx.fill();
      ctx.fillStyle = planet.scanned ? '#7fe7ff' : '#cfe6ff';
      ctx.fillText(label, planet.x, planet.y - planet.radius - 26);
      if (planet.hasSignal && planet.scanned) {
        ctx.fillStyle = '#ffd94d';
        ctx.font = 'bold 13px Arial';
        ctx.fillText('★ ANCIENT SIGNAL', planet.x, planet.y + planet.radius + 26);
      }
    }
  }

  if (sys.station) drawStation(ctx, sys.stationX, sys.stationY, game.time, Math.hypot(game.ship.x - sys.stationX, game.ship.y - sys.stationY) < 700);

  // Random-event marker.
  if (game.event) {
    const ev = game.event;
    const bob = Math.sin(game.time * 3) * 8;
    ctx.save();
    ctx.translate(ev.x, ev.y + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = ev.kind === 'storm' ? '#ff5470' : '#ff4fd8';
    ctx.fillRect(-13, -13, 26, 26);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 7);
    ctx.font = 'bold 12px Arial';
    ctx.fillStyle = '#ffb3e2';
    ctx.fillText(ev.kind === 'storm' ? 'SOLAR STORM' : ev.kind === 'beacon' ? 'DISTRESS BEACON' : 'DERELICT', 0, -26);
    ctx.restore();
  }

  drawShip(ctx, game.ship.x, game.ship.y, game.ship.angle, game.ship.thrusting, game.time, 1.3);
  ctx.restore();
}

export function renderTitle(ctx, game) {
  drawSpaceBackdrop(ctx, 300, 200, 2, game.time);
  // Horizon planet.
  const cx = 640, cy = 1180, r = 620;
  paintPlanetBody(ctx, cx, cy, r, { id: 900, type: 'ocean' });
  // Drifting asteroids.
  const rng = new Rng('title-rocks');
  ctx.fillStyle = '#5a4f42';
  for (let i = 0; i < 7; i++) {
    const x = rng.range(40, 1240);
    const y = rng.range(30, 420);
    const rr = rng.range(10, 30);
    ctx.save();
    ctx.translate(x, y + Math.sin(game.time * 0.6 + i) * 6);
    ctx.rotate(i * 1.3 + game.time * 0.05);
    rockPath(ctx, { r: rr, seed: 40 + i });
    ctx.fillStyle = '#6b5d4c';
    ctx.fill();
    ctx.restore();
  }
  // Hero ship with a long engine glow.
  const sx = 300 + Math.sin(game.time * 0.5) * 10;
  const sy = 400 + Math.cos(game.time * 0.4) * 8;
  const glow = ctx.createRadialGradient(sx - 120, sy, 4, sx - 120, sy, 190);
  glow.addColorStop(0, '#7fdcff88');
  glow.addColorStop(1, '#7fdcff00');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 320, sy - 190, 380, 380);
  drawShip(ctx, sx, sy, -0.06, true, game.time, 2.1);
}

export function renderMap(ctx, game) {
  const grad = ctx.createRadialGradient(640, 360, 60, 640, 360, 720);
  grad.addColorStop(0, '#1b0f3d');
  grad.addColorStop(0.6, '#0a1030');
  grad.addColorStop(1, '#04061a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Spiral galaxy.
  const cx = 640, cy = 385;
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 190);
  core.addColorStop(0, '#fff3fb');
  core.addColorStop(0.25, '#ff9fe3aa');
  core.addColorStop(0.6, '#8a3cff44');
  core.addColorStop(1, '#8a3cff00');
  ctx.fillStyle = core;
  ctx.fillRect(cx - 200, cy - 200, 400, 400);
  const srng = new Rng('galaxy');
  for (let arm = 0; arm < 3; arm++) {
    for (let i = 0; i < 210; i++) {
      const tt = srng.next();
      const ang = tt * 4.4 + arm * ((Math.PI * 2) / 3) + srng.range(-0.14, 0.14);
      const rr = 26 + tt * 330;
      const x = cx + Math.cos(ang) * rr * 1.28;
      const y = cy + Math.sin(ang) * rr * 0.8;
      const s = 1 + (1 - tt) * 2.4 + srng.range(0, 1.2);
      const cols = ['#ffd9f2', '#ff8ae0', '#b07fff', '#6ec9ff', '#fff'];
      ctx.fillStyle = cols[Math.floor(srng.next() * cols.length)];
      ctx.globalAlpha = 0.35 + srng.next() * 0.55;
      ctx.fillRect(x, y, s, s);
    }
  }
  ctx.globalAlpha = 1;

  // Orbit rings.
  ctx.strokeStyle = '#3fc9ff2e';
  ctx.lineWidth = 1.5;
  for (const rr of [120, 210, 300]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.28, rr * 0.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const toXY = (sys) => [90 + (sys.mx / 100) * 1100, 92 + (sys.my / 100) * 520];
  // Routes from the current system.
  const [hx, hy] = toXY(game.currentSystem);
  ctx.strokeStyle = '#54d8ff38';
  ctx.setLineDash([5, 7]);
  for (const sys of game.sector.systems) {
    if (sys === game.currentSystem) continue;
    const [x, y] = toXY(sys);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const stateColors = { explored: '#3ddc5a', available: '#f2f6ff', dangerous: '#ff9f43', locked: '#ff5470' };
  for (const sys of game.sector.systems) {
    const [x, y] = toXY(sys);
    const state = systemState(sys, game);
    const rep = sys.planets[0];
    paintPlanetBody(ctx, x, y, sys === game.selectedSys ? 21 : 16, rep);
    ctx.strokeStyle = stateColors[state];
    ctx.lineWidth = sys === game.selectedSys ? 3.5 : 2;
    ctx.beginPath();
    ctx.arc(x, y, (sys === game.selectedSys ? 21 : 16) + 6, 0, Math.PI * 2);
    ctx.stroke();
    if (sys === game.currentSystem) {
      // Location pin.
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x - 9, y - 52);
      ctx.arc(x, y - 56, 9, Math.PI, 0);
      ctx.lineTo(x, y - 34);
      ctx.fill();
      ctx.fillStyle = '#7a4d00';
      ctx.beginPath();
      ctx.arc(x, y - 56, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = 'bold 12.5px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(sys.name, x, y + 40);
    ctx.font = '11px Arial';
    ctx.fillStyle = stateColors[state];
    ctx.fillText(state.toUpperCase(), x, y + 55);
  }
}

const SURFACE_SKIES = {
  ice: ['#cfeaff', '#7fb8e8', '#dcefff'],
  lava: ['#2a0d08', '#7a2410', '#3d1408'],
  ocean: ['#8fd8ff', '#3f9fd8', '#bfeaff'],
  desert: ['#ffe3a1', '#e8a94e', '#f7cf7e'],
  gasgiant: ['#f7b06e', '#a05ec9', '#e88ca0'],
  crystal: ['#2c1660', '#5e2ea6', '#8a5ae0'],
  jungle: ['#b8ffc8', '#4ea864', '#c8ffd8'],
  barren: ['#cbb99a', '#8a7a5e', '#d8c8a8'],
};

export function renderSurface(ctx, game) {
  const planet = game.surface.planet;
  const type = PLANET_TYPES[planet.type];
  const camX = game.surface.camX;
  const [skyTop, skyMid, groundCol] = SURFACE_SKIES[planet.type];

  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyMid);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, GROUND_Y + 4);

  // Moon / sun.
  ctx.fillStyle = '#ffffffcc';
  ctx.beginPath();
  ctx.arc(1050, 96, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skyTop;
  ctx.beginPath();
  ctx.arc(1032, 84, 40, 0, Math.PI * 2);
  ctx.fill();

  // Two mountain ridge layers, seeded by the planet: layered sine
  // ranges with per-peak jitter so the skyline reads as terrain.
  for (const layer of [0, 1]) {
    const baseY = layer === 0 ? GROUND_Y - 118 : GROUND_Y - 52;
    const amp = layer === 0 ? 118 : 56;
    const par = layer === 0 ? 0.45 : 0.75;
    ctx.fillStyle = layer === 0 ? type.colors.lo + 'aa' : type.colors.lo;
    ctx.beginPath();
    ctx.moveTo(-4, GROUND_Y + 4);
    const off = camX * par;
    for (let x = -60; x <= VIEW_W + 60; x += 30) {
      const wx = x + off;
      const step = Math.floor(wx / 30);
      const jitter = new Rng('ridge-' + planet.id + '-' + layer + '-' + step).range(0.55, 1);
      const h = (Math.sin(wx * 0.004 + layer * 7) * 0.5 + Math.sin(wx * 0.013 + layer * 3) * 0.3 + 0.8) * amp * jitter;
      ctx.lineTo(x, baseY - Math.max(6, h));
    }
    ctx.lineTo(VIEW_W + 4, GROUND_Y + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Ground.
  const ground = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  ground.addColorStop(0, groundCol);
  ground.addColorStop(1, type.colors.lo);
  ctx.fillStyle = ground;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  const speck = new Rng('ground-' + planet.id);
  ctx.fillStyle = '#00000022';
  for (let i = 0; i < 130; i++) {
    const x = (speck.range(0, SURF_W) - camX) % VIEW_W;
    ctx.fillRect(x < 0 ? x + VIEW_W : x, GROUND_Y + speck.range(8, 190), speck.range(2, 7), 2);
  }

  ctx.save();
  ctx.translate(-camX, 0);
  // Scenery dressing by type.
  const deco = new Rng('deco-' + planet.id);
  for (let i = 0; i < 12; i++) {
    const x = deco.range(60, SURF_W - 60);
    if (planet.type === 'ice' || planet.type === 'crystal') drawCrystalCluster(ctx, x, GROUND_Y + 6, deco.range(26, 54), planet.type === 'ice' ? '#7fd4ff' : '#c99aff');
    else if (planet.type === 'lava') drawVent(ctx, x, GROUND_Y + 6, game.time, deco.range(0, 6));
    else if (planet.type === 'jungle') drawTree(ctx, x, GROUND_Y + 6, deco.range(60, 95));
    else drawRockPile(ctx, x, GROUND_Y + 6, deco.range(16, 34), type.colors.lo);
  }
  // Discovery sites.
  for (const site of planet.sites) {
    const x = site.t * SURF_W;
    if (site.found) continue;
    if (site.kind === 'crystals') drawCrystalCluster(ctx, x, GROUND_Y + 6, 92, '#54e0ff');
    else if (site.kind === 'ruins') drawRuins(ctx, x, GROUND_Y + 6);
    else if (site.kind === 'wreck') drawWreck(ctx, x, GROUND_Y + 6);
    else if (site.kind === 'signal') drawSignalSpire(ctx, x, GROUND_Y + 6, game.time);
    else drawRockPile(ctx, x, GROUND_Y + 6, 30, '#cfd8e6', true);
    if (game.surface.nearSite === site) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, GROUND_Y - 60, 52 + Math.sin(game.time * 5) * 4, 0, Math.PI * 2);
      ctx.stroke();
      if (game.surface.collectProgress > 0) {
        ctx.strokeStyle = '#3ddc5a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(x, GROUND_Y - 60, 62, -Math.PI / 2, -Math.PI / 2 + game.surface.collectProgress * Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  drawRover(ctx, game.surface.roverX, GROUND_Y + 8, game.surface.dir, game.time);
  ctx.restore();
}

function drawCrystalCluster(ctx, x, groundY, h, color) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  const shards = [[-26, 0.55], [-8, 1], [12, 0.75], [26, 0.45]];
  for (const [dx, s] of shards) {
    const hh = h * s;
    const grad = ctx.createLinearGradient(0, -hh, 0, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, color);
    grad.addColorStop(1, color + '55');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(dx - hh * 0.18, 0);
    ctx.lineTo(dx, -hh);
    ctx.lineTo(dx + hh * 0.18, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawVent(ctx, x, groundY, t, phase) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#3d1408';
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-8, -34);
  ctx.lineTo(10, -34);
  ctx.lineTo(28, 0);
  ctx.closePath();
  ctx.fill();
  const flick = 0.7 + Math.sin(t * 7 + phase) * 0.3;
  const g = ctx.createRadialGradient(0, -36, 0, 0, -36, 26 * flick);
  g.addColorStop(0, '#ffd94d');
  g.addColorStop(0.5, '#ff7a1acc');
  g.addColorStop(1, '#ff7a1a00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -36, 26 * flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTree(ctx, x, groundY, h) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(-4, -h * 0.5, 8, h * 0.5);
  ctx.fillStyle = '#1d6e35';
  for (const [dx, dy, r] of [[0, -h, h * 0.34], [-h * 0.22, -h * 0.8, h * 0.26], [h * 0.22, -h * 0.82, h * 0.27]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRockPile(ctx, x, groundY, s, color, sparkle = false) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = color;
  for (const [dx, r] of [[-s * 0.5, s * 0.5], [0, s * 0.8], [s * 0.55, s * 0.45]]) {
    ctx.beginPath();
    ctx.arc(dx, -r * 0.4, r, Math.PI, 0);
    ctx.fill();
  }
  if (sparkle) {
    ctx.fillStyle = '#fff7ae';
    for (const [dx, dy] of [[-8, -26], [10, -34], [2, -14]]) {
      ctx.fillRect(dx, dy, 3, 3);
    }
  }
  ctx.restore();
}

function drawRuins(ctx, x, groundY) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#9aa7bd';
  ctx.fillRect(-52, -86, 15, 86);
  ctx.fillRect(38, -64, 14, 64);
  ctx.fillRect(-58, -102, 118, 16);
  ctx.fillStyle = '#7c8aa3';
  ctx.fillRect(-30, -40, 12, 40);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(0, -118, 6 + Math.sin(performance.now() / 300) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWreck(ctx, x, groundY) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.rotate(-0.16);
  ctx.fillStyle = '#5d6b84';
  ctx.beginPath();
  ctx.moveTo(-58, 0);
  ctx.lineTo(30, -22);
  ctx.lineTo(62, -6);
  ctx.lineTo(40, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#39d2ff';
  ctx.beginPath();
  ctx.ellipse(18, -13, 10, 5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#44506a';
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.lineTo(-66, -34);
  ctx.lineTo(-52, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSignalSpire(ctx, x, groundY, t) {
  ctx.save();
  ctx.translate(x, groundY);
  const beam = ctx.createLinearGradient(0, -190, 0, 0);
  beam.addColorStop(0, '#ffd94d00');
  beam.addColorStop(1, '#ffd94d88');
  ctx.fillStyle = beam;
  ctx.fillRect(-5, -190, 10, 190);
  ctx.fillStyle = '#2c3550';
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(-9, -120);
  ctx.lineTo(0, -150);
  ctx.lineTo(9, -120);
  ctx.lineTo(20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -96, 20 + Math.sin(t * 2.4) * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(0, -128, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRover(ctx, x, groundY, dir, t) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(dir, 1);
  const bob = Math.sin(t * 9) * 1.4;
  // Wheels.
  ctx.fillStyle = '#1c2436';
  for (const wx of [-26, 0, 26]) {
    ctx.beginPath();
    ctx.arc(wx, -8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8fa3c4';
    ctx.beginPath();
    ctx.arc(wx, -8, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2436';
  }
  // Chassis + body.
  ctx.fillStyle = '#31435f';
  ctx.fillRect(-36, -26, 72, 10);
  const body = ctx.createLinearGradient(0, -58, 0, -24);
  body.addColorStop(0, '#f2f6ff');
  body.addColorStop(1, '#93a7c9');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-34, -56 + bob, 68, 32, 8);
  ctx.fill();
  // Cabin dome.
  ctx.fillStyle = '#39d2ff';
  ctx.beginPath();
  ctx.ellipse(8, -50 + bob, 15, 10, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Mast + dish.
  ctx.strokeStyle = '#31435f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-24, -54 + bob);
  ctx.lineTo(-24, -76 + bob);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(-24, -78 + bob, 4, 0, Math.PI * 2);
  ctx.fill();
  // Headlight.
  ctx.fillStyle = '#fff6bf';
  ctx.beginPath();
  ctx.arc(34, -40 + bob, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderRadar(ctx, game) {
  const S = 150;
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.strokeStyle = '#19c8f866';
  ctx.lineWidth = 1.5;
  for (const r of [24, 48, 70]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sweep = game.time * 1.6;
  ctx.strokeStyle = '#19c8f8cc';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(sweep) * 72, Math.sin(sweep) * 72);
  ctx.stroke();

  const RANGE = 2500;
  const blip = (x, y, color, size) => {
    let dx = ((x - game.ship.x) / RANGE) * 70;
    let dy = ((y - game.ship.y) / RANGE) * 70;
    const d = Math.hypot(dx, dy);
    if (d > 70) { dx *= 70 / d; dy *= 70 / d; }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(dx, dy, size, 0, Math.PI * 2);
    ctx.fill();
  };
  if (game.state === 'flight' || game.state === 'surface') {
    const sys = game.currentSystem;
    for (const p of sys.planets) blip(p.x, p.y, p.hasSignal && p.scanned ? '#ffd94d' : '#7fe7ff', p.hasSignal && p.scanned ? 4 : 3);
    if (sys.station) blip(sys.stationX, sys.stationY, '#ffd94d', 3.5);
    if (game.event) blip(game.event.x, game.event.y, '#ff4fd8', 3.5);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.5, 5);
  ctx.lineTo(-4.5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
