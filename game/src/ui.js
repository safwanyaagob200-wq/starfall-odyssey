// ui.js — the DOM layer in the design board's style: dark-navy panels
// with neon-cyan borders and gold accents, chunky rounded buttons, icon
// stat bars (heart / shield / battery), and every panel screen — Scan
// Results, Inventory, Captain's Log, Missions, Upgrades, Challenges,
// Leaderboard, the station, pause, game over and victory.

import { PLANET_TYPES } from './world.js';
import { UPGRADES } from './ship.js';
import { MISSIONS, CHALLENGES, leaderboardRows } from './log.js';
import { planetPortrait } from './paint.js';

export const ICONS = {
  heart: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
  shield: '<path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>',
  battery: '<rect x="2" y="8" width="17" height="9" rx="2.2"/><rect x="20" y="11" width="2.6" height="3.4" rx="1"/>',
  fuel: '<path d="M6 2.5h9A2.5 2.5 0 0 1 17.5 5v14A2.5 2.5 0 0 1 15 21.5H6A2.5 2.5 0 0 1 3.5 19V5A2.5 2.5 0 0 1 6 2.5zm2.5 3v6h5v-6z"/>',
  coin: '<circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="#8a5a00" stroke-width="1.7"/>',
  star: '<path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/>',
  trophy: '<path d="M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7a2 2 0 0 0-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/>',
  crystal: '<path d="M12 1.5l4.2 7.5L12 22.5 7.8 9z"/><path d="M7.8 9h8.4" stroke="#0a1a3a" stroke-width="1.2"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/>',
  core: '<path d="M12 1.5l9 5.2v10.6L12 22.5l-9-5.2V6.7z"/><circle cx="12" cy="12" r="3.4" fill="#0a1a3a"/>',
  shard: '<path d="M14.5 2l5.5 9.5L11 22 5.5 12z"/>',
  pearl: '<circle cx="12" cy="12" r="8.6"/><circle cx="8.8" cy="8.6" r="2.6" fill="#ffffff" opacity="0.75"/>',
  bio: '<path d="M20 4C10.5 4 4 10.5 4 20c9.5 0 16-6.5 16-16z"/>',
  gold: '<path d="M8.5 6.5h7l1.9 4.2H6.6z"/><path d="M4.3 12.8h7l1.9 4.2H2.4z"/><path d="M12.7 12.8h7l1.9 4.2h-10.8z"/>',
  cell: '<rect x="2.5" y="7" width="16" height="10.5" rx="2.2"/><rect x="19.5" y="10.2" width="2.4" height="4" rx="1"/><path d="M12.3 8.6l-3.4 5.4h2.4l-1 4 4.4-5.9h-2.5z" fill="#0a1a3a"/>',
  rock: '<path d="M3.5 18.5L6.5 9l6.5-4.5L20.5 11l-2 7.5z"/>',
  chest: '<rect x="3" y="10" width="18" height="9.5" rx="2"/><path d="M3 12.5a9 5.5 0 0 1 18 0z"/><rect x="10.2" y="12.4" width="3.6" height="4.6" rx="1" fill="#0a1a3a"/>',
  gauge: '<path d="M3.5 16.5a9 9 0 1 1 17 0h-3a6 6 0 1 0-11 0z"/><path d="M11 15.6l4.8-6 1.9 1.3-4.9 6.1z"/>',
  signal: '<path d="M12 1l2.3 7.7L22 11l-7.7 2.3L12 21l-2.3-7.7L2 11l7.7-2.3z"/>',
  planet: '<circle cx="12" cy="12" r="6.2"/><ellipse cx="12" cy="12" rx="11" ry="3.6" fill="none" stroke="currentColor" stroke-width="1.8" transform="rotate(-18 12 12)"/>',
  scan: '<circle cx="12" cy="12" r="6.6" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M12 1.5v4.6M12 17.9v4.6M1.5 12h4.6M17.9 12h4.6" stroke="currentColor" stroke-width="2.1"/>',
  wreck: '<path d="M3 18.5L10 7l4 4.2L21 7l-2.2 9.2L9.5 21z"/>',
  crown: '<path d="M3 8l4.6 4L12 5l4.4 7L21 8l-1.7 10.2H4.7z"/>',
  gear: '<path d="M12 8.2A3.8 3.8 0 1 0 12 15.8 3.8 3.8 0 0 0 12 8.2zm8.9 5.3l-2.2.9a7.6 7.6 0 0 1-.9 1.6l.5 2.3-1.9 1.1-1.9-1.4a7.7 7.7 0 0 1-1.9.5L12 20.8H9.9L9.3 18.5a7.7 7.7 0 0 1-1.9-.5L5.5 19.4l-1.9-1.1L4.1 16a7.6 7.6 0 0 1-.9-1.6l-2.2-.9V11l2.2-.9c.2-.6.5-1.1.9-1.6L3.6 6.2 5.5 5.1l1.9 1.4c.6-.2 1.2-.4 1.9-.5L9.9 3.7H12l.6 2.3c.7.1 1.3.3 1.9.5l1.9-1.4 1.9 1.1-.5 2.3c.4.5.7 1 .9 1.6l2.2.9z" transform="scale(1.05) translate(-0.5 -0.6)"/>',
  pause: '<rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/>',
  pin: '<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 12 6a2.6 2.6 0 0 1 0 5.6z"/>',
  lock: '<path d="M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2zm-6 9.2a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4zm3.1-9.2H8.9V6a3.1 3.1 0 1 1 6.2 0v2z"/>',
  check: '<path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
  crate: '<rect x="3" y="7.5" width="18" height="12.5" rx="1.6"/><path d="M3 7.5L5.6 3h12.8L21 7.5z"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  book: '<path d="M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12z"/>',
  bag: '<path d="M6.2 7.5V6.2a5.8 5.8 0 1 1 11.6 0v1.3h3L19.6 21H4.4L3.2 7.5zm2 0h7.6V6.2a3.8 3.8 0 1 0-7.6 0z"/>',
  close: '<path d="M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z"/>',
  home: '<path d="M12 3l9.5 9h-3.2v8h-4.6v-6h-3.4v6H5.7v-8H2.5z"/>',
  wrench: '<path d="M21 6.5a5.4 5.4 0 0 1-7 5.2L7.6 18a2.1 2.1 0 0 1-3-3L11 8.6A5.4 5.4 0 0 1 16.4 2l-2.5 2.5 2.4 2.4L18.8 4.4A5.4 5.4 0 0 1 21 6.5z"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ''}</svg>`;
}

