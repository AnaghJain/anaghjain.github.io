// street.js - Anagh's own street at night, seen from across the road.
// Everything is drawn in code. How it works:
//   1. Still things (sky, walls, windows, road) are painted ONCE into hidden canvases.
//   2. Each frame we stack those pictures and draw only what moves on top.
//   3. Each project building is painted twice: normal, and with every light on (for hover).
// We draw in "street units" (about 1240 wide on a laptop, 780 on a phone); `px` turns units into pixels.

const GREEN = '#4fc07a', RED = '#dd4632', PAGE = '#08060f';
const IDS = ['scam', 'usd', 'tutor', 'bots'];
const TAU = Math.PI * 2;

// ---------- small helpers ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
// same number in -> same "random" number out, so both paintings of a building match
const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); };
const rgba = (h, a) => { const c = rgb(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
const grad = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; };
const rect = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const poly = (c, pts, f) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } };
const line = (c, x0, y0, x1, y1, col, w = 1) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
const round = (c, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
const disc = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const oval = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };

function canvasOf(w, h) { const k = document.createElement('canvas'); k.width = Math.max(1, Math.ceil(w - 1e-4)); k.height = Math.max(1, Math.ceil(h - 1e-4)); return k; }

// blur a canvas; browsers without ctx.filter get the shrink-and-stretch trick
function blurred(src, r) {
  const out = canvasOf(src.width, src.height), c = out.getContext('2d');
  if ('filter' in c) { c.filter = `blur(${r}px)`; c.drawImage(src, 0, 0); c.filter = 'none'; return out; }
  let a = src; const steps = Math.max(1, Math.round(Math.log2(r + 1)));
  for (let i = 0; i < steps; i++) { const b = canvasOf(a.width / 2, a.height / 2); b.getContext('2d').drawImage(a, 0, 0, b.width, b.height); a = b; }
  c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, out.width, out.height); return out;
}

// most windows are warm, a few are cool or purple, like the 3D city
function windowColour(r) {
  if (r < .30) return '#ffc35c'; if (r < .56) return '#f7a545'; if (r < .76) return '#ffdc98';
  if (r < .88) return '#e0812f'; if (r < .94) return '#b592ff'; return '#bcd2ff';
}

