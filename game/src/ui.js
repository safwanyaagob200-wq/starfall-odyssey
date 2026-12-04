// ui.js — the interface of Starfall Odyssey, drawn as DOM over the canvas.
// HUD chips, the Captain's Log, scan results, the upgrade shop, missions,
// inventory, the galaxy map overlay, banners and the title / victory /
// game-over screens. render.js owns the canvas; this module owns the panels.
// All text is set with textContent or built from safe data, never from
// untrusted input.

import { PLANET_TYPES, RESOURCE_KINDS } from './world.js';
import { SHIP_UPGRADES, upgradePrice, canBuyUpgrade, cargoUsed, jumpFuelCost } from './ship.js';
import { missionList, logSummary, sellCargo } from './log.js';

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function barFill(pct, color) {
  const wrap = el('div', 'bar');
  const fill = el('div', 'bar-fill');
  fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  fill.style.background = color;
  wrap.appendChild(fill);
  return wrap;
}

/** Refresh the top HUD chips: fuel, hull, credits, signals. */
export function updateHUD(state) {
  const { ship, log } = state;
  $('hudFuel').textContent = `${Math.ceil(ship.fuel)} / ${ship.fuelMax}`;
  $('hudHull').textContent = `${Math.ceil(ship.hull)} / ${ship.hullMax}`;
  $('hudCredits').textContent = ship.credits.toLocaleString('en-US');
  $('hudSignals').textContent = `${log.signalsFound} / 7`;
  const fuelBar = $('hudFuelBar');
  if (fuelBar) fuelBar.style.width = `${(ship.fuel / ship.fuelMax) * 100}%`;
  const hullBar = $('hudHullBar');
  if (hullBar) hullBar.style.width = `${(ship.hull / ship.hullMax) * 100}%`;
  const cargo = $('hudCargo');
  if (cargo) cargo.textContent = `${cargoUsed(ship)} / ${ship.cargoMax}`;
}

/** The compact Captain's Log docked on the right during flight. */
export function renderLogDock(state) {
  const box = $('logDockEntries');
  if (!box) return;
  box.innerHTML = '';
  const entries = state.log.entries.slice(0, 5);
  if (entries.length === 0) {
    box.appendChild(el('div', 'log-empty', 'No discoveries yet. Scan a planet to begin your log.'));
  }
  for (const e of entries) {
    const row = el('div', 'log-row');
    const dot = el('span', 'log-dot ' + e.kind, '●');
    const main = el('div', 'log-main');
    main.appendChild(el('div', 'log-title', e.title));
    main.appendChild(el('div', 'log-text', e.text));
    const date = el('div', 'log-date', e.date);
    row.append(dot, main, date);
    box.appendChild(row);
  }
  $('logDockTotal').textContent = `★ Total Discoveries: ${state.log.signalsFound} / 7`;
}

/** Full-screen Captain's Log: every explored world with its date. */
export function renderLogScreen(state) {
  const box = $('logScreenEntries');
  if (!box) return;
  box.innerHTML = '';
  if (state.log.entries.length === 0) {
    box.appendChild(el('div', 'log-empty', 'Your log is empty. The galaxy is waiting, Captain.'));
  }
  for (const e of state.log.entries) {
    const row = el('div', 'log-screen-row');
    const icon = el('span', 'log-screen-icon', e.kind === 'signal' ? '◈' : e.kind === 'ruin' ? '🏛' : '🪐');
    const main = el('div', 'log-main');
    main.appendChild(el('div', 'log-title', e.title));
    main.appendChild(el('div', 'log-text', e.text));
    const date = el('div', 'log-date', e.date);
    row.append(icon, main, date);
    box.appendChild(row);
  }
  $('logScreenTotal').textContent = logSummary(state.log);
  const pct = (state.log.signalsFound / 7) * 100;
  const fill = $('logScreenBarFill');
  if (fill) fill.style.width = `${pct}%`;
}

