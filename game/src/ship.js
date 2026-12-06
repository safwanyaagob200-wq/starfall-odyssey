// ship.js — the survey ship Starfall: state, flight physics, damage,
// fuel, and the upgrade tracks a station can fit.

import { clamp } from './rng.js';

/** Upgrade tracks: each level costs more and changes one ship number. */
export const UPGRADES = [
  { id: 'engine', label: 'Ion Engine', blurb: '+18% thrust & top speed per level', baseCost: 90 },
  { id: 'scanner', label: 'Deep Scanner', blurb: '+35% scan range per level', baseCost: 80 },
  { id: 'plating', label: 'Hull Plating', blurb: '+25 max hull per level', baseCost: 85 },
  { id: 'hold', label: 'Cargo Hold', blurb: '+12 cargo space per level', baseCost: 70 },
  { id: 'shield', label: 'Aegis Shield', blurb: '-22% collision & hazard damage per level', baseCost: 110 },
];

export const MAX_UPGRADE_LEVEL = 3;

export class Ship {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.fuel = 100;
    this.maxFuel = 100;
    this.hull = 100;
    this.maxHull = 100;
    this.credits = 40;
    this.upgrades = { engine: 0, scanner: 0, plating: 0, hold: 0, shield: 0 };
    this.thrusting = false;
    this.invulnerable = 0; // seconds of post-hit grace
  }

  level(id) {
    return this.upgrades[id];
  }

  upgradeCost(track) {
    return Math.round(track.baseCost * Math.pow(1.7, this.level(track.id)));
  }

  /** Apply a bought upgrade, including its structural side effects. */
  applyUpgrade(id, hold) {
    this.upgrades[id]++;
    if (id === 'plating') {
      this.maxHull += 25;
      this.hull += 25;
    }
    if (id === 'hold' && hold) hold.capacity += 12;
  }

  thrustPower() {
    return 340 * (1 + 0.18 * this.level('engine'));
  }

  maxSpeed() {
    return 330 * (1 + 0.18 * this.level('engine'));
  }

  scanRange() {
    return 300 * (1 + 0.35 * this.level('scanner'));
  }

  /** Fraction of incoming damage the shield lets through. */
  damageFactor() {
    return Math.pow(0.78, this.level('shield'));
  }

  /**
   * One physics step. `input` is {tx, ty} thrust direction (unit-ish) plus
   * `brake`. The ship always faces its aim point (the mouse), so thrust
   * reads clearly on screen: flame behind, drift ahead.
   */
  update(dt, input, aimX, aimY) {
    this.angle = Math.atan2(aimY - this.y, aimX - this.x);
    const power = this.thrustPower();
    this.thrusting = false;
    if ((input.tx !== 0 || input.ty !== 0) && this.fuel > 0) {
      const len = Math.hypot(input.tx, input.ty) || 1;
      this.vx += (input.tx / len) * power * dt;
      this.vy += (input.ty / len) * power * dt;
      this.fuel = Math.max(0, this.fuel - dt * 1.55);
      this.thrusting = true;
    }
    if (input.brake) {
      const damp = Math.pow(0.12, dt);
      this.vx *= damp;
      this.vy *= damp;
    }
    // Gentle space drag so the ship settles instead of sliding forever.
    const drag = Math.pow(0.55, dt);
    this.vx *= drag;
    this.vy *= drag;
    const speed = Math.hypot(this.vx, this.vy);
    const cap = this.maxSpeed();
    if (speed > cap) {
      this.vx = (this.vx / speed) * cap;
      this.vy = (this.vy / speed) * cap;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** Take damage through the shield; returns the damage actually taken. */
  hurt(amount) {
    if (this.invulnerable > 0) return 0;
    const taken = amount * this.damageFactor();
    this.hull = clamp(this.hull - taken, 0, this.maxHull);
    this.invulnerable = 0.8;
    return taken;
  }

  refuelCost() {
    return Math.ceil(this.maxFuel - this.fuel) * 1;
  }

  repairCost() {
    return Math.ceil(this.maxHull - this.hull) * 2;
  }
}

/** The rover: a simple ground vehicle with the same inertial feel. */
export class Rover {
  constructor() {
    this.x = 0.12; // fraction across the surface scene
    this.vx = 0;
    this.facing = 1;
  }

  update(dt, dir) {
    const accel = 0.55;
    const maxV = 0.16;
    if (dir !== 0) {
      this.vx += dir * accel * dt;
      this.facing = dir;
    }
    this.vx *= Math.pow(0.08, dt);
    this.vx = clamp(this.vx, -maxV, maxV);
    this.x = clamp(this.x + this.vx * dt, 0.03, 0.97);
  }
}
