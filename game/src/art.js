// art.js — the painted art assets of Starfall Odyssey: loading, and the
// helpers that put a planet portrait on the canvas as a glowing world.

export const PLANET_ART = {
  gasgiant: 'assets/planets/gasgiant.jpg',
  ice: 'assets/planets/ice.jpg',
  lava: 'assets/planets/lava.jpg',
  ocean: 'assets/planets/ocean.jpg',
  desert: 'assets/planets/desert.jpg',
  crystal: 'assets/planets/crystal.jpg',
  jungle: 'assets/planets/jungle.jpg',
  barren: 'assets/planets/barren.jpg',
  goldring: 'assets/planets/goldring.jpg',
};

// Atmosphere tint per planet type, used for the rim glow around portraits.
export const PLANET_GLOW = {
  gasgiant: '#ffb35c', ice: '#9fe4ff', lava: '#ff6a3c', ocean: '#4db2ff',
  desert: '#ffc46b', crystal: '#c99aff', jungle: '#6bffb0', barren: '#b8c4d4',
  goldring: '#ffd94d',
};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img); // a missing asset degrades to a drawn disc
    img.src = src;
  });
}

export async function loadArt() {
  const planets = {};
  const jobs = Object.entries(PLANET_ART).map(async ([type, src]) => {
    planets[type] = await loadImage(src);
  });
  const [hero, galaxy, ship] = await Promise.all([
    loadImage('assets/title-hero.jpg'),
    loadImage('assets/galaxy.jpg'),
    loadImage('assets/ship.png'),
    ...jobs,
  ]);
  return { hero, galaxy, ship, planets };
}

// Draw a planet portrait as a world: the painted disc clipped to its circle,
// a soft atmosphere halo behind it, and a lit rim so it reads as a place.
export function drawWorld(ctx, img, x, y, r, glow) {
  if (!img || !img.complete || img.naturalWidth === 0) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, glow || '#4db2ff');
    g.addColorStop(1, '#0a1428');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.save();
  ctx.shadowColor = glow || '#54e0ff';
  ctx.shadowBlur = r * 0.55;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();
  // The portrait's planet fills most of its frame; scale so the disc matches r.
  const s = (r * 2) / 0.94;
  ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
  // Night-side shading for depth.
  const shade = ctx.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.2, x, y, r * 1.25);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.75, 'rgba(0,0,0,0.06)');
  shade.addColorStop(1, 'rgba(2,4,14,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = (glow || '#54e0ff') + 'aa';
  ctx.lineWidth = Math.max(1.5, r * 0.045);
  ctx.stroke();
  ctx.restore();
}

// Small round icon of a planet portrait, for logs, map nodes and lists.
export function drawWorldIcon(ctx, img, x, y, r, glow) {
  drawWorld(ctx, img, x, y, r, glow);
}
