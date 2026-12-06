// paint.js — paints the planets: layered-gradient spheres with an
// atmosphere rim, type features (bands, craters, lava cracks, crystal
// shards, jungle canopy) and the ringed giant's rings. Portraits are
// cached per planet so flight and the Scan Results panel share one look.

import { Rng } from './rng.js';
import { PLANET_TYPES } from './world.js';

const portraitCache = new Map();

export function paintPlanetBody(ctx, cx, cy, r, planet) {
  const type = PLANET_TYPES[planet.type];
  const c = type.colors;
  const rng = new Rng('planet-' + planet.id);

  ctx.save();
  // Atmosphere halo.
  const halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.35);
  halo.addColorStop(0, c.glow + '55');
  halo.addColorStop(1, c.glow + '00');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Sphere with a lit upper-left.
  const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r * 1.05);
  body.addColorStop(0, c.hi);
  body.addColorStop(0.45, c.mid);
  body.addColorStop(1, c.lo);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (planet.type === 'gasgiant') {
    for (let i = 0; i < 7; i++) {
      const y = cy - r + (i / 7) * 2 * r + rng.range(-3, 3);
      ctx.fillStyle = i % 2 ? '#ffffff22' : '#3a1c5e2e';
      ctx.fillRect(cx - r, y, 2 * r, r * 0.16);
    }
    ctx.fillStyle = '#ffdf9e88';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.3, cy + r * 0.25, r * 0.28, r * 0.13, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.type === 'ice') {
    ctx.strokeStyle = '#ffffff90';
    ctx.lineWidth = Math.max(1, r * 0.02);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = cx + rng.range(-r, r) * 0.8;
      let y = cy + rng.range(-r, r) * 0.8;
      ctx.moveTo(x, y);
      for (let j = 0; j < 3; j++) {
        x += rng.range(-r * 0.3, r * 0.3);
        y += rng.range(0, r * 0.3);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff70';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc(cx + rng.range(-r, r) * 0.85, cy + rng.range(-r, r) * 0.85, rng.range(1, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'lava') {
    ctx.strokeStyle = '#ffb347';
    ctx.shadowColor = '#ff7a1a';
    ctx.shadowBlur = r * 0.12;
    ctx.lineWidth = Math.max(1.4, r * 0.03);
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      let x = cx + rng.range(-r, r) * 0.7;
      let y = cy + rng.range(-r, r) * 0.7;
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        x += rng.range(-r * 0.35, r * 0.35);
        y += rng.range(-r * 0.2, r * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else if (planet.type === 'ocean') {
    ctx.strokeStyle = '#bff1ff70';
    ctx.lineWidth = Math.max(1, r * 0.03);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const y = cy + rng.range(-r, r) * 0.8;
      ctx.ellipse(cx + rng.range(-r, r) * 0.3, y, r * rng.range(0.3, 0.6), r * 0.09, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#eaffff90';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + rng.range(-r, r) * 0.6, cy + rng.range(-r, r) * 0.6, r * 0.16, r * 0.07, rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (planet.type === 'desert') {
    ctx.strokeStyle = '#8a5a1d66';
    ctx.lineWidth = Math.max(1.4, r * 0.035);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      const y = cy + rng.range(-r, r) * 0.85;
      ctx.arc(cx + rng.range(-r, r) * 0.4, y, r * rng.range(0.3, 0.55), 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    drawCraters(ctx, cx, cy, r, rng, '#8a5a1d55');
  } else if (planet.type === 'crystal') {
    for (let i = 0; i < 9; i++) {
      const x = cx + rng.range(-r, r) * 0.75;
      const y = cy + rng.range(-r, r) * 0.75;
      const h = rng.range(r * 0.18, r * 0.42);
      const w = h * 0.32;
      const grad = ctx.createLinearGradient(x, y - h, x, y);
      grad.addColorStop(0, '#e9c9ff');
      grad.addColorStop(1, '#7a3cff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x, y - h);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fill();
    }
  } else if (planet.type === 'jungle') {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#7fe07f40' : '#0d331866';
      ctx.beginPath();
      ctx.arc(cx + rng.range(-r, r) * 0.8, cy + rng.range(-r, r) * 0.8, rng.range(r * 0.08, r * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawCraters(ctx, cx, cy, r, rng, '#241c1466');
    ctx.fillStyle = '#ffffff14';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(cx + rng.range(-r, r), cy + rng.range(-r, r), rng.range(2, 6), rng.range(1, 3));
    }
  }

  // Terminator shadow for depth.
  const shade = ctx.createRadialGradient(cx - r * 0.5, cy - r * 0.5, r * 0.4, cx, cy, r * 1.25);
  shade.addColorStop(0, '#00000000');
  shade.addColorStop(1, '#02061088');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  ctx.restore();

  // Rim light.
  ctx.save();
  ctx.strokeStyle = c.glow + 'aa';
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.9, Math.PI * 1.75);
  ctx.stroke();
  ctx.restore();
}

function drawCraters(ctx, cx, cy, r, rng, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(cx + rng.range(-r, r) * 0.75, cy + rng.range(-r, r) * 0.75, rng.range(r * 0.05, r * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawRings(ctx, cx, cy, r, behind) {
  ctx.save();
  ctx.strokeStyle = '#ffcf9e';
  ctx.globalAlpha = behind ? 0.45 : 0.9;
  for (let i = 0; i < 3; i++) {
    ctx.lineWidth = r * (0.05 + i * 0.02);
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * (1.45 + i * 0.22), r * (0.42 + i * 0.07), -0.32, behind ? Math.PI : 0, behind ? Math.PI * 2 : Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

// A cached square portrait (body + rings) for the Scan Results panel.
export function planetPortrait(planet) {
  if (portraitCache.has(planet.id)) return portraitCache.get(planet.id);
  const size = 300;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  const r = planet.type === 'gasgiant' ? 92 : 108;
  if (planet.type === 'gasgiant') drawRings(ctx, size / 2, size / 2, r, true);
  paintPlanetBody(ctx, size / 2, size / 2, r, planet);
  if (planet.type === 'gasgiant') drawRings(ctx, size / 2, size / 2, r, false);
  portraitCache.set(planet.id, cv);
  return cv;
}