export function createStreet(canvas, { months, still = false } = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 0, H = 0, s = 1, px = 1, D = 1240, DH = 560, G = 415, CX = 620, VY = 385, ROAD = 438;
  let S = null;                       // everything painted for the current size
  let hovered = null, lastNow = 0;
  const k = { scam: 0, usd: 0, tutor: 0, bots: 0 };   // how lit-up each building is, 0..1

  // ---------- layers ----------
  // A layer is a sharp picture (c) plus a small "only the lights" picture (e).
  // Blurring e and adding it on top gives the soft glow around every light.
  const ES = .25;
  function layer(x, y, w, h) {
    // start and end on whole pixels: copies stay sharp and are much cheaper
    x = Math.floor(x * px + 1e-4) / px; y = Math.floor(y * px + 1e-4) / px; w = Math.ceil(w * px - 1e-4) / px; h = Math.ceil(h * px - 1e-4) / px;
    const can = canvasOf(w * px, h * px), c = can.getContext('2d'); c.setTransform(px, 0, 0, px, -x * px, -y * px);
    const ec = canvasOf(w * px * ES, h * px * ES), e = ec.getContext('2d'); e.setTransform(px * ES, 0, 0, px * ES, -x * px * ES, -y * px * ES);
    return { can, c, ec, e, x, y, w, h, spills: [] };
  }
  function glowOf(L, amount = 1) {
    const g = canvasOf(L.ec.width, L.ec.height), c = g.getContext('2d'); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = .34 * amount; c.drawImage(blurred(L.ec, 3.2 * px * ES), 0, 0);
    c.globalAlpha = .5 * amount; c.drawImage(blurred(L.ec, 15 * px * ES), 0, 0);
    c.globalAlpha = 1; c.setTransform(px * ES, 0, 0, px * ES, -L.x * px * ES, -L.y * px * ES);
    for (const p of L.spills) spill(c, ...p);
    return g;
  }
  // light from a shop or door falling across the pavement towards us
  function spill(c, x, w, col, a) {
    for (let i = 0; i < 5; i++) {
      const o = i * 5, len = 62 - i * 5;
      const spread = (x + w / 2 - CX) * .07;
      poly(c, [[x - o * .3, G], [x + w + o * .3, G], [x + w + 12 + o + spread, G + len], [x - 12 - o + spread, G + len]], grad(c, 0, G, 0, G + len, rgba(col, a * .13), rgba(col, a * .05), rgba(col, 0)));
    }
  }
  const stack = (L, img = L.can) => {
    if (img !== L.can || L.half) return ctx.drawImage(img, L.x, L.y, L.w, L.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(img, Math.round(L.x * px), Math.round(L.y * px)); ctx.setTransform(px, 0, 0, px, 0, 0);
  };

  // ---------- building parts ----------
  function bricks(c, x, y, w, h, a = .1, seed = 1) {
    let n = 0;
    for (let j = 0; j < h; j += 3.2) for (let i = (j / 3.2 | 0) % 2 ? -3 : 0; i < w; i += 7) {
      const r = hash(seed + n++ * 1.37), x0 = Math.max(x, x + i), x1 = Math.min(x + w, x + i + 6.5);
      if (x1 > x0) rect(c, x0, y + j, x1 - x0, Math.min(2.7, h - j), r < .5 ? `rgba(0,0,0,${a * r * 2})` : `rgba(255,170,130,${a * (r - .5)})`);
    }
  }
  function blocks(c, x, y, w, h, bw, bh) { // stone joints
    for (let j = 0, r = 0; j < h; j += bh, r++) {
      rect(c, x, y + j, w, .7, 'rgba(0,0,0,.32)'); rect(c, x, y + j + .7, w, .5, 'rgba(255,220,190,.05)');
      for (let i = r % 2 ? bw / 2 : 0; i < w; i += bw) rect(c, x + i, y + j, .6, Math.min(bh, h - j), 'rgba(0,0,0,.25)');
    }
  }
  // one window: dark frame, a lit or unlit pane, curtains, sometimes a person, and a sill
  function win(L, x, y, w, h, seed, o = {}) {
    const { c, e } = L, r = hash(seed), on = o.lit || r < (o.p ?? .4), b = o.bright ?? 1;
    rect(c, x - 1, y - 1, w + 2, h + 2, 'rgba(3,1,6,.9)');
    if (!on) {
      rect(c, x, y, w, h, grad(c, x, y, x + w * .4, y + h, '#1d1630', '#0c0818', '#080510'));
      if (hash(seed + 3) < .5) rect(c, x, y, w, h * (.25 + .4 * hash(seed + 4)), 'rgba(120,95,130,.10)');
    } else {
      const col = windowColour(hash(seed + 1)), st = b * (.62 + .38 * hash(seed + 2)), base = mix('#1a0c08', col, clamp(st));
      rect(c, x, y, w, h, grad(c, 0, y, 0, y + h, mix(base, '#fff2d0', .32 * st), [.35, base], mix(base, '#2a1006', .52)));
      const q = hash(seed + 5);
      if (q < .3) { // curtains
        const cw = w * (.16 + .14 * hash(seed + 6)); rect(c, x, y, cw, h, rgba('#5b2413', .55)); rect(c, x + w - cw, y, cw, h, rgba('#5b2413', .55));
      } else if (q < .5) { // blind pulled half way
        const bh = h * (.25 + .4 * hash(seed + 6)); rect(c, x, y, w, bh, 'rgba(60,24,10,.38)');
        for (let j = 1.5; j < bh; j += 2) rect(c, x, y + j, w, .5, 'rgba(40,14,4,.4)');
      } else if (q < .62 && h > 11) { // somebody at home
        const hx = x + w * (.3 + .4 * hash(seed + 7)), hr = Math.min(2.1, w * .17);
        disc(c, hx, y + h * .52, hr, '#2b1009'); round(c, hx - hr * 1.5, y + h * .52 + hr * .9, hr * 3, h, hr); c.fillStyle = '#2b1009'; c.fill();
        rect(c, x - 1, y + h, w + 2, 1.4, 'rgba(3,1,6,1)');
      } else if (q < .8) { rect(c, x, y + h * .68, w * .6, h * .32, 'rgba(50,18,6,.5)'); disc(c, x + w * .72, y + h * .3, Math.min(1.4, w * .12), '#fff3d6'); }
      e.globalAlpha = .8 * st; rect(e, x, y, w, h, col); e.globalAlpha = 1;
    }
    if (o.mull !== 0) { rect(c, x + w / 2 - .5, y, 1, h, 'rgba(8,4,8,.85)'); if (h > 12) rect(c, x, y + h * .42, w, .9, 'rgba(8,4,8,.85)'); }
    rect(c, x, y, w, 1.3, 'rgba(0,0,0,.5)');
    if (o.sill !== 0) { rect(c, x - 1.6, y + h + .8, w + 3.2, 1.7, o.sillCol || 'rgba(190,140,120,.28)'); rect(c, x - 1.6, y + h + 2.5, w + 3.2, 1.6, 'rgba(0,0,0,.35)'); }
    return on;
  }
  // stone ledge: light top, teeth underneath, and a soft shadow on the wall below
  function cornice(c, x, y, w, h, col, teeth = true) {
    rect(c, x + 2, y + h, w - 4, h * 1.3, grad(c, 0, y + h, 0, y + h * 2.3, 'rgba(0,0,0,.55)', 'rgba(0,0,0,0)'));
    rect(c, x, y, w, h * .45, mix(col, '#e9b08a', .25)); rect(c, x + 1.2, y + h * .45, w - 2.4, h * .3, col); rect(c, x + 2.4, y + h * .75, w - 4.8, h * .25, mix(col, '#000000', .4));
    if (teeth) for (let i = 3; i < w - 4; i += 4) rect(c, x + i, y + h * .72, 2, h * .42, mix(col, '#e9b08a', .12));
  }
  // thin light strip along an edge: green month or red month
  function trim(L, x, y, w, h, col, a = 1) {
    rect(L.c, x, y, w, h, mix(col, '#ffffff', .22)); L.e.globalAlpha = a; rect(L.e, x - .6, y - .6, w + 1.2, h + 1.2, col); L.e.globalAlpha = 1;
  }
  // the side wall you can see because the buildings nearer the edge are turned away from us
  function side(L, x0, x1, top, depth, col, seed, p, lit) {
    const xe = x0 + x1 < 2 * CX ? x1 : x0; if ((CX - xe) * (xe === x1 ? 1 : -1) < 8) return;
    const P = (u, y) => [xe + (CX - xe) * depth * u, y + (VY - y) * depth * u], c = L.c;
    poly(c, [P(0, top), P(1, top), P(1, G), P(0, G)], grad(c, xe, 0, P(1, 0)[0], 0, mix(col, '#000000', .35), mix(col, '#000000', .7)));
    const n = Math.max(1, Math.round(Math.abs(P(1, 0)[0] - xe) / 9));
    for (let y = top + 12, j = 0; y < G - 46; y += 22, j++) for (let i = 0; i < n; i++) {
      const u0 = (i + .28) / n, u1 = (i + .74) / n, r = hash(seed + j * 7 + i * 3.1), on = lit || r < p, wc = windowColour(hash(seed + r * 50));
      poly(c, [P(u0, y), P(u1, y), P(u1, y + 13), P(u0, y + 13)], on ? mix('#1a0c08', wc, .72) : '#0a0714');
      if (on) { L.e.globalAlpha = .45; poly(L.e, [P(u0, y), P(u1, y), P(u1, y + 13), P(u0, y + 13)], wc); L.e.globalAlpha = 1; }
    }
  }
  // street light reaches the lower walls and fades out going up
  function wash(L, x, y, w, a = .2) {
    const c = L.c; c.save(); c.globalCompositeOperation = 'source-atop';
    rect(c, x, y, w, G - y, grad(c, 0, G, 0, Math.max(y, G - 190), `rgba(255,150,70,${a})`, `rgba(255,120,80,${a * .3})`, 'rgba(255,120,80,0)'));
    c.restore();
  }
  function shop(L, x, w, h, seed, o = {}) {
    const { c, e } = L, y = G - h, col = o.col || '#ffb85a', a = o.a ?? 1, dw = Math.min(15, w * .24);
    rect(c, x, y, w, h, '#0b0710');
    const gx = x + 3, gw = w - dw - 9, gy = y + 13, gh = h - 21;
    rect(c, gx, gy, gw, gh, grad(c, 0, gy, 0, gy + gh, mix('#150a10', mix(col, '#fff6de', .35), a), mix('#150a10', col, a), mix('#150a10', col, .45 * a)));
    for (let i = 3; i < gw - 4; i += 6.5) { // things on display
      const r = hash(seed + i); if (r < .2) continue;
      const th = 4 + r * 9, tc = rgba(mix('#2a0e12', windowColour(hash(seed + i * 2)), .22), .85);
      if (r > .8) { disc(c, gx + i + 2, gy + gh - 15, 1.9, tc); poly(c, [[gx + i - .5, gy + gh], [gx + i + .4, gy + gh - 12.5], [gx + i + 3.6, gy + gh - 12.5], [gx + i + 4.5, gy + gh]], tc); }
      else rect(c, gx + i, gy + gh - th, 4.4, th, tc);
      if (r > .45) { rect(c, gx + i, gy + gh * .42 - 3.5, 4, 3.5, rgba('#3a140c', .55)); }
    }
    rect(c, gx, gy + gh * .42, gw, .9, rgba('#2a0e08', .6));
    for (let i = gw / 3; i < gw - 2; i += gw / 3) rect(c, gx + i, gy, 1.1, gh, '#120a10');
    poly(c, [[gx + gw * .1, gy], [gx + gw * .24, gy], [gx + gw * .08, gy + gh], [gx, gy + gh], [gx, gy + gh * .6]], 'rgba(255,255,255,.07)');
    const dx = x + w - dw - 3;
    rect(c, dx, gy, dw, h - 13, '#150b10'); rect(c, dx + 2, gy + 2, dw - 4, h - 22, grad(c, 0, gy, 0, G, mix('#150a10', col, .85 * a), mix('#150a10', col, .35 * a))); disc(c, dx + dw - 3.2, gy + gh * .6, .8, '#ffdf9a');
    rect(c, x, G - 8, w - dw - 5, 8, '#1a1018'); rect(c, x, G - 8, w - dw - 5, .8, 'rgba(255,190,130,.3)');
    e.globalAlpha = .36 * a; rect(e, gx, gy, gw, gh, col); rect(e, dx + 2, gy + 2, dw - 4, h - 22, col); e.globalAlpha = 1;
    L.spills.push([gx, gw + dw, col, .8 * a]);
    if (o.awn) { // striped cloth, lit from underneath
      const ay = y + 8, ah = 13, n = Math.round(w / 7), sw = (w + 4) / n;
      for (let i = 0; i < n; i++) {
        const c0 = i % 2 ? mix(o.awn, '#f5d9b8', .62) : o.awn, xa = x - 2 + i * sw;
        poly(c, [[x + (xa - x) * .97 + 1, ay - 2], [x + (xa + sw - x) * .97 + 1, ay - 2], [xa + sw, ay + ah - 3], [xa, ay + ah - 3]], grad(c, 0, ay - 2, 0, ay + ah, mix(c0, '#0a0510', .68), mix(c0, '#0a0510', .32)));
        c.beginPath(); c.arc(xa + sw / 2, ay + ah - 3, sw / 2, 0, Math.PI); c.fillStyle = mix(c0, '#0a0510', .25); c.fill();
      }
      rect(c, x, ay + ah, w, 6, grad(c, 0, ay + ah, 0, ay + ah + 6, 'rgba(0,0,0,.4)', 'rgba(0,0,0,0)'));
    } else {
      rect(c, x, y + 1, w, 10, '#1b1018'); rect(c, x, y + 1, w, 1, 'rgba(255,200,150,.25)');
      for (let i = w * .18; i < w - 5; i += w * .32) { disc(c, x + i, y + 2, 1.2, '#ffe9b8'); oval(c, x + i, y + 7, 9, 4.5, 'rgba(255,190,100,.25)'); disc(e, x + i, y + 4, 2.5, rgba('#ffc978', a)); }
    }
  }
  function fireEscape(c, x, w, floors) {
    c.lineCap = 'butt'; const ink = '#07040a', hi = 'rgba(230,150,110,.34)';
    floors.forEach((y, i) => {
      rect(c, x + 2, y + 2, w, 5, 'rgba(0,0,0,.35)'); rect(c, x, y, w, 2, ink); rect(c, x, y, w, .6, hi);
      rect(c, x, y - 9.5, w, .8, ink); rect(c, x, y - 9.8, w, .4, hi);
      for (let j = 0; j <= w; j += 3) rect(c, x + j, y - 9, .6, 9, ink);
      if (i < floors.length - 1) { const d = i % 2 ? 1 : -1, a = x + w / 2 - d * w * .34, b = x + w / 2 + d * w * .34, y2 = floors[i + 1];
        line(c, a, y, b, y2, ink, 1.1); line(c, a + 4 * d, y, b + 4 * d, y2, ink, 1.1); line(c, a, y - .7, b, y2 - .7, hi, .4);
        for (let q = .08; q < 1; q += .1) rect(c, lerp(a, b, q), lerp(y, y2, q), 4 * d, .7, ink); }
      else { rect(c, x + w * .7, y, .8, 18, ink); rect(c, x + w * .7 + 4, y, .8, 18, ink); for (let q = 2; q < 18; q += 3) rect(c, x + w * .7, y + q, 4, .6, ink); }
    });
  }
  function tank(c, x, y, r = 11) { // rooftop water tank
    const h = r * 1.7, t = y - 13 - h;
    [[-r + 2], [-2], [r - 3]].forEach(([o]) => rect(c, x + o, y - 14, 1.3, 14, '#0c0710')); line(c, x - r + 2, y - 1, x + r - 3, y - 13, '#0c0710', .8); line(c, x + r - 3, y - 1, x - r + 2, y - 13, '#0c0710', .8);
    rect(c, x - r, t, r * 2, h, grad(c, x - r, 0, x + r, 0, '#4a2b30', [.3, '#33202b'], '#120a14'));
    for (let i = -r + 2.4; i < r; i += 2.6) rect(c, x + i, t, .5, h, 'rgba(0,0,0,.4)'); [.2, .5, .8].forEach(q => rect(c, x - r, t + h * q, r * 2, .8, 'rgba(0,0,0,.5)'));
    poly(c, [[x - r - 1.5, t], [x, t - r * .75], [x + r + 1.5, t]], grad(c, x - r, 0, x + r, 0, '#4e3038', '#130b16'));
  }
  function mast(L, x, y, h, col) { // the candle's wick
    const c = L.c; rect(c, x - 1.1, y - h * .55, 2.2, h * .55, '#1c1424'); rect(c, x - .6, y - h, 1.2, h, mix(col, '#1a1020', .3)); rect(c, x - 3, y - h * .5, 6, .9, '#1c1424');
    L.e.globalAlpha = .7; rect(L.e, x - .8, y - h, 1.6, h, col); L.e.globalAlpha = 1;
  }

  // ---------- ordinary neighbours ----------
  function neighbour(L, x, w, h, seed, o = {}) {
    const c = L.c, y = G - h, wall = ['#26141c', '#1b1322', '#2c1a1c', '#1d1729'][seed % 4], up = hash(seed + .5) < .55, col = up ? GREEN : RED, sh = 46;
    side(L, x, x + w, y, .05, wall, seed, .25);
    rect(c, x, y, w, h, grad(c, 0, y, 0, G, mix(wall, '#0b0716', .35), wall)); if (seed % 2 === 0) bricks(c, x, y, w, h - sh, .22, seed); else blocks(c, x, y, w, h - sh, 16, 8);
    const n = Math.max(2, Math.round(w / 19)), cw = (w - 8) / n, st = 25, floors = [];
    for (let fy = y + 16, j = 0; fy < G - sh - 20; fy += st, j++) {
      floors.push(fy + 19);
      for (let i = 0; i < n; i++) { const wx = x + 4 + i * cw + cw * .2, sd = seed * 31 + j * 5.3 + i * 1.7; if (win(L, wx, fy, cw * .6, 15, sd, { p: .36, bright: .78 }) && hash(sd + 9) < .3 && !o.escape) S.blink.push([wx, fy, cw * .6, 15, hash(sd + 10)]); }
      if (seed % 4 === 3) rect(c, x, fy + 20, w, 1, 'rgba(255,190,160,.08)');
    }
    wash(L, x, y, w, .13);
    if (o.escape && w > 40) fireEscape(c, x + w * .18, w * .62, floors.slice(1));
    cornice(c, x - 3, y - 2, w + 6, 8, mix(wall, '#4a2c36', .5));
    trim(L, x - 3, y - 3.2, w + 6, 1.3, col, .55);
    if (seed % 3 === 0) { rect(c, x + w * .6, y - 13, w * .26, 11, '#140c18'); rect(c, x + w * .6, y - 13, w * .26, 1, 'rgba(255,180,150,.16)'); } // stair hut
    if (o.tank) tank(c, x + w * .34, y - 3, Math.min(11, w * .17)); else mast(L, x + w * .4, y - 3, 22 + 16 * hash(seed + 2), col);
    shop(L, x + 2, w - 4, sh - 3, seed * 3.3, { col: o.shop || '#ffb85a', awn: o.awn, a: .88 });
  }

  // ---------- project 1: the USD/CAD tower ----------
  function buildUsd(L, b, lit) {
    const c = L.c, e = L.e, { x, w, h } = b, y = G - h, o = { lit, p: .5, bright: lit ? 1.12 : .86, mull: 0, sill: 0 };
    const wall = '#171126', pod = Math.min(70, h * .2), c2 = y + h * .055, c1 = y + h * .125, in2 = w * .24, in1 = w * .13, ins = w * .05;
    side(L, x + ins, x + w - ins, c1, .07, '#1a1328', 5, .35, lit);
    const tower = (x0, y0, w0, h0, sd, step) => { // one stage: tall piers with windows in between
      rect(c, x0, y0, w0, h0, grad(c, x0, 0, x0 + w0, 0, mix(wall, '#3a2340', .35), [.15, wall], [.85, wall], '#0d0918'));
      const n = Math.max(3, Math.round(w0 / 15)), cw = w0 / n;
      for (let j = 0, fy = y0 + 7; fy < y0 + h0 - 11; fy += step, j++) for (let i = 0; i < n; i++) win(L, x0 + i * cw + 3, fy, cw - 6, step - 6, sd + j * 9.1 + i * 1.3, o);
      for (let i = 0; i <= n; i++) { const px0 = x0 + i * cw - 1.5; rect(c, px0, y0, 3, h0, grad(c, px0, 0, px0 + 3, 0, '#4a3350', '#231833', '#0a0612')); }
    };
    tower(x + in2, y, w - in2 * 2, c2 - y + 4, 400, 15); tower(x + in1, c2, w - in1 * 2, c1 - c2 + 4, 300, 17);
    tower(x + ins, c1, w - ins * 2, h - (c1 - y) - pod, 200, 18);
    [[in2, y], [in1, c2], [ins, c1]].forEach(([i, yy]) => { cornice(c, x + i - 3, yy - 3, w - i * 2 + 6, 7, '#33233f'); trim(L, x + i - 3, yy - 5, w - i * 2 + 6, 2, GREEN, 1); });
    trim(L, x + ins - .5, c1 + 3, 1.4, h - (c1 - y) - pod - 3, GREEN, .7); trim(L, x + w - ins - .9, c1 + 3, 1.4, h - (c1 - y) - pod - 3, GREEN, .7);
    mast(L, x + w / 2, y - 5, b.wick, GREEN);
    // the big screen, hung in front of the wall on brackets
    const sw = w - ins * 2 - 12, sh = Math.min(sw * .8, h * .34), sx = x + w / 2 - sw / 2, sy = c1 + 20; b.screen = { x: sx, y: sy, w: sw, h: sh };
    rect(c, sx + 2, sy + sh, sw - 4, 16, grad(c, 0, sy + sh, 0, sy + sh + 16, 'rgba(0,0,0,.75)', 'rgba(0,0,0,0)'));
    rect(c, sx - 5, sy - 5, sw + 10, sh + 10, '#07050c'); rect(c, sx - 5, sy - 5, sw + 10, 1, 'rgba(190,230,200,.4)'); rect(c, sx - 2, sy - 2, sw + 4, sh + 4, '#1d2a26');
    rect(c, sx, sy, sw, sh, '#04120d'); e.clearRect(sx - 5, sy - 5, sw + 10, sh + 10); e.globalAlpha = lit ? .3 : .16; rect(e, sx, sy, sw, sh, '#2f9a62'); e.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { const lx = sx + sw * (i + .5) / 4; rect(c, lx, sy - 12, 1.2, 8, '#241830'); }
    // lobby: stone base, tall glass, canopy
    const py = G - pod; rect(c, x - 2, py, w + 4, pod, grad(c, 0, py, 0, G, '#35253a', '#241824')); blocks(c, x - 2, py, w + 4, pod, 20, 9);
    cornice(c, x - 5, py - 3, w + 10, 7, '#4a3346');
    b.ticker = { x: x + 6, y: py + 7, w: w - 12, h: 12 }; rect(c, b.ticker.x - 1.5, b.ticker.y - 1.5, b.ticker.w + 3, 15, '#07050a');
    const n = 5, gw = (w - 16) / n, gy = py + 24, gh = pod - 24;
    for (let i = 0; i < n; i++) {
      const gx = x + 8 + i * gw + 2, ww = gw - 4, mid = i === 2;
      rect(c, gx - 1, gy - 1, ww + 2, gh + 1, '#0a0609'); rect(c, gx, gy, ww, gh, grad(c, 0, gy, 0, G, '#ffd894', [.4, '#d98a3c'], '#6b3719'));
      if (mid) { rect(c, gx + ww / 2 - .7, gy, 1.4, gh, '#1b0d0a'); rect(c, gx, gy + 7, ww, 1.2, '#1b0d0a'); rect(c, gx + ww * .36, gy + gh * .55, 1, 7, '#fff0c4'); rect(c, gx + ww * .6, gy + gh * .55, 1, 7, '#fff0c4'); }
      else { rect(c, gx, gy + gh * .16, ww, gh * .5, 'rgba(120,54,24,.28)'); rect(c, gx + ww * .16, gy + gh * .24, ww * .28, gh * .26, 'rgba(70,28,16,.5)'); rect(c, gx, gy + gh * .78, ww, gh * .22, 'rgba(60,24,10,.5)'); const ink = '#34150e'; if (i === 1) { rect(c, gx + 2, G - 14, ww - 4, 14, ink); disc(c, gx + ww * .62, G - 22, 2.6, ink); round(c, gx + ww * .62 - 4, G - 19, 8, 8, 3); c.fillStyle = ink; c.fill(); } else if (i === 3) { rect(c, gx + ww * .6, G - 7, 7, 7, ink); for (let q = 0; q < 7; q++) line(c, gx + ww * .6 + 3.5, G - 7, gx + ww * .6 + 3.5 + Math.cos(-.4 - q * .39) * 9, G - 8 + Math.sin(-.4 - q * .39) * 13, '#3a2a14', 1.6); } else { rect(c, gx + ww * .2, G - 7, ww * .6, 4, ink); rect(c, gx + ww * .2, G - 12, ww * .6, 5, '#5a2618'); rect(c, gx + ww * .24, G - 3, 1.5, 3, ink); rect(c, gx + ww * .74, G - 3, 1.5, 3, ink); } rect(c, gx + ww / 2 - .4, gy, .8, gh, '#2a140c'); disc(c, gx + ww * .5, gy + 5, 1.8, '#fff8e0'); }
      e.globalAlpha = .34; rect(e, gx, gy, ww, gh, '#ff9c3e'); e.globalAlpha = 1;
    }
    L.spills.push([x + 8, w - 16, '#ffb35a', lit ? 1.25 : .9], [sx, sw, '#3fae74', lit ? .6 : .3]);
    const mw = gw + 22; rect(c, x + w / 2 - mw / 2, gy - 4, mw, 5, '#140d16'); trim(L, x + w / 2 - mw / 2, gy + .4, mw, 1, '#ffd88a', .8);
    wash(L, x - 6, y, w + 12, .15);
    b.top = { x: x + w / 2, y: y - 5 - b.wick };
  }

  // ---------- project 2: the bank that checks messages ----------
  function buildScam(L, b, lit) {
    const c = L.c, e = L.e, { x, w, h } = b, y = G - h, wall = '#4b3840', red = RED;
    side(L, x + 4, x + w - 4, y + 16, .085, '#2e222e', 50, .3, lit);
    const stone = (x0, y0, w0, h0) => { rect(c, x0, y0, w0, h0, grad(c, 0, y0, 0, y0 + h0, '#2f2330', wall)); blocks(c, x0, y0, w0, h0, 22, 10); };
    stone(x + 4, y + 14, w - 8, h - 14);
    // parapet with a stepped middle and a shield: "this place protects you"
    const mw = Math.min(84, w * .44), mx = x + w / 2 - mw / 2; stone(mx, y, mw, 22); cornice(c, mx - 3, y - 3, mw + 6, 6, '#64484c'); trim(L, mx - 3, y - 4.6, mw + 6, 1.8, red);
    cornice(c, x, y + 13, w, 9, '#64484c'); rect(c, mx - 1, y + 5, mw + 2, 10, '#3c2c36'); trim(L, x, y + 11.4, mx - x - 2, 1.8, red); trim(L, mx + mw + 2, y + 11.4, mx - x - 2, 1.8, red);
    const sx0 = x + w / 2, sy0 = y + 12, sh0 = (r, f) => { c.beginPath(); c.moveTo(sx0, sy0 - r); c.quadraticCurveTo(sx0 + r * .5, sy0 - r * .7, sx0 + r * .9, sy0 - r * .72); c.bezierCurveTo(sx0 + r, sy0 + r * .3, sx0 + r * .5, sy0 + r * .8, sx0, sy0 + r * 1.15); c.bezierCurveTo(sx0 - r * .5, sy0 + r * .8, sx0 - r, sy0 + r * .3, sx0 - r * .9, sy0 - r * .72); c.quadraticCurveTo(sx0 - r * .5, sy0 - r * .7, sx0, sy0 - r); c.fillStyle = f; c.fill(); };
    sh0(11, '#150d14'); sh0(9.4, grad(c, 0, sy0 - 9, 0, sy0 + 11, '#ffe3a4', '#c98a35')); c.strokeStyle = '#3a2010'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx0 - 4, sy0); c.lineTo(sx0 - 1, sy0 + 3.4); c.lineTo(sx0 + 4.4, sy0 - 3.4); c.stroke(); disc(e, sx0, sy0, 7, rgba('#ffcf7a', .8));
    mast(L, mx + mw - 10, y - 4, b.wick, red);
    // steps and columns
    const ph = h * .40, py = G - ph, step = 9; rect(c, x + 4, py, w - 8, ph, grad(c, 0, py, 0, G, '#1e1016', '#4a2614'));
    const n = w > 200 ? 6 : 5, gap = (w - 30) / (n - 1), base = G - step, cy = py + 6;
    for (let i = 0; i < n - 1; i++) { // tall glass between the columns
      const gx = x + 15 + i * gap + 8, gw = gap - 16, mid = i === (n - 1 >> 1) || (n % 2 && i === (n - 1 >> 1) - 1 && false);
      const top = cy + 8; rect(c, gx - 1.5, top - 1.5, gw + 3, base - top + 1.5, '#12090c');
      rect(c, gx, top, gw, base - top, grad(c, 0, top, 0, base, '#f8cd86', [.45, '#c97a34'], '#652f14')); e.globalAlpha = .32; rect(e, gx, top, gw, base - top, '#ff9a3c'); e.globalAlpha = 1;
      if (mid) { const vr = Math.min(gw * .44, 15), vx = gx + gw / 2, vy = base - vr - 5; // round vault door
        disc(c, vx, vy, vr + 2, '#2a1510'); disc(c, vx, vy, vr, grad(c, vx - vr, vy - vr, vx + vr, vy + vr, '#f6d9a0', '#a97a44', '#5b3920')); c.strokeStyle = '#3c2212'; c.lineWidth = 1; c.beginPath(); c.arc(vx, vy, vr * .68, 0, TAU); c.stroke();
        for (let q = 0; q < 6; q++) { const a = q * TAU / 6 + .3; line(c, vx, vy, vx + Math.cos(a) * vr * .5, vy + Math.sin(a) * vr * .5, '#3c2212', 1.3); } disc(c, vx, vy, vr * .17, '#3c2212'); rect(c, gx, base - 5, gw, 5, '#3a1d10'); }
      else { rect(c, gx + gw / 2 - .5, top, 1, base - top, '#2c150c'); for (let q = .25; q < 1; q += .25) rect(c, gx, lerp(top, base, q), gw, .8, '#2c150c'); rect(c, gx, base - 14, gw, 14, 'rgba(50,20,8,.5)'); rect(c, gx, base - 15, gw, 1.2, 'rgba(255,215,150,.35)'); rect(c, gx, top, gw, (base - top) * .3, 'rgba(110,46,20,.25)'); const lx = gx + gw * .5, ly = top + (base - top) * .3; line(c, lx, top, lx, ly, '#2c150c', .8); round(c, lx - 3.4, ly, 6.8, 8, 2); c.fillStyle = '#fff1c9'; c.fill(); disc(e, lx, ly + 4, 5, '#ffd184'); if (i % 2 === 0) { disc(c, gx + gw * .72, base - 21, 2.5, '#36160d'); round(c, gx + gw * .72 - 4, base - 18.4, 8, 18, 3); c.fillStyle = '#36160d'; c.fill(); } }
    }
    for (let i = 0; i < n; i++) { // columns lit from the floor
      const q = x + 15 + i * gap, r = 5.6; rect(c, q + 3, cy, r + 3, base - cy, 'rgba(0,0,0,.35)');
      rect(c, q - r, cy + 5, r * 2, base - cy - 9, grad(c, q - r, 0, q + r, 0, '#6d4d4c', [.32, '#c99d80'], [.6, '#8a6359'], '#2f1f2a')); for (let f = -3.6; f < 5; f += 2.4) rect(c, q + f, cy + 6, .6, base - cy - 11, 'rgba(40,18,20,.38)');
      rect(c, q - r, cy + 5, r * 2, base - cy - 9, grad(c, 0, base, 0, cy, 'rgba(255,190,110,.55)', 'rgba(120,60,50,.12)', 'rgba(10,5,16,.55)'));
      rect(c, q - r - 2, cy, r * 2 + 4, 2.6, '#a87f6d'); rect(c, q - r - 1, cy + 2.6, r * 2 + 2, 3, '#6b4a4a'); rect(c, q - r - 2.2, base - 4, r * 2 + 4.4, 4, '#c29674'); oval(e, q, base - 6, 5, 6, rgba('#ffb055', .5));
    }
    [0, 1, 2].forEach(i => { rect(c, x + 2 - i * 3, base + i * 3, w - 4 + i * 6, 3, ['#8b6658', '#765449', '#60443f'][i]); rect(c, x + 2 - i * 3, base + i * 3, w - 4 + i * 6, .8, '#c69a7c'); });
    rect(c, x + 1, py - 5, w - 2, 11, grad(c, 0, py - 5, 0, py + 6, '#6a4c4e', '#4a343c')); cornice(c, x - 2, py - 9, w + 4, 7, '#74545a');
    // the long glass room where messages get scanned
    const ry = y + 31, rh = py - 17 - ry; b.room = { x: x + 15, y: ry, w: w - 30, h: rh }; rect(c, x + 11, ry - 4, w - 22, rh + 8, '#140c14'); rect(c, x + 11, ry + rh + 3, w - 22, 2, '#a07866');
    rect(c, x + 15, ry, w - 30, rh, grad(c, 0, ry, 0, ry + rh, '#1a2440', '#0d1226')); e.globalAlpha = lit ? .3 : .15; rect(e, x + 15, ry, w - 30, rh, '#5d78c8'); e.globalAlpha = 1;
    L.spills.push([x + 16, w - 32, '#ffad55', lit ? 1.2 : .85]); wash(L, x - 6, y, w + 12, lit ? .26 : .16);
    b.top = { x: mx + mw - 10, y: y - 4 - b.wick };
  }

  // ---------- project 3: the little school with a voice ----------
  function buildTutor(L, b, lit) {
    const c = L.c, e = L.e, { x, w, h } = b, cup = Math.min(46, h * .24), y = G - h + cup, roof = 26, wall = '#4a242a', eave = y + roof;
    side(L, x + 4, x + w - 4, eave + 4, .085, '#341a22', 90, .3, lit);
    // slate roof
    poly(c, [[x - 4, eave], [x + 22, y], [x + w - 22, y], [x + w + 4, eave]], grad(c, 0, y, 0, eave, '#33263f', '#1c1428'));
    c.save(); poly(c, [[x - 4, eave], [x + 22, y], [x + w - 22, y], [x + w + 4, eave]]); c.clip();
    for (let j = 0, r = 0; j < roof; j += 4, r++) { rect(c, x - 4, y + j, w + 8, .8, 'rgba(0,0,0,.4)'); for (let i = r % 2 * 4; i < w + 8; i += 8) { rect(c, x - 4 + i, y + j, .6, 4, 'rgba(0,0,0,.35)'); if (hash(i + r * 31) < .25) rect(c, x - 4 + i, y + j + .8, 7, 3, 'rgba(210,160,200,.08)'); } } c.restore();
    trim(L, x + 22, y - 1.4, w - 44, 1.8, GREEN);
    // bell tower
    const bx = x + w / 2, cw = 24, cy = y - cup + 14; rect(c, bx - cw / 2, y - 7, cw, 9, '#5a3036'); rect(c, bx - cw / 2 + 2, cy, cw - 4, y - 6 - cy, grad(c, 0, cy, 0, y, '#ffe0a0', '#c07a38')); e.globalAlpha = .8; rect(e, bx - cw / 2 + 2, cy, cw - 4, y - 6 - cy, '#ffbe68'); e.globalAlpha = 1;
    [-cw / 2 + 1, -1.2, cw / 2 - 3.4].forEach((o, i) => i !== 1 && rect(c, bx + o, cy, 2.6, y - 6 - cy, '#7a5350')); const by = cy + 5; c.fillStyle = '#4a2410'; c.beginPath(); c.moveTo(bx - 5, by + 8); c.quadraticCurveTo(bx - 3.6, by + 5, bx - 3, by); c.quadraticCurveTo(bx, by - 4, bx + 3, by); c.quadraticCurveTo(bx + 3.6, by + 5, bx + 5, by + 8); c.fill(); disc(c, bx, by + 8.6, 1.4, '#4a2410');
    poly(c, [[bx - cw / 2 - 2, cy], [bx, cy - 15], [bx + cw / 2 + 2, cy]], grad(c, bx - 12, 0, bx + 12, 0, '#4b3a58', '#1a1224')); mast(L, bx, cy - 13, b.wick, GREEN);
    // brick walls with stone corners
    rect(c, x + 4, eave, w - 8, G - eave, grad(c, 0, eave, 0, G, '#351b25', wall)); bricks(c, x + 4, eave, w - 8, G - eave, .34, 7);
    for (let j = eave + 4, r = 0; j < G - 8; j += 8, r++) [x + 4, x + w - 4].forEach((q, i) => { const l = r % 2 ? 7 : 11; rect(c, i ? q - l : q, j, l, 7, '#7b5a56'); rect(c, i ? q - l : q, j, l, .8, 'rgba(255,220,190,.25)'); });
    cornice(c, x - 1, eave - 1, w + 2, 7, '#7b5a56');
    // classroom: a big bay window
    const gh = Math.min(54, h * .26), ry = eave + 14, rh = G - gh - 14 - ry, rx = x + 18, rw = w - 36; b.room = { x: rx, y: ry, w: rw, h: rh };
    rect(c, rx - 6, ry - 6, rw + 12, rh + 12, '#8a6560'); rect(c, rx - 6, ry - 6, rw + 12, 1, '#c59c86'); rect(c, rx - 3, ry - 3, rw + 6, rh + 6, '#1a0d10');
    rect(c, rx, ry, rw, rh, grad(c, 0, ry, 0, ry + rh, '#ffdc9c', [.3, '#dc9a50'], '#8a4c26')); e.globalAlpha = lit ? .34 : .2; rect(e, rx, ry, rw, rh, '#ff9f45'); e.globalAlpha = 1;
    [.2, .5, .8].forEach(q => { rect(c, rx + rw * q - 11, ry + 3, 22, 1.8, '#fffdf0'); rect(c, rx + rw * q - .4, ry, .8, 3, '#7a4a28'); });
    // blackboard
    const sp = Math.min(34, rw * .2), bw = rw - sp - 18, bh = rh * .58, bbx = rx + sp + 9, bby = ry + 7; b.board = { x: bbx, y: bby, w: bw, h: bh };
    rect(c, bbx - 2, bby + 1, bw + 5, bh + 4, 'rgba(70,30,10,.4)'); rect(c, bbx - 2.4, bby - 2.4, bw + 4.8, bh + 4.8, '#7a4a28'); rect(c, bbx, bby, bw, bh, grad(c, bbx, bby, bbx + bw, bby + bh, '#22473b', '#163329')); oval(c, bbx + bw * .7, bby + bh * .6, bw * .24, bh * .25, 'rgba(220,240,225,.05)');
    const fs = Math.min(bh * .36, bw * .2), fx = bbx + bw * .36, fy = bby + bh * .47; c.fillStyle = '#f2f5e6'; c.textAlign = 'center'; c.font = `italic 600 ${fs}px Georgia,serif`; c.textBaseline = 'alphabetic';
    c.fillText('x² − 9', fx, fy - fs * .12); c.fillText('x − 3', fx, fy + fs * 1.04); rect(c, fx - fs * 1.5, fy + fs * .08, fs * 3, Math.max(.9, fs * .07), '#f2f5e6'); c.fillText('= ?', bbx + bw * .8, fy + fs * .42); rect(c, bbx, bby + bh + 2, bw, 2, '#a06a3c');
    // speaker on a stand (the wave comes out of it when we animate)
    const px0 = rx + 7, ph = Math.min(rh * .5, sp * 1.25), py = ry + rh * .3; b.speaker = { x: px0 + sp * .5, y: py + ph * .62, r: sp * .33 }; rect(c, px0 + sp / 2 - 1.2, py + ph, 2.4, ry + rh - py - ph, '#24131a'); round(c, px0, py, sp, ph, 3); c.fillStyle = grad(c, px0, 0, px0 + sp, 0, '#3a2a3a', '#150d18'); c.fill();
    [[.24, .15], [.62, .34]].forEach(([q, r]) => { disc(c, px0 + sp / 2, py + ph * q, sp * r, '#07040a'); disc(c, px0 + sp / 2, py + ph * q, sp * r * .8, '#4c3a4c'); disc(c, px0 + sp / 2, py + ph * q, sp * r * .32, '#120a14'); });
    // ground floor: library shelves, arched door, steps
    const gy = G - gh, dw = 26; rect(c, x + 4, gy - 5, w - 8, 3, '#8a6560');
    [[x + 16, w / 2 - dw / 2 - 26], [x + w / 2 + dw / 2 + 10, w / 2 - dw / 2 - 26]].forEach(([q, ww], i) => { const top = gy + 5, hh = gh - 17; rect(c, q - 3, top - 3, ww + 6, hh + 6, '#7b5a56'); rect(c, q, top, ww, hh, grad(c, 0, top, 0, top + hh, '#ffd48a', '#b56a2e')); e.globalAlpha = .3; rect(e, q, top, ww, hh, '#ff9a3c'); e.globalAlpha = 1;
      for (let j = 1; j <= 2; j++) { const sy = top + hh * j / 2; rect(c, q, sy - 1, ww, 1.2, '#3c1c0e'); for (let k0 = 1; k0 < ww - 2; k0 += 2.7) { const r = hash(k0 * 3 + j * 17 + i); if (r > .12) rect(c, q + k0, sy - 1 - hh * (.24 + .14 * r), 2.1, hh * (.24 + .14 * r), ['#6b2a24', '#35503f', '#3d3566', '#8a5a26', '#54202c'][r * 5 | 0]); } }
      rect(c, q + ww / 2 - .6, top, 1.2, hh, '#1a0d10'); L.spills.push([q, ww, '#ffb057', lit ? 1 : .6]); });
    const dx = x + w / 2, dt = gy + 8; c.beginPath(); c.moveTo(dx - dw / 2 - 3, G); c.lineTo(dx - dw / 2 - 3, dt + 10); c.arc(dx, dt + 10, dw / 2 + 3, Math.PI, 0); c.lineTo(dx + dw / 2 + 3, G); c.fillStyle = '#93706a'; c.fill(); c.beginPath(); c.moveTo(dx - dw / 2, G); c.lineTo(dx - dw / 2, dt + 10); c.arc(dx, dt + 10, dw / 2, Math.PI, 0); c.lineTo(dx + dw / 2, G); c.fillStyle = grad(c, 0, dt, 0, G, '#ffe0a0', [.35, '#e8a04c'], '#70391b'); c.fill();
    rect(c, dx - dw / 2, dt + 12, dw, G - dt - 12, 'rgba(58,24,16,.72)'); [-7.5, 1.5].forEach(o => rect(c, dx + o, dt + 15, 6, 12, '#ffcf82')); rect(c, dx - .6, dt + 11, 1.2, G - dt - 11, '#1d0c08'); rect(c, dx - dw / 2 - 7, G - 3, dw + 14, 3, '#a07c70'); disc(e, dx, dt + 8, 8, '#ffbe68'); L.spills.push([dx - dw / 2, dw, '#ffc26c', lit ? 1.3 : .9]);
    wash(L, x - 6, y, w + 12, lit ? .28 : .18); b.top = { x: bx, y: cy - 13 - b.wick };
  }

  // ---------- project 4: the robot workshop ----------
  function buildBots(L, b, lit) {
    const c = L.c, e = L.e, { x, w, h } = b, saw = Math.min(28, h * .22), y = G - h + saw, wall = '#2a2236', teeth = 3, tw = w / teeth;
    side(L, x, x + w, y + 2, .085, '#221a2c', 130, 0, lit);
    for (let i = 0; i < teeth; i++) { const a = x + i * tw; // saw-tooth roof with glowing skylights
      poly(c, [[a, y + 2], [a, y - saw], [a + tw, y + 2]], grad(c, a, 0, a + tw, 0, '#4a3850', '#201729')); for (let q = .14; q < 1; q += .11) line(c, a + tw * q, y + 2, a + tw * q, y + 2 - saw * (1 - q), 'rgba(0,0,0,.35)', .8);
      poly(c, [[a + 3, y - 2], [a + 3, y - saw + 6], [a + tw * .5, y - saw * .42], [a + tw * .5, y - 2]], grad(c, 0, y - saw, 0, y, '#ffe1a2', '#d98c42')); [.18, .34].forEach(q => rect(c, a + tw * q, y - saw, 1, saw, '#1d121c')); L.e.globalAlpha = .6; poly(e, [[a + 3, y - 2], [a + 3, y - saw + 6], [a + tw * .5, y - saw * .42], [a + tw * .5, y - 2]], '#ffb35c'); L.e.globalAlpha = 1;
      c.strokeStyle = mix(RED, '#ffffff', .2); c.lineWidth = 1.7; c.beginPath(); c.moveTo(a, y + 1); c.lineTo(a, y - saw); c.lineTo(a + tw, y + 1); c.stroke(); e.strokeStyle = RED; e.lineWidth = 2.4; e.beginPath(); e.moveTo(a, y + 1); e.lineTo(a, y - saw); e.lineTo(a + tw, y + 1); e.stroke(); }
    mast(L, x + tw + 1, y - saw, b.wick, RED);
    { const q = x + tw + 1, yy = y - saw - b.wick * .55; c.strokeStyle = '#6a5468'; c.lineWidth = 1.2; c.beginPath(); c.arc(q + 4, yy - 2, 5, .7, 3.6); c.stroke(); } // little dish
    rect(c, x, y, w, G - y, grad(c, 0, y, 0, G, '#1e1829', wall)); for (let i = 0; i < w; i += 4) { rect(c, x + i, y, 1.4, G - y, 'rgba(0,0,0,.3)'); rect(c, x + i + 1.4, y, .7, G - y, 'rgba(255,200,190,.06)'); }
    rect(c, x, G - 16, w, 16, '#4a2b2c'); bricks(c, x, G - 16, w, 16, .35, 3); cornice(c, x - 3, y - 1, w + 6, 6, '#453449', false);
    // workshop window
    const rw = w * .62, rx = x + 10, ry = y + 17, rh = G - 20 - ry; b.room = { x: rx, y: ry, w: rw, h: rh };
    rect(c, rx - 4, ry - 4, rw + 8, rh + 8, '#0d0810'); rect(c, rx - 5, ry + rh + 3, rw + 10, 2.6, '#86645c'); rect(c, rx, ry, rw, rh, grad(c, 0, ry, 0, ry + rh, '#dfa055', [.5, '#94552c'], '#4a2618')); e.globalAlpha = lit ? .34 : .2; rect(e, rx, ry, rw, rh, '#ff9a3c'); e.globalAlpha = 1;
    rect(c, rx + 4, ry + 5, rw - 8, rh * .36, 'rgba(70,34,20,.55)'); for (let i = 9; i < rw - 9; i += 9) { const r = hash(i + 5), tx = rx + i, ty = ry + 8; c.strokeStyle = c.fillStyle = '#260f0c'; c.lineWidth = 1.4; // tools on the wall
      if (r < .3) { rect(c, tx - .6, ty, 1.3, 10, '#260f0c'); rect(c, tx - 2.6, ty, 5.2, 3, '#260f0c'); } else if (r < .6) { c.beginPath(); c.arc(tx, ty + 2, 2, 2.2, 7.2); c.stroke(); rect(c, tx - .7, ty + 4, 1.4, 9, '#260f0c'); } else if (r < .85) { c.beginPath(); c.arc(tx, ty + 5, 3.2, 0, TAU); c.stroke(); for (let q = 0; q < 8; q++) rect(c, tx + Math.cos(q * TAU / 8) * 4 - .7, ty + 5 + Math.sin(q * TAU / 8) * 4 - .7, 1.4, 1.4, '#260f0c'); } }
    // roller door, half open
    const dx = rx + rw + 11, dw = x + w - 8 - dx, dy = ry + 2, dh = G - dy, open = dh * .46; rect(c, dx - 3, dy - 3, dw + 6, dh + 3, '#0d0810'); rect(c, dx, dy, dw, dh, grad(c, 0, dy, 0, G, '#ffd38a', '#b0662c')); rect(c, dx + 4, G - 15, dw * .4, 15, '#3a1c12'); rect(c, dx + 6, G - 22, dw * .25, 7, '#4f2817'); disc(c, dx + dw * .74, G - 7, 7, '#1c0e0e'); disc(c, dx + dw * .74, G - 7, 3.4, '#8f6a50');
    for (let j = 0; j < dh - open; j += 4) rect(c, dx, dy + j, dw, 4, grad(c, 0, dy + j, 0, dy + j + 4, '#5e4a60', '#2a1f30')); rect(c, dx, dy + dh - open - 1, dw, 2.6, '#c9973f'); e.globalAlpha = .4; rect(e, dx, G - open, dw, open, '#ff9a3c'); e.globalAlpha = 1;
    [[rx + rw * .27], [rx + rw * .73], [dx + dw / 2]].forEach(([q]) => { c.strokeStyle = '#120b12'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(q, y + 4); c.quadraticCurveTo(q + 1, y + 1, q + 5, y + 4); c.stroke(); poly(c, [[q + 2, y + 9], [q + 4, y + 4], [q + 7, y + 4], [q + 9, y + 9]], '#33242e'); oval(c, q + 5.5, y + 9.4, 3, 1, '#fff2cc'); disc(e, q + 5.5, y + 11, 3.5, '#ffcf82'); poly(c, [[q + 2, y + 9.5], [q + 9, y + 9.5], [q + 18, y + 34], [q - 7, y + 34]], grad(c, 0, y + 9, 0, y + 34, 'rgba(255,210,130,.3)', 'rgba(255,190,110,0)')); });
    L.spills.push([rx, rw, '#ffaa50', lit ? 1 : .6], [dx, dw, '#ffb65e', lit ? 1.5 : 1.1]); wash(L, x - 6, y - saw, w + 12, lit ? .26 : .16); b.top = { x: x + tw + 1, y: y - saw - b.wick };
  }

  // ---------- cars (facing right; flipped for the other lane) ----------
  const SHAPES = {
    sedan: [[-42, -5], [-43.5, -13], [-40, -17.6], [-27, -18.8], [-14, -26.6], [6, -27], [22, -18.6], [38, -15.8], [44, -11], [43.5, -5]],
    hatch: [[-35, -5], [-37, -13], [-34, -19], [-27, -26.5], [3, -28], [19, -19], [33, -16], [38, -11], [37.5, -5]],
    suv: [[-41, -6], [-43, -15], [-41, -21], [-35, -31], [6, -31.5], [21, -21.5], [38, -18.5], [43, -13], [42.5, -6]] };
  const GLASS = { sedan: [[-23.5, -18.6], [-13, -25.2], [5.4, -25.6], [18, -18.4]], hatch: [[-30, -18.6], [-25.5, -25], [2.4, -26.6], [15, -18.8]], suv: [[-36, -21], [-32.5, -29.4], [5.2, -30], [17, -21.2]] };
  function curve(c, pts) { c.beginPath(); const n = pts.length; c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(pts[n - 1][0], pts[n - 1][1]); c.closePath(); }
  function wheel(c, x, r) { disc(c, x, -r, r + 1.4, '#040207'); disc(c, x, -r, r, '#0d090f'); disc(c, x, -r, r * .62, '#4b4350'); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; line(c, x, -r, x + Math.cos(a) * r * .6, -r + Math.sin(a) * r * .6, '#17111a', 1.1); } disc(c, x, -r, r * .16, '#9a8c92'); }
  function paintCar(c, type, col) {
    oval(c, 0, -.5, type === 'bus' ? 78 : 44, 3, 'rgba(0,0,0,.75)');
    if (type === 'bus') {
      round(c, -76, -50, 152, 45, 5); c.fillStyle = grad(c, 0, -50, 0, -5, '#d9a58e', [.06, '#6c2420'], [.55, '#8f2c24'], [.6, '#c9b6a6'], [.68, '#8f2c24'], '#35100f'); c.fill();
      rect(c, -70, -44, 138, 19, '#0c0709'); for (let i = 0; i < 7; i++) { const gx = -69 + i * 19.5; rect(c, gx, -43, 18, 17, grad(c, 0, -43, 0, -26, '#fff0c8', '#e9ab5c')); if (hash(i + 3) < .7) { const q = gx + 5 + 7 * hash(i); disc(c, q, -33, 2.5, '#3b1a12'); round(c, q - 4, -30.6, 8, 6, 2.5); c.fillStyle = '#3b1a12'; c.fill(); } }
      rect(c, -70, -26, 138, 1.4, '#0c0709'); rect(c, 20, -43, 14, 36, '#150c0e'); rect(c, 21.3, -41, 5, 32, '#f0b868'); rect(c, 27.7, -41, 5, 32, '#f0b868'); wheel(c, -46, 7.5); wheel(c, 50, 7.5);
      rect(c, 74, -16, 3, 5, '#fff7dc'); rect(c, -77, -18, 2.6, 6, '#ff4a36'); return 76;
    }
    const P = SHAPES[type], nose = P[P.length - 2][0], tail = P[1][0];
    curve(c, P); c.fillStyle = grad(c, 0, -30, 0, -4, mix(col, '#ffd9b0', .55), [.3, mix(col, '#ffcf9f', .22)], [.5, col], [.62, mix(col, '#ffb27a', .18)], mix(col, '#000000', .75)); c.fill();
    poly(c, GLASS[type], grad(c, 0, -30, 0, -18, '#57434e', '#150f1c')); const g = GLASS[type]; line(c, (g[1][0] + g[2][0]) / 2, g[1][1] - 1, (g[0][0] + g[3][0]) / 2 + 1, g[0][1], col, 2); disc(c, g[2][0] - 3, g[0][1] - 2.6, 2.1, '#0a0610');
    line(c, tail + 3, P[2][1] + 3.2, nose - 5, -14.5, 'rgba(255,225,190,.35)', .7); line(c, -4, -17, -5, -6, 'rgba(0,0,0,.4)', .6); rect(c, 0, -15, 4, .9, 'rgba(255,220,190,.5)'); rect(c, tail + 2, -6, nose - tail - 4, 2.4, '#07040a');
    wheel(c, type === 'hatch' ? -22 : -27, 6.3); wheel(c, type === 'hatch' ? 24 : 28, 6.3);
    poly(c, [[nose - 7, -14.6], [nose - 1, -12.6], [nose - .6, -10.4], [nose - 6, -11.4]], '#fffbe6'); rect(c, tail - .2, -15, 3, 3.6, '#ff4430');
    if (col === '#b87414') { round(c, -7, -31, 12, 4.4, 1.4); c.fillStyle = '#fff0b8'; c.fill(); }
    return nose;
  }
  function carSprite(type, col, scale) {
    const x0 = -130, y0 = -62, w = 330, h = 110, can = canvasOf(w * px * scale, h * px * scale), c = can.getContext('2d'), q = px * scale; c.setTransform(q, 0, 0, q, -x0 * q, -y0 * q); if (col !== '#b87414') col = mix(col, '#07040c', .38);
    // mirror image on the wet road first, then the car on top
    c.save(); c.scale(1, -.8); c.globalAlpha = .3; const nose = paintCar(c, type, col); c.restore(); c.save(); c.globalCompositeOperation = 'destination-in'; rect(c, x0, 0, w, 50, grad(c, 0, 0, 0, 34, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)')); c.restore();
    const lit = (x, col2, wd, a) => { const g = grad(c, 0, 0, 0, 44, rgba(col2, a), rgba(col2, a * .35), rgba(col2, 0)); for (let i = 0; i < 4; i++) rect(c, x - wd / 2 + i * wd / 8, 0, wd - i * wd / 4, 44 - i * 5, g); };
    c.globalCompositeOperation = 'lighter'; lit(nose - 2, '#ffe6b8', 9, .24); lit(-nose + 1, '#ff3a26', 7, .26); // light streaks in the wet
    for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(nose + 44 - i * 4, 1, 50 - i * 6, 7 - i, 0, 0, TAU); c.fillStyle = 'rgba(255,226,170,.05)'; c.fill(); }
    c.globalCompositeOperation = 'source-over'; paintCar(c, type, col); c.globalCompositeOperation = 'lighter';
    const beam = grad(c, nose, 0, nose + 110, 0, 'rgba(255,236,196,.34)', 'rgba(255,226,170,.07)', 'rgba(255,226,170,0)'); poly(c, [[nose - 2, -13], [nose + 110, -24], [nose + 110, 3], [nose - 2, -10.5]], beam);
    const dot = (x, y, r, col2, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col2, a)); g.addColorStop(.25, rgba(col2, a * .35)); g.addColorStop(1, rgba(col2, 0)); disc(c, x, y, r, g); };
    dot(nose - 2, -12.3, 17, '#fff0cc', .95); dot(-nose + 2, -13, 13, '#ff3a24', .8); if (type === 'bus') for (let i = -60; i < 60; i += 24) dot(i, -34, 26, '#ffb860', .14);
    return { can, x: x0 * scale, y: y0 * scale, w: w * scale, h: h * scale };
  }
  function person(x, y, dir, step, i) { // walkers on the pavement
    const c = ctx, sz = .92 + .14 * hash(i), a = Math.sin(step) * 4.4, coat = ['#2b1c2c', '#40222a', '#1c2338', '#4a3324', '#232028'][i % 5]; c.save(); c.translate(x, y); c.scale(dir * sz, sz);
    oval(c, 0, .4, 7, 1.5, 'rgba(0,0,0,.45)'); c.lineCap = 'round'; line(c, 0, -12, a, -.8, '#0c0810', 2.6); line(c, 0, -12, -a, -.8, '#140d18', 2.6); line(c, a, -.8, a + 1.8, -.6, '#0c0810', 1.8); line(c, -a, -.8, -a + 1.8, -.6, '#0c0810', 1.8);
    poly(c, [[-2.9, -22.5], [2.6, -22.5], [3.6, -9.5], [-3.9, -9.5]], coat); line(c, 0, -21, -a * .55, -13, mix(coat, '#000000', .3), 2.2); disc(c, .5, -25.4, 2.7, '#8a5c48'); c.beginPath(); c.arc(.1, -26, 2.8, Math.PI * .9, TAU); c.fillStyle = '#120a10'; c.fill();
    line(c, -3, -22, -3.9, -10, 'rgba(255,180,110,.55)', .8);
    if (i % 4 === 1) { rect(c, 2.2, -36, .8, 19, '#150e16'); c.beginPath(); c.arc(2.5, -34, 10.5, Math.PI, 0); c.fillStyle = '#6e2a2c'; c.fill(); c.beginPath(); c.arc(2.5, -34, 10.5, Math.PI, Math.PI * 1.45); c.lineTo(2.5, -34); c.fillStyle = 'rgba(255,190,140,.16)'; c.fill(); }
    c.restore();
  }

  // ---------- paint everything for this size ----------
  function build() {
    const u = clamp((W - 390) / 610); D = lerp(780, 1240, u); s = W / D; if (s > 1.45) { s = 1.45; D = W / s; }
    if (H / s < 470) { s = H / 470; D = W / s; } const dpr = Math.min(2, window.devicePixelRatio || 1); px = s * dpr; DH = H / s;
    G = DH * .748; ROAD = G + 21; CX = D / 2; VY = G - 34; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const top = 64 / s, tall = G - top, f = lerp(.5, 1, u), wide = D > 1000;   // room for the labels at the top
    const spec = { scam: { w: lerp(172, 246, u), h: lerp(290, 228, u), wick: 26 }, usd: { w: lerp(168, 178, u), h: Math.min(tall - 34, 500), wick: 28 }, tutor: { w: lerp(190, 236, u), h: lerp(262, 236, u), wick: 14 }, bots: { w: lerp(184, 212, u), h: lerp(162, 156, u), wick: 24 } };
    const slack = D - IDS.reduce((a, i) => a + spec[i].w, 0), gaps = wide ? [.18, .25, .22, .17, .18] : [.1, .28, .28, .24, .1];
    let x = slack * gaps[0]; IDS.forEach((id, i) => { Object.assign(spec[id], { id, x }); spec[id].h = Math.min(spec[id].h, id === 'usd' ? 1e9 : spec.usd.h * .8); x += spec[id].w + slack * gaps[i + 1]; });
    S = { b: spec, u, f, blink: [] };

    // --- sky: page colour at the top, plum clouds, warm haze low down ---
    const bg = layer(0, 0, D, DH), c = bg.c; rect(c, 0, 0, D, DH, grad(c, 0, 0, 0, G, PAGE, [.18, '#0d0919'], [.45, '#21113a'], [.72, '#43203f'], '#5e2c3a'));
    { const cl = canvasOf(D / 4, G / 4), q = cl.getContext('2d'); q.scale(.25, .25); for (let i = 0; i < 90; i++) { const r = hash(i * 3.1), yy = 50 + hash(i * 5.7) * G * .5; oval(q, hash(i * 1.9) * D, yy, 50 + 130 * r, 4 + 12 * hash(i * 8.3), i % 3 ? `rgba(148,62,122,${.07 + .13 * r})` : `rgba(9,5,18,${.16 * r + .08})`); } c.drawImage(blurred(cl, 4), 0, 0, D, G); rect(c, 0, 0, D, 50, grad(c, 0, 0, 0, 50, PAGE, rgba(PAGE, 0))); }
    // --- three rows of far candle buildings, each row hidden a bit more by haze ---
    const cs = months.map(m => m[4]), lo = Math.min(...cs), hi = Math.max(...cs); let mi = 7;
    [[10, 20, .34, .74, '#4a2444', 2.1, .5], [18, 34, .28, .68, '#33193a', 3, .62], [38, 62, .2, .62, '#1f112b', 4.6, .7]].forEach(([w0, w1, h0, h1, wall, ws, la], row) => {
      for (let q = -10; q < D + 10;) { const m = months[mi++ * 7 % months.length], bw = lerp(w0, w1, hash(mi * 2.3)), up = m[4] >= m[1], col = up ? GREEN : RED, bh = G * lerp(h0, h1, clamp((m[4] - lo) / (hi - lo)) * .72 + .28 * hash(mi)) * (wide ? 1 : .86), yy = G - bh;
        rect(c, q, yy, bw, bh, grad(c, q, 0, q + bw, 0, mix(wall, '#7a3c50', .2), wall, mix(wall, '#08050f', .4))); if (hash(mi * 4.4) < .4) { rect(c, q + bw * .2, yy - 7 - row * 3, bw * .6, 8 + row * 3, mix(wall, '#08050f', .2)); }
        const gx = ws * 1.75, gy = ws * 2.15, den = .25 + .4 * hash(mi * 6.1); for (let j = yy + 4 + row * 2; j < G - 20; j += gy) for (let i = q + ws * .7; i < q + bw - ws; i += gx) if (hash(i * 3.7 + j * 1.3) < den) { const wc = windowColour(hash(i + j * 2.1)); c.globalAlpha = la * (.35 + .65 * hash(i * j)); rect(c, i, j, ws * .95, ws * 1.3, wc); bg.e.globalAlpha = .22; rect(bg.e, i, j, ws * .95, ws * 1.3, wc); } c.globalAlpha = bg.e.globalAlpha = 1;
        const ta = [.5, .65, .8][row]; c.globalAlpha = ta; rect(c, q, yy - .8, bw, 1 + row * .5, col); rect(c, q + bw * .5, yy - 10 - row * 7 * hash(mi), .7 + row * .25, 10 + row * 7, mix(col, wall, .25)); c.globalAlpha = 1; bg.e.globalAlpha = ta * .8; rect(bg.e, q, yy - 1, bw, 2, col); bg.e.globalAlpha = 1; q += bw + (row === 2 ? hash(mi * 9) * 34 : hash(mi * 9) * 5); }
      rect(c, 0, G - 330, D, 330, grad(c, 0, G - 330, 0, G, 'rgba(86,36,74,0)', rgba(['#7a3350', '#5e2a48', '#3a1a34'][row], [.5, .46, .5][row])));
    });
    // --- neighbours fill the gaps between the four projects ---
    const edges = [0, ...IDS.flatMap(i => [spec[i].x, spec[i].x + spec[i].w]), D], hs = [292, 262, 232, 268, 300], awn = [null, '#8d2f2a', '#2c5a47', null, '#6b3c78'], lights = ['#ffb85a', '#ffc477', '#ffb050', '#a987f0', '#ffb85a'];
    for (let i = 0; i < 5; i++) { const a = edges[i * 2] - (i ? 12 : 14), bb = edges[i * 2 + 1] + (i < 4 ? 12 : 14); neighbour(bg, a, bb - a, hs[i] * (wide ? 1 : 1.1), i * 3 + 2 + (i === 3 ? 1 : 0), { escape: i === 1 || i === 4 || i === 2, tank: i === 1 || i === 3, awn: bb - a > 50 ? awn[i] : null, shop: lights[i] });
      const nh = hs[i] * (wide ? 1 : 1.1); if (i) rect(c, a + 12, G - nh, 12, nh, grad(c, a + 12, 0, a + 24, 0, 'rgba(0,0,0,.6)', 'rgba(0,0,0,0)')); if (i < 4) rect(c, bb - 24, G - nh, 12, nh, grad(c, bb - 24, 0, bb - 12, 0, 'rgba(0,0,0,0)', 'rgba(0,0,0,.6)')); }
    // --- pavement ---
    rect(c, 0, G, D, 17, grad(c, 0, G, 0, G + 17, '#1a1119', '#33242b')); for (let i = -40; i < 40; i++) { const q = CX + i * 34; line(c, CX + (q - CX) * .96, G, q, G + 17, 'rgba(0,0,0,.4)', .7); } rect(c, 0, G + 7, D, .6, 'rgba(0,0,0,.35)');
    rect(c, 0, G + 17, D, 1.2, '#8d6a60'); rect(c, 0, G + 18.2, D, 3, '#170f16');
    // --- road ---
    rect(c, 0, ROAD, D, DH - ROAD, grad(c, 0, ROAD, 0, DH, '#0e0a14', '#14101b', '#0b0812'));
    // --- paint the four projects, normal and fully lit ---
    const make = { usd: buildUsd, scam: buildScam, tutor: buildTutor, bots: buildBots };
    for (const id of IDS) { const b = spec[id], lx = Math.floor(b.x - 50), ly = Math.floor(G - b.h - b.wick - 50), lw = b.w + 100, lh = G - ly + 70;
      const A = layer(lx, ly, lw, lh); make[id](A, b, false); b.A = A; A.glow = glowOf(A); const B = layer(lx, ly, lw, lh); make[id](B, b, true); b.B = B; B.glow = glowOf(B, 1.25);
      const dk = layer(lx, ly, lw, lh); dk.c.drawImage(A.can, lx, ly, lw, lh); dk.c.globalCompositeOperation = 'source-in'; rect(dk.c, lx, ly, lw, lh, '#05030a'); b.dark = dk; A.ec = B.ec = dk.ec = null; }
    c.globalCompositeOperation = 'lighter'; c.drawImage(glowOf(bg, .9), 0, 0, D, DH); c.globalCompositeOperation = 'source-over';
    // --- things standing on the pavement: lamps, trees, hydrant, bin ---
    const F = layer(0, G - 150, D, 210), lampX = wide ? [edges[1] - 10, edges[3] - 24, edges[4] + 26, (edges[6] + edges[7]) / 2, edges[8] + 12] : [(edges[2] + edges[3]) / 2, (edges[6] + edges[7]) / 2];
    lampX.forEach((q, i) => { const fc = F.c, d = q < CX ? 1 : -1, t = G - 92; rect(fc, q - 3, G + 4, 6, 7, '#150d14'); rect(fc, q - 1.5, t, 3, 102, grad(fc, q - 1.5, 0, q + 1.5, 0, '#5a4044', '#1a1018')); fc.strokeStyle = '#2a1c22'; fc.lineWidth = 2; fc.beginPath(); fc.moveTo(q, t + 8); fc.quadraticCurveTo(q, t - 5, q + 15 * d, t - 5); fc.stroke(); rect(fc, q + 9 * d - (d < 0 ? 12 : 0), t - 7, 12, 3.4, '#1e141a'); rect(fc, q + 10 * d - (d < 0 ? 10 : 0), t - 3.8, 10, 1.8, '#fff4d2');
      const hx = q + 15 * d; oval(F.e, hx, t - 2, 9, 5, '#ffcf88'); oval(F.e, hx, t - 2, 9, 5, '#ffcf88'); S.lamps = S.lamps || []; S.lamps.push({ x: hx, y: t - 2 }); });
    const tree = (q, sd, sz) => { const fc = F.c, twig = (x0, y0, a, l, n) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; line(fc, x0, y0, x1, y1, n > 2 ? '#3a2228' : '#24151d', n * .75); if (n > 1) { const r = hash(sd + x1 * 2.1 + y1); twig(x1, y1, a - .35 - r * .3, l * .78, n - 1); twig(x1, y1, a + .3 + r * .35, l * .76, n - 1); } else for (let i = 0; i < 17; i++) { const r = hash(x1 * 3 + i * 7 + sd), r2 = hash(y1 * 5 + i * 3), ly = y1 + (r2 - .5) * 9; oval(fc, x1 + (r - .5) * 11, ly, 1.7, 1.2, mix('#1c1220', i % 3 ? '#7c4a2c' : '#4d5a34', clamp(.25 + (G - 30 - ly) * -.006 + r2 * .55))); } if (n === 1 && hash(x1 * 9 + y1) < .55) { disc(fc, x1, y1 + 2, .8, '#ffe7b0'); disc(F.e, x1, y1 + 2, 2, rgba('#ffc46a', .8)); } }; rect(fc, q - 7, G + 9, 14, 2, '#0a060a'); twig(q, G + 10, -Math.PI / 2, 21 * sz, 5); };
    if (wide) { tree(edges[2] + 30, 3, .9); tree(edges[5] - 32, 9, .84); }
    { const fc = F.c, q = wide ? edges[3] - 6 : edges[3] - 8; round(fc, q - 3, G + 1, 6, 10, 2); fc.fillStyle = grad(fc, q - 3, 0, q + 3, 0, '#c04a34', '#4a1614'); fc.fill(); rect(fc, q - 4.6, G + 4, 9.2, 2.4, '#8f3024'); disc(fc, q, G + 1, 2.4, '#c04a34'); }
    F.glow = glowOf(F, 1.5); S.front = F;
    { const g = F.glow.getContext('2d'); for (const l of S.lamps) { for (let i = 0; i < 5; i++) { poly(g, [[l.x - 4, l.y], [l.x + 4, l.y], [l.x + 34 - i * 5, G + 9], [l.x - 34 + i * 5, G + 9]], grad(g, 0, l.y, 0, G + 9, 'rgba(255,196,110,.075)', 'rgba(255,180,100,.014)')); oval(g, l.x, G + 12, 50 - i * 8, 9 - i * 1.3, 'rgba(255,186,104,.07)'); } } }

    // --- wet road: squash the street upside down, tear it into wavy strips ---
    const half = canvasOf(D * px / 2, DH * px / 2), hc = half.getContext('2d'); hc.setTransform(px / 2, 0, 0, px / 2, 0, 0); const put = (i, L) => hc.drawImage(i, L.x, L.y, L.w, L.h);
    put(bg.can, bg); for (const id of IDS) put(spec[id].A.can, spec[id].A); put(F.can, F); hc.globalCompositeOperation = 'lighter'; for (const id of IDS) put(spec[id].A.glow, spec[id].A); put(F.glow, F); hc.globalCompositeOperation = 'source-over';
    const RH = DH - ROAD, squash = .46;
    const wet = (src, sx0, sw, phase, a) => { // src covers x sx0..sx0+sw at half detail, full height
      const sm = canvasOf(src.width, src.height), mc = sm.getContext('2d'); const q = px / 2; for (let i = 0; i < 14; i++) { mc.globalAlpha = 1 / (i + 1); mc.drawImage(src, 0, (i - 7) * 2.4 * q); } // smear up and down
      const out = canvasOf(sw * q, RH * q), oc = out.getContext('2d'); oc.setTransform(q, 0, 0, q, 0, 0); oc.globalCompositeOperation = 'lighter';
      for (let y0 = 0; y0 < RH; y0 += 1.5) { const fade = 1 - .55 * y0 / RH, sy = (G - 4 - y0 / squash) * q; if (sy < 4) break; const amp = .6 + y0 * .035, off = (Math.sin(y0 * .9 + phase) + Math.sin(y0 * 2.3 + phase * 1.7) * .7) * amp; const rip = .62 + .38 * Math.sin(y0 * 1.25 + phase * 2 + Math.sin(y0 * .31) * 3);
        oc.globalAlpha = a * fade * rip; oc.drawImage(sm, 0, sy, sm.width, Math.max(1, 3 * q), off, y0, sw, 1.7); oc.globalAlpha = a * .4 * fade; oc.drawImage(src, 0, sy, src.width, Math.max(1, 3 * q), off * .7, y0, sw, 1.7); }
      return { can: out, x: sx0, y: ROAD, w: sw, h: RH, half: true }; };
    S.wet = [wet(half, 0, D, 0, .5), wet(half, 0, D, 2.2, .5)];
    for (const id of IDS) { const b = spec[id], L = b.B, hcan = canvasOf(L.w * px / 2, DH * px / 2), q = hcan.getContext('2d'); q.setTransform(px / 2, 0, 0, px / 2, -L.x * px / 2, 0); q.drawImage(L.can, L.x, L.y, L.w, L.h); q.globalCompositeOperation = 'lighter'; q.drawImage(L.glow, L.x, L.y, L.w, L.h); b.wet = wet(hcan, L.x, L.w, 1, .5); }
    // road paint and grit go over the reflections, so the road still feels like a surface
    const R = layer(0, ROAD, D, RH), rc = R.c; for (let i = 0; i < 2600 * D / 1240; i++) { const r = hash(i * 1.1), yy = ROAD + hash(i * 2.7) * RH; rect(rc, hash(i * 3.9) * D, yy, 1 + r * 3.5, .7, r < .6 ? 'rgba(4,2,8,.5)' : 'rgba(255,200,170,.07)'); }
    for (let i = 0; i < 16; i++) { const yy = ROAD + 14 + hash(i * 4.3) * (RH - 30); oval(rc, hash(i * 7.9) * D, yy, 40 + 90 * hash(i), 3 + 5 * hash(i * 2), 'rgba(6,4,10,.22)'); }
    const mid = ROAD + RH * .44; S.mid = mid; for (let q = -20; q < D; q += 62) { rect(rc, q, mid, 34, 2, 'rgba(232,178,92,.5)'); if (hash(q) < .7) rect(rc, q + 8 + 12 * hash(q * 2), mid, 3, 2, 'rgba(14,10,18,.7)'); }
    { const zx = (edges[4] + edges[5]) / 2 - 2, P = (q, y0) => [CX + (q - CX) * (1 + (y0 - ROAD) * .0042), y0]; for (let j = 0; j < 9; j++) { const ya = ROAD + 5 + Math.pow(j / 9, 1.25) * (RH - 8), yb = ya + 3.2 + j * .75; poly(rc, [P(zx - 27, ya), P(zx + 27, ya), P(zx + 27, yb), P(zx - 27, yb)], `rgba(222,196,182,${.34 - j * .012})`); } } // zebra crossing
    rect(rc, 0, ROAD, D, 7, grad(rc, 0, ROAD, 0, ROAD + 7, 'rgba(0,0,0,.6)', 'rgba(0,0,0,0)')); rect(rc, 0, DH - 46, D, 46, grad(rc, 0, DH - 46, 0, DH, rgba(PAGE, 0), rgba(PAGE, .55), PAGE)); S.road = R; S.bg = bg; bg.ec = F.ec = null;
    // --- nothing hovered (most of the time): everything above in one flat picture ---
    const flat = canvasOf(canvas.width, canvas.height), fc = flat.getContext('2d', { alpha: false }); fc.setTransform(px, 0, 0, px, 0, 0); const lay = (L, i = L.can) => fc.drawImage(i, L.x, L.y, L.w, L.h);
    lay(bg); for (const id of IDS) { const A = spec[id].A; lay(A); fc.globalCompositeOperation = 'lighter'; lay(A, A.glow); fc.globalCompositeOperation = 'source-over'; } S.flat = { can: flat, x: 0, y: 0, w: D, h: DH };
    // --- traffic ---
    const A1 = .84, A2 = 1.16, cols = ['#3a3a48', '#6d1f22', '#b87414', '#22304f', '#8d8790', '#1d1a24', '#49323e']; const mk = (t, i, z) => carSprite(t, cols[i], z);
    S.far = [[mk('suv', 3, A1), 90], [mk('hatch', 1, A1), 330], wide && [mk('bus', 0, A1 * .98), 640], [mk('sedan', 4, A1), 905], wide && [mk('sedan', 2, A1), 1180]].filter(Boolean);
    S.near = [[mk('sedan', 2, A2), 250], wide && [mk('suv', 0, A2), 560], [mk('hatch', 6, A2), 790], wide && [mk('sedan', 1, A2), 1120]].filter(Boolean); if (!wide) S.near[1][1] = 700;
    // soft dot used for small moving lights
    const d = canvasOf(64, 64), dc = d.getContext('2d'), g = dc.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.2, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = g; dc.fillRect(0, 0, 64, 64); S.dots = {};
    for (const [n, col] of Object.entries({ red: '#ff4a34', green: '#5fe39a', gold: '#ffc95a', cool: '#bcd6ff' })) { const q = canvasOf(64, 64), t = q.getContext('2d'); t.drawImage(d, 0, 0); t.globalCompositeOperation = 'source-in'; rect(t, 0, 0, 64, 64, col); S.dots[n] = q; }
  }
  const glowDot = (n, x, y, r, a) => { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(S.dots[n], x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };

  // ---------- moving parts inside each building ----------
  const live = {
    usd(b, t, a) {
      const c = ctx, { x, y, w, h } = b.screen, n = w > 140 ? 22 : 17, pos = 36 + t * .9, first = Math.floor(pos), fr = pos - first, M = i => months[mod(i, months.length)], rt = w * .15, cw = (w - rt - 6) / n;
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); rect(c, x, y, w, h, '#05140e'); for (let i = 1; i < 5; i++) rect(c, x, y + h * i / 5, w, .5, 'rgba(120,210,160,.16)');
      let sum = 0, sq = 0, ws = 0; for (let i = 0; i <= n; i++) { const q = i === 0 ? 1 - fr : i === n ? fr : 1, v = M(first + i)[4]; sum += v * q; sq += v * v * q; ws += q; } // smooth zoom: no jumps when a month enters
      const avg = sum / ws, sd = Math.max(.012, Math.sqrt(Math.max(0, sq / ws - avg * avg))), Y = v => y + h * .55 - (v - avg) / sd * h * .165; let ly = 0, lu = true;
      for (let i = 0; i <= n; i++) { const m = M(first + i), last = i === n, g = last ? ease(fr) : 1, cl = lerp(m[1], m[4], g), up = cl >= m[1], cx = x + 3 + (i - fr + .5) * cw; c.fillStyle = up ? '#59d18b' : '#ee5540';
        const hiY = Y(lerp(m[1], m[2], g)), loY = Y(lerp(m[1], m[3], g)); c.fillRect(cx - .5, hiY, 1, loY - hiY); const a0 = Y(Math.max(m[1], cl)), a1 = Y(Math.min(m[1], cl)); c.fillRect(cx - cw * .34, a0, cw * .68, Math.max(1.3, a1 - a0)); if (last) { ly = Y(cl); lu = up; } }
      for (let q = x; q < x + w - rt; q += 5) rect(c, q, ly - .3, 2.5, .7, lu ? 'rgba(120,235,165,.65)' : 'rgba(255,120,95,.65)'); rect(c, x + w - rt, ly - 3.4, rt, 6.8, lu ? GREEN : RED);
      c.fillStyle = '#eafff2'; c.font = `700 ${Math.min(9.5, w * .062)}px ui-sans-serif,system-ui,sans-serif`; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('USD/CAD', x + 5, y + 5);
      if (a) rect(c, x, y, w, h, `rgba(160,255,200,${.05 * a})`); c.textBaseline = 'middle'; c.font = `700 ${rt * .29}px ui-sans-serif,system-ui,sans-serif`; c.fillStyle = '#06150d'; c.fillText(lerp(M(first + n)[1], M(first + n)[4], ease(fr)).toFixed(3), x + w - rt + 1.5, ly + .4); poly(c, [[x + w * .55, y], [x + w * .8, y], [x + w * .5, y + h], [x + w * .25, y + h]], 'rgba(255,255,255,.022)'); c.restore();
      const q = b.ticker; c.save(); c.beginPath(); c.rect(q.x, q.y, q.w, q.h); c.clip(); rect(c, q.x, q.y, q.w, q.h, '#0c0806'); c.font = '600 8.5px ui-monospace,Menlo,monospace'; c.textBaseline = 'middle'; const step = 62, o = t * 14; for (let i = Math.floor(o / step), e = i + Math.ceil(q.w / step) + 1; i < e; i++) { const m = M(i + 60), up = m[4] >= m[1]; c.fillStyle = up ? '#62d993' : '#ff6a50'; c.fillText((up ? '▲ ' : '▼ ') + m[4].toFixed(4), q.x + i * step - o + 3, q.y + q.h / 2 + .6); } c.restore();
      glowDot('red', b.top.x, b.top.y + 1, 9, .35 + .6 * (Math.sin(t * 2.2 + 1) * .5 + .5));
    },
    scam(b, t, a) {
      const c = ctx, { x, y, w, h } = b.room, T = 6.5, tt = t + T * .62, run = Math.floor(tt / T), p = mod(tt, T) / T, sweep = ease(clamp(p / .78)), bx = x - 8 + (w + 16) * sweep, fade = p > .92 ? 1 - (p - .92) / .08 : clamp(p / .06);
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const rows = h > 84 ? 3 : 2, cols = w > 170 ? 4 : 3, cw = w / cols, rh = h / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const r = hash(run * 17 + i * 3.3 + j * 7.7), me = (i + j) % 2, bw = cw * (.66 + .16 * r), bh = Math.min(rh * .62, 25), q = x + cw * (i + .5) - bw / 2 + (j % 2 ? 3 : -3), yy = y + rh * (j + .5) - bh / 2 - 1 + Math.sin(t * .9 + i * 2 + j) * .9, done = clamp((bx - q - bw * .4) / 14), bad = (run + i * 2 + j * 3) % 4 === 0 || (i + j * 2 + run) % 5 === 3;
        c.globalAlpha = fade; const body = bad ? mix('#8f9fca', '#d23a29', done) : mix('#8f9fca', '#3f5080', done); round(c, q, yy, bw, bh, 5); c.fillStyle = grad(c, 0, yy, 0, yy + bh, mix(body, '#ffffff', .2), body, mix(body, '#000000', .18)); c.fill(); const tx = me ? q + bw - 9 : q + 9; poly(c, [[tx - 4, yy + bh - 1], [tx + 4, yy + bh - 1], [me ? tx + 6 : tx - 6, yy + bh + 4.5]], body);
        const ic = Math.min(8, bh * .36), lx = q + 6, lw = bw - 12 - done * (ic * 2 + 2); for (let l = 0; l < 2; l++) { round(c, lx, yy + bh * (.27 + l * .32), lw * (l ? .55 + .3 * r : 1), bh * .13, 2); c.fillStyle = bad && done > .5 ? 'rgba(255,232,222,.85)' : 'rgba(24,32,66,.6)'; c.fill(); }
        if (done > .05) { const ix = q + bw - ic - 4, iy = yy + bh / 2; c.globalAlpha = fade * done; if (bad) { poly(c, [[ix, iy - ic], [ix + ic, iy + ic * .8], [ix - ic, iy + ic * .8]], '#fff3e6'); rect(c, ix - ic * .11, iy - ic * .45, ic * .24, ic * .65, '#b52416'); rect(c, ix - ic * .11, iy + ic * .36, ic * .24, ic * .24, '#b52416'); } else { c.strokeStyle = '#8ef0b4'; c.lineWidth = 1.9; c.lineCap = 'round'; c.beginPath(); c.moveTo(ix - ic * .6, iy); c.lineTo(ix - ic * .1, iy + ic * .5); c.lineTo(ix + ic * .7, iy - ic * .5); c.stroke(); } } c.globalAlpha = 1; }
      c.globalCompositeOperation = 'lighter'; const on = p < .8 ? 1 : 0; if (on) { rect(c, bx - 46, y, 46, h, grad(c, bx - 46, 0, bx, 0, 'rgba(150,200,255,0)', 'rgba(170,210,255,.38)')); rect(c, bx - 1, y, 2, h, '#f4faff'); rect(c, bx, y, 8, h, grad(c, bx, 0, bx + 8, 0, 'rgba(190,220,255,.5)', 'rgba(190,220,255,0)')); } c.globalCompositeOperation = 'source-over';
      for (let i = 1; i < cols; i++) rect(c, x + cw * i - .6, y, 1.2, h, 'rgba(10,8,18,.75)'); poly(c, [[x + w * .1, y], [x + w * .2, y], [x + w * .06, y + h], [x - w * .04, y + h]], 'rgba(255,255,255,.04)'); c.restore();
      if (on) { rect(c, bx - 5, y - 4, 10, 4, '#e8eefc'); glowDot('cool', bx, y + h * .5, h * .8, .22); glowDot('cool', bx, y - 2, 14, .8); }
    },
    tutor(b, t, a) {
      const c = ctx, { x, y, w, h } = b.room, sp = b.speaker; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const talk = .55 + .45 * Math.sin(t * 1.3 + 1) * Math.sin(t * .47 + 1.4);
      disc(c, sp.x, sp.y, sp.r * (.55 + .1 * Math.sin(t * 17) * talk), 'rgba(255,201,90,.3)');
      const wy = y + h * .785, x0 = sp.x + sp.r + 5, x1 = x + w - 6, n = Math.floor((x1 - x0) / 4.6); round(c, x0 - 2, wy - h * .075, x1 - x0 + 4, h * .15, h * .07); c.fillStyle = 'rgba(52,22,20,.86)'; c.fill();
      for (let i = 0; i < n; i++) { const q = i / n, env = Math.sin(Math.PI * clamp(q * 1.06)) * .75 + .25, v = Math.abs(Math.sin(i * .62 - t * 5) * .6 + Math.sin(i * 1.37 - t * 3.1) * .4) * talk * env, bh = Math.max(1.6, v * h * .13); c.fillStyle = q < .5 ? '#ffd873' : '#ffe9b4'; c.fillRect(x0 + 2 + i * 4.6, wy - bh / 2, 2.5, bh); } // the voice
      const m = w > 150 ? 6 : 5; for (let i = 0; i < m; i++) { const q = x + w * (i + .62) / (m + .2), yy = y + h - 7 + Math.sin(t * .8 + i * 2) * .5, ink = ['#3a1815', '#2c1420', '#42200f'][i % 3]; if (i === m - 2) { line(c, q + 4.5, yy + 4, q + 8, yy - 11 + Math.sin(t * 2.3) * .8, ink, 2.6); } disc(c, q, yy - 2.6, 3.5, ink); round(c, q - 6.4, yy + 1.4, 12.8, 12, 4); c.fillStyle = ink; c.fill(); if (i % 2) oval(c, q - 2.9, yy - .8, 1.6, 2.9, ink); }
      [.333, .667].forEach(q => rect(c, x + w * q - .7, y, 1.4, h, 'rgba(38,16,12,.35)')); c.restore();
      c.strokeStyle = '#ffe2a0'; for (let i = 0; i < 2; i++) { const p = mod(t * .9 + i * .5, 1); c.globalAlpha = (1 - p) * .7; c.lineWidth = 1.3; c.beginPath(); c.arc(sp.x, sp.y, sp.r + p * 9, -1, 1); c.stroke(); } c.globalAlpha = 1;
    },
    bots(b, t, a) {
      const c = ctx, { x, y, w, h } = b.room, z = Math.min(w / 112, h / 74), by = y + h - 9 * z, turn = mod(t / 3.2 + .28, 2), says = turn < 1 ? 0 : 1, pop = ease(clamp(Math.sin(Math.PI * (turn % 1)) * 3)); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      for (let i = 0; i < 2; i++) { const talking = says === i, q = x + w * (i ? .74 : .26), bob = Math.sin(t * (talking ? 6 : 1.7) + i * 2) * (talking ? .9 : .5), d = i ? -1 : 1, body = i ? '#e79a35' : '#d8d3e6', shade = i ? '#7d4217' : '#6d6488', eye = i ? '#8ff0ff' : '#63eb9d', blink = mod(t + i * 1.3, 3.7) < .12 ? .15 : 1; c.save(); c.translate(q, by + bob * .5); c.scale(d * z, z);
        oval(c, 0, -14, 23, 26, 'rgba(60,24,10,.2)'); line(c, -11, -14, -16, -4, shade, 3.4); const wave = talking ? Math.sin(t * 7) * 3 : 0; line(c, 11, -14, 18, -15 - wave, shade, 3.4); disc(c, 18.5, -15.5 - wave, 2.8, body); // arms
        round(c, -11, -20, 22, 24, 5); c.fillStyle = grad(c, -11, 0, 11, 0, shade, body, mix(body, '#ffffff', .25)); c.fill(); round(c, -5, -14, 10, 7, 2); c.fillStyle = '#241722'; c.fill(); rect(c, -3.5, -11 + bob * .6, 7 * (.5 + .5 * Math.abs(Math.sin(t * 3 + i))), 1.5, eye);
        rect(c, -3, -24, 6, 5, shade); c.translate(0, -24 + bob * .5); c.rotate((talking ? .05 : .09) * Math.sin(t * 1.9 + i)); if (i) { c.beginPath(); c.arc(0, -8, 12.5, Math.PI, 0); c.lineTo(12.5, -1); c.quadraticCurveTo(12.5, 1, 10, 1); c.lineTo(-10, 1); c.quadraticCurveTo(-12.5, 1, -12.5, -1); c.closePath(); } else round(c, -13.5, -18, 27, 19, 5); c.fillStyle = grad(c, 0, -20, 0, 1, mix(body, '#ffffff', .45), body, shade); c.fill();
        round(c, -9, -13, 20, 10, 4); c.fillStyle = '#150e1c'; c.fill(); [-2.5, 6].forEach(o => { round(c, o - 2, -8.4 - 2.6 * blink, 4, 5.2 * blink, 2); c.fillStyle = eye; c.fill(); }); if (!i) { rect(c, -.6, -24, 1.2, 6, shade); disc(c, 0, -25, 2.1, talking ? '#ff7a50' : '#9a4a38'); } else { rect(c, -14.5, -8, 3, 6, shade); } c.restore();
        if (talking) { const sx = q + d * 30 * z, sy = Math.max(y + 16 * z, by - 62 * z); c.save(); c.translate(sx, sy); c.scale(pop * z * 1.15, pop * z * 1.15); round(c, -15, -9, 30, 17, 7); c.fillStyle = '#fff6e2'; c.fill(); poly(c, [[-d * 11, 5], [-d * 3, 7.5], [-d * 15, 13]], '#fff6e2'); for (let j = 0; j < 3; j++) disc(c, -7 + j * 7, -.5 - Math.max(0, Math.sin(t * 6 - j * .9)) * 2.2, 2.1, i ? '#c9731c' : '#2c8a58'); c.restore(); } }
      rect(c, x, by, w, 2.6, '#d79a58'); rect(c, x, by + 2.6, w, 20, '#3d1f16'); rect(c, x + w * .44, by - 6 * z, 9 * z, 6 * z, '#6b2e22'); disc(c, x + w * .56, by - 2.6 * z, 2.8 * z, '#574456'); rect(c, x + w * .5 - .6, y, 1.2, h, 'rgba(25,12,14,.4)'); c.restore(); glowDot('red', b.top.x, b.top.y + 1, 7, .3 + .5 * (Math.sin(t * 1.7) * .5 + .5));
    } };

  function draw(t = 0) {
    if (!S) return; if (still) t = 0;
    // ease the hover lights using real time
    const now = performance.now(), dt = Math.min(.1, (now - lastNow) / 1000); lastNow = now; let H1 = 0; for (const id of IDS) { const goal = id === hovered ? 1 : 0; k[id] = still ? goal : k[id] + (goal - k[id]) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - k[id]) < .004) k[id] = goal; H1 = Math.max(H1, k[id]); }
    const c = ctx; c.setTransform(px, 0, 0, px, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; stack(H1 ? S.bg : S.flat);
    // two versions of the ripples fade into each other, so the wet road shimmers
    c.globalCompositeOperation = 'lighter'; const sh = Math.sin(t * 1.7) * .5 + .5; c.globalAlpha = 1 - sh * .8; stack(S.wet[0]); c.globalAlpha = .2 + sh * .8; stack(S.wet[1]); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    for (const w of S.blink) { const v = clamp((Math.sin(t * .19 + w[4] * TAU) - .55) * 30); if (v && !still) rect(c, w[0], w[1], w[2], w[3], `rgba(13,8,22,${.9 * v})`); } // neighbours going to bed
    if (H1) rect(c, 0, 0, D, DH, `rgba(5,3,10,${.5 * H1})`);
    for (const id of IDS) {
      const b = S.b[id], v = k[id], d = clamp(H1 - v) * .46;
      if (H1) { // somebody is pointing at a building: mix normal, fully lit and dimmed
        if (v < 1) stack(b.A); if (v) { c.globalAlpha = v; stack(b.B); }
        c.globalCompositeOperation = 'lighter'; if (v < 1) { c.globalAlpha = (1 - v) * (1 - d); stack(b.A, b.A.glow); } if (v) { c.globalAlpha = v; stack(b.B, b.B.glow); c.globalAlpha = v * .8; stack(b.wet); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      live[id](b, t, v); if (d) { c.globalAlpha = d; stack(b.dark); c.globalAlpha = 1; }
    }
    // walkers, street furniture, then traffic from far to near
    const np = D > 1000 ? 7 : 4, span = D + 80; for (let i = 0; i < np; i++) { const dir = i % 2 ? -1 : 1, sp = 13 + 7 * hash(i * 3), q = mod(hash(i * 7.7 + 2) * span + dir * sp * t, span) - 40; person(q, G + 7 + (i % 3) * 2.6, dir, t * sp * .33 + i, i); }
    stack(S.front); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - .3 * H1; stack(S.front, S.front.glow); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; stack(S.road);
    const loop = D > 1000 ? D + 420 : 1100, drive = (list, y, v, dir) => { for (const [sp, x0] of list) { const q = mod(x0 + dir * v * t + Math.sin(t * .3 + x0) * 9 + 200, loop) - 200; if (q > D + 160) continue; c.save(); c.translate(q, y); if (dir < 0) c.scale(-1, 1); c.drawImage(sp.can, sp.x, sp.y, sp.w, sp.h); c.restore(); } };
    drive(S.far, ROAD + (S.mid - ROAD) * .68, 46, -1); drive(S.near, S.mid + (DH - S.mid) * .5, 62, 1);
  }

  return {
    resize(w, h) { w = Math.round(w); h = Math.round(h); if (!w || !h || (w === W && h === H && S)) return; W = w; H = h; build(); if (still) draw(0); },
    draw,
    hover(id) { hovered = IDS.includes(id) ? id : null; if (still) draw(0); },
    pick(x, y) { if (!S) return null; const q = x / s, r = y / s; for (const id of IDS) { const b = S.b[id]; if (q > b.x - 6 && q < b.x + b.w + 6 && r > b.top.y - 10 && r < G + 16) return id; } return null; },
    doors() { const o = {}; if (S) for (const id of IDS) o[id] = { x: S.b[id].top.x * s, y: S.b[id].top.y * s }; return o; },
  };
}
