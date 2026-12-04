// ship.js — the survey ship Starfall: its state, flight physics and upgrades.
// Flight is simple Newtonian drift: thrust accelerates, turning rotates the
// nose, and a little drag keeps the ship controllable. Fuel burns on thrust
// and on system jumps; the hull takes damage from asteroids and radiation.
// Upgrades bought at outposts raise the caps and the ship's stats.

export const SHIP_UPGRADES = {
  hull: { name: 'Stronger Hull', desc: '+50 max Hull', price: 800, icon: '🛡' },
  tank: { name: 'More Fuel', desc: '+50 max Fuel', price: 600, icon: '⛽' },
  scanner: { name: 'Better Scanner', desc: 'Longer scan range', price: 700, icon: '📡' },
  speed: { name: 'Engine Power', desc: 'Faster thrust', price: 200, icon: '🚀', stat: true },
  shield: { name: 'Shield Strength', desc: 'Less hull damage', price: 200, icon: '🛡', stat: true },
  cargo: { name: 'Cargo Capacity', desc: 'Carry more resources', price: 200, icon: '📦', stat: true },
  efficiency: { name: 'Fuel Efficiency', desc: 'Thrust burns less fuel', price: 200, icon: '⚡', stat: true },
};

export const STAT_LEVELS = ['Speed', 'Shield', 'Cargo', 'Fuel Efficiency'];

/** Fresh ship, docked at the home system. */
export function newShip() {
  return {
    x: 0,
    y: 0,
    angle: -Math.PI / 2,
    vx: 0,
    vy: 0,
    fuel: 100,
    fuelMax: 100,
    hull: 100,
    hullMax: 100,
    credits: 1000,
    cargo: { crystal: 0, gold: 0, ice: 0, fuelcell: 0 },
    cargoMax: 40,
    upgrades: { hull: 0, tank: 0, scanner: 0, speed: 0, shield: 0, cargo: 0, efficiency: 0 },
    scanRange: 260,
    systemId: 's0',
    distanceFlown: 0,
  };
}

/** Thrust power, scaled by the Engine Power upgrade level. */
export function thrustPower(ship) {
  return 260 * (1 + 0.15 * ship.upgrades.speed);
}

/** Fuel burned per second of thrust, scaled by Fuel Efficiency. */
export function thrustFuelRate(ship) {
  return 2.2 * Math.max(0.4, 1 - 0.12 * ship.upgrades.efficiency);
}

/** Step the ship one frame. `input` is { thrust, left, right, brake }. */
export function stepShip(ship, input, dt) {
  const turnRate = 2.6;
  if (input.left) ship.angle -= turnRate * dt;
  if (input.right) ship.angle += turnRate * dt;

  if (input.thrust && ship.fuel > 0) {
    const power = thrustPower(ship);
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.fuel = Math.max(0, ship.fuel - thrustFuelRate(ship) * dt);
  }
  if (input.brake) {
    ship.vx *= Math.pow(0.12, dt);
    ship.vy *= Math.pow(0.12, dt);
  }
  // Gentle drag so the ship settles instead of drifting forever.
  const drag = Math.pow(0.55, dt);
  ship.vx *= drag;
  ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = 340 * (1 + 0.12 * ship.upgrades.speed);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.distanceFlown += speed * dt;
  return speed;
}

/** Hull damage, reduced by the Shield upgrade. Returns the damage dealt. */
export function damageHull(ship, amount) {
  const reduced = amount * Math.max(0.45, 1 - 0.12 * ship.upgrades.shield);
  ship.hull = Math.max(0, ship.hull - reduced);
  return reduced;
}

/** Total resources currently in the cargo hold. */
export function cargoUsed(ship) {
  return Object.values(ship.cargo).reduce((a, b) => a + b, 0);
}

/** Add resources to the hold, respecting the cargo cap. Returns how many fit. */
export function addCargo(ship, kind, amount) {
  const room = ship.cargoMax - cargoUsed(ship);
  const take = Math.max(0, Math.min(room, amount));
  ship.cargo[kind] += take;
  return take;
}

/** Price of the next level of an upgrade (stat upgrades scale with level). */
export function upgradePrice(ship, key) {
  const def = SHIP_UPGRADES[key];
  if (!def) return 0;
  if (def.stat) return def.price * (ship.upgrades[key] + 1);
  return ship.upgrades[key] > 0 ? 0 : def.price; // one-off upgrades
}

/** Can this upgrade be bought right now? */
export function canBuyUpgrade(ship, key) {
  const def = SHIP_UPGRADES[key];
  if (!def) return false;
  if (!def.stat && ship.upgrades[key] > 0) return false;
  if (def.stat && ship.upgrades[key] >= 5) return false;
  return ship.credits >= upgradePrice(ship, key);
}

/** Buy an upgrade, applying its effect. Returns true on success. */
export function buyUpgrade(ship, key) {
  if (!canBuyUpgrade(ship, key)) return false;
  const price = upgradePrice(ship, key);
  ship.credits -= price;
  ship.upgrades[key]++;
  if (key === 'hull') {
    ship.hullMax += 50;
    ship.hull = Math.min(ship.hullMax, ship.hull + 50);
  }
  if (key === 'tank') {
    ship.fuelMax += 50;
    ship.fuel = Math.min(ship.fuelMax, ship.fuel + 50);
  }
  if (key === 'scanner') ship.scanRange += 140;
  if (key === 'cargo') ship.cargoMax += 20;
  return true;
}

/** Fuel cost of jumping between two systems, by map distance. */
export function jumpFuelCost(from, to) {
  const d = Math.hypot(from.mx - to.mx, from.my - to.my);
  return Math.max(8, Math.round(d * 45));
}
