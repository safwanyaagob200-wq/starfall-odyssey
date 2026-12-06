// surface.js — down on the ground: drive the rover across a painted world's
// surface, work its sites, dodge its hazards, and come back alive.

import { SURF_W, SURF_H } from './world.js';
import { drawWorld } from './art.js';
import { makeRng } from './rng.js';

const GROUND_TOP = 330;
const TERRAIN = {
  ice: { sky: ['#0a1c3f', '#123058'], ground: ['#cfe9f7', '#8fb8d8'], ridge: '#7fa8cc', speck: 'rgba(255,255,255,0.5)' },
  lava: { sky: ['#1c0703', '#3d1305'], ground: ['#3a2320', '#1c100d'], ridge: '#120806', speck: 'rgba(255,110,50,0.5)' },
  ocean: { sky: ['#06263f', '#0d4a66'], ground: ['#d9c491', '#a68d55'], ridge: '#5d7d8a', speck: 'rgba(255,255,255,0.35)' },
  desert: { sky: ['#2c1608', '#59331a'], ground: ['#e0aa62', '#b57e3e'], ridge: '#8a5a28', speck: 'rgba(120,70,20,0.35)' },
  crystal: { sky: ['#170b33', '#2d1660'], ground: ['#4a3577', '#2c1d4e'], ridge: '#1d1138', speck: 'rgba(200,160,255,0.5)' },
  jungle: { sky: ['#07281c', '#0f5136'], ground: ['#2e6b3e', '#17401f'], ridge: '#0d2c14', speck: 'rgba(140,255,170,0.35)' },
  barren: { sky: ['#10131f', '#232a3d'], ground: ['#8d94a3', '#5d6472'], ridge: '#3c424f', speck: 'rgba(0,0,0,0.25)' },
  gasgiant: { sky: ['#241203', '#59300c'], ground: ['#c98d4e', '#8a5a28'], ridge: '#5e3a16', speck: 'rgba(255,220,160,0.35)' },
  goldring: { sky: ['#241a03', '#59460c'], ground: ['#d9b45e', '#9c7c33'], ridge: '#66501c', speck: 'rgba(255,240,180,0.4)' },
};

