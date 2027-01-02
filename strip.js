// Two small pieces of the same night city: a road divider and a skyline over water.
// CSS decides the canvas size; call resize() with that size, then draw(seconds).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GREEN = '#4fc07a', RED = '#dd4632';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function layer(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  return [c, g];
}
function box(g, x, y, w, h, fill, r = 0) { g.fillStyle = fill; if (r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); } else g.fillRect(x, y, w, h); }
function grad(g, x0, y0, x1, y1, ...stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
function glow(g, x, y, rx, ry, rgb, a) {
  g.save(); g.translate(x, y); g.scale(1, ry / rx); g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.4, `rgba(${rgb},${a * 0.4})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
}
// fade both ends so the strip melts into the page
function fadeEnds(g, w, h, size) {
  g.save(); g.globalCompositeOperation = 'destination-out';
  g.fillStyle = grad(g, 0, 0, size, 0, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)'); g.fillRect(0, 0, size, h);
  g.fillStyle = grad(g, w - size, 0, w, 0, 'rgba(0,0,0,0)', 'rgba(0,0,0,1)'); g.fillRect(w - size, 0, size, h);
  g.restore();
}

/* ---------- road ---------- */
const CW = 120, CH = 30; // a car sprite with room for its lights
function carSprite(dpr, body, kind, dir) {
  const [c, g] = layer(CW, CH, dpr);
  if (dir < 0) { g.translate(CW, 0); g.scale(-1, 1); }
  const x = 36, base = 22; // car faces right; x is its rear
  const len = kind === 2 ? 46 : 42;
  glow(g, x + len + 16, base - 2, 24, 7, '255,232,180', 0.5); // headlight beam
  glow(g, x - 3, base - 6, 13, 7, '255,50,35', 0.75);        // tail glow
  g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(x + len / 2, base + 1, len / 2 + 2, 2.4, 0, 0, TAU); g.fill();
  // body: saloon, hatchback or van
  g.fillStyle = grad(g, 0, base - 17, 0, base, body[0], body[1]);
  g.beginPath(); g.moveTo(x, base - 3); g.lineTo(x, base - 9); g.quadraticCurveTo(x + 1, base - 11, x + 5, base - 11);
  if (kind === 0) { g.lineTo(x + 12, base - 16.5); g.lineTo(x + 26, base - 16.5); g.lineTo(x + 34, base - 10.5); }
  else if (kind === 1) { g.lineTo(x + 7, base - 16.5); g.lineTo(x + 27, base - 16.5); g.lineTo(x + 34, base - 10.5); }
  else { g.lineTo(x + 5, base - 19); g.lineTo(x + 33, base - 19); g.lineTo(x + 39, base - 11); }
  g.quadraticCurveTo(x + len, base - 10, x + len, base - 6); g.lineTo(x + len, base - 3); g.closePath(); g.fill();
  // windows
  g.fillStyle = 'rgba(12,10,24,.92)';
  g.beginPath(); const top = kind === 2 ? base - 17 : base - 15;
  g.moveTo(x + (kind === 0 ? 9 : 7), base - 11); g.lineTo(x + (kind === 0 ? 13 : 9), top); g.lineTo(x + (kind === 2 ? 32 : 25.5), top); g.lineTo(x + (kind === 2 ? 36.5 : 31.5), base - 11); g.fill();
  box(g, x + 19, top, 1.4, base - 11 - top, body[1]);
  box(g, x + 6, base - 10.2, len - 10, 0.8, 'rgba(255,214,160,.4)'); // street light catching the side
  for (const wx of [x + 9, x + len - 9]) {
    g.fillStyle = '#05040a'; g.beginPath(); g.arc(wx, base - 2.5, 4, 0, TAU); g.fill();
    g.fillStyle = '#6a6480'; g.beginPath(); g.arc(wx, base - 2.5, 1.5, 0, TAU); g.fill();
  }
  box(g, x + len - 2.5, base - 8, 2.5, 2.4, '#fff4cf'); box(g, x, base - 8.5, 2, 2.6, '#ff4a36');
  glow(g, x + len, base - 7, 7, 5, '255,240,200', 0.9);
  return c;
}

export function createRoad(canvas, { still = false, seed = 1 } = {}) {
  const ctx = canvas.getContext('2d');
  const H = 64;
  let W = 0, dpr = 1, bg = null, fg = null, sprites = [], cars = [];

  function resize(w) {
    W = w; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr);
    const r = rng(seed);
    const paint = [['#5a5478', '#28243c'], ['#8a3a3a', '#3c1820'], ['#c89a3a', '#5a3c18'], ['#d8d0c4', '#6a6478'], ['#2f6a62', '#14302e']];
    sprites = [];
    for (let i = 0; i < 5; i++) for (const dir of [1, -1]) sprites.push({ img: carSprite(dpr, paint[i], i % 3, dir), dir });
    // two lanes: the far one drives left, the near one drives right
    cars = [];
    for (const lane of [0, 1]) {
      const dir = lane ? 1 : -1, n = Math.max(2, Math.round(W / 250)), span = W + CW * 2, speed = lane ? 46 : 34;
      for (let i = 0; i < n; i++) cars.push({ lane, dir, span, speed, x0: (i + r() * 0.55) * (span / n), img: sprites[((r() * 5) | 0) * 2 + (dir > 0 ? 0 : 1)].img });
    }
    build();
  }
  function build() {
    const [c, g] = layer(W, H, dpr); bg = c;
    // haze above the road, pavement, asphalt
    box(g, 0, 0, W, 30, grad(g, 0, 0, 0, 30, 'rgba(42,21,70,0)', 'rgba(74,30,82,.55)'));
    const r = rng(seed + 7);
    for (let x = 0; x < W;) { // far-off rooftops
      const w = 8 + r() * 18, h = 4 + r() * 13; box(g, x, 26 - h, w, h, '#1d1233');
      for (let i = 0; i < w / 6; i++) if (r() < 0.45) box(g, x + 2 + i * 5.5, 28 - h + r() * (h - 5), 1.4, 1.6, r() < 0.85 ? 'rgba(255,201,90,.75)' : 'rgba(150,140,230,.75)');
      x += w + 1;
    }
    box(g, 0, 25, W, 4, '#241b30'); box(g, 0, 25, W, 0.8, 'rgba(255,200,140,.28)');
    box(g, 0, 29, W, 31, grad(g, 0, 29, 0, 60, '#17121f', '#0b0911'));
    for (let x = 6; x < W; x += 34) box(g, x, 43, 16, 1.2, 'rgba(240,225,195,.4)');
    box(g, 0, 59, W, 2, '#2b2136'); box(g, 0, 61, W, 3, '#0d0a14');
    for (let x = 60; x < W; x += 190) {
      glow(g, x + 9, 29, 46, 10, '255,190,100', 0.42); glow(g, x + 9, 50, 12, 14, '255,180,90', 0.2); // pool and wet streak
      g.strokeStyle = '#4a3e64'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, 27); g.lineTo(x, 7); g.quadraticCurveTo(x, 4, x + 9, 5); g.stroke();
      box(g, x + 6.5, 4.5, 6, 2, '#ffe6ac'); glow(g, x + 9.5, 7, 20, 18, '255,200,110', 0.5);
    }
    fadeEnds(g, W, H, Math.min(90, W * 0.12));
    const [f, fgc] = layer(W, H, dpr); fg = f;
    fgc.fillStyle = '#000'; fgc.fillRect(0, 0, W, H); fadeEnds(fgc, W, H, Math.min(90, W * 0.12));
  }
  function draw(t) {
    if (!bg) return;
    const time = still ? 0 : t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const c of cars) {
      const p = (((c.x0 + c.dir * c.speed * time) % c.span) + c.span) % c.span - CW;
      const y = c.lane ? 35 : 20;
      // cars soften as they reach the ends
      ctx.globalAlpha = clamp((p + CW / 2) / 90, 0, 1) * clamp((W - p - CW / 2) / 90, 0, 1);
      ctx.drawImage(c.img, p, y, CW, CH);
    }
    ctx.globalAlpha = 1;
  }
  return { resize, draw };
}

/* ---------- skyline over water ---------- */
export function createSkyline(canvas, { months, still = false } = {}) {
  const ctx = canvas.getContext('2d');
  const H = 220, WL = 162; // WL = the waterline
  const STEPS = 8;         // windows switch on in this many groups
  let W = 0, dpr = 1, base = null, groups = [], city = null, cg = null, shade = null, k = 1, shown = -1, lamps = [], drawn = false;

  function resize(w) {
    W = w; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(H * dpr);
    build(); shown = -1; drawn = false;
  }
  function build() {
    const [c, g] = layer(W, WL, dpr); base = c;
    const wins = []; for (let i = 0; i < STEPS; i++) wins.push(layer(W, WL, dpr));
    groups = wins.map((x) => x[0]);
    const r = rng(77);
    // sky glow on the horizon
    box(g, 0, 0, W, WL, grad(g, 0, 0, 0, WL, 'rgba(22,12,44,0)', 'rgba(62,26,88,.6)', 'rgba(160,56,110,.72)'));
    // far layer: small hazy towers
    for (let x = -4; x < W;) {
      const bw = 10 + r() * 20, bh = 24 + r() * 62;
      box(g, x, WL - bh, bw, bh, '#1c1033');
      for (let y = WL - bh + 4; y < WL - 3; y += 5) for (let wx = x + 2; wx < x + bw - 2; wx += 4) if (r() < 0.2) box(wins[(r() * STEPS) | 0][1], wx, y, 1.3, 1.8, 'rgba(255,186,110,.5)');
      x += bw * (0.7 + r() * 0.5);
    }
    box(g, 0, WL - 60, W, 60, grad(g, 0, WL - 60, 0, WL, 'rgba(120,45,100,0)', 'rgba(120,45,100,.28)'));
    // near layer: one building per real month, newest on the right
    const step = W < 600 ? 23 : 31, n = Math.min(months.length, Math.ceil(W / step));
    const list = months.slice(-n);
    const lo = Math.min(...list.map((m) => m[3])), hi = Math.max(...list.map((m) => m[2])), move = Math.max(...list.map((m) => Math.abs(m[4] - m[1])));
    const slot = W / n; lamps = [];
    // work out each building first, then draw tall ones behind short ones so they overlap
    const towers = list.map(([, o, high, low, close], i) => {
      const bh = Math.round(22 + ((close - lo) / (hi - lo)) * 62 + (Math.abs(close - o) / move) * 46 + r() * 16);
      const bw = Math.max(13, slot * (0.65 + r() * 0.75));
      return { o, high, close, bh, bw, x: i * slot + (slot - bw) / 2 + (r() - 0.5) * slot * 0.4 };
    }).sort((a, b) => b.bh - a.bh);
    towers.forEach(({ o, high, close, bh, bw, x }, i) => {
      const up = close >= o, col = up ? GREEN : RED, rgb = up ? '79,192,122' : '221,70,50';
      const top = WL - bh, front = i / n; // height = price level plus size of the month's move
      const style = (r() * 4) | 0;
      const face = front < 0.5 ? grad(g, x, 0, x + bw, 0, '#2a1a3c', '#1c122c', '#140d21') : grad(g, x, 0, x + bw, 0, '#191026', '#0f0a1a', '#090611');
      // anything behind loses the windows this building now covers
      wins.forEach(([, wg]) => { wg.clearRect(x, top, bw, bh); });
      // a setback or crown so the shapes differ
      let cap = top;
      if (style === 1) { box(g, x + bw * 0.16, top - 9, bw * 0.68, 10, face); cap = top - 9; }
      if (style === 2) { box(g, x + bw * 0.1, top - 6, bw * 0.45, 7, face); cap = top - 6; }
      if (style === 3) { g.fillStyle = face; g.beginPath(); g.moveTo(x, top + 1); g.lineTo(x + bw / 2, top - 8); g.lineTo(x + bw, top + 1); g.fill(); cap = top - 8; }
      box(g, x, top, bw, bh, face);
      box(g, x, top, 1, bh, 'rgba(255,180,170,.22)');
      // the wick: how far above the close the month reached
      const wick = 7 + ((high - Math.max(o, close)) / move) * 34;
      const ax = x + bw * (style === 2 ? 0.32 : 0.5);
      box(g, ax - 0.5, cap - wick, 1, wick, col); glow(g, ax, cap - wick, 5, 5, rgb, 0.9);
      if (r() < 0.35) lamps.push([ax, cap - wick, rgb]);
      // candle trim
      box(g, x - 0.5, top, bw + 1, 1.6, col); glow(g, x + bw / 2, top, bw * 0.9, 9, rgb, 0.22);
      box(g, x + bw - 1, top, 1, bh * 0.7, `rgba(${rgb},.4)`);
      // windows
      const cool = r() < 0.12, gapx = style === 2 ? 3.6 : 4.6, gapy = style === 1 ? 7 : 5.6, busy = 0.28 + r() * 0.36;
      for (let y = top + 5; y < WL - 7; y += gapy) for (let wx = x + 2.5; wx < x + bw - 3.5; wx += gapx) {
        box(g, wx, y, gapx - 2, gapy - 2.8, 'rgba(110,90,150,.13)');
        if (r() > busy) continue;
        const a = 0.55 + r() * 0.45, q = r();
        box(wins[(r() * STEPS) | 0][1], wx, y, gapx - 2, gapy - 2.8, cool || q < 0.08 ? `rgba(176,160,255,${a})` : q < 0.3 ? `rgba(255,232,180,${a})` : `rgba(255,190,80,${a})`);
      }
      // a shop or two still open at street level
      for (let wx = x + 2; wx < x + bw - 5; wx += 6) if (r() < 0.45) box(wins[(r() * STEPS) | 0][1], wx, WL - 7, 4.5, 5, r() < 0.2 ? 'rgba(200,120,220,.7)' : 'rgba(255,170,80,.75)');
    });
    // embankment with lamps
    box(g, 0, WL - 2, W, 2, '#2b1c36');
    for (let x = 10; x < W; x += 46) { box(g, x, WL - 7, 1, 5, '#4a3a60'); box(g, x - 0.5, WL - 8, 2, 2, '#ffd98a'); glow(g, x + 0.5, WL - 7, 10, 8, '255,190,90', 0.5); }
    [city, cg] = layer(W, WL, dpr);
    // water darkens with depth, with a few still glints
    const [s, sg] = layer(W, H - WL, dpr); shade = s;
    box(sg, 0, 0, W, H - WL, grad(sg, 0, 0, 0, H - WL, 'rgba(40,16,58,.05)', 'rgba(12,8,22,.45)', 'rgba(8,6,15,1)'));
    for (let i = 0; i < W / 14; i++) { const y = 2 + r() * (H - WL - 14); box(sg, r() * W, y, 5 + r() * 16, 0.7, `rgba(255,190,140,${0.16 * (1 - y / 60)})`); }
    box(sg, 0, 0, W, 1, 'rgba(255,190,140,.35)');
  }
  // rebuild the lit city only when the light level actually changes
  function compose() {
    const level = Math.round(clamp(k, 0, 1) * 64) / 64;
    if (level === shown) return;
    shown = level;
    cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, city.width, city.height); cg.drawImage(base, 0, 0);
    for (let i = 0; i < STEPS; i++) {
      const a = clamp(level * STEPS - i, 0, 1);
      if (a > 0) { cg.globalAlpha = a; cg.drawImage(groups[i], 0, 0); }
    }
    cg.globalAlpha = 1;
    fadeEnds(cg, city.width, city.height, Math.min(120, W * 0.1) * dpr);
    drawn = false;
  }
  function lights(v) { k = v; }
  function draw(t) {
    if (!city && !base) return;
    compose();
    if (still && drawn) return;
    const time = still ? 0 : t, wl = WL * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(city, 0, 0);
    // reflection: thin slices of the city, flipped, each nudged sideways like ripples
    const rows = (H - WL) / 2;
    for (let i = 0; i < rows; i++) {
      const off = Math.sin(i * 1.7 + time * 1.6) * (0.4 + i * 0.11) * dpr;
      const sy = wl - (i + 1) * 2 * 1.7 * dpr;
      ctx.globalAlpha = 0.95 * (1 - (i / rows) * 0.8);
      ctx.save(); ctx.translate(off, wl + (i * 2 + 2) * dpr); ctx.scale(1, -1);
      ctx.drawImage(city, 0, sy, city.width, 3.4 * dpr, 0, 0, city.width, 2 * dpr);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.drawImage(shade, 0, wl); ctx.restore();
    // blinking antenna lights
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lamps.forEach(([x, y, rgb], i) => { const a = still ? 0.6 : Math.max(0, Math.sin(time * 2 + i * 2.4)); if (a > 0.05) glow(ctx, x, y, 7, 7, rgb, a * 0.8); });
    drawn = true;
  }
  return { resize, draw, lights };
}
