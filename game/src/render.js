// render.js — all canvas drawing for Starfall Odyssey.
// One module owns every pixel the game paints: the parallax starfield and
// nebulae, the painted planets (bands, ice caps, lava cracks, crystal
// facets, rings), the ship, asteroids and hazards, the surface scene with
// its rover, and the galaxy map. The DOM panels in ui.js sit on top of
// this canvas; render.js never touches the DOM.

import { makeRng, randFloat } from './rng.js';
import { PLANET_TYPES } from './world.js';

/** Deterministic starfield: 260 stars with depth, size and twinkle phase. */
function starfield(seed) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: rng(), y: rng(), depth: 0.25 + rng() * 0.75,
      r: 0.5 + rng() * 1.6, phase: rng() * Math.PI * 2,
      warm: rng() < 0.22,
    });
  }
  return stars;
}
const STARS = starfield(20261204);

/** Soft nebula blobs, fixed positions, drawn as radial gradients. */
const NEBULAE = [
  { x: 0.18, y: 0.24, r: 0.42, c: 'rgba(122, 74, 216, 0.20)' },
  { x: 0.78, y: 0.18, r: 0.36, c: 'rgba(46, 140, 216, 0.16)' },
  { x: 0.62, y: 0.82, r: 0.46, c: 'rgba(216, 74, 160, 0.12)' },
  { x: 0.34, y: 0.74, r: 0.30, c: 'rgba(74, 216, 190, 0.10)' },
  { x: 0.92, y: 0.66, r: 0.30, c: 'rgba(255, 190, 90, 0.10)' },
];

