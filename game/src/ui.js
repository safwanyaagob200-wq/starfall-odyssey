// ui.js — the DOM half of the cockpit: the Captain's Log feed, discovery
// toasts, the scan-results panel, station services (fuel, repairs, cargo
// sales, the upgrade shop and the mission board), the full-screen log and
// the title / ending screens. The canvas HUD lives in main.js; everything
// textual lives here.

import { PLANET_TYPES, DANGER_WORDS } from './world.js';
import { RESOURCES, MISSIONS } from './log.js';
import { UPGRADES, MAX_UPGRADE_LEVEL } from './ship.js';

function el(tag, cls, parent, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (parent) parent.appendChild(node);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** All DOM panels and overlays, wired to the game's callbacks. */
export class Interface {
  constructor(root, callbacks) {
    this.cb = callbacks;
    this.root = root;

    this.feed = el('div', 'feed', root);
    this.toastBox = el('div', 'toasts', root);
    this.prompt = el('div', 'prompt hidden', root);
    this.scanPanel = el('div', 'scan-panel hidden', root);
    this.overlay = el('div', 'overlay hidden', root);
    this.titleScreen = el('div', 'title-screen', root);
    this.endScreen = el('div', 'end-screen hidden', root);
    this.scanPlanet = null;
    this.stationCtx = null;
    this.buildTitle();
  }

  // ---- title & endings -------------------------------------------------

  buildTitle() {
    const t = this.titleScreen;
    el('div', 'title-kicker', t, 'DEEP SURVEY COMMAND PRESENTS');
    el('h1', 'title-name', t, 'STARFALL ODYSSEY');
    el('p', 'title-sub', t,
      'Chart a seeded sector of 12 star systems and 45 strange worlds. Scan, land, ' +
      'gather, trade — and catalogue all 7 Ancient Signals before fuel or hull runs out.');
    const controls = el('div', 'title-controls', t);
    controls.innerHTML =
      '<span><b>W A S D</b> thrust &amp; strafe</span><span><b>Mouse</b> aim</span>' +
      '<span><b>Click / Space</b> scan</span><span><b>E</b> land · dock</span>' +
      '<span><b>M</b> galaxy map</span><span><b>L</b> captain\u2019s log</span><span><b>J</b> missions</span>';
    const btn = el('button', 'big-button', t, 'BEGIN THE VOYAGE');
    btn.addEventListener('click', () => {
      t.classList.add('hidden');
      this.cb.start();
    });
  }

  showEnd(win, stats, log) {
    const s = this.endScreen;
    s.innerHTML = '';
    s.classList.remove('hidden');
    el('div', 'title-kicker', s, win ? 'VOYAGE COMPLETE' : 'VOYAGE ENDED');
    el('h1', 'title-name', s, win ? 'THE SIGNALS SING TOGETHER' : 'THE STARFALL GOES DARK');
    el('p', 'title-sub', s, win
      ? 'All 7 Ancient Signals are catalogued. Somewhere beyond the sector, something ancient has begun to answer.'
      : 'The Starfall drifts silent among the stars. Her log, at least, survives — and the sector remembers her captain.');
    const grid = el('div', 'end-stats', s);
    const rows = [
      ['Ancient Signals', stats.signalsFound + ' / 7'],
      ['Planets scanned', String(stats.planetsScanned)],
      ['Planets landed', String(stats.planetsLanded)],
      ['Systems visited', String(stats.systemsVisited)],
      ['Discoveries logged', String(log.discoveries.length)],
      ['Credits earned', String(stats.creditsEarned)],
    ];
    for (const [k, v] of rows) {
      const row = el('div', 'end-row', grid);
      el('span', '', row, k);
      el('b', '', row, v);
    }
    const btn = el('button', 'big-button', s, 'SAIL AGAIN');
    btn.addEventListener('click', () => window.location.reload());
  }

  // ---- log feed & toasts ----------------------------------------------

  updateFeed(log) {
    const items = log.recent(4);
    this.feed.innerHTML = '';
    for (const entry of items) {
      const row = el('div', 'feed-row feed-' + entry.kind, this.feed);
      el('span', 'feed-date', row, 'SD ' + entry.stardate.toFixed(1));
      el('span', 'feed-text', row, entry.text);
    }
  }

  toast(title, body, gold) {
    const box = el('div', 'toast' + (gold ? ' toast-gold' : ''), this.toastBox);
    el('div', 'toast-title', box, title);
    el('div', 'toast-body', box, body);
    setTimeout(() => box.classList.add('toast-in'), 20);
    setTimeout(() => {
      box.classList.remove('toast-in');
      setTimeout(() => box.remove(), 450);
    }, 4600);
  }

  // ---- prompt chip ------------------------------------------------------

  setPrompt(text) {
    if (!text) {
      this.prompt.classList.add('hidden');
      return;
    }
    this.prompt.textContent = text;
    this.prompt.classList.remove('hidden');
  }

  // ---- scan panel -------------------------------------------------------

  showScan(planet, canLand) {
    this.scanPlanet = planet;
    const type = PLANET_TYPES[planet.type];
    const p = this.scanPanel;
    p.innerHTML = '';
    p.classList.remove('hidden');
    el('div', 'panel-kicker', p, 'SCAN COMPLETE');
    el('h2', 'panel-title', p, planet.name);
    const rows = [
      ['World type', type.label],
      ['System', planet.systemName || ''],
      ['Surface resources', planet.resources + ' units (' + RESOURCES[type.yieldKind].label + ')'],
      ['Danger', DANGER_WORDS[planet.danger]],
      ['Signal strength', planet.signalHere && !planet.signalTaken ? 'STRONG — an Ancient Signal sleeps here' : 'None detected'],
      ['Terrain', type.landable ? 'Landable — rover ready' : 'Gas giant — no surface to land on'],
    ];
    for (const [k, v] of rows) {
      if (!v) continue;
      const row = el('div', 'kv-row', p);
      el('span', 'kv-k', row, k);
      el('span', 'kv-v', row, v);
    }
    if (type.landable) {
      const btn = el('button', 'panel-button', p, planet.landed ? 'LAND AGAIN  [E]' : 'LAND THE ROVER  [E]');
      btn.disabled = !canLand;
      btn.addEventListener('click', () => this.cb.land());
      if (!canLand) el('div', 'panel-note', p, 'Move closer to land.');
    }
    const close = el('button', 'panel-button ghost', p, 'Close');
    close.addEventListener('click', () => this.hideScan());
  }

  hideScan() {
    this.scanPlanet = null;
    this.scanPanel.classList.add('hidden');
  }

  get scanOpen() {
    return !this.scanPanel.classList.contains('hidden');
  }

  // ---- overlay panels: station, log, missions ---------------------------

  get overlayOpen() {
    return !this.overlay.classList.contains('hidden');
  }

  closeOverlay() {
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
    this.stationCtx = null;
  }

  openStation(station, ship, hold, board, stats) {
    this.stationCtx = { station, ship, hold, board, stats };
    this.renderStation();
  }

  renderStation() {
    const { station, ship, hold, board, stats } = this.stationCtx;
    const o = this.overlay;
    o.innerHTML = '';
    o.classList.remove('hidden');
    const panel = el('div', 'panel station-panel', o);
    el('div', 'panel-kicker', panel, 'DOCKED — SERVICES & TRADE');
    el('h2', 'panel-title', panel, station.name);
    el('div', 'credits-line', panel, 'CREDITS  ' + ship.credits + ' cr');

    const services = el('div', 'shop-grid', panel);
    const fuelBtn = this.shopButton(services, 'REFUEL', 'Fill the tanks', ship.refuelCost() + ' cr', ship.fuel >= ship.maxFuel - 0.5 || ship.credits < ship.refuelCost());
    fuelBtn.addEventListener('click', () => { this.cb.refuel(); this.renderStation(); });
    const repBtn = this.shopButton(services, 'REPAIR HULL', 'Patch every breach', ship.repairCost() + ' cr', ship.hull >= ship.maxHull - 0.5 || ship.credits < ship.repairCost());
    repBtn.addEventListener('click', () => { this.cb.repair(); this.renderStation(); });
    const sellBtn = this.shopButton(services, 'SELL CARGO', hold.load() + ' units in hold', '+' + hold.value() + ' cr', hold.load() === 0);
    sellBtn.addEventListener('click', () => { this.cb.sell(); this.renderStation(); });

    el('h3', 'panel-h', panel, 'UPGRADE SHOP');
    const shop = el('div', 'shop-grid', panel);
    for (const track of UPGRADES) {
      const lvl = ship.level(track.id);
      const maxed = lvl >= MAX_UPGRADE_LEVEL;
      const cost = maxed ? '—' : ship.upgradeCost(track) + ' cr';
      const btn = this.shopButton(shop, track.label + '  ' + '◆'.repeat(lvl) + '◇'.repeat(MAX_UPGRADE_LEVEL - lvl), track.blurb, cost, maxed || ship.credits < ship.upgradeCost(track));
      btn.addEventListener('click', () => { this.cb.upgrade(track); this.renderStation(); });
    }

    el('h3', 'panel-h', panel, 'CARGO HOLD  (' + hold.load() + ' / ' + hold.capacity + ')');
    const cargo = el('div', 'cargo-line', panel);
    const parts = [];
    for (const k of Object.keys(hold.goods)) {
      if (hold.goods[k] > 0) parts.push(RESOURCES[k].label + ' × ' + hold.goods[k]);
    }
    cargo.textContent = parts.length ? parts.join('   ·   ') : 'The hold is empty. Land somewhere interesting.';
    this.renderMissions(panel, board, stats, true);
    const close = el('button', 'panel-button ghost', panel, 'UNDOCK  [Esc]');
    close.addEventListener('click', () => this.cb.closePanel());
  }

  shopButton(parent, title, blurb, cost, disabled) {
    const btn = el('button', 'shop-button', parent);
    el('span', 'shop-title', btn, title);
    el('span', 'shop-blurb', btn, blurb);
    el('span', 'shop-cost', btn, cost);
    btn.disabled = disabled;
    return btn;
  }

  renderMissions(parent, board, stats, compact) {
    el('h3', 'panel-h', parent, 'MISSION BOARD');
    const list = el('div', 'mission-list', parent);
    for (const m of MISSIONS) {
      const [have, goal] = m.progress(stats);
      const done = board.isClaimed(m.id);
      const row = el('div', 'mission-row' + (done ? ' mission-done' : ''), list);
      const left = el('div', 'mission-left', row);
      el('div', 'mission-title', left, (done ? '✓ ' : '') + m.title);
      if (!compact) el('div', 'mission-brief', left, m.brief);
      const bar = el('div', 'mission-bar', left);
      const fill = el('div', 'mission-fill', bar);
      fill.style.width = Math.min(100, (have / goal) * 100) + '%';
      const right = el('div', 'mission-right', row);
      el('div', 'mission-count', right, Math.min(have, goal) + ' / ' + goal);
      el('div', 'mission-reward', right, done ? 'PAID' : m.reward + ' cr');
    }
  }

  openMissions(board, stats) {
    const o = this.overlay;
    o.innerHTML = '';
    o.classList.remove('hidden');
    const panel = el('div', 'panel', o);
    el('div', 'panel-kicker', panel, 'DEEP SURVEY COMMAND');
    el('h2', 'panel-title', panel, 'Mission Board');
    el('p', 'panel-note', panel, 'Missions pay out automatically the moment they are complete. The Ancient Signals remain the true prize: catalogue all 7 to finish the voyage.');
    this.renderMissions(panel, board, stats, false);
    const close = el('button', 'panel-button ghost', panel, 'Close  [Esc]');
    close.addEventListener('click', () => this.cb.closePanel());
  }

  openLog(log, stats) {
    const o = this.overlay;
    o.innerHTML = '';
    o.classList.remove('hidden');
    const panel = el('div', 'panel log-panel', o);
    el('div', 'panel-kicker', panel, 'THE CAPTAIN\u2019S LOG');
    el('h2', 'panel-title', panel, 'Discoveries & Record');
    const sig = el('div', 'signal-line', panel, 'ANCIENT SIGNALS  ' + '◆'.repeat(stats.signalsFound) + '◇'.repeat(7 - stats.signalsFound) + '   ' + stats.signalsFound + ' / 7');
    sig.classList.add('signal-line');
    el('h3', 'panel-h', panel, 'DISCOVERIES (' + log.discoveries.length + ')');
    const disc = el('div', 'log-list', panel);
    if (!log.discoveries.length) el('div', 'log-empty', disc, 'Nothing yet. The sector is waiting.');
    for (const d of log.discoveries.slice().reverse()) {
      const row = el('div', 'log-row', disc);
      el('span', 'log-name', row, d.name);
      el('span', 'log-where', row, d.where);
      el('span', 'log-detail', row, d.detail);
    }
    el('h3', 'panel-h', panel, 'SHIP\u2019S RECORD');
    const rec = el('div', 'log-list', panel);
    for (const e of log.entries.slice().reverse().slice(0, 26)) {
      const row = el('div', 'log-row record-row', rec);
      el('span', 'log-date', row, 'SD ' + e.stardate.toFixed(1));
      el('span', 'log-text', row, e.text);
    }
    const close = el('button', 'panel-button ghost', panel, 'Close  [Esc]');
    close.addEventListener('click', () => this.cb.closePanel());
  }
}