function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function createSurface(G) {
  const { ctx, state } = G;
  const rover = { x: 260, y: SURF_H - 320, dir: 1, speed: 0 };
  let planet = null;
  let hazards = [];
  let ridges = [];
  let specks = [];
  let hurtCooldown = 0;
  let time = 0;
  const LANDER = { x: 260, y: SURF_H - 320 };

  function enter(p) {
    planet = p;
    const rng = makeRng(hashCode(p.id) + 77);
    rover.x = LANDER.x; rover.y = LANDER.y; rover.dir = 1; rover.speed = 0;
    hazards = [];
    const nHaz = p.danger * 2;
    for (let i = 0; i < nHaz; i++) {
      hazards.push({ x: rng.range(500, SURF_W - 200), y: rng.range(GROUND_TOP + 160, SURF_H - 120), r: rng.range(46, 84) });
    }
    ridges = [];
    for (let layer = 0; layer < 2; layer++) {
      const pts = [];
      const n = 26;
      for (let i = 0; i <= n; i++) pts.push({ x: (i / n) * SURF_W, y: GROUND_TOP - layer * 46 - rng.range(0, 90 - layer * 30) });
      ridges.push(pts);
    }
    specks = [];
    for (let i = 0; i < 260; i++) specks.push({ x: rng.range(0, SURF_W), y: rng.range(GROUND_TOP + 30, SURF_H - 10), r: rng.range(1, 3.4) });
  }

  function update(dt) {
    time += dt;
    const keys = G.keys;
    const accel = 340;
    let moving = false;
    if (keys.left) { rover.x -= 225 * dt; rover.dir = -1; moving = true; }
    if (keys.right) { rover.x += 225 * dt; rover.dir = 1; moving = true; }
    if (keys.up) { rover.y -= 185 * dt; moving = true; }
    if (keys.down) { rover.y += 185 * dt; moving = true; }
    rover.speed = moving ? Math.min(1, rover.speed + dt * accel / 200) : Math.max(0, rover.speed - dt * 2);
    rover.x = Math.min(SURF_W - 60, Math.max(60, rover.x));
    rover.y = Math.min(SURF_H - 60, Math.max(GROUND_TOP + 90, rover.y));

    hurtCooldown -= dt;
    for (const hz of hazards) {
      if (Math.hypot(hz.x - rover.x, hz.y - rover.y) < hz.r && hurtCooldown <= 0) {
        const dmg = Math.max(1, Math.round(4 - state.upgrades.shield * 0.7));
        let rest = dmg;
        if (state.shield > 0) {
          const absorbed = Math.min(state.shield, rest * 0.7);
          state.shield -= absorbed;
          rest -= absorbed;
        }
        state.hull -= rest;
        hurtCooldown = 1.1;
        G.feed('⚠ Surface hazard! Hull −' + dmg, '');
      }
    }

    let target = null;
    for (const s of planet.sites) {
      if (s.found) continue;
      const d = Math.hypot(s.x - rover.x, s.y - rover.y);
      if (d < 84 && (!target || d < target.d)) target = { kind: 'site', site: s, d };
    }
    const dl = Math.hypot(LANDER.x - rover.x, LANDER.y - rover.y);
    if (dl < 120 && (!target || dl < target.d)) target = { kind: 'takeoff', d: dl };
    G.promptTarget = target;
  }

  function camX() { return Math.min(SURF_W - 1280, Math.max(0, rover.x - 640)); }
  function camY() { return Math.min(SURF_H - 720, Math.max(0, rover.y - 430)); }

  function drawSite(s, sx, sy) {
    ctx.save();
    ctx.translate(sx, sy);
    if (s.kind === 'crystals') {
      ctx.shadowColor = '#54e0ff'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#7fe9ff';
      for (const [dx, h] of [[-16, 34], [0, 52], [17, 28]]) {
        ctx.beginPath();
        ctx.moveTo(dx - 9, 12); ctx.lineTo(dx, 12 - h); ctx.lineTo(dx + 9, 12);
        ctx.closePath(); ctx.fill();
      }
    } else if (s.kind === 'ruins') {
      ctx.fillStyle = '#9aa7ba';
      ctx.fillRect(-22, -26, 10, 38); ctx.fillRect(12, -18, 10, 30); ctx.fillRect(-26, -34, 52, 9);
      ctx.fillStyle = 'rgba(84,224,255,0.75)';
      ctx.fillRect(-4, -22, 8, 8);
    } else if (s.kind === 'samples') {
      ctx.shadowColor = '#a5ff7a'; ctx.shadowBlur = 12;
      ctx.fillStyle = '#b6ff8a';
      for (const [dx, dy] of [[-12, 4], [2, -6], [14, 6]]) {
        ctx.beginPath(); ctx.arc(dx, dy, 6, 0, Math.PI * 2); ctx.fill();
      }
    } else if (s.kind === 'wreck') {
      ctx.rotate(-0.35);
      ctx.fillStyle = '#7c8698';
      ctx.beginPath();
      ctx.moveTo(-30, 10); ctx.lineTo(-8, -16); ctx.lineTo(26, -6); ctx.lineTo(32, 10);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.fillRect(-2, -8, 7, 7);
    } else if (s.kind === 'signal') {
      const pulse = 1 + Math.sin(time * 3.4) * 0.12;
      ctx.strokeStyle = 'rgba(255,217,77,0.8)'; ctx.lineWidth = 2.5;
      for (const rr of [26, 42]) {
        ctx.beginPath(); ctx.arc(0, -18, rr * pulse, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#ffd94d';
      ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(-7, 12); ctx.lineTo(0, -44); ctx.lineTo(7, 12);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(6,14,28,0.72)';
    const label = { crystals: 'Crystal Cluster', ruins: 'Ancient Ruins', samples: 'Sample Field', wreck: 'Old Wreck', signal: '◈ ANCIENT SIGNAL' }[s.kind];
    ctx.font = 'bold 12.5px sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(label).width + 16;
    ctx.fillRect(sx - w / 2, sy + 20, w, 20);
    ctx.fillStyle = s.kind === 'signal' ? '#ffd94d' : '#cfeeff';
    ctx.fillText(label, sx, sy + 35);
  }

  function drawRover(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rover.dir, 1);
    // Wheels
    ctx.fillStyle = '#141a26';
    for (const wx of [-30, -4, 24]) {
      ctx.beginPath(); ctx.arc(wx, 16, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3d4b63';
      ctx.beginPath(); ctx.arc(wx, 16, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#141a26';
    }
    // Body
    const body = ctx.createLinearGradient(0, -26, 0, 14);
    body.addColorStop(0, '#e8eef7'); body.addColorStop(0.6, '#9fb2cc'); body.addColorStop(1, '#5d6f8c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-38, 12); ctx.lineTo(-30, -12); ctx.lineTo(16, -18); ctx.lineTo(38, 2); ctx.lineTo(38, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#54e0ff';
    ctx.fillRect(-24, -10, 20, 9); // cockpit glass
    // Mast + camera
    ctx.strokeStyle = '#39465e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(20, -16); ctx.lineTo(28, -40); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(29, -42, 5, 0, Math.PI * 2); ctx.fill();
    // Headlight
    const beam = ctx.createRadialGradient(40, 2, 2, 70, 6, 60);
    beam.addColorStop(0, 'rgba(255,244,190,0.5)'); beam.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.arc(62, 4, 55, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function render() {
    const t = TERRAIN[planet.type];
    const cx = camX(), cy = camY();
    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, t.sky[0]); sky.addColorStop(1, t.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 720);
    // Stars in the sky band
    ctx.fillStyle = 'rgba(230,244,255,0.8)';
    for (let i = 0; i < 60; i++) {
      const sx = ((i * 211) % 1400) - (cx * 0.25) % 1400;
      const sy = (i * 67) % 240;
      ctx.fillRect((sx + 1400) % 1400 - 60, sy, 2, 2);
    }
    // The home world hangs in this sky — the painted portrait.
    const skyX = 1060 - cx * 0.18, skyY = 108 - cy * 0.1;
    drawWorld(ctx, G.art.planets[planet.type], skyX, skyY, 64, '#9fe4ff');
    // Ridges (mountains), parallax layers.
    ridges.forEach((pts, li) => {
      ctx.fillStyle = li === 0 ? t.ridge : t.ground[1];
      ctx.globalAlpha = li === 0 ? 0.75 : 1;
      ctx.beginPath();
      const par = li === 0 ? 0.55 : 0.85;
      pts.forEach((p, i) => {
        const px = p.x - cx * par, py = p.y - cy;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.lineTo(SURF_W, GROUND_TOP + 400 - cy); ctx.lineTo(0, GROUND_TOP + 400 - cy);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    });
    // Ground
    const gy = GROUND_TOP - cy;
    const ground = ctx.createLinearGradient(0, gy, 0, 720);
    ground.addColorStop(0, t.ground[0]); ground.addColorStop(1, t.ground[1]);
    ctx.fillStyle = ground;
    ctx.fillRect(0, Math.max(0, gy + 26), 1280, 720);
    ctx.fillStyle = t.speck;
    for (const s of specks) {
      const sx = s.x - cx, sy = s.y - cy;
      if (sx < -4 || sx > 1284 || sy < -4 || sy > 724) continue;
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
    }
    // Ground detail: shards and stones so the surface reads as a place.
    for (const s of specks) {
      if (s.r <= 2.3) continue;
      const sx = s.x - cx, sy = s.y - cy;
      if (sx < -10 || sx > 1290 || sy < -10 || sy > 730) continue;
      const h = s.r * 5;
      ctx.fillStyle = planet.type === 'ice' || planet.type === 'crystal' ? 'rgba(140,230,255,0.55)' : 'rgba(20,24,36,0.30)';
      ctx.beginPath();
      ctx.moveTo(sx - s.r * 1.6, sy + 3); ctx.lineTo(sx, sy - h); ctx.lineTo(sx + s.r * 1.6, sy + 3);
      ctx.closePath(); ctx.fill();
    }
    // Hazards
    for (const hz of hazards) {
      const hx = hz.x - cx, hy = hz.y - cy;
      const hg = ctx.createRadialGradient(hx, hy, 4, hx, hy, hz.r);
      hg.addColorStop(0, 'rgba(255,90,40,0.85)'); hg.addColorStop(0.6, 'rgba(255,60,20,0.35)'); hg.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(hx, hy, hz.r, 0, Math.PI * 2); ctx.fill();
    }
    // Lander
    const lx = LANDER.x - cx, ly = LANDER.y - cy;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.fillStyle = '#8fa3c4';
    ctx.beginPath();
    ctx.moveTo(-30, 14); ctx.lineTo(-18, -26); ctx.lineTo(18, -26); ctx.lineTo(30, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#54e0ff'; ctx.fillRect(-10, -20, 20, 12);
    ctx.strokeStyle = '#5d6f8c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-18, 10); ctx.lineTo(-32, 26); ctx.moveTo(18, 10); ctx.lineTo(32, 26); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(230,246,255,0.9)';
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('LANDER', lx, ly + 48);

    // Sites
    for (const s of planet.sites) {
      if (s.found) continue;
      const sx = s.x - cx, sy = s.y - cy;
      if (sx < -80 || sx > 1360 || sy < -80 || sy > 800) continue;
      drawSite(s, sx, sy);
      if (G.promptTarget && G.promptTarget.site === s) {
        ctx.strokeStyle = 'rgba(84,224,255,' + (0.6 + 0.3 * Math.sin(time * 5)) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy - 6, 44 + Math.sin(time * 5) * 3, 0, Math.PI * 2); ctx.stroke();
      }
    }

    drawRover(rover.x - cx, rover.y - cy);
  }

  return { rover, enter, update, render, get planet() { return planet; } };
}