/** Scan results panel for a planet: name, type, resources, danger. */
export function showScan(state, planet) {
  const type = PLANET_TYPES[planet.type];
  $('scanName').textContent = planet.name;
  $('scanType').textContent = `Type: ${type.label}`;
  $('scanBlurb').textContent = type.blurb;
  const res = $('scanResources');
  res.innerHTML = '';
  for (const r of planet.resources) {
    res.appendChild(el('div', 'scan-res', '◆ ' + r));
  }
  const danger = $('scanDanger');
  danger.textContent = `Danger: ${planet.danger}`;
  danger.className = 'scan-danger ' + planet.danger.toLowerCase();
  $('scanSignal').style.display = planet.signal && !planet.discovered ? 'block' : 'none';
  $('scanPanel').classList.remove('hidden');
  state.scannedPlanet = planet;
}

/** Upgrade shop at an outpost: one-off upgrades + stat levels with bars. */
export function showShop(state) {
  const { ship } = state;
  $('shopCredits').textContent = ship.credits.toLocaleString('en-US');
  const grid = $('shopGrid');
  grid.innerHTML = '';
  for (const key of ['hull', 'tank', 'scanner']) {
    const def = SHIP_UPGRADES[key];
    const owned = ship.upgrades[key] > 0;
    const card = el('div', 'shop-card' + (owned ? ' owned' : ''));
    card.appendChild(el('div', 'shop-icon', def.icon));
    card.appendChild(el('div', 'shop-name', def.name));
    card.appendChild(el('div', 'shop-desc', owned ? 'Installed ✓' : def.desc));
    const price = el('div', 'shop-price', owned ? '—' : `◉ ${def.price}`);
    card.appendChild(price);
    if (!owned) {
      const btn = el('button', 'btn btn-buy', 'Buy');
      btn.disabled = ship.credits < def.price;
      btn.addEventListener('click', () => state.actions.buyUpgrade(key));
      card.appendChild(btn);
    }
    grid.appendChild(card);
  }
  const stats = $('shopStats');
  stats.innerHTML = '';
  const statKeys = { speed: 'Speed', shield: 'Shield', cargo: 'Cargo', efficiency: 'Fuel Efficiency' };
  for (const [key, label] of Object.entries(statKeys)) {
    const lvl = ship.upgrades[key];
    const price = upgradePrice(ship, key);
    const row = el('div', 'stat-row');
    const name = el('div', 'stat-name', `${SHIP_UPGRADES[key].icon} ${label}`);
    const bars = el('div', 'stat-bars');
    for (let i = 0; i < 5; i++) {
      bars.appendChild(el('span', 'stat-pip' + (i < lvl ? ' on' : ''), ''));
    }
    const lvlText = el('div', 'stat-lvl', `Lv.${lvl}`);
    const btn = el('button', 'btn btn-small', lvl >= 5 ? 'MAX' : `◉ ${price}`);
    btn.disabled = lvl >= 5 || ship.credits < price;
    btn.addEventListener('click', () => state.actions.buyUpgrade(key));
    row.append(name, bars, lvlText, btn);
    stats.appendChild(row);
  }
  $('shopPanel').classList.remove('hidden');
}

/** Missions / challenges panel with progress bars and rewards. */
export function showMissions(state) {
  const list = $('missionsList');
  list.innerHTML = '';
  for (const m of missionList(state)) {
    const done = m.progress >= m.target;
    const row = el('div', 'mission-row' + (done ? ' done' : ''));
    const icon = el('span', 'mission-icon', m.icon);
    const main = el('div', 'log-main');
    main.appendChild(el('div', 'log-title', m.title));
    main.appendChild(el('div', 'log-text', m.desc));
    const prog = el('div', 'mission-prog', `${m.progress} / ${m.target}`);
    const reward = el('div', 'mission-reward', `◉ ${m.reward.toLocaleString('en-US')}`);
    row.append(icon, main, prog, reward);
    if (done) row.appendChild(el('span', 'mission-check', '✓'));
    list.appendChild(row);
  }
  $('missionsPanel').classList.remove('hidden');
}

