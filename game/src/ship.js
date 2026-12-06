// ship.js — the survey ship Starfall: flight physics, vitals
// (fuel / hull / shield), credits, cargo hold and the upgrade tracks
// sold at stations.

export const UPGRADES = [
  { key: 'engine', name: 'Ion Engine', blurb: 'Faster thrust, cheaper burn', costs: [150, 320, 600] },
  { key: 'scanner', name: 'Long-Range Scanner', blurb: 'Scan planets from farther out', costs: [120, 260, 520] },
  { key: 'plating', name: 'Hull Plating', blurb: '+30 max hull per level', costs: [140, 300, 560] },
  { key: 'hold', name: 'Cargo Hold', blurb: '+12 cargo space per level', costs: [110, 240, 480] },
  { key: 'shield', name: 'Aegis Shield', blurb: '+30 max shield per level', costs: [160, 340, 640] },
];

export class Ship {
  constructor() {
    this.x = 2100;
    this.y = 1900;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.fuel = 100;
    this.hull = 100;
    this.shield = 60;
    this.credits = 120;
    this.cargo = new Map(); // resource name -> { icon, value, count }
    this.upgrades = { engine: 0, scanner: 0, plating: 0, hold: 0, shield: 0 };
    this.thrusting = false;
    this.shieldRegenDelay = 0;
  }

  get fuelMax() { return 100; }
  get hullMax() { return 100 + this.upgrades.plating * 30; }
  get shieldMax() { return 60 + this.upgrades.shield * 30; }
  get cargoMax() { return 20 + this.upgrades.hold * 12; }
  get scanRange() { return 430 + this.upgrades.scanner * 130; }
  get thrustPower() { return 340 + this.upgrades.engine * 70; }
  get fuelEfficiency() { return 1 - this.upgrades.engine * 0.12; }

  get cargoCount() {
    let n = 0;
    for (const item of this.cargo.values()) n += item.count;
    return n;
  }

  addCargo(resource, amount) {
    const space = this.cargoMax - this.cargoCount;
    const added = Math.max(0, Math.min(space, amount));
    if (added > 0) {
      const cur = this.cargo.get(resource.name) ?? { icon: resource.icon, value: resource.value, count: 0 };
      cur.count += added;
      this.cargo.set(resource.name, cur);
    }
    return added;
  }

  sellCargo() {
    let gained = 0;
    for (const item of this.cargo.values()) gained += item.count * item.value;
    this.cargo.clear();
    this.credits += gained;
    return gained;
  }

  cargoValue() {
    let v = 0;
    for (const item of this.cargo.values()) v += item.count * item.value;
    return v;
  }

  damage(amount) {
    this.shieldRegenDelay = 3;
    let left = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, left);
      this.shield -= absorbed;
      left -= absorbed;
    }
    if (left > 0) this.hull -= left;
    return this.hull <= 0;
  }

  update(dt, input) {
    const turn = 2.6;
    if (input.left) this.angle -= turn * dt;
    if (input.right) this.angle += turn * dt;
    this.thrusting = false;
    if (input.up && this.fuel > 0) {
      const power = this.thrustPower;
      this.vx += Math.cos(this.angle) * power * dt;
      this.vy += Math.sin(this.angle) * power * dt;
      this.fuel = Math.max(0, this.fuel - dt * 1.15 * this.fuelEfficiency);
      this.thrusting = true;
    }
    if (input.down) {
      this.vx *= Math.pow(0.12, dt);
      this.vy *= Math.pow(0.12, dt);
    }
    this.vx *= Math.pow(0.55, dt);
    this.vy *= Math.pow(0.55, dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Shield trickle-regenerates once the ship has been clear of hits.
    if (this.shieldRegenDelay > 0) this.shieldRegenDelay -= dt;
    else if (this.shield < this.shieldMax) this.shield = Math.min(this.shieldMax, this.shield + dt * 3.2);
  }
}
