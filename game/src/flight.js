// flight.js — flying the ship through a star system: inertial thrust, painted
// worlds, asteroid fields, the station, deep-space events and the radar.

import { WORLD_W, WORLD_H } from './world.js';
import { PLANET_GLOW, drawWorld } from './art.js';
import { makeRng } from './rng.js';

const SHIP_R = 26;

export function createFlight(G) {
  const { ctx, state } = G;
  const ship = { x: WORLD_W / 2, y: WORLD_H / 2 + 320, vx: 0, vy: 0, heading: -Math.PI / 2 };
  const particles = [];
  let stars = [];
  let scanAnim = null;
  let eventTimer = 26;
  let activeEvent = null; // {kind:'beacon'|'derelict', x, y}
  let storm = 0;
  let hurtCooldown = 0;
  let time = 0;

  function buildStars(sysIndex) {
    const rng = makeRng(9000 + sysIndex * 131);
    stars = [];
    for (let layer = 0; layer < 3; layer++) {
      const n = 130 - layer * 30;
      for (let i = 0; i < n; i++) {
        stars.push({
          x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
          r: rng.range(0.6, 1.9 - layer * 0.4), layer,
          tw: rng.range(0, Math.PI * 2),
        });
      }
    }
  }

  function enter(sysIndex) {
    buildStars(sysIndex);
    ship.x = WORLD_W / 2; ship.y = WORLD_H / 2 + 320;
    ship.vx = 0; ship.vy = 0; ship.heading = -Math.PI / 2;
    scanAnim = null; activeEvent = null; storm = 0;
    eventTimer = 24 + Math.random() * 18;
  }

  // The Aegis shield drinks most of every hit before the hull feels it;
  // it recharges while the sky is calm.
  function damage(amount) {
    let rest = amount;
    if (state.shield > 0) {
      const absorbed = Math.min(state.shield, rest * 0.7);
      state.shield -= absorbed;
      rest -= absorbed;
    }
    state.hull -= rest;
  }

  function startScan(planet) {
    if (scanAnim) return;
    scanAnim = { planet, t: 0 };
  }

  function nearestTarget() {
    const sys = G.currentSystem();
    let best = null;
    for (const p of sys.planets) {
      const d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < p.radius + 120 && (!best || d < best.d)) best = { kind: p.scanned ? 'land' : 'scan', planet: p, d };
    }
    if (sys.station) {
      const d = Math.hypot(sys.station.x - ship.x, sys.station.y - ship.y);
      if (d < 150 && (!best || d < best.d)) best = { kind: 'dock', station: sys.station, d };
    }
    if (activeEvent) {
      const d = Math.hypot(activeEvent.x - ship.x, activeEvent.y - ship.y);
      if (d < 90 && (!best || d < best.d)) best = { kind: 'event', event: activeEvent, d };
    }
    return best;
  }

  function spawnEvent() {
    const roll = Math.random();
    if (roll < 0.36) {
      storm = 8;
      G.feed('⚠ Solar storm rolling in — shields up!', 'gold');
      G.toast('⚠ Solar storm! Hull taking damage', true);
    } else {
      const kind = roll < 0.68 ? 'beacon' : 'derelict';
      activeEvent = {
        kind,
        x: Math.min(WORLD_W - 300, Math.max(300, ship.x + (Math.random() - 0.5) * 2200)),
        y: Math.min(WORLD_H - 300, Math.max(300, ship.y + (Math.random() - 0.5) * 1600)),
      };
      G.feed(kind === 'beacon' ? '📡 Distress beacon detected — check the radar' : '🛰 A drifting derelict appeared on sensors', 'gold');
    }
  }

  function update(dt) {
    time += dt;
    const st = state;
    const keys = G.keys;
    const engineLvl = st.upgrades.engine;
    const thrustPower = 300 * (1 + engineLvl * 0.16);
    let thrusting = false;

    if (keys.up) { ship.vx += Math.cos(ship.heading) * thrustPower * dt; ship.vy += Math.sin(ship.heading) * thrustPower * dt; thrusting = true; }
    if (keys.down) { ship.vx -= Math.cos(ship.heading) * thrustPower * 0.55 * dt; ship.vy -= Math.sin(ship.heading) * thrustPower * 0.55 * dt; thrusting = true; }
    if (keys.left) ship.heading -= 2.6 * dt;
    if (keys.right) ship.heading += 2.6 * dt;

    if (thrusting && st.fuel > 0) {
      st.fuel = Math.max(0, st.fuel - dt * 1.15);
      st.stats.fullBurnSeconds += keys.up ? dt : 0;
      if (Math.random() < 0.75) {
        particles.push({
          x: ship.x - Math.cos(ship.heading) * SHIP_R, y: ship.y - Math.sin(ship.heading) * SHIP_R,
          vx: -Math.cos(ship.heading) * 130 + (Math.random() - 0.5) * 40,
          vy: -Math.sin(ship.heading) * 130 + (Math.random() - 0.5) * 40,
          life: 0.5, max: 0.5,
        });
      }
    }
    if (thrusting && st.fuel <= 0) G.toast('Out of fuel — find a station… if you can drift to one', true);

    ship.vx *= Math.pow(0.35, dt); ship.vy *= Math.pow(0.35, dt);
    const spd = Math.hypot(ship.vx, ship.vy);
    const maxSpd = 340 * (1 + engineLvl * 0.1);
    if (spd > maxSpd) { ship.vx = ship.vx / spd * maxSpd; ship.vy = ship.vy / spd * maxSpd; }
    ship.x = Math.min(WORLD_W - 40, Math.max(40, ship.x + ship.vx * dt));
    ship.y = Math.min(WORLD_H - 40, Math.max(40, ship.y + ship.vy * dt));

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Asteroid fields: drift, graze, collide.
    hurtCooldown -= dt;
    const sys = G.currentSystem();
    for (const field of sys.fields) {
      for (const rock of field.rocks) {
        rock.spin += dt * 0.15;
        const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
        if (d < rock.r + SHIP_R - 6) {
          if (hurtCooldown <= 0) {
            const dmg = Math.max(1, Math.round(6 - st.upgrades.shield * 0.9));
            damage(dmg);
            hurtCooldown = 0.9;
            G.feed('💥 Asteroid impact! Hull −' + dmg, '');
            const push = Math.atan2(ship.y - rock.y, ship.x - rock.x);
            ship.vx = Math.cos(push) * 190; ship.vy = Math.sin(push) * 190;
          }
        } else if (d < rock.r + SHIP_R + 26 && !rock.grazed) {
          rock.grazed = true;
          st.stats.nearMisses += 1;
        }
      }
    }

    // Scan animation completes into the Scan Results panel.
    if (scanAnim) {
      scanAnim.t += dt;
      if (scanAnim.t >= 1.5) {
        const planet = scanAnim.planet;
        scanAnim = null;
        G.hooks.onScanned(planet);
      }
    }

    // Random deep-space events.
    eventTimer -= dt;
    if (eventTimer <= 0) { spawnEvent(); eventTimer = 40 + Math.random() * 30; }
    if (storm > 0) {
      storm -= dt;
      const drain = Math.max(0.2, 1.5 - st.upgrades.shield * 0.28);
      damage(drain * dt);
    } else if (state.shield < 100) {
      state.shield = Math.min(100, state.shield + 2.4 * dt);
    }

    G.promptTarget = nearestTarget();
  }

  function camX() { return Math.min(WORLD_W - 1280, Math.max(0, ship.x - 640)); }
  function camY() { return Math.min(WORLD_H - 720, Math.max(0, ship.y - 360)); }

  function drawStation(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.12);
    ctx.strokeStyle = '#54e0ff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(84,224,255,.45)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 60, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#1c4a78';
      ctx.fillRect(40, -7, 30, 14);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    const core = ctx.createRadialGradient(-8, -8, 4, 0, 0, 30);
    core.addColorStop(0, '#eaf7ff'); core.addColorStop(1, '#1663d8');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('STATION', 0, 84);
    ctx.restore();
  }

  function render() {
    const sys = G.currentSystem();
    const cx = camX(), cy = camY();
    // Deep space backdrop.
    const bg = ctx.createLinearGradient(0, 0, 0, 720);
    bg.addColorStop(0, '#040818'); bg.addColorStop(0.55, '#071233'); bg.addColorStop(1, '#03040e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1280, 720);
    // Nebula washes tied to world position.
    for (let i = 0; i < 4; i++) {
      const nx = ((i * 1730 + 400) % WORLD_W) - cx * 0.92;
      const ny = ((i * 1190 + 260) % WORLD_H) - cy * 0.92;
      const neb = ctx.createRadialGradient(nx, ny, 10, nx, ny, 340);
      neb.addColorStop(0, i % 2 ? 'rgba(120,60,220,0.13)' : 'rgba(20,120,220,0.13)');
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb; ctx.fillRect(nx - 340, ny - 340, 680, 680);
    }
    // Parallax stars.
    for (const s of stars) {
      const par = 1 - s.layer * 0.12;
      const sx = s.x - cx * par, sy = s.y - cy * par;
      if (sx < -4 || sx > 1284 || sy < -4 || sy > 724) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 2 + s.tw);
      ctx.fillStyle = `rgba(220,240,255,${(0.85 - s.layer * 0.2) * tw})`;
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
    }
    const toScreen = (x, y) => [x - cx, y - cy];

    // Asteroid fields.
    for (const field of sys.fields) {
      for (const rock of field.rocks) {
        const [rx, ry] = toScreen(rock.x, rock.y);
        if (rx < -60 || rx > 1340 || ry < -60 || ry > 780) continue;
        ctx.save();
        ctx.translate(rx, ry); ctx.rotate(rock.spin);
        ctx.fillStyle = '#6d7684';
        ctx.strokeStyle = '#454e5c'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const rr = rock.r * (0.78 + ((k * 37) % 10) / 28);
          const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.arc(-rock.r * 0.25, -rock.r * 0.15, rock.r * 0.28, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // Planets.
    for (const p of sys.planets) {
      const [px, py] = toScreen(p.x, p.y);
      if (px < -220 || px > 1500 || py < -220 || py > 940) continue;
      drawWorld(ctx, G.art.planets[p.type], px, py, p.radius, PLANET_GLOW[p.type]);
      ctx.fillStyle = 'rgba(230,246,255,0.92)';
      ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p.name, px, py + p.radius + 24);
      if (p.hasSignal && p.explored) {
        ctx.fillStyle = '#ffd94d';
        ctx.font = '13px sans-serif';
        ctx.fillText('◈ signal world', px, py + p.radius + 44);
      }
      if (G.promptTarget && G.promptTarget.planet === p) {
        ctx.strokeStyle = 'rgba(84,224,255,' + (0.55 + 0.35 * Math.sin(time * 5)) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(px, py, p.radius + 14 + Math.sin(time * 5) * 3, 0, Math.PI * 2); ctx.stroke();
      }
    }

    if (sys.station) {
      const [sx, sy] = toScreen(sys.station.x, sys.station.y);
      if (sx > -120 && sx < 1400 && sy > -120 && sy < 840) drawStation(sx, sy);
    }

    // Event marker.
    if (activeEvent) {
      const [ex, ey] = toScreen(activeEvent.x, activeEvent.y);
      const pulse = 1 + Math.sin(time * 4) * 0.18;
      ctx.save();
      ctx.translate(ex, ey); ctx.scale(pulse, pulse); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = activeEvent.kind === 'beacon' ? '#ff9d3c' : '#ffd94d';
      ctx.fillRect(-11, -11, 22, 22);
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(activeEvent.kind === 'beacon' ? 'DISTRESS BEACON' : 'DERELICT', ex, ey - 26);
    }

    // Engine particles.
    for (const p of particles) {
      const [px, py] = toScreen(p.x, p.y);
      ctx.fillStyle = `rgba(84,190,255,${p.life / p.max * 0.8})`;
      ctx.beginPath(); ctx.arc(px, py, 3.5 * (p.life / p.max) + 1, 0, Math.PI * 2); ctx.fill();
    }

    // The ship — painted sprite, nose up, rotated to heading.
    const [hx, hy] = toScreen(ship.x, ship.y);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ship.heading + Math.PI / 2);
    ctx.shadowColor = 'rgba(84,190,255,0.8)'; ctx.shadowBlur = 18;
    if (G.art.ship && G.art.ship.naturalWidth > 0) ctx.drawImage(G.art.ship, -34, -34, 68, 68);
    ctx.restore();

    // Scan pulse.
    if (scanAnim) {
      const [px, py] = toScreen(scanAnim.planet.x, scanAnim.planet.y);
      const pr = scanAnim.planet.radius + 16 + scanAnim.t * 90;
      ctx.strokeStyle = `rgba(84,224,255,${1 - scanAnim.t / 1.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#bff1ff';
      ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SCANNING…', px, py - pr - 12);
    }

    // Solar storm wash.
    if (storm > 0) {
      ctx.fillStyle = `rgba(255,120,40,${0.05 + 0.03 * Math.sin(time * 9)})`;
      ctx.fillRect(0, 0, 1280, 720);
    }
  }

  function drawRadar(rctx) {
    const sys = G.currentSystem();
    rctx.clearRect(0, 0, 168, 168);
    rctx.strokeStyle = 'rgba(64,255,190,0.25)';
    rctx.lineWidth = 1;
    for (const rr of [28, 56, 82]) {
      rctx.beginPath(); rctx.arc(84, 84, rr, 0, Math.PI * 2); rctx.stroke();
    }
    const range = 1500 + state.upgrades.scanner * 260;
    const plot = (x, y, color, r) => {
      const dx = (x - ship.x) / range * 80, dy = (y - ship.y) / range * 80;
      if (Math.hypot(dx, dy) > 82) return;
      rctx.fillStyle = color;
      rctx.beginPath(); rctx.arc(84 + dx, 84 + dy, r, 0, Math.PI * 2); rctx.fill();
    };
    for (const p of sys.planets) plot(p.x, p.y, PLANET_GLOW[p.type], 4);
    for (const f of sys.fields) plot(f.x, f.y, 'rgba(160,170,185,0.7)', 3);
    if (sys.station) plot(sys.station.x, sys.station.y, '#54e0ff', 4);
    if (activeEvent) plot(activeEvent.x, activeEvent.y, '#ffd94d', 4);
    // Ship wedge.
    rctx.save();
    rctx.translate(84, 84); rctx.rotate(ship.heading + Math.PI / 2);
    rctx.fillStyle = '#fff';
    rctx.beginPath(); rctx.moveTo(0, -7); rctx.lineTo(5, 6); rctx.lineTo(-5, 6); rctx.closePath(); rctx.fill();
    rctx.restore();
  }

  function resolveEvent() {
    const ev = activeEvent;
    activeEvent = null;
    return ev;
  }

  return { ship, enter, update, render, drawRadar, startScan, resolveEvent, get scanning() { return !!scanAnim; } };
}