const RESOURCE_BLURBS = {
  crystal: 'Valuable resource for advanced upgrades.',
  gem: 'A rare mineral, prized by outpost traders.',
  core: 'Pulsing with stored energy.',
  shard: 'Sharp, light and surprisingly valuable.',
  pearl: 'An organic treasure from alien seas.',
  bio: 'A living sample — handle with care.',
  gold: 'Dense ore, always in demand.',
  cell: 'Stored power for ship systems.',
  coin: 'Currency of a vanished civilisation.',
};

function barRow(iconName, colorClass, fillId, valId) {
  return `<div class="stat ${colorClass}">
    <span class="stat-ic">${icon(iconName)}</span>
    <div class="bar"><div class="fill" id="${fillId}"></div></div>
    <span class="val" id="${valId}">100</span>
  </div>`;
}

export class UI {
  constructor(root, game) {
    this.game = game;
    this.root = root;
    this.selectedCargo = null;
    this.stationTab = 'services';
    root.innerHTML = `
      <div id="hud" class="hidden">
        <div class="bars panel-lite">
          ${barRow('heart', 'red', 'hullFill', 'hullVal')}
          ${barRow('shield', 'blue', 'shieldFill', 'shieldVal')}
          ${barRow('battery', 'green', 'fuelFill', 'fuelVal')}
        </div>
        <div class="quick-row">
          <button class="mini-btn" data-action="openMap">${icon('planet')} Map</button>
          <button class="mini-btn" data-action="openLog">${icon('book')} Log</button>
          <button class="mini-btn" data-action="openBag">${icon('bag')} Cargo</button>
          <button class="mini-btn" data-action="openMissions">${icon('trophy')} Missions</button>
        </div>
        <div class="hud-right">
          <button class="round-btn" data-action="pause" title="Pause">${icon('pause')}</button>
          <div class="chip gold">${icon('coin')}<span id="creditsVal">0</span></div>
          <div class="chip cyan">${icon('star')}<span id="signalsVal">0 / 7</span></div>
          <div class="chip">${icon('crate')}<span id="cargoVal">0 / 20</span></div>
        </div>
      </div>

      <div id="topbar" class="hidden">
        <div class="top-chips">
          <div class="chip gold">${icon('fuel')}<span id="mapFuel">100</span></div>
          <div class="chip blue">${icon('shield')}<span id="mapShield">100</span></div>
          <div class="chip gold">${icon('coin')}<span id="mapCoins">0</span></div>
        </div>
        <div class="topbar-title">Galaxy Map</div>
        <button class="round-btn" data-action="openLeaderboard" title="Leaderboard">${icon('trophy')}</button>
        <button class="round-btn" data-action="pause" title="Menu">${icon('gear')}</button>
      </div>

      <div id="legend" class="panel hidden">
        <div class="legend-row"><span class="dot" style="background:#3ddc5a"></span>Explored</div>
        <div class="legend-row"><span class="dot" style="background:#f2f6ff"></span>Available</div>
        <div class="legend-row"><span class="dot" style="background:#ff9f43"></span>Dangerous</div>
        <div class="legend-row"><span class="dot" style="background:#ff5470"></span>Locked</div>
        <div class="legend-info" id="legendInfo">Select a system</div>
      </div>
      <button id="travelBtn" class="btn big hidden" data-action="travel">Select Destination ${icon('play')}</button>
      <button id="returnBtn" class="btn hidden" data-action="returnToShip">Return to Ship ${icon('play')}</button>

      <div id="radarWrap" class="hidden"><canvas id="radar" width="150" height="150"></canvas></div>

      <div id="dpad" class="hidden">
        <button class="dbtn up" data-dir="up">▲</button>
        <button class="dbtn left" data-dir="left">◀</button>
        <button class="dbtn mid" data-dir="mid">●</button>
        <button class="dbtn right" data-dir="right">▶</button>
        <button class="dbtn down" data-dir="down">▼</button>
      </div>

      <div id="hint" class="hidden"></div>
      <button id="actionBtn" class="btn gold hidden" data-action="contextAction"></button>
      <div id="toasts"></div>

      <div id="panelRoot" class="hidden">
        <div class="scrim" data-action="closePanel"></div>
        <div class="panel" id="panelCard"></div>
      </div>

      <div id="titleScreen">
        <div class="logo">
          <div class="logo-star">${icon('star')}</div>
          <h1><span class="logo-a">STARFALL</span><span class="logo-b">ODYSSEY</span></h1>
          <p class="tagline">Explore • Discover • Conquer</p>
        </div>
        <div class="title-btns">
          <button class="btn big" data-action="start">Start Game ${icon('play')}</button>
          <div class="title-row">
            <button class="btn small" data-action="help">? How to Play</button>
            <button class="btn small" data-action="creditsScreen">${icon('star')} Credits</button>
          </div>
          <button class="btn small ghost" data-action="openLeaderboard">${icon('trophy')} Leaderboard</button>
        </div>
      </div>`;
    this.el = {};
    for (const id of ['hud', 'topbar', 'legend', 'travelBtn', 'returnBtn', 'radarWrap', 'dpad', 'hint', 'actionBtn', 'toasts', 'panelRoot', 'panelCard', 'titleScreen', 'radar']) {
      this.el[id] = root.querySelector('#' + id);
    }
    this.radarCtx = this.el.radar.getContext('2d');
    this.bindClicks();
    this.bindDpad();
  }