/** Inventory: resource counts and the Add to Cargo (sell) button. */
export function showInventory(state) {
  const { ship } = state;
  const grid = $('invGrid');
  grid.innerHTML = '';
  for (const [kind, def] of Object.entries(RESOURCE_KINDS)) {
    const cell = el('div', 'inv-cell');
    cell.appendChild(el('div', 'inv-glyph', def.glyph));
    cell.appendChild(el('div', 'inv-label', def.label));
    cell.appendChild(el('div', 'inv-count', String(ship.cargo[kind])));
    cell.appendChild(el('div', 'inv-value', `◉ ${def.value} each`));
    grid.appendChild(cell);
  }
  $('invUsed').textContent = `Cargo: ${cargoUsed(ship)} / ${ship.cargoMax}`;
  $('invPanel').classList.remove('hidden');
}

/** Sell the hold and report the earnings. */
export function sellInventory(state) {
  const earned = sellCargo(state.ship);
  showToast(earned > 0 ? `Sold cargo for ◉ ${earned} credits` : 'Cargo hold is empty');
  showInventory(state);
  updateHUD(state);
}

/** Galaxy map overlay: legend + selected-system card. */
export function showMap(state) {
  $('mapOverlay').classList.remove('hidden');
  updateMapCard(state, state.selectedSystem || state.system);
}

/** Update the info card for the selected system on the map. */
export function updateMapCard(state, sys) {
  if (!sys) return;
  state.selectedSystem = sys;
  $('mapSysName').textContent = sys.name;
  $('mapSysState').textContent = sys.state === 'locked' ? '🔒 Locked — find 4 Ancient Signals to open it'
    : sys.explored ? '✓ Explored' : sys.state === 'dangerous' ? '⚠ Dangerous' : 'Available';
  $('mapSysState').className = 'map-state ' + sys.state;
  $('mapSysInfo').textContent = `${sys.planets.length} planets · Danger: ${sys.danger}${sys.station ? ' · Outpost here' : ''}${sys.signalCount ? ` · ◈ ${sys.signalCount} signal${sys.signalCount > 1 ? 's' : ''} hidden` : ''}`;
  const btn = $('mapExploreBtn');
  if (sys.id === state.ship.systemId) {
    btn.textContent = 'You are here';
    btn.disabled = true;
  } else if (sys.state === 'locked') {
    btn.textContent = '🔒 Locked';
    btn.disabled = true;
  } else {
    const cost = jumpFuelCost(state.system, sys);
    btn.disabled = false;
    btn.textContent = `Explore →  ⛽ ${cost}`;
  }
}

/** Big centre banner for discoveries and mission completions. */
export function showBanner(title, sub, rewardText) {
  const b = $('banner');
  $('bannerTitle').textContent = title;
  $('bannerSub').textContent = sub || '';
  $('bannerReward').textContent = rewardText || '';
  b.classList.remove('hidden');
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => b.classList.add('hidden'), 3600);
}

/** Small toast at the bottom of the screen. */
export function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.add('hidden'), 2600);
}

/** Hide every overlay panel. */
export function hidePanels() {
  for (const id of ['scanPanel', 'shopPanel', 'missionsPanel', 'invPanel', 'mapOverlay', 'logScreen', 'surfaceBar']) {
    $(id).classList.add('hidden');
  }
}

/** Switch which full screen is visible: title / game / victory / gameover. */
export function showScreen(name) {
  for (const id of ['titleScreen', 'victoryScreen', 'gameoverScreen']) {
    $(id).classList.toggle('hidden', id !== name + 'Screen' && name !== 'game');
  }
  if (name === 'game') {
    $('titleScreen').classList.add('hidden');
    $('victoryScreen').classList.add('hidden');
    $('gameoverScreen').classList.add('hidden');
  }
  $('hud').classList.toggle('hidden', name === 'title');
  $('hints').classList.toggle('hidden', name !== 'game');
}

/** Victory screen: the full log summary and the 7-signal count. */
export function showVictory(state) {
  $('victoryStats').textContent = `Signals ${state.log.signalsFound} / 7 · Worlds logged ${state.log.planetsDiscovered.size} · Credits ${state.ship.credits.toLocaleString('en-US')}`;
  showScreen('victory');
}

/** Game over screen, with the reason the run ended. */
export function showGameOver(state, reason) {
  $('gameoverReason').textContent = reason;
  $('gameoverStats').textContent = `Signals ${state.log.signalsFound} / 7 · Worlds logged ${state.log.planetsDiscovered.size}`;
  showScreen('gameover');
}