/** Paint the deep-space background. `par` shifts the layers for parallax. */
export function drawBackground(ctx, w, h, t, par = { x: 0, y: 0 }) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#050514');
  g.addColorStop(0.5, '#0a0a2e');
  g.addColorStop(1, '#160a3a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  for (const n of NEBULAE) {
    const nx = n.x * w + par.x * 20;
    const ny = n.y * h + par.y * 20;
    const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.r * w);
    rg.addColorStop(0, n.c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  for (const s of STARS) {
    const tw = 0.55 + 0.45 * Math.sin(t * 1.4 + s.phase);
    const sx = ((s.x * w + par.x * 26 * s.depth) % w + w) % w;
    const sy = ((s.y * h + par.y * 26 * s.depth) % h + h) % h;
    ctx.globalAlpha = tw * (0.35 + 0.65 * s.depth);
    ctx.fillStyle = s.warm ? '#ffe9c8' : '#cfe8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * s.depth + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Paint one planet at (x, y) with radius `r`. `detail` adds surface marks. */
export function drawPlanet(ctx, planet, x, y, t, detail = true) {
  const type = PLANET_TYPES[planet.type];
  const r = planet.size;
  const cols = type.colors;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 1.7);
  glow.addColorStop(0, cols[0] + '44');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Body: vertical bands clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const band = ctx.createLinearGradient(x, y - r, x, y + r);
  band.addColorStop(0, cols[2]);
  band.addColorStop(0.35, cols[0]);
  band.addColorStop(0.65, cols[1]);
  band.addColorStop(1, cols[3]);
  ctx.fillStyle = band;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  if (detail) {
    const rng = makeRng(planet.surfaceSeed);
    if (planet.type === 'gas') {
      // Storm bands and the great spot.
      for (let i = 0; i < 6; i++) {
        ctx.globalAlpha = 0.25 + rng() * 0.2;
        ctx.fillStyle = i % 2 ? cols[3] : cols[2];
        const by = y - r + (i + 0.5) * (2 * r / 6) + Math.sin(t * 0.3 + i) * 3;
        ctx.fillRect(x - r, by - 4 - rng() * 4, r * 2, 8 + rng() * 8);
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#ff8a5a';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.26, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (planet.type === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.82, r * 0.9, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.85, r * 0.8, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x - r + rng() * r, y - r * 0.5 + rng() * r);
        ctx.lineTo(x - r * 0.4 + rng() * r, y + rng() * r * 0.5);
        ctx.stroke();
      }
    } else if (planet.type === 'lava') {
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 3);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        const sx = x - r + rng() * 2 * r;
        ctx.moveTo(sx, y - r * 0.7 + rng() * r);
        ctx.lineTo(sx + (rng() - 0.5) * 30, y + rng() * r);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (planet.type === 'ocean') {
      ctx.fillStyle = 'rgba(20, 90, 60, 0.55)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(x - r * 0.5 + rng() * r, y - r * 0.5 + rng() * r, r * (0.2 + rng() * 0.25), r * (0.12 + rng() * 0.15), rng() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(x - r + rng() * 2 * r, y - r * 0.8 + rng() * r * 0.5, r * 0.3, r * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (planet.type === 'desert') {
      ctx.fillStyle = 'rgba(120, 70, 20, 0.4)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x - r + rng() * 2 * r, y - r + rng() * 2 * r, 3 + rng() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.5)';
      ctx.beginPath();
      ctx.moveTo(x - r, y + r * 0.2);
      ctx.quadraticCurveTo(x, y - r * 0.2, x + r, y + r * 0.3);
      ctx.stroke();
    } else if (planet.type === 'crystal') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 7; i++) {
        const cx = x - r + rng() * 2 * r;
        const cy = y - r + rng() * 2 * r;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8 - rng() * 8);
        ctx.lineTo(cx + 5, cy + 6);
        ctx.lineTo(cx - 5, cy + 6);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Terminator shadow on the night side.
  const shade = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  shade.addColorStop(0, 'rgba(0,0,10,0)');
  shade.addColorStop(1, 'rgba(0,0,16,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  // Rings for gas giants.
  if (planet.type === 'gas') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    ctx.strokeStyle = 'rgba(242, 192, 120, 0.75)';
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.34, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 192, 120, 0.45)';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.42, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }

  // Scan ring for a scanned planet, signal beacon for signal worlds.
  if (planet.scanned) {
    ctx.strokeStyle = 'rgba(90, 255, 200, 0.8)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (planet.signal && !planet.discovered) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.strokeStyle = `rgba(255, 210, 90, ${0.5 + pulse * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r + 22 + pulse * 6, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** The ship, drawn nose-up at its angle, with engine flame when thrusting. */
export function drawShip(ctx, x, y, angle, t, thrusting) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  if (thrusting) {
    const flick = 14 + Math.sin(t * 40) * 5;
    const fg = ctx.createLinearGradient(0, 10, 0, 10 + flick + 16);
    fg.addColorStop(0, '#bfefff');
    fg.addColorStop(0.4, '#38b6ff');
    fg.addColorStop(1, 'rgba(56, 182, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 10);
    ctx.lineTo(0, 10 + flick + 14);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe8f2';
  ctx.strokeStyle = '#7a90a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(7, 2);
  ctx.lineTo(16, 12);
  ctx.lineTo(7, 9);
  ctx.lineTo(-7, 9);
  ctx.lineTo(-16, 12);
  ctx.lineTo(-7, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38e6ff';
  ctx.beginPath();
  ctx.ellipse(0, -8, 4, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath();
  ctx.arc(-11, 9, 2.5, 0, Math.PI * 2);
  ctx.arc(11, 9, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A grey cratered asteroid. */
export function drawAsteroid(ctx, x, y, r, rot, seed) {
  const rng = makeRng(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#8a7a6a';
  ctx.strokeStyle = '#5a4a3a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = r * (0.75 + rng() * 0.45);
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(40, 30, 20, 0.5)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc((rng() - 0.5) * r, (rng() - 0.5) * r, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Draw a fuel outpost / station. */
export function drawStation(ctx, x, y, t) {
  const bob = Math.sin(t * 1.2) * 3;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = '#38e6ff';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#12233a';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();
  ctx.fillStyle = '#1d3a5e';
  ctx.fillRect(-40, -8, 12, 16);
  ctx.fillRect(28, -8, 12, 16);
  ctx.fillStyle = '#ffd24e';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a1428';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⛽', 0, 4);
  ctx.restore();
  ctx.fillStyle = '#7ee6ff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OUTPOST', x, y + 44 + bob);
}

/** The flight view: the current system, planets on their orbits, hazards,
 *  the station, the ship and its course marker. Camera follows the ship. */
export function drawFlight(ctx, w, h, state, t) {
  const { ship, sector, system } = state;
  const camX = ship.x - w / 2;
  const camY = ship.y - h / 2;
  drawBackground(ctx, w, h, t, { x: -camX * 0.0004, y: -camY * 0.0004 });

  const toScreen = (wx, wy) => [wx - camX, wy - camY];

  // System star at the centre.
  const [sx, sy] = toScreen(0, 0);
  const starGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 90);
  starGlow.addColorStop(0, system.starColor);
  starGlow.addColorStop(0.25, system.starColor + '88');
  starGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = starGlow;
  ctx.beginPath();
  ctx.arc(sx, sy, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.beginPath();
  ctx.arc(sx, sy, 20, 0, Math.PI * 2);
  ctx.fill();

  // Orbits + planets.
  for (const p of system.planets) {
    ctx.strokeStyle = 'rgba(126, 200, 255, 0.18)';
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    ctx.arc(sx, sy, p.orbitR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const a = p.orbitAngle + t * p.orbitSpeed;
    const px = Math.cos(a) * p.orbitR;
    const py = Math.sin(a) * p.orbitR;
    const [dx, dy] = toScreen(px, py);
    drawPlanet(ctx, p, dx, dy, t);
    // Label.
    ctx.fillStyle = p.scanned ? '#aef3ff' : '#8aa8c8';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, dx, dy - p.size - 16);
    if (p.signal && p.scanned) {
      ctx.fillStyle = '#ffd24e';
      ctx.fillText('◈ ANCIENT SIGNAL', dx, dy - p.size - 32);
    }
  }

  // Asteroid field.
  if (system.asteroids) {
    const rng = makeRng(99);
    for (let i = 0; i < 14; i++) {
      const ax = (rng() - 0.5) * 900 + 260;
      const ay = (rng() - 0.5) * 700 - 40;
      const drift = Math.sin(t * 0.4 + i) * 12;
      const [dx, dy] = toScreen(ax + drift, ay);
      if (dx > -60 && dx < w + 60 && dy > -60 && dy < h + 60) {
        drawAsteroid(ctx, dx, dy, 10 + (i % 4) * 5, t * 0.2 + i, 100 + i);
      }
    }
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('⚠ ASTEROID FIELD', 24, h - 84);
  }

  // Radiation zone.
  if (system.radiation) {
    const [rx, ry] = toScreen(-420, 320);
    const pulse = 0.10 + 0.06 * Math.sin(t * 2);
    const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, 150);
    rg.addColorStop(0, `rgba(255, 80, 80, ${pulse + 0.12})`);
    rg.addColorStop(1, 'rgba(255, 80, 80, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(rx, ry, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('☢ RADIATION ZONE', rx, ry);
  }

  // Station.
  if (system.station) {
    const [tx, ty] = toScreen(330, -260);
    drawStation(ctx, tx, ty, t);
  }

  // Course marker to the selected planet.
  if (state.courseTarget) {
    const p = state.courseTarget;
    const a = p.orbitAngle + t * p.orbitSpeed;
    const [dx, dy] = toScreen(Math.cos(a) * p.orbitR, Math.sin(a) * p.orbitR);
    ctx.strokeStyle = 'rgba(255, 210, 78, 0.9)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(dx, dy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(dx, dy, p.size + 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Scan pulse around the ship.
  if (state.scanPulse > 0) {
    const pr = (1 - state.scanPulse) * state.ship.scanRange;
    ctx.strokeStyle = `rgba(56, 230, 255, ${state.scanPulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, pr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The ship, centred.
  drawShip(ctx, w / 2, h / 2, ship.angle, t, state.input.thrust);
}

/** The surface scene: sky, mountains, ground, rover, crystals and ruins. */
export function drawSurface(ctx, w, h, state, t) {
  const planet = state.landedPlanet;
  const type = PLANET_TYPES[planet.type];
  const rng = makeRng(planet.surfaceSeed);

  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, type.sky);
  sky.addColorStop(0.6, '#2a1a4a');
  sky.addColorStop(1, '#12081e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  drawBackground(ctx, w, h * 0.55, t);

  // Big neighbour planet in the sky.
  ctx.save();
  ctx.globalAlpha = 0.9;
  const fake = { type: planet.type === 'ice' ? 'gas' : 'ice', size: 90, surfaceSeed: 7, scanned: false, signal: false };
  drawPlanet(ctx, fake, w - 190, 120, t, false);
  ctx.restore();

  // Mountain silhouettes, lit by the planet's sky.
  const ridge = (base, color, amp) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    let x = 0;
    while (x <= w) {
      const y = base - rng() * amp;
      ctx.lineTo(x, y);
      x += 90 + rng() * 90;
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  };
  ridge(h * 0.58, '#3a2560', 110);
  ridge(h * 0.66, '#4a2f70', 80);
  ridge(h * 0.72, '#241640', 50);

  // Distant crystal spires catching the light.
  ctx.fillStyle = 'rgba(180, 138, 240, 0.5)';
  for (let i = 0; i < 6; i++) {
    const sx = 120 + rng() * (w - 240);
    const sh = 30 + rng() * 50;
    ctx.beginPath();
    ctx.moveTo(sx - 10, h * 0.72);
    ctx.lineTo(sx, h * 0.72 - sh);
    ctx.lineTo(sx + 10, h * 0.72);
    ctx.closePath();
    ctx.fill();
  }

  // Ground.
  const ground = ctx.createLinearGradient(0, h * 0.72, 0, h);
  ground.addColorStop(0, type.terrain);
  ground.addColorStop(1, '#0c0616');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(rng() * w, h * 0.74 + rng() * h * 0.24, 3 + rng() * 8, 2);
  }

  // Crystal clusters and ruins.
  const features = state.surfaceFeatures || [];
  for (const f of features) {
    if (f.kind === 'crystal') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.fillStyle = f.collected ? 'rgba(180,138,240,0.25)' : '#b48af0';
      ctx.strokeStyle = '#e0c8ff';
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const cx = (k - 1) * 14;
        const ch = 26 + ((k * 13) % 22);
        ctx.beginPath();
        ctx.moveTo(cx - 8, 0);
        ctx.lineTo(cx, -ch);
        ctx.lineTo(cx + 8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (f.kind === 'ruin') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.strokeStyle = f.collected ? 'rgba(255,210,78,0.3)' : '#ffd24e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(-26, -64);
      ctx.lineTo(26, -64);
      ctx.lineTo(26, 0);
      ctx.stroke();
      ctx.fillStyle = f.collected ? 'rgba(255,210,78,0.2)' : '#ffd24e';
      ctx.beginPath();
      ctx.arc(0, -64, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (f.kind === 'signal') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.strokeStyle = `rgba(255, 210, 78, ${0.6 + pulse * 0.4})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -30, 22 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd24e';
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(10, -30);
      ctx.lineTo(0, -8);
      ctx.lineTo(-10, -30);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Rover.
  const rx = state.roverX;
  const ry = h * 0.86;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.fillStyle = '#0c0c18';
  ctx.beginPath();
  ctx.arc(-26, 0, 13, 0, Math.PI * 2);
  ctx.arc(26, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a4a5a';
  ctx.beginPath();
  ctx.arc(-26, 0, 7, 0, Math.PI * 2);
  ctx.arc(26, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfe8f2';
  ctx.strokeStyle = '#7a90a8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-52, -34, 104, 30, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38e6ff';
  ctx.fillRect(-40, -30, 26, 10);
  ctx.fillStyle = '#ffd24e';
  ctx.beginPath();
  ctx.arc(38, -38, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a90a8';
  ctx.beginPath();
  ctx.moveTo(38, -38);
  ctx.lineTo(38, -26);
  ctx.stroke();
  ctx.restore();

  // Astronaut beside the rover.
  ctx.save();
  ctx.translate(rx + 92, ry - 6);
  ctx.fillStyle = '#e8eef4';
  ctx.beginPath();
  ctx.arc(0, -34, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38b6ff';
  ctx.beginPath();
  ctx.arc(2, -35, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dfe8f2';
  ctx.fillRect(-7, -26, 14, 26);
  ctx.fillStyle = '#3a4a5a';
  ctx.fillRect(-7, -2, 5, 10);
  ctx.fillRect(2, -2, 5, 10);
  ctx.restore();
}

/** The galaxy map: nebula, routes between systems and the system nodes. */
export function drawGalaxyMap(ctx, w, h, sector, state, t) {
  drawBackground(ctx, w, h, t);
  const mapX = 60;
  const mapY = 40;
  const mapW = w - 220;
  const mapH = h - 140;

  // Routes: connect systems in order, plus a couple of cross links.
  const links = [[0, 1], [1, 3], [0, 2], [2, 4], [3, 4], [4, 5], [3, 6], [6, 7], [5, 7], [7, 8], [4, 6]];
  ctx.strokeStyle = 'rgba(126, 200, 255, 0.4)';
  ctx.setLineDash([4, 8]);
  ctx.lineWidth = 1.5;
  for (const [a, b] of links) {
    const A = sector.systems[a];
    const B = sector.systems[b];
    ctx.beginPath();
    ctx.moveTo(mapX + A.mx * mapW, mapY + A.my * mapH);
    ctx.lineTo(mapX + B.mx * mapW, mapY + B.my * mapH);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const sys of sector.systems) {
    const x = mapX + sys.mx * mapW;
    const y = mapY + sys.my * mapH;
    const isCurrent = sys.id === state.ship.systemId;
    const locked = sys.state === 'locked';
    const danger = sys.state === 'dangerous';

    if (isCurrent) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.strokeStyle = `rgba(90, 255, 200, ${0.5 + pulse * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 34 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 44);
    glow.addColorStop(0, sys.starColor + '66');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = sys.starColor;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - 3, y - 3, 4, 0, Math.PI * 2);
    ctx.fill();

    // A small planet orbiting the node.
    const pa = t * 0.5 + sys.planets.length;
    ctx.fillStyle = '#7ec8f0';
    ctx.beginPath();
    ctx.arc(x + Math.cos(pa) * 22, y + Math.sin(pa) * 22, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = locked ? '#8a8aa8' : '#eaf6ff';
    ctx.fillText(sys.name, x, y + 40);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = sys.explored ? '#5affc8' : danger ? '#ff8a8a' : locked ? '#8a8aa8' : '#7ec8f0';
    const stateLabel = locked ? '🔒 Locked' : sys.explored ? '✓ Explored' : danger ? '⚠ Dangerous' : 'Available';
    ctx.fillText(stateLabel, x, y + 56);
    if (sys.signalCount > 0 && !locked) {
      ctx.fillStyle = '#ffd24e';
      ctx.fillText(`◈ ${sys.signalCount} signal${sys.signalCount > 1 ? 's' : ''}`, x, y + 72);
    }
    if (locked) {
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = '#c8c8e8';
      ctx.fillText('🔒', x, y + 6);
    }
  }
}

/** Small radar: ship centred, planets and hazards as dots. */
export function drawRadar(ctx, x, y, r, state, t) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(6, 20, 40, 0.85)';
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.strokeStyle = 'rgba(56, 230, 255, 0.5)';
  ctx.lineWidth = 1;
  for (const rr of [r * 0.33, r * 0.66, r]) {
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.stroke();

  const scale = r / 700;
  const { ship, system } = state;
  ctx.fillStyle = '#ffd24e';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  for (const p of system.planets) {
    const a = p.orbitAngle + t * p.orbitSpeed;
    const px = x + (Math.cos(a) * p.orbitR - ship.x) * scale;
    const py = y + (Math.sin(a) * p.orbitR - ship.y) * scale;
    if (Math.hypot(px - x, py - y) > r - 4) continue;
    ctx.fillStyle = p.signal ? '#ffd24e' : '#7ec8f0';
    ctx.beginPath();
    ctx.arc(px, py, p.signal ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (system.station) {
    const px = x + (330 - ship.x) * scale;
    const py = y + (-260 - ship.y) * scale;
    ctx.fillStyle = '#5aff8a';
    ctx.fillRect(px - 3, py - 3, 6, 6);
  }
  // Sweep.
  const sa = t * 1.5;
  ctx.strokeStyle = 'rgba(56, 230, 255, 0.7)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(sa) * r, y + Math.sin(sa) * r);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#38e6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}
