// ui.js — every DOM surface of Starfall Odyssey: the HUD, the toast and log
// feed, and the glossy board-style panels (scan, station, map, missions,
// challenges, inventory, Captain's Log, leaderboard, endings).

import { GOODS, TYPE_INFO, systemDistance } from './world.js';
import { UPGRADES, MAX_UPGRADE, MISSIONS, CHALLENGES, cargoCapacity, cargoUsed, leaderboard, upgradeCost } from './state.js';

const $ = (id) => document.getElementById(id);

export function createUI(G) {
  const { state } = G;
  let toastTimer = null;
  let selectedSys = null;

  /* ---------------- HUD ---------------- */
  function refreshHUD() {
    const st = state;
    $('tb-fuel').textContent = Math.max(0, Math.round(st.fuel));
    $('tb-hull').textContent = Math.max(0, Math.round(st.hull));
    $('tb-credits').textContent = Math.round(st.credits);
    $('tb-signals').textContent = st.signals + ' / 7';
    $('bar-hull').style.width = Math.max(0, st.hull / st.hullMax * 100) + '%';
    $('bar-shield').style.width = Math.max(0, (st.shield ?? 100)) + '%';
    $('bar-fuel').style.width = Math.max(0, st.fuel / st.fuelMax * 100) + '%';
    $('hud-cargo').textContent = 'Cargo ' + cargoUsed(st) + ' / ' + cargoCapacity(st);
    const sys = G.currentSystem();
    $('hud-location').textContent = G.mode === 'surface' && G.surfacePlanet
      ? G.surfacePlanet.name + ' — surface'
      : sys.name;
  }

  function feed(text, cls) {
    const box = $('logfeed');
    const line = document.createElement('div');
    line.className = 'feed-line' + (cls ? ' ' + cls : '');
    line.textContent = text;
    box.appendChild(line);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { line.style.opacity = '0.35'; }, 9000);
  }

  function toast(text, warn) {
    const el = $('toast');
    el.textContent = text;
    el.className = warn ? 'warn' : '';
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3400);
  }

  function setPrompt(html) {
    const chip = $('prompt-chip');
    if (!html) { chip.classList.add('hidden'); return; }
    chip.innerHTML = html;
    chip.classList.remove('hidden');
  }

  /* ---------------- panel host ---------------- */
  function openPanel(html, wide) {
    $('panel-body').innerHTML = html;
    $('panel-card').classList.toggle('wide', !!wide);
    $('panel-veil').classList.remove('hidden');
  }
  function closePanel() { $('panel-veil').classList.add('hidden'); }
  function panelOpen() { return !$('panel-veil').classList.contains('hidden'); }

  function head(icon, title, sub) {
    return `<div class="panel-title">${icon} ${title}</div><div class="panel-sub">${sub || ''}</div>`;
  }

  /* ---------------- Scan Results ---------------- */
  function openScan(planet) {
    const info = TYPE_INFO[planet.type];
    const dangerName = ['Low', 'Moderate', 'High', 'Extreme'][planet.danger];
    const resRows = info.pool.map((g) => `<li>${GOODS[g].icon} <b>${GOODS[g].name}</b> — ${GOODS[g].blurb}</li>`).join('');
    openPanel(`
      ${head('🛰️', 'Scan Results', 'Deep-scan complete — ' + planet.name)}
      <div class="scan-layout">
        <div class="scan-portrait">
          <img src="assets/planets/${planet.type}.jpg" alt="${planet.name}">
          <div style="margin-top:10px;font-weight:800;color:#fff">${planet.name}</div>
          <div class="cyan" style="font-size:13px">${info.label} world</div>
        </div>
        <div class="scan-info">
          <div class="kv"><span>Type</span><b>${info.label}</b></div>
          <div class="kv"><span>Sites detected</span><b>${planet.sites.length}</b></div>
          <div class="kv"><span>Danger</span><b>${dangerName}</b></div>
          <div class="kv"><span>Ancient Signal</span><b>${planet.hasSignal ? '<span class="gold">◈ Signature detected!</span>' : 'None'}</b></div>
          <div style="margin-top:12px;font-weight:800;color:#fff">Resources</div>
          <ul class="res-list">${resRows}</ul>
          <div class="panel-actions">
            <button class="btn btn-blue" id="scan-land">Explore Planet ➜</button>
            <button class="btn btn-dark" id="scan-close">Keep Flying</button>
          </div>
        </div>
      </div>`);
    $('scan-land').onclick = () => { closePanel(); G.hooks.land(planet); };
    $('scan-close').onclick = closePanel;
  }

  /* ---------------- Station ---------------- */
  function openStation() {
    const st = state;
    const fuelMissing = Math.ceil(st.fuelMax - st.fuel);
    const hullMissing = Math.ceil(st.hullMax - st.hull);
    const cargoValue = st.cargo.reduce((s, c) => s + GOODS[c.good].value * c.amount, 0);
    const upgRows = UPGRADES.map((u) => {
      const lvl = st.upgrades[u.id];
      const segs = Array.from({ length: MAX_UPGRADE }, (_, i) => `<div class="seg ${i < lvl ? 'on' : ''}"></div>`).join('');
      const maxed = lvl >= MAX_UPGRADE;
      return `<div class="upg-row">
        <div class="u-main"><div class="u-name">${u.name}</div><div class="u-desc">${u.desc}</div></div>
        <div class="seg-bar">${segs}</div>
        <button class="btn btn-green" data-upg="${u.id}" ${maxed || st.credits < upgradeCost(st, u) ? 'disabled' : ''}>${maxed ? 'MAX' : 'Upgrade · ' + upgradeCost(st, u) + ' cr'}</button>
      </div>`;
    }).join('');
    openPanel(`
      ${head('🛠️', G.currentSystem().station.name, 'Refuel, repair, trade and upgrade — credits: ' + Math.round(st.credits))}
      <div class="shop-cols">
        <div class="shop-line"><span>⛽ Fuel — ${Math.round(st.fuel)} / ${st.fuelMax}</span>
          <span><button class="btn" id="st-fuel10" ${fuelMissing <= 0 || st.credits < 20 ? 'disabled' : ''}>+10 · 20cr</button>
          <button class="btn" id="st-fuelfull" ${fuelMissing <= 0 || st.credits < fuelMissing * 2 ? 'disabled' : ''}>Fill · ${fuelMissing * 2}cr</button></span></div>
        <div class="shop-line"><span>🛡️ Hull — ${Math.round(st.hull)} / ${st.hullMax}</span>
          <span><button class="btn" id="st-hull10" ${hullMissing <= 0 || st.credits < 30 ? 'disabled' : ''}>+10 · 30cr</button>
          <button class="btn" id="st-hullfull" ${hullMissing <= 0 || st.credits < hullMissing * 3 ? 'disabled' : ''}>Full · ${hullMissing * 3}cr</button></span></div>
        <div class="shop-line"><span>📦 Cargo hold — ${cargoUsed(st)} items</span>
          <button class="btn btn-gold" id="st-sell" ${cargoValue <= 0 ? 'disabled' : ''}>Sell all · ${cargoValue}cr</button></div>
        <div class="shop-line"><span>🔋 Shield charge — ${Math.round(st.shield ?? 100)}%</span>
          <button class="btn" id="st-shield" ${(st.shield ?? 100) >= 100 || st.credits < 15 ? 'disabled' : ''}>Recharge · 15cr</button></div>
      </div>
      <div style="margin-top:18px" class="panel-title">⬆️ Upgrade Your Ship</div>
      ${upgRows}
      <div class="panel-actions"><button class="btn btn-blue" id="st-leave">Undock ➜</button></div>`, true);
    const buy = (fn) => () => { fn(); openStation(); refreshHUD(); };
    $('st-fuel10').onclick = buy(() => { st.credits -= 20; st.fuel = Math.min(st.fuelMax, st.fuel + 10); });
    $('st-fuelfull').onclick = buy(() => { st.credits -= fuelMissing * 2; st.fuel = st.fuelMax; });
    $('st-hull10').onclick = buy(() => { st.credits -= 30; st.hull = Math.min(st.hullMax, st.hull + 10); });
    $('st-hullfull').onclick = buy(() => { st.credits -= hullMissing * 3; st.hull = st.hullMax; });
    $('st-sell').onclick = buy(() => { const v = G.hooks.sellCargo(); toast('💰 Sold cargo for ' + v + ' credits'); });
    $('st-shield').onclick = buy(() => { st.credits -= 15; st.shield = 100; });
    $('panel-body').querySelectorAll('[data-upg]').forEach((btn) => {
      btn.onclick = () => {
        const u = UPGRADES.find((x) => x.id === btn.dataset.upg);
        st.credits -= upgradeCost(st, u);
        st.upgrades[u.id] += 1;
        if (u.id === 'plating') st.hullMax += 25;
        toast('⬆️ ' + u.name + ' upgraded to level ' + st.upgrades[u.id]);
        openStation(); refreshHUD();
      };
    });
    $('st-leave').onclick = closePanel;
  }

  /* ---------------- Galaxy Map ---------------- */
  function openMap() {
    selectedSys = null;
    openPanel(`
      ${head('🌌', 'Galaxy Map', 'The Verge — 12 systems. Gold routes burn fuel; red systems are locked until 3 signals are recovered.')}
      <div id="map-wrap"><canvas id="map-canvas" width="1004" height="452"></canvas></div>
      <div class="map-legend">
        <span><span class="dot explored"></span>Explored</span>
        <span><span class="dot avail"></span>Available</span>
        <span><span class="dot danger"></span>Dangerous</span>
        <span><span class="dot locked"></span>Locked</span>
      </div>
      <div id="map-info" style="margin-top:12px;font-size:15px;color:#9fd0f5">Select a destination…</div>
      <div class="panel-actions">
        <button class="btn btn-blue" id="map-travel" disabled>Select Destination ➜</button>
        <button class="btn btn-dark" id="map-close">Close</button>
      </div>`, true);
    const canvas = $('map-canvas');
    drawMap(canvas);
    canvas.onclick = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
      const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
      for (const sys of G.systems) {
        const nx = sys.mx * canvas.width, ny = sys.my * canvas.height;
        if (Math.hypot(nx - x, ny - y) < 34) { selectedSys = sys; drawMap(canvas); updateMapInfo(); return; }
      }
    };
    $('map-close').onclick = closePanel;
    $('map-travel').onclick = () => {
      if (selectedSys) { closePanel(); G.hooks.travelTo(selectedSys); }
    };
    function updateMapInfo() {
      const info = $('map-info');
      const btn = $('map-travel');
      if (!selectedSys) { info.textContent = 'Select a destination…'; btn.disabled = true; return; }
      const cur = G.currentSystem();
      const locked = selectedSys.tier === 3 && state.signals < 3;
      if (selectedSys === cur) { info.innerHTML = `<b style="color:#fff">${selectedSys.name}</b> — you are here.`; btn.disabled = true; return; }
      const cost = G.hooks.jumpCost(selectedSys);
      info.innerHTML = `<b style="color:#fff">${selectedSys.name}</b> — tier ${selectedSys.tier}, ${selectedSys.planets.length} worlds${selectedSys.hasStation ? ', has station' : ''}. Jump cost: <b class="gold">${cost} fuel</b>${locked ? ' · <span style="color:#ff8a96">🔒 Locked — recover 3 Ancient Signals</span>' : ''}`;
      btn.disabled = locked || state.fuel < cost;
      btn.textContent = locked ? 'Locked 🔒' : state.fuel < cost ? 'Not enough fuel' : 'Select Destination ➜';
    }
  }

  function drawMap(canvas) {
    const mctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    if (G.art.galaxy && G.art.galaxy.naturalWidth > 0) {
      mctx.drawImage(G.art.galaxy, 0, 0, W, H);
    } else {
      mctx.fillStyle = '#060d24'; mctx.fillRect(0, 0, W, H);
    }
    mctx.fillStyle = 'rgba(3,6,18,0.45)'; mctx.fillRect(0, 0, W, H);
    const cur = G.currentSystem();
    // Routes from the current system.
    mctx.strokeStyle = 'rgba(120,220,255,0.35)';
    mctx.setLineDash([6, 6]); mctx.lineWidth = 1.6;
    for (const sys of G.systems) {
      if (sys === cur) continue;
      mctx.beginPath();
      mctx.moveTo(cur.mx * W, cur.my * H);
      mctx.lineTo(sys.mx * W, sys.my * H);
      mctx.stroke();
    }
    mctx.setLineDash([]);
    for (const sys of G.systems) {
      const x = sys.mx * W, y = sys.my * H;
      const locked = sys.tier === 3 && state.signals < 3;
      const stateColor = locked ? '#ff4757' : sys.visited ? '#4be07a' : sys.danger >= 2 ? '#ff9d3c' : '#f2f7ff';
      const first = sys.planets[0];
      // Node: the system's first world portrait.
      mctx.save();
      mctx.beginPath(); mctx.arc(x, y, 21, 0, Math.PI * 2); mctx.clip();
      if (first && G.art.planets[first.type] && G.art.planets[first.type].naturalWidth > 0) {
        mctx.drawImage(G.art.planets[first.type], x - 22, y - 22, 44, 44);
      } else { mctx.fillStyle = '#274b73'; mctx.fillRect(x - 22, y - 22, 44, 44); }
      mctx.restore();
      mctx.beginPath(); mctx.arc(x, y, 21, 0, Math.PI * 2);
      mctx.strokeStyle = stateColor; mctx.lineWidth = sys === selectedSys ? 4 : 2.4; mctx.stroke();
      if (sys === cur) {
        mctx.fillStyle = '#ffd94d';
        mctx.font = '16px sans-serif'; mctx.textAlign = 'center';
        mctx.fillText('📍', x, y - 30);
      }
      mctx.font = 'bold 12.5px sans-serif'; mctx.textAlign = 'center';
      mctx.fillStyle = 'rgba(3,8,20,0.75)';
      const label = sys.name + (locked ? ' 🔒' : '');
      const w = mctx.measureText(label).width + 12;
      mctx.fillRect(x - w / 2, y + 25, w, 18);
      mctx.fillStyle = '#eaf7ff';
      mctx.fillText(label, x, y + 39);
    }
  }

  /* ---------------- Missions & Challenges ---------------- */
  function openMissions() {
    const rows = MISSIONS.map((m) => {
      const prog = Math.min(state.stats[m.stat], m.goal);
      const done = !!state.missionsDone[m.id];
      return `<div class="mission-row ${done ? 'done' : ''}">
        <div class="medal">${m.icon}</div>
        <div class="m-main"><div class="m-name">${m.name} ${done ? '✅' : ''}</div><div class="m-desc">${m.desc} · reward ${m.reward} cr</div></div>
        <div class="m-prog"><div class="stat-track"><div class="stat-fill fuel" style="width:${prog / m.goal * 100}%"></div></div><div class="m-count">${prog} / ${m.goal}</div></div>
      </div>`;
    }).join('');
    openPanel(`
      ${head('🏆', 'Missions', 'The Verge rewards the bold — completed missions pay out at once.')}
      ${rows}
      <div class="panel-actions"><button class="btn btn-gold" id="m-to-chal">View Challenges ➜</button></div>`);
    $('m-to-chal').onclick = openChallenges;
  }

  function openChallenges() {
    const cards = CHALLENGES.map((c) => {
      const prog = Math.min(state.stats[c.stat], c.goal);
      const done = !!state.challengesDone[c.id];
      return `<div class="chal-card ${done ? 'done' : ''}">
        <div class="c-ico">${c.icon}</div>
        <div class="c-name">${c.name} ${done ? '✅' : ''}</div>
        <div class="c-desc">${c.desc}<br><b class="cyan">${Math.floor(prog)} / ${c.goal}</b></div>
        <div class="c-reward">🪙 ${c.reward}</div>
      </div>`;
    }).join('');
    openPanel(`
      ${head('🚩', 'Challenges', 'Feats of flying — tracked across the whole expedition.')}
      <div class="chal-cards">${cards}</div>
      <div class="panel-actions"><button class="btn btn-blue" id="c-to-missions">⬅ Missions</button></div>`);
    $('c-to-missions').onclick = openMissions;
  }

  /* ---------------- Inventory ---------------- */
  function openInventory() {
    const cells = state.cargo.length === 0
      ? '<p style="color:#9fd0f5;margin-top:14px">The hold is empty. Land on a world and work its sites to gather resources.</p>'
      : `<div class="grid-cards">${state.cargo.map((c) => `
        <div class="inv-cell" data-good="${c.good}">
          <div class="inv-ico">${GOODS[c.good].icon}</div>
          <div class="inv-n">${GOODS[c.good].name}</div>
          <div class="inv-c">× ${c.amount}</div>
        </div>`).join('')}</div>
        <div id="inv-detail" style="margin-top:16px;color:#9fd0f5">Select an item…</div>`;
    const total = state.cargo.reduce((s, c) => s + GOODS[c.good].value * c.amount, 0);
    openPanel(`
      ${head('🎒', 'Inventory', `Cargo ${cargoUsed(state)} / ${cargoCapacity(state)} · sell value ${total} cr at any station`)}
      ${cells}`);
    document.querySelectorAll('.inv-cell').forEach((cell) => {
      cell.onclick = () => {
        document.querySelectorAll('.inv-cell').forEach((x) => x.classList.remove('sel'));
        cell.classList.add('sel');
        const g = GOODS[cell.dataset.good];
        const slot = state.cargo.find((c) => c.good === cell.dataset.good);
        $('inv-detail').innerHTML = `<b style="color:#fff">${g.icon} ${g.name}</b> — ${g.blurb}<br>Sells for <b class="gold">${g.value} cr</b> each · you hold ${slot.amount} (${g.value * slot.amount} cr).`;
      };
    });
  }

  /* ---------------- Captain's Log ---------------- */
  function openLog() {
    const entries = state.log.length === 0
      ? '<p style="color:#9fd0f5;margin-top:14px">No discoveries yet. The Verge is waiting, Captain.</p>'
      : state.log.map((e) => `
        <div class="log-entry">
          <img src="assets/planets/${e.type}.jpg" alt="">
          <div class="le-main"><div class="le-name">${e.title}</div><div class="le-sub">${e.sub}</div></div>
          <div class="le-date">Day ${e.day}</div>
        </div>`).join('');
    openPanel(`
      ${head('📖', "Captain's Log", 'Every find, written down — the log is the proof of the voyage.')}
      <div style="margin-top:8px">${entries}</div>
      <div style="margin-top:16px;font-weight:800;color:#ffe9a8">⭐ Total Discoveries: ${state.stats.discoveries} · Ancient Signals: ${state.signals} / 7</div>`);
  }

  /* ---------------- Leaderboard ---------------- */
  function openBoard() {
    const rows = leaderboard(state).map((r, i) => `
      <div class="board-row ${r.me ? 'me' : ''}">
        <div class="b-rank">${i === 0 ? '👑' : '#' + (i + 1)}</div>
        <div class="b-name">${r.name}${r.me ? ' (Your Rank)' : ''}</div>
        <div class="b-disc">${r.discoveries} discoveries</div>
      </div>`).join('');
    openPanel(`
      ${head('👑', 'Leaderboard', 'Captains of the Verge, ranked by discoveries logged.')}
      <div style="margin-top:8px">${rows}</div>`);
  }

  /* ---------------- Help & Credits ---------------- */
  function openHelp() {
    openPanel(`
      ${head('❓', 'How to Play', 'Explore • Discover • Conquer')}
      <div style="margin-top:12px;line-height:1.75;font-size:15px">
        <p>🚀 <b>Fly</b> with <b>W A S D</b> or the arrow keys (or the on-screen D-pad). Thrust burns fuel — watch the green bar.</p>
        <p>🛰️ Approach a planet and press <b>E</b> (or click the prompt) to <b>scan</b> it, then land to explore its surface with the rover.</p>
        <p>⛏️ On the surface, drive to glowing sites and press <b>E</b> to collect resources, salvage wrecks and recover <b>Ancient Signals</b>.</p>
        <p>🗺️ Press <b>M</b> for the Galaxy Map and jump between the 12 systems. Far systems stay locked until you hold 3 signals.</p>
        <p>🛠️ Dock at stations to refuel, repair, sell cargo and upgrade your ship.</p>
        <p>🏆 Recover all <b>7 Ancient Signals</b> to complete the expedition. If your hull fails — or you drift empty in the dark — the voyage ends.</p>
      </div>`);
  }

  function openCredits() {
    openPanel(`
      ${head('⭐', 'Credits', '')}
      <div style="margin-top:12px;line-height:1.8;font-size:15px">
        <p><b style="color:#fff">Starfall Odyssey</b> — an original space exploration game.</p>
        <p>Painted worlds, key art and ship by the Starfall art desk. Flight, surface and systems code written for this expedition. No signals were harmed.</p>
      </div>`);
  }

  /* ---------------- Endings ---------------- */
  function openEnd(win, reason) {
    const st = state;
    if (win) {
      const stars = 1 + (st.hull > 45 ? 1 : 0) + (st.fuel > 25 ? 1 : 0);
      openPanel(`
        <div class="stars-big">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <div class="end-title">Discovery Complete!</div>
        <p class="end-sub">You found all 7 Ancient Signals!<br>The Verge is charted, and your name goes on the map.</p>
        <div class="rewards-line"><span>🪙 500</span><span>💎 100</span><span>🏅 Achievement Unlocked!</span></div>
        <p class="end-sub">Discoveries logged: ${st.stats.discoveries} · Days flown: ${st.day}</p>
        <div class="panel-actions" style="justify-content:center">
          <button class="btn btn-blue" id="end-continue">Return to Galaxy</button>
          <button class="btn btn-dark" id="end-restart">New Expedition</button>
        </div>`);
      $('end-continue').onclick = closePanel;
      $('end-restart').onclick = () => { closePanel(); G.hooks.restart(); };
    } else {
      openPanel(`
        <div class="end-title">The Voyage Ends</div>
        <p class="end-sub">${reason}</p>
        <p class="end-sub">Discoveries logged: ${st.stats.discoveries} · Signals recovered: ${st.signals} / 7 · Days flown: ${st.day}</p>
        <div class="panel-actions" style="justify-content:center">
          <button class="btn btn-blue" id="end-restart2">Try Again</button>
          <button class="btn btn-dark" id="end-title">Title Screen</button>
        </div>`);
      $('end-restart2').onclick = () => { closePanel(); G.hooks.restart(); };
      $('end-title').onclick = () => { closePanel(); G.hooks.quitToTitle(); };
    }
  }

  return {
    refreshHUD, feed, toast, setPrompt,
    openPanel, closePanel, panelOpen,
    openScan, openStation, openMap, openMissions, openChallenges,
    openInventory, openLog, openBoard, openHelp, openCredits, openEnd,
  };
}
