// render.js — every pixel Starfall Odyssey paints: the parallax starfield
// and nebulae, the eight painted planet portraits, stations, asteroid
// fields, the ship, surface scenes, the galaxy map and the minimap.
// Portraits are painted once per planet into offscreen canvases, so the
// frame loop stays cheap however detailed a world gets.

import { Rng, clamp, lerp } from './rng.js';
import { PLANET_TYPES, systemState } from './world.js';

const portraitCache = new Map();
const hillCache = new Map();

/** The deep-space backdrop: three star layers + coloured nebula clouds. */
export function createBackdrop(seedText) {
  const rng = new Rng(seedText + '-backdrop');
  const layers = [];
  const defs = [
    { count: 240, factor: 0.18, maxR: 1.1 },
    { count: 170, factor: 0.42, maxR: 1.6 },
    { count: 90, factor: 0.7, maxR: 2.2 },
  ];
  for (const def of defs) {
    const stars = [];
    for (let i = 0; i < def.count; i++) {
      stars.push({
        x: rng.range(0, 2400),
        y: rng.range(0, 2400),
        r: rng.range(0.4, def.maxR),
        tw: rng.range(0, Math.PI * 2),
        warm: rng.chance(0.22),
      });
    }
    layers.push({ stars, factor: def.factor });
  }
  const nebulaColors = ['#27356e', '#3d1e63', '#123a5e', '#4a2050', '#173a2e'];
  const nebulas = [];
  for (let i = 0; i < 26; i++) {
    nebulas.push({
      x: rng.range(0, 9000),
      y: rng.range(0, 9000),
      r: rng.range(500, 1300),
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  return { layers, nebulas, tile: 2400 };
}

/** Paint nebulae then the three star layers with parallax + twinkle. */
export function drawBackdrop(ctx, backdrop, cam, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#050914');
  g.addColorStop(0.55, '#070d24');
  g.addColorStop(1, '#04060f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of backdrop.nebulas) {
    const sx = n.x - cam.x * 0.25;
    const sy = n.y - cam.y * 0.25;
    if (sx + n.r < 0 || sy + n.r < 0 || sx - n.r > w || sy - n.r > h) continue;
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    rg.addColorStop(0, n.color + '55');
    rg.addColorStop(1, n.color + '00');
    ctx.fillStyle = rg;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  ctx.restore();
  for (const layer of backdrop.layers) {
    const ox = -cam.x * layer.factor;
    const oy = -cam.y * layer.factor;
    for (const s of layer.stars) {
      const sx = mod(s.x + ox, backdrop.tile);
      const sy = mod(s.y + oy, backdrop.tile);
      // Tile the plane 2x2 so the wrap never shows an edge.
      for (let tx = -1; tx <= 1; tx++) {
        for (let ty = -1; ty <= 1; ty++) {
          const px = sx + tx * backdrop.tile;
          const py = sy + ty * backdrop.tile;
          if (px < -4 || py < -4 || px > w + 4 || py > h + 4) continue;
          const tw = 0.65 + 0.35 * Math.sin(t * 1.7 + s.tw);
          ctx.globalAlpha = tw;
          ctx.fillStyle = s.warm ? '#ffd9a8' : '#cfe6ff';
          ctx.beginPath();
          ctx.arc(px, py, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

/** A planet's cached portrait: layered paint, detail and atmosphere rim. */
export function planetPortrait(planet) {
  if (portraitCache.has(planet.id)) return portraitCache.get(planet.id);
  const type = PLANET_TYPES[planet.type];
  const r = planet.radius;
  const pad = planet.type === 'gasgiant' ? r * 0.85 : r * 0.3;
  const size = Math.ceil((r + pad) * 2);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const x = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const rng = new Rng(planet.seed);

  if (planet.type === 'gasgiant') paintRing(x, cx, cy, r, rng, true);
  // Atmosphere halo behind the disc.
  const halo = x.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 1.28);
  halo.addColorStop(0, type.rim + '00');
  halo.addColorStop(0.8, type.rim + '30');
  halo.addColorStop(1, type.rim + '00');
  x.fillStyle = halo;
  x.fillRect(0, 0, size, size);
  // Body.
  const body = x.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.15, cx, cy, r * 1.05);
  body.addColorStop(0, type.band);
  body.addColorStop(0.55, type.base);
  body.addColorStop(1, type.deep);
  x.fillStyle = body;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.clip();
  paintSurfaceDetail(x, planet, type, cx, cy, r, rng);
  // Night-side shading + rim light.
  const shade = x.createLinearGradient(cx - r, cy, cx + r, cy);
  shade.addColorStop(0, 'rgba(255,255,255,0.20)');
  shade.addColorStop(0.45, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,10,0.55)');
  x.fillStyle = shade;
  x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.restore();
  // Rim glow.
  x.strokeStyle = type.rim;
  x.globalAlpha = 0.75;
  x.lineWidth = 2;
  x.beginPath();
  x.arc(cx, cy, r - 1, 0, Math.PI * 2);
  x.stroke();
  x.globalAlpha = 1;
  if (planet.type === 'gasgiant') paintRing(x, cx, cy, r, rng, false);
  const out = { canvas: c, pad };
  portraitCache.set(planet.id, out);
  return out;
}

/** Per-type surface painting inside the clipped disc. */
function paintSurfaceDetail(x, planet, type, cx, cy, r, rng) {
  if (planet.type === 'gasgiant') {
    // Horizontal weather bands + the great storm.
    for (let i = 0; i < 9; i++) {
      const by = cy - r + (i / 9) * r * 2 + rng.range(-4, 4);
      x.fillStyle = i % 2 ? 'rgba(255,235,200,0.16)' : 'rgba(90,45,10,0.20)';
      x.fillRect(cx - r, by, r * 2, r * rng.range(0.1, 0.22));
    }
    const sx = cx + r * rng.range(-0.3, 0.3);
    const sy = cy + r * rng.range(0.05, 0.4);
    const storm = x.createRadialGradient(sx, sy, 1, sx, sy, r * 0.3);
    storm.addColorStop(0, 'rgba(255,120,60,0.85)');
    storm.addColorStop(1, 'rgba(255,120,60,0)');
    x.fillStyle = storm;
    x.beginPath();
    x.ellipse(sx, sy, r * 0.3, r * 0.17, 0, 0, Math.PI * 2);
    x.fill();
    return;
  }
  if (planet.type === 'ice') {
    x.fillStyle = 'rgba(255,255,255,0.5)';
    x.beginPath();
    x.ellipse(cx, cy - r * 0.82, r * 0.55, r * 0.22, 0, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = 'rgba(70,120,180,0.5)';
    x.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      x.beginPath();
      let px = cx + rng.range(-r, r) * 0.8;
      let py = cy + rng.range(-r, r) * 0.8;
      x.moveTo(px, py);
      for (let j = 0; j < 4; j++) {
        px += rng.range(-r * 0.3, r * 0.3);
        py += rng.range(-r * 0.2, r * 0.2);
        x.lineTo(px, py);
      }
      x.stroke();
    }
    return;
  }
  if (planet.type === 'lava') {
    x.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 10; i++) {
      x.beginPath();
      x.arc(cx + rng.range(-r, r) * 0.8, cy + rng.range(-r, r) * 0.8, rng.range(3, r * 0.16), 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#ffb03a';
    x.shadowColor = '#ff7a1a';
    x.shadowBlur = 8;
    x.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      let px = cx + rng.range(-r, r) * 0.7;
      let py = cy + rng.range(-r, r) * 0.7;
      x.moveTo(px, py);
      for (let j = 0; j < 5; j++) {
        px += rng.range(-r * 0.35, r * 0.35);
        py += rng.range(-r * 0.25, r * 0.25);
        x.lineTo(px, py);
      }
      x.stroke();
    }
    x.shadowBlur = 0;
    return;
  }
  if (planet.type === 'ocean') {
    x.fillStyle = 'rgba(190,240,255,0.55)';
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.ellipse(cx + rng.range(-r, r) * 0.6, cy + rng.range(-r, r) * 0.6, rng.range(r * 0.14, r * 0.3), rng.range(r * 0.07, r * 0.14), rng.range(0, 3), 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = 'rgba(60,190,120,0.5)';
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      x.ellipse(cx + rng.range(-r, r) * 0.7, cy + rng.range(-r, r) * 0.7, rng.range(r * 0.1, r * 0.22), rng.range(r * 0.06, r * 0.12), rng.range(0, 3), 0, Math.PI * 2);
      x.fill();
    }
    return;
  }
  if (planet.type === 'crystal') {
    for (let i = 0; i < 12; i++) {
      const px = cx + rng.range(-r, r) * 0.75;
      const py = cy + rng.range(-r, r) * 0.75;
      const s = rng.range(5, r * 0.22);
      x.fillStyle = i % 2 ? 'rgba(220,190,255,0.85)' : 'rgba(140,90,255,0.8)';
      x.beginPath();
      x.moveTo(px, py - s);
      x.lineTo(px + s * 0.4, py + s * 0.5);
      x.lineTo(px - s * 0.4, py + s * 0.5);
      x.closePath();
      x.fill();
    }
    return;
  }
  if (planet.type === 'jungle') {
    for (let i = 0; i < 16; i++) {
      x.fillStyle = i % 2 ? 'rgba(20,90,40,0.5)' : 'rgba(140,255,170,0.28)';
      x.beginPath();
      x.arc(cx + rng.range(-r, r) * 0.8, cy + rng.range(-r, r) * 0.8, rng.range(4, r * 0.2), 0, Math.PI * 2);
      x.fill();
    }
    return;
  }
  // desert + barren: craters and dunes.
  for (let i = 0; i < 9; i++) {
    const px = cx + rng.range(-r, r) * 0.78;
    const py = cy + rng.range(-r, r) * 0.78;
    const cr = rng.range(3, r * 0.18);
    x.fillStyle = 'rgba(0,0,0,0.22)';
    x.beginPath();
    x.arc(px, py, cr, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.18)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.arc(px, py, cr, Math.PI * 1.05, Math.PI * 1.7);
    x.stroke();
  }
  if (planet.type === 'desert') {
    x.strokeStyle = 'rgba(120,84,30,0.4)';
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      x.arc(cx + rng.range(-r, r) * 0.5, cy + rng.range(-r, r) * 0.6, rng.range(r * 0.2, r * 0.45), 0.15, Math.PI * 0.6);
      x.stroke();
    }
  }
}

/** A gas giant's ring, split so the disc can pass through it. */
function paintRing(x, cx, cy, r, rng, back) {
  x.save();
  x.translate(cx, cy);
  x.scale(1, 0.34);
  const from = back ? Math.PI : 0;
  const to = back ? Math.PI * 2 : Math.PI;
  for (let i = 0; i < 4; i++) {
    x.strokeStyle = `rgba(255,214,150,${0.34 - i * 0.06})`;
    x.lineWidth = 3.5 - i * 0.6;
    x.beginPath();
    x.arc(0, 0, r * (1.25 + i * 0.13), from, to);
    x.stroke();
  }
  x.restore();
}

/** Draw a planet in world space (ctx already camera-transformed). */
export function drawPlanet(ctx, planet, t, opts) {
  const { canvas, pad } = planetPortrait(planet);
  ctx.drawImage(canvas, planet.x - planet.radius - pad, planet.y - planet.radius - pad);
  if (opts && opts.selected) {
    ctx.strokeStyle = 'rgba(125,249,255,0.9)';
    ctx.lineWidth = 2;
    const rr = planet.radius + 10 + Math.sin(t * 4) * 2.5;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (planet.signalHere && !planet.signalTaken) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    ctx.strokeStyle = `rgba(255,217,77,${0.35 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, planet.radius + 18 + pulse * 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(230,246,255,0.92)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(planet.scanned ? planet.name : 'Unknown World', planet.x, planet.y + planet.radius + pad * 0.4 + 18);
}

/** The system star: a bright core with a soft corona. */
export function drawStar(ctx, system, t) {
  const flicker = 1 + Math.sin(t * 2.2 + system.id) * 0.05;
  const r = system.starRadius * flicker;
  const g = ctx.createRadialGradient(system.x, system.y, 0, system.x, system.y, r * 4.2);
  g.addColorStop(0, system.starColor + 'cc');
  g.addColorStop(0.25, system.starColor + '44');
  g.addColorStop(1, system.starColor + '00');
  ctx.fillStyle = g;
  ctx.fillRect(system.x - r * 4.2, system.y - r * 4.2, r * 8.4, r * 8.4);
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(system.x, system.y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = system.starColor;
  ctx.beginPath();
  ctx.arc(system.x, system.y, r * 0.8, 0, Math.PI * 2);
  ctx.fill();
}

/** A ring station with blinking beacons and a glowing docking ring. */
export function drawStation(ctx, station, t) {
  ctx.save();
  ctx.translate(station.x, station.y);
  const rot = t * 0.12;
  ctx.rotate(rot);
  ctx.strokeStyle = '#8fb8d8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(125,249,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.fillStyle = '#5e7d99';
    ctx.fillRect(Math.cos(a) * 34 - 5, Math.sin(a) * 34 - 5, 10, 10);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(station.x, station.y);
  ctx.fillStyle = '#dfeeff';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  const blink = Math.sin(t * 3.4) > 0 ? '#ffd94d' : '#7a5c10';
  ctx.fillStyle = blink;
  ctx.beginPath();
  ctx.arc(0, -44, 3.4, 0, Math.PI * 2);
  ctx.arc(44, 0, 3.4, 0, Math.PI * 2);
  ctx.arc(0, 44, 3.4, 0, Math.PI * 2);
  ctx.arc(-44, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(230,246,255,0.92)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(station.name, station.x, station.y + 66);
}

/** One asteroid field: seeded rocks, each slowly rotating. */
export function drawAsteroidField(ctx, field, t) {
  for (const rock of field.rocks) {
    const x = field.x + rock.dx;
    const y = field.y + rock.dy;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.phase + t * rock.spin);
    ctx.fillStyle = '#6e675e';
    ctx.strokeStyle = '#9a958c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < rock.jag; i++) {
      const a = (i / rock.jag) * Math.PI * 2;
      const rr = rock.r * (0.75 + ((i * 37) % 10) / 28);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** The Starfall herself: a white-and-cyan survey dart with gold trim. */
export function drawShip(ctx, ship, t, particles) {
  drawParticles(ctx, particles);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flame = 16 + Math.sin(t * 42) * 5 + Math.random() * 4;
    const fg = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
    fg.addColorStop(0, 'rgba(160,240,255,0.95)');
    fg.addColorStop(0.4, 'rgba(60,160,255,0.75)');
    fg.addColorStop(1, 'rgba(40,60,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  const blinkOff = ship.invulnerable > 0 && Math.sin(t * 26) > 0;
  ctx.globalAlpha = blinkOff ? 0.35 : 1;
  // Wings.
  ctx.fillStyle = '#2a6ea8';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-16, -15);
  ctx.lineTo(-11, -3);
  ctx.closePath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-16, 15);
  ctx.lineTo(-11, 3);
  ctx.closePath();
  ctx.fill();
  // Hull.
  const hg = ctx.createLinearGradient(0, -8, 0, 8);
  hg.addColorStop(0, '#f4faff');
  hg.addColorStop(0.5, '#b9d6ea');
  hg.addColorStop(1, '#6e93b0');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(6, -7);
  ctx.lineTo(-13, -6);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-13, 6);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(6, -7);
  ctx.lineTo(-13, -6);
  ctx.moveTo(6, 7);
  ctx.lineTo(-13, 6);
  ctx.stroke();
  // Canopy.
  ctx.fillStyle = '#37e0f0';
  ctx.beginPath();
  ctx.ellipse(8, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Engine-trail and effect particles, drawn in world space. */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** An expanding scan ring. */
export function drawScanPulse(ctx, x, y, radius, strength) {
  ctx.strokeStyle = `rgba(125,249,255,${0.55 * strength})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(125,249,255,${0.22 * strength})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.94, 0, Math.PI * 2);
  ctx.stroke();
}

/** The surface scene: sky, far hills, ground, sites and the rover. */
export function drawSurface(ctx, planet, rover, t, w, h) {
  const type = PLANET_TYPES[planet.type];
  const horizon = h * 0.58;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#04060f');
  sky.addColorStop(1, type.sky);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 2);
  // Stars scattered across the surface sky, seeded by the planet.
  const skyRng = new Rng(planet.seed ^ 0x57a2);
  ctx.fillStyle = 'rgba(220,238,255,0.85)';
  for (let i = 0; i < 70; i++) {
    const sx = skyRng.range(0, w);
    const sy = skyRng.range(0, horizon * 0.8);
    ctx.globalAlpha = skyRng.range(0.25, 0.9);
    ctx.beginPath();
    ctx.arc(sx, sy, skyRng.range(0.6, 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // A low sun/moon disc on the horizon sky.
  ctx.fillStyle = 'rgba(255,244,214,0.9)';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.16, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,244,214,0.18)';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.16, 52, 0, Math.PI * 2);
  ctx.fill();
  const hills = surfaceHills(planet);
  paintHillLayer(ctx, hills.far, horizon, type.deep, w);
  paintHillLayer(ctx, hills.near, horizon + 26, type.groundDark, w);
  // Ground.
  const gg = ctx.createLinearGradient(0, horizon, 0, h);
  gg.addColorStop(0, type.ground);
  gg.addColorStop(1, type.groundDark);
  ctx.fillStyle = gg;
  ctx.fillRect(0, horizon + 24, w, h - horizon);
  if (planet.type === 'lava') paintLavaPools(ctx, planet, horizon, w, h, t);
  if (planet.type === 'ice') paintIceShine(ctx, planet, horizon, w, h);
  // Sites along the ground line.
  for (const site of planet.sites) {
    const sx = site.x * w;
    const sy = horizon + 30 + site.y * (h - horizon - 90);
    drawSite(ctx, site, planet, sx, sy, t);
  }
  drawRover(ctx, rover.x * w, horizon + 30 + 0.68 * (h - horizon - 90), rover, t);
}

/** Deterministic hill silhouettes for a planet's surface. */
function surfaceHills(planet) {
  if (hillCache.has(planet.id)) return hillCache.get(planet.id);
  const rng = new Rng(planet.seed ^ 0x5eed);
  const mk = (n, amp) => {
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(rng.range(0.3, 1) * amp);
    return pts;
  };
  const hills = { far: mk(9, 90), near: mk(12, 55) };
  hillCache.set(planet.id, hills);
  return hills;
}

function paintHillLayer(ctx, pts, baseY, color, w) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const step = w / (pts.length - 1);
  for (let i = 0; i < pts.length; i++) ctx.lineTo(i * step, baseY - pts[i]);
  ctx.lineTo(w, baseY);
  ctx.closePath();
  ctx.fill();
}

function paintLavaPools(ctx, planet, horizon, w, h, t) {
  const rng = new Rng(planet.seed ^ 0x1a7a);
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const px = rng.range(0.05, 0.95) * w;
    const py = horizon + 70 + rng.range(0, h - horizon - 110);
    const pr = rng.range(24, 60);
    const glow = 0.65 + 0.35 * Math.sin(t * 2 + i * 1.7);
    const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
    g.addColorStop(0, `rgba(255,190,60,${0.9 * glow})`);
    g.addColorStop(0.6, `rgba(255,90,20,${0.7 * glow})`);
    g.addColorStop(1, 'rgba(255,60,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintIceShine(ctx, planet, horizon, w, h) {
  const rng = new Rng(planet.seed ^ 0x1ce);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 10; i++) {
    const px = rng.range(0, w);
    const py = horizon + 50 + rng.range(0, h - horizon - 70);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + rng.range(14, 46), py + rng.range(-4, 4));
    ctx.stroke();
  }
}

/** One surface site: ruins, crystals, samples, a wreck, life, or a signal. */
export function drawSite(ctx, site, planet, x, y, t) {
  const found = site.found;
  ctx.save();
  ctx.translate(x, y);
  if (!found) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 3 + x);
    ctx.strokeStyle = site.kind === 'signal' ? `rgba(255,217,77,${0.4 + pulse * 0.5})` : `rgba(125,249,255,${0.25 + pulse * 0.35})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -14, 20 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = found ? 0.45 : 1;
  if (site.kind === 'ruins') {
    ctx.fillStyle = '#cbb98f';
    ctx.fillRect(-22, -38, 9, 38);
    ctx.fillRect(13, -30, 9, 30);
    ctx.fillRect(-26, -46, 52, 8);
    ctx.fillStyle = '#8a7a52';
    ctx.fillRect(-4, -24, 8, 24);
  } else if (site.kind === 'crystals' || site.kind === 'signal') {
    const gold = site.kind === 'signal';
    ctx.fillStyle = gold ? '#ffd94d' : '#7df9ff';
    for (const [dx, s] of [[-12, 20], [0, 30], [13, 16]]) {
      ctx.beginPath();
      ctx.moveTo(dx - s * 0.28, 0);
      ctx.lineTo(dx, -s);
      ctx.lineTo(dx + s * 0.28, 0);
      ctx.closePath();
      ctx.fill();
    }
    if (gold) {
      ctx.fillStyle = 'rgba(255,217,77,0.25)';
      ctx.beginPath();
      ctx.arc(0, -14, 30, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'wreck') {
    ctx.fillStyle = '#7d8a99';
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-8, -18);
    ctx.lineTo(20, -12);
    ctx.lineTo(28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3d4a57';
    ctx.fillRect(-2, -14, 10, 8);
  } else if (site.kind === 'lifeform') {
    ctx.fillStyle = '#57c474';
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.ellipse(dx, -8, 6, 12 + (dx === 0 ? 5 : 0), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#b6ffc4';
    ctx.beginPath();
    ctx.arc(0, -24, 4, 0, Math.PI * 2);
    ctx.arc(-14, -18, 3, 0, Math.PI * 2);
    ctx.arc(14, -18, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // samples: a scatter of glowing nodules.
    ctx.fillStyle = '#ffd9a0';
    for (const [dx, dy, r] of [[-14, -3, 4], [-4, -6, 5], [7, -3, 4], [15, -5, 3]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.fillStyle = found ? 'rgba(160,190,210,0.75)' : 'rgba(235,248,255,0.95)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(found ? site.name + ' ✓' : site.name, x, y + 18);
}

/** The little rover, headlights on, wheels down. */
export function drawRover(ctx, x, y, rover, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rover.facing * 1.3, 1.3);
  // Headlight cone.
  const cone = ctx.createLinearGradient(10, -16, 90, -10);
  cone.addColorStop(0, 'rgba(255,244,190,0.30)');
  cone.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(12, -18);
  ctx.lineTo(96, -30);
  ctx.lineTo(96, 2);
  ctx.closePath();
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#14181f';
  for (const dx of [-16, 0, 16]) {
    ctx.beginPath();
    ctx.arc(dx, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5e7d99';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // Body.
  const bg = ctx.createLinearGradient(0, -26, 0, -6);
  bg.addColorStop(0, '#f4faff');
  bg.addColorStop(1, '#7d99b0');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-22, -8);
  ctx.lineTo(-16, -22);
  ctx.lineTo(14, -22);
  ctx.lineTo(24, -10);
  ctx.lineTo(24, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#37e0f0';
  ctx.fillRect(2, -20, 10, 7);
  // Mast + dish.
  ctx.strokeStyle = '#dfeeff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -22);
  ctx.lineTo(-10, -36);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.ellipse(-6, -37, 7, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The galaxy map: every system, its state, and the routes between rings. */
export function drawGalaxyMap(ctx, sector, currentId, signalsFound, w, h, hoverId) {
  ctx.fillStyle = 'rgba(3,6,18,0.96)';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min(w, h) / 9800;
  const ox = w / 2 - 4500 * scale;
  const oy = h / 2 - 4500 * scale;
  const px = (x) => ox + x * scale;
  const py = (y) => oy + y * scale;
  // Routes: each system to its two nearest neighbours.
  ctx.strokeStyle = 'rgba(90,140,190,0.30)';
  ctx.lineWidth = 1.4;
  for (const s of sector.systems) {
    const near = sector.systems
      .filter((o) => o !== s)
      .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))
      .slice(0, 2);
    for (const n of near) {
      ctx.beginPath();
      ctx.moveTo(px(s.x), py(s.y));
      ctx.lineTo(px(n.x), py(n.y));
      ctx.stroke();
    }
  }
  const stateColors = {
    available: '#7df9ff', dangerous: '#ff9a5c', explored: '#8dff9a', locked: '#5e6d80',
  };
  for (const s of sector.systems) {
    const state = systemState(s, signalsFound);
    const color = stateColors[state];
    const isCurrent = s.id === currentId;
    const isHover = s.id === hoverId;
    ctx.fillStyle = s.starColor;
    ctx.beginPath();
    ctx.arc(px(s.x), py(s.y), isCurrent ? 9 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = isHover ? 3 : 2;
    ctx.beginPath();
    ctx.arc(px(s.x), py(s.y), (isCurrent ? 15 : 12) + (isHover ? 3 : 0), 0, Math.PI * 2);
    ctx.stroke();
    if (s.hasStation) {
      ctx.fillStyle = '#dfeeff';
      ctx.fillRect(px(s.x) + 12, py(s.y) - 14, 5, 5);
    }
    ctx.fillStyle = color;
    ctx.font = isCurrent ? '700 14px system-ui, sans-serif' : '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(s.name, px(s.x), py(s.y) + 32);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(200,225,245,0.8)';
    ctx.fillText(state.toUpperCase() + (state === 'locked' ? ' — needs 3 signals' : ''), px(s.x), py(s.y) + 46);
  }
  return { px, py, scale };
}

/** The corner minimap: systems, planets of the current system, the ship. */
export function drawMinimap(ctx, sector, ship, currentSystem, x, y, size) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,10,24,0.78)';
  ctx.strokeStyle = 'rgba(125,249,255,0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, size, size, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  roundRect(ctx, x, y, size, size, 8);
  ctx.clip();
  const s = size / 9000;
  for (const sys of sector.systems) {
    ctx.fillStyle = sys.id === currentSystem.id ? '#ffd94d' : 'rgba(160,200,235,0.75)';
    ctx.beginPath();
    ctx.arc(x + sys.x * s, y + sys.y * s, sys.id === currentSystem.id ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of currentSystem.planets) {
    ctx.fillStyle = p.scanned ? PLANET_TYPES[p.type].rim : 'rgba(200,215,230,0.5)';
    ctx.beginPath();
    ctx.arc(x + p.x * s, y + p.y * s, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + ship.x * s, y + ship.y * s, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(190,225,250,0.85)';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', x + 8, y + 14);
}

/** Soft dark corners so the frame reads as a cockpit view. */
export function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(2,4,14,0)');
  g.addColorStop(1, 'rgba(2,4,14,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A labelled progress bar used by the HUD and panels. */
export function drawBar(ctx, x, y, w, hgt, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(6,14,30,0.8)';
  roundRect(ctx, x, y, w, hgt, 4);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), hgt - 3, 3);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(235,248,255,0.95)';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 7, y + hgt - 4.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 7, y + hgt - 4.5);
}

export { lerp };