  bindClicks() {
    this.root.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      this.game.handleAction(target.dataset.action, target.dataset);
    });
  }

  bindDpad() {
    const pad = this.el.dpad;
    const set = (dir, on) => {
      if (dir === 'mid') {
        if (on) this.game.handleAction('contextAction', {});
        return;
      }
      this.game.touchInput[dir] = on;
    };
    pad.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-dir]');
      if (b) set(b.dataset.dir, true);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
      pad.addEventListener(ev, (e) => {
        const b = e.target.closest('[data-dir]');
        if (b) set(b.dataset.dir, false);
      });
    }
  }

  syncState() {
    const s = this.game.state;
    const show = (el, on) => el.classList.toggle('hidden', !on);
    show(this.el.titleScreen, s === 'title');
    show(this.el.topbar, s === 'map');
    show(this.el.legend, s === 'map');
    show(this.el.hud, s === 'flight' || s === 'surface');
    show(this.el.radarWrap, s === 'flight' || s === 'surface');
    show(this.el.dpad, s === 'flight' || s === 'surface');
    this.el.radarWrap.classList.toggle('surface-pos', s === 'surface');
    this.el.dpad.classList.toggle('drive', s === 'surface');
    if (s !== 'map') {
      this.el.travelBtn.classList.add('hidden');
      this.el.returnBtn.classList.add('hidden');
    } else {
      this.el.returnBtn.classList.remove('hidden');
    }
  }

  update() {
    const g = this.game;
    const ship = g.ship;
    if (g.state === 'flight' || g.state === 'surface') {
      this.setBar('hull', ship.hull, ship.hullMax);
      this.setBar('shield', ship.shield, ship.shieldMax);
      this.setBar('fuel', ship.fuel, ship.fuelMax);
      this.root.querySelector('#creditsVal').textContent = Math.floor(ship.credits);
      this.root.querySelector('#signalsVal').textContent = `${g.stats.signals} / 7`;
      this.root.querySelector('#cargoVal').textContent = `${ship.cargoCount} / ${ship.cargoMax}`;
    }
    if (g.state === 'map') {
      this.root.querySelector('#mapFuel').textContent = Math.ceil(ship.fuel);
      this.root.querySelector('#mapShield').textContent = Math.ceil(ship.shield);
      this.root.querySelector('#mapCoins').textContent = Math.floor(ship.credits);
      const sel = g.selectedSys;
      const info = this.root.querySelector('#legendInfo');
      if (sel) {
        const st = g.sysStateOf(sel);
        info.innerHTML = `<b>${sel.name}</b><br>${sel.planets.length} planets · ${st.toUpperCase()}${sel.station ? ' · Outpost' : ''}<br>Jump cost: ${sel === g.currentSystem ? 0 : g.jumpCostTo(sel)} fuel`;
        this.el.travelBtn.classList.toggle('hidden', sel === g.currentSystem || st === 'locked');
        this.el.travelBtn.innerHTML = st === 'locked' ? `${icon('lock')} Locked` : `Select Destination ${icon('play')}`;
      } else {
        info.textContent = 'Select a system';
        this.el.travelBtn.classList.add('hidden');
      }
    }
    // Context hint + action button.
    const hint = g.currentHint();
    if (hint) {
      this.el.hint.textContent = hint;
      this.el.hint.classList.remove('hidden');
    } else this.el.hint.classList.add('hidden');
    const act = g.contextAction();
    if (act) {
      this.el.actionBtn.innerHTML = act.label;
      this.el.actionBtn.classList.remove('hidden');
    } else this.el.actionBtn.classList.add('hidden');
  }

  setBar(name, value, max) {
    const fill = this.root.querySelector('#' + name + 'Fill');
    const val = this.root.querySelector('#' + name + 'Val');
    if (!fill) return;
    fill.style.width = `${Math.max(0, Math.min(100, (value / max) * 100))}%`;
    val.textContent = Math.ceil(value);
  }

  toast(title, line, iconName = 'star') {
    const div = document.createElement('div');
    div.className = 'toast';
    div.innerHTML = `<span class="toast-ic">${icon(iconName)}</span><div><b>${title}</b><small>${line}</small></div>`;
    this.el.toasts.appendChild(div);
    setTimeout(() => div.classList.add('show'), 20);
    setTimeout(() => {
      div.classList.remove('show');
      setTimeout(() => div.remove(), 400);
    }, 3600);
  }

  openPanel(html, wide = false) {
    this.el.panelCard.innerHTML = html;
    this.el.panelCard.classList.toggle('wide', wide);
    this.el.panelRoot.classList.remove('hidden');
    this.game.panelOpen = true;
  }

  closePanel() {
    this.el.panelRoot.classList.add('hidden');
    this.game.panelOpen = false;
  }

  panelHead(title, iconName) {
    return `<div class="panel-head"><span class="ph-ic">${icon(iconName)}</span><h2>${title}</h2><button class="x-btn" data-action="closePanel">${icon('close')}</button></div>`;
  }
  scanPanel(planet) {
    const type = PLANET_TYPES[planet.type];
    const rows = planet.resources.map((r) =>
      `<div class="res-row"><span class="res-ic ic-${r.icon}">${icon(r.icon)}</span>${r.name}<span class="res-val">${r.value} cr</span></div>`).join('');
    const dangerPct = Math.round(type.danger * 100);
    this.openPanel(`
      ${this.panelHead('Scan Results', 'scan')}
      <div class="scan-wrap">
        <div class="scan-info">
          <h3>${planet.name}</h3>
          <p class="scan-type">Type: ${type.label} — ${type.name}</p>
          <p class="scan-sub">Resources:</p>
          ${rows}
          <div class="danger-row"><span>Surface danger</span><div class="bar slim"><div class="fill danger" style="width:${dangerPct}%"></div></div><b>${dangerPct}%</b></div>
          <p class="scan-note">${planet.hasSignal ? '★ A strange ancient signal echoes from this world.' : planet.landed ? 'You have explored this world before.' : 'Unexplored. The rover is ready when you are.'}</p>
          <button class="btn big" data-action="explore">Explore Planet ${icon('play')}</button>
        </div>
        <div class="scan-portrait"><canvas id="scanCanvas" width="300" height="300"></canvas></div>
      </div>`, true);
    const cv = this.el.panelCard.querySelector('#scanCanvas');
    cv.getContext('2d').drawImage(planetPortrait(planet), 0, 0);
  }

  inventoryPanel() {
    const ship = this.game.ship;
    const items = [...ship.cargo.entries()];
    if (this.selectedCargo && !ship.cargo.has(this.selectedCargo)) this.selectedCargo = null;
    if (!this.selectedCargo && items.length) this.selectedCargo = items[0][0];
    const grid = items.length
      ? items.map(([name, it]) => `
        <button class="inv-cell ${name === this.selectedCargo ? 'sel' : ''}" data-action="selectCargo" data-name="${name}">
          <span class="inv-ic ic-${it.icon}">${icon(it.icon)}</span><b>${it.count}</b>
        </button>`).join('')
      : '<p class="empty-note">Cargo hold is empty. Land on a planet and gather resources.</p>';
    const sel = this.selectedCargo ? ship.cargo.get(this.selectedCargo) : null;
    const detail = sel
      ? `<div class="inv-detail"><span class="inv-ic big ic-${sel.icon}">${icon(sel.icon)}</span>
           <div><h4>${this.selectedCargo}</h4><p>${RESOURCE_BLURBS[sel.icon] ?? 'A useful resource.'}</p>
           <p class="inv-val">Value: ${sel.value} cr each · ${sel.count * sel.value} cr total</p></div></div>`
      : '';
    const docked = this.game.docked;
    this.openPanel(`
      ${this.panelHead('Inventory', 'bag')}
      <div class="inv-grid">${grid}</div>
      ${detail}
      <div class="panel-foot">
        <span>${icon('crate')} ${ship.cargoCount} / ${ship.cargoMax} · Cargo value ${ship.cargoValue()} cr</span>
        <button class="btn" data-action="sellCargo" ${docked ? '' : 'disabled'}>${docked ? 'Sell All Cargo' : 'Dock at an Outpost to Sell'}</button>
      </div>`, true);
  }

  logPanel() {
    const g = this.game;
    const rows = g.log.entries.length
      ? g.log.entries.map((e) => `
        <div class="log-row">
          <canvas class="log-ic" width="52" height="52" data-planet="${e.planetId}" data-type="${e.type}"></canvas>
          <div class="log-text"><b>Discovered: ${e.title}</b><small>${e.line}</small></div>
          <span class="log-date">${e.date}</span>
        </div>`).join('')
      : '<p class="empty-note">No discoveries yet. Scan a planet, land, and see what is down there.</p>';
    this.openPanel(`
      ${this.panelHead("Captain's Log", 'book')}
      <div class="log-list">${rows}</div>
      <div class="log-foot">${icon('star')} Total Discoveries: ${g.log.entries.length} · Ancient Signals: ${g.stats.signals} / 7</div>`, true);
    for (const cv of this.el.panelCard.querySelectorAll('.log-ic')) {
      const fake = { id: Number(cv.dataset.planet), type: cv.dataset.type };
      const ctx = cv.getContext('2d');
      // Mini planet disc.
      const type = PLANET_TYPES[fake.type];
      const grad = ctx.createRadialGradient(18, 16, 4, 26, 26, 26);
      grad.addColorStop(0, type.colors.hi);
      grad.addColorStop(0.5, type.colors.mid);
      grad.addColorStop(1, type.colors.lo);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(26, 26, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  missionsPanel() {
    const g = this.game;
    const rows = MISSIONS.map((m) => {
      const prog = Math.min(g.stats[m.metric] ?? 0, m.target);
      const done = g.claimed.has(m.id);
      return `<div class="mission-row ${done ? 'done' : ''}">
        <span class="medal">${icon(m.icon)}</span>
        <div class="mission-text"><b>${m.title}</b><small>${m.desc}</small></div>
        <span class="mission-prog">${done ? icon('check') + ' +' + m.reward + ' cr' : `${prog} / ${m.target}`}</span>
      </div>`;
    }).join('');
    this.openPanel(`
      ${this.panelHead('Missions', 'trophy')}
      <div class="mission-list">${rows}</div>
      <p class="panel-note">Missions pay out automatically the moment they are completed.</p>`, true);
  }

  challengesPanel() {
    const g = this.game;
    const cards = CHALLENGES.map((c) => {
      const prog = Math.min(g.stats[c.metric] ?? 0, c.target);
      const done = g.claimed.has('ch-' + c.id);
      return `<div class="challenge-card ${done ? 'done' : ''}">
        <span class="ch-ic">${icon(c.icon)}</span>
        <h4>${c.title}</h4>
        <p>${c.desc}</p>
        <div class="bar slim"><div class="fill gold" style="width:${(prog / c.target) * 100}%"></div></div>
        <div class="ch-reward">${icon('coin')} ${c.reward}${done ? ' · ' + icon('check') : ` · ${prog}/${c.target}`}</div>
      </div>`;
    }).join('');
    this.openPanel(`
      ${this.panelHead('Challenges', 'gauge')}
      <div class="challenge-row">${cards}</div>`, true);
  }

  leaderboardPanel() {
    const g = this.game;
    const { top, rank, mine } = leaderboardRows(g.log.entries.length);
    const rows = top.map((r, i) => `
      <div class="lb-row ${r.you ? 'you' : ''}">
        <span class="lb-rank">${i === 0 ? icon('crown') : i + 1}</span>
        <span class="lb-name">${r.name}</span>
        <span class="lb-score">${r.discoveries}</span>
      </div>`).join('');
    this.openPanel(`
      ${this.panelHead('Leaderboard', 'trophy')}
      <div class="lb-head"><span>#</span><span>Player</span><span>Discoveries</span></div>
      ${rows}
      <div class="lb-row you big"><span class="lb-rank">${icon('pin')}</span><span class="lb-name">Your Rank: ${rank}</span><span class="lb-score">${mine.discoveries}</span></div>
      <p class="panel-note">Ranked by discoveries logged in the Captain's Log.</p>`);
  }

  stationPanel() {
    const g = this.game;
    const tab = this.stationTab;
    let body = '';
    if (tab === 'services') {
      const ship = g.ship;
      const fuelNeed = Math.ceil(ship.fuelMax - ship.fuel);
      const hullNeed = Math.ceil(ship.hullMax - ship.hull);
      body = `
        <div class="svc-row"><div><b>Refuel</b><small>Top up the tanks (${fuelNeed} fuel needed)</small></div>
          <button class="btn" data-action="refuel" ${fuelNeed <= 0 ? 'disabled' : ''}>${Math.ceil(fuelNeed / 2)} cr</button></div>
        <div class="svc-row"><div><b>Repair Hull</b><small>Patch every plate (${hullNeed} hull damaged)</small></div>
          <button class="btn" data-action="repair" ${hullNeed <= 0 ? 'disabled' : ''}>${hullNeed * 2} cr</button></div>
        <div class="svc-row"><div><b>Recharge Shield</b><small>Full Aegis recharge, flat rate</small></div>
          <button class="btn" data-action="recharge">10 cr</button></div>
        <div class="svc-row"><div><b>Sell Cargo</b><small>${ship.cargoCount} items aboard, worth ${ship.cargoValue()} cr</small></div>
          <button class="btn" data-action="sellCargo" ${ship.cargoCount <= 0 ? 'disabled' : ''}>Sell</button></div>`;
    } else if (tab === 'upgrades') {
      body = UPGRADES.map((u) => {
        const lvl = g.ship.upgrades[u.key];
        const maxed = lvl >= u.costs.length;
        const cost = maxed ? null : u.costs[lvl];
        const segs = u.costs.map((_, i) => `<span class="seg ${i < lvl ? 'on' : ''}"></span>`).join('');
        const stat = { engine: 'Speed', scanner: 'Scan Range', plating: 'Hull', hold: 'Cargo', shield: 'Shield' }[u.key];
        return `<div class="up-row">
          <div class="up-info"><b>${u.name}</b><small>${u.blurb}</small>
          <div class="up-stat"><span>${stat}</span><span class="segs">${segs}</span></div></div>
          ${maxed ? '<span class="up-max">MAX</span>' : `<span class="up-cost">${icon('coin')} ${cost}</span><button class="btn green" data-action="upgrade" data-key="${u.key}" ${g.ship.credits < cost ? 'disabled' : ''}>Upgrade</button>`}
        </div>`;
      }).join('');
    } else {
      body = MISSIONS.map((m) => {
        const prog = Math.min(g.stats[m.metric] ?? 0, m.target);
        const done = g.claimed.has(m.id);
        return `<div class="mission-row ${done ? 'done' : ''}">
          <span class="medal">${icon(m.icon)}</span>
          <div class="mission-text"><b>${m.title}</b><small>${m.desc}</small></div>
          <span class="mission-prog">${done ? icon('check') : `${prog} / ${m.target}`}</span></div>`;
      }).join('');
    }
    this.openPanel(`
      ${this.panelHead('Upgrade Your Ship — Outpost', 'wrench')}
      <div class="tabs">
        <button class="tab ${tab === 'services' ? 'on' : ''}" data-action="stationTab" data-tab="services">Services</button>
        <button class="tab ${tab === 'upgrades' ? 'on' : ''}" data-action="stationTab" data-tab="upgrades">Upgrades</button>
        <button class="tab ${tab === 'missions' ? 'on' : ''}" data-action="stationTab" data-tab="missions">Missions</button>
        <span class="tab-coins">${icon('coin')} ${Math.floor(g.ship.credits)}</span>
      </div>
      <div class="station-body">${body}</div>
      <div class="panel-foot"><span>Docked at ${g.currentSystem.name} Outpost</span><button class="btn" data-action="closePanel">Undock</button></div>`, true);
  }

  helpPanel() {
    this.openPanel(`
      ${this.panelHead('How to Play', 'book')}
      <div class="help-text">
        <p><b>Goal:</b> find all <b>7 Ancient Signals</b> hidden on planets in the far systems — before your fuel or hull runs out.</p>
        <p><b>Fly:</b> W / ↑ thrust · A / D or ← / → turn · S / ↓ brake. The on-screen D-pad works too.</p>
        <p><b>Scan:</b> click a planet when you are close to reveal its type and resources.</p>
        <p><b>Land:</b> press E near a scanned planet (or use Explore Planet) to drive the rover. Gather crystals, ruins, samples and wrecks — and watch for the golden signal spires.</p>
        <p><b>Trade:</b> dock at an Outpost (gold ring stations) to refuel, repair, sell cargo and upgrade the ship.</p>
        <p><b>Map:</b> M opens the Galaxy Map. Far systems stay Locked until you hold 3 Ancient Signals.</p>
        <p><b>Keys:</b> M map · L log · I cargo · E interact · Esc pause / close.</p>
      </div>`);
  }

  creditsPanel() {
    this.openPanel(`
      ${this.panelHead('Credits', 'star')}
      <div class="help-text">
        <p><b>Starfall Odyssey</b> — a 2D space exploration game in vanilla canvas and DOM. No libraries, no network, one fixed seed: the same galaxy for every captain.</p>
        <p>Built for the make.fun “Make the best space exploration game” bounty.</p>
        <p>Fly safe, Captain.</p>
      </div>`);
  }

  pausePanel() {
    this.openPanel(`
      ${this.panelHead('Paused', 'pause')}
      <div class="menu-btns">
        <button class="btn big" data-action="resume">Resume</button>
        <button class="btn" data-action="openLeaderboard">${icon('trophy')} Leaderboard</button>
        <button class="btn" data-action="openChallenges">${icon('gauge')} Challenges</button>
        <button class="btn" data-action="restart">Restart Run</button>
        <button class="btn ghost" data-action="toTitle">Title Screen</button>
      </div>`);
  }

  gameOverPanel(reason) {
    const g = this.game;
    this.openPanel(`
      <div class="end-wrap">
        <h2 class="end-title red">SHIP LOST</h2>
        <p class="end-sub">${reason}</p>
        <div class="end-stats">
          <span>${icon('book')} ${g.log.entries.length} discoveries</span>
          <span>${icon('star')} ${g.stats.signals} / 7 signals</span>
          <span>${icon('coin')} ${Math.floor(g.ship.credits)} credits</span>
        </div>
        <button class="btn big" data-action="restart">New Run ${icon('play')}</button>
      </div>`);
  }

  victoryPanel() {
    this.openPanel(`
      <div class="end-wrap">
        <div class="stars-row">${icon('star')}${icon('star')}${icon('star')}</div>
        <h2 class="end-title gold">Discovery Complete!</h2>
        <p class="end-sub">You found all 7 Ancient Signals!</p>
        <div class="end-rewards"><span>Rewards:</span>
          <span class="rw">${icon('coin')} 500</span>
          <span class="rw">${icon('crystal')} 100</span>
          <span class="rw">${icon('trophy')} Achievement Unlocked!</span>
        </div>
        <button class="btn big" data-action="victoryReturn">${icon('home')} Return to Galaxy</button>
      </div>`);
  }
}
