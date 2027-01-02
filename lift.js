// A cutaway apartment tower: a glass lift runs down the shaft and wakes up each room.
// CSS decides the canvas size; call resize() with that size, then floors(), set() and draw().

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GREEN = '#4fc07a', GOLD = '#ffc21a', WARM = '#ffc95a';

// repeatable random numbers, so the building looks the same every visit
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function layer(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  return [c, g];
}
function box(g, x, y, w, h, fill, r = 0) { g.fillStyle = fill; if (r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); } else g.fillRect(x, y, w, h); }
function poly(g, pts, fill) { g.fillStyle = fill; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
function line(g, pts, color, w = 1) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }
function dot(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function grad(g, x0, y0, x1, y1, ...stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
// soft round light that falls off to nothing ("rgb" is like '255,190,90')
function glow(g, x, y, r, rgb, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.4, `rgba(${rgb},${a * 0.42})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = op;
}

/* ---------- rooms: all drawn in a 240 x 180 space ---------- */
const RW = 240, RH = 180;
const BX = 22, BY = 16, BW = 196, BH = 122; // the back wall (the rest is side walls, floor, ceiling)
const FY = BY + BH; // where floor meets back wall

// the box itself, with darker corners so it reads as depth
function shell(g, wall, side, floor, ceil) {
  box(g, 0, 0, RW, RH, side);
  poly(g, [0, 0, RW, 0, BX + BW, BY, BX, BY], ceil);
  poly(g, [0, RH, RW, RH, BX + BW, FY, BX, FY], floor);
  box(g, BX, BY, BW, BH, wall);
  g.fillStyle = grad(g, 0, BY, 0, BY + 40, 'rgba(0,0,0,.35)', 'rgba(0,0,0,0)'); g.fillRect(BX, BY, BW, 40);
  g.fillStyle = grad(g, 0, 0, BX, 0, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.1)'); poly(g, [0, 0, BX, BY, BX, FY, 0, RH], g.fillStyle);
  g.fillStyle = grad(g, RW, 0, RW - BX, 0, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.1)'); poly(g, [RW, 0, BX + BW, BY, BX + BW, FY, RW, RH], g.fillStyle);
  line(g, [0, 0, BX, BY, BX + BW, BY, RW, 0], 'rgba(0,0,0,.5)');
  line(g, [0, RH, BX, FY, BX + BW, FY, RW, RH], 'rgba(0,0,0,.55)', 1.5);
  box(g, BX, FY - 4, BW, 4, 'rgba(0,0,0,.28)'); // skirting
}
// floor boards running toward the back wall
function boards(g, color) { for (let i = 0; i <= 12; i++) { const u = i / 12; line(g, [BX + BW * u, FY, -40 + (RW + 80) * u, RH], color, 0.7); } }
// a window on the back wall looking at the night city
function cityWindow(g, x, y, w, h, seed) {
  const r = rng(seed);
  box(g, x - 3, y - 3, w + 6, h + 6, '#1b1220', 1);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = grad(g, 0, y, 0, y + h, '#0b0918', '#2a1546', '#5a2450'); g.fillRect(x, y, w, h);
  for (let bx = x - 2; bx < x + w;) {
    const bw = 5 + r() * 9, bh = h * (0.2 + r() * 0.55), top = y + h - bh;
    box(g, bx, top, bw, bh, '#0d0915');
    box(g, bx, top, bw, 0.8, r() < 0.5 ? 'rgba(79,192,122,.8)' : 'rgba(221,70,50,.8)');
    for (let wy = top + 3; wy < y + h - 2; wy += 3.4) for (let wx = bx + 1.5; wx < bx + bw - 1.5; wx += 2.8) if (r() < 0.3) box(g, wx, wy, 1.2, 1.4, r() < 0.85 ? '#d9a04a' : '#8f86e0');
    bx += bw + 0.5;
  }
  g.restore();
  line(g, [x + w / 2, y, x + w / 2, y + h], '#1b1220', 2); line(g, [x, y + h * 0.4, x + w, y + h * 0.4], '#1b1220', 1.5);
  box(g, x - 5, y + h + 3, w + 10, 3, '#3a2a36');
}
// hanging lamp: cord, shade, bulb and the cone of light under it
function pendant(g, x, y, reach = 110) {
  line(g, [x, 0, x, y], '#0d0a0e', 1);
  g.save(); g.globalCompositeOperation = 'lighter';
  poly(g, [x - 8, y + 6, x + 8, y + 6, x + 44, y + reach, x - 44, y + reach], grad(g, 0, y, 0, y + reach, 'rgba(255,196,100,.17)', 'rgba(255,196,100,0)'));
  g.restore();
  poly(g, [x - 4, y, x + 4, y, x + 11, y + 7, x - 11, y + 7], '#2b1c22');
  box(g, x - 9, y + 6.5, 18, 1.6, '#ffe6ac');
  glow(g, x, y + 8, 34, '255,205,120', 0.5);
}
function plant(g, x, y, s = 1) {
  const r = rng(x * 7 + y);
  for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.4, d = (9 + r() * 13) * s; g.fillStyle = i % 2 ? '#1f4a36' : '#2c6244'; g.beginPath(); g.ellipse(x + Math.cos(a) * d * 0.6, y - 10 * s + Math.sin(a) * d * 0.7, d * 0.42, d * 0.17, a, 0, TAU); g.fill(); }
  poly(g, [x - 7 * s, y - 11 * s, x + 7 * s, y - 11 * s, x + 5 * s, y, x - 5 * s, y], '#8a4a34');
}
function books(g, x, y, n, seed) {
  const r = rng(seed), cols = ['#8e3b35', '#2f5d6b', '#b9873a', '#4b3a6e', '#3f6b48', '#c7b9a0'];
  for (let i = 0; i < n; i++) { const w = 2.5 + r() * 2.2, h = 9 + r() * 6; box(g, x, y - h, w, h, cols[(r() * cols.length) | 0]); box(g, x, y - h + 2, w, 0.8, 'rgba(255,230,180,.45)'); x += w + 0.6; }
}
// a sitting or standing figure made of rounded limbs, lit from one side
function limb(g, pts, color, w) { line(g, pts, color, w); }
function head(g, x, y, r, hair, rim) {
  dot(g, x, y, r, '#b98263');
  g.fillStyle = hair; g.beginPath(); g.arc(x, y - r * 0.14, r * 1.08, Math.PI * 0.93, Math.PI * 2.07); g.quadraticCurveTo(x + r * 0.2, y - r * 0.35, x - r, y + r * 0.1); g.fill();
  if (rim) { g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, r, -0.9, 0.9); g.stroke(); }
}

const ROOMS = {
  // a child playing badminton at home
  court: {
    draw(g) {
      shell(g, '#6a4149', '#48303c', '#8a5a38', '#3b2a36');
      boards(g, 'rgba(40,18,10,.4)');
      // painted court lines
      line(g, [40, FY + 8, 206, FY + 8], 'rgba(255,240,210,.6)', 1.2); line(g, [14, RH - 8, 230, RH - 8], 'rgba(255,240,210,.65)', 1.6);
      line(g, [40, FY + 8, 14, RH - 8], 'rgba(255,240,210,.6)', 1.2); line(g, [206, FY + 8, 230, RH - 8], 'rgba(255,240,210,.6)', 1.2);
      cityWindow(g, 36, 32, 64, 56, 11);
      // curtain
      for (let i = 0; i < 4; i++) box(g, 28 + i * 3.4, 27, 3.4, 78 - (i % 2) * 2, i % 2 ? '#8d3b3f' : '#a94a46', 1.5);
      box(g, 26, 26, 86, 2, '#c79a55');
      // shelf with books, a trophy and a spare racket on the wall
      box(g, 122, 62, 52, 3, '#3a2119'); books(g, 125, 62, 7, 5); dot(g, 165, 53, 4, GOLD); box(g, 163.5, 55, 3, 5, GOLD); box(g, 161, 59, 8, 3, '#8a6a20');
      g.strokeStyle = '#d6c6b0'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(190, 50, 8, 11, 0.35, 0, TAU); g.stroke(); line(g, [186.5, 60, 180, 78], '#d6c6b0', 1.8);
      plant(g, 42, 139, 1.15);
      // net on the right, on its post
      line(g, [196, 98, 196, 158], '#d9cbb8', 2.2);
      box(g, 196, 98, 40, 3, '#efe6d6');
      for (let x = 201; x < 236; x += 5) line(g, [x, 101, x, 130], 'rgba(235,225,210,.35)', 0.6);
      for (let y = 106; y < 131; y += 6) line(g, [196, y, 236, y], 'rgba(235,225,210,.35)', 0.6);
      pendant(g, 128, 20, 140);
    },
    live(g, t) {
      const p = (t * 0.62) % 1, out = p < 0.5, k = out ? p * 2 : (p - 0.5) * 2;
      const swing = Math.max(0, 1 - Math.min(p, 1 - p) * 7), hop = swing * 4;
      const x = 96, y = 160;
      g.fillStyle = 'rgba(20,8,6,.4)'; g.beginPath(); g.ellipse(x, y + 1, 17 - hop, 3.5, 0, 0, TAU); g.fill();
      limb(g, [x - 3, y - 30 - hop, x - 10, y - 16 - hop, x - 12, y - 2 - hop], '#2c2a4a', 6);
      limb(g, [x + 2, y - 30 - hop, x + 9, y - 17 - hop, x + 9, y - 2 - hop], '#37355c', 6);
      box(g, x - 16, y - 3.5 - hop, 9, 4, '#f1e9dc', 2); box(g, x + 6, y - 3.5 - hop, 9, 4, '#f1e9dc', 2);
      limb(g, [x - 1, y - 32 - hop, x + 1, y - 50 - hop], '#e8b23a', 14);
      limb(g, [x - 3, y - 49 - hop, x - 13, y - 41 - hop, x - 17, y - 48 - hop], '#b98263', 4);
      head(g, x + 2, y - 65 - hop, 9, '#1d1210', 'rgba(255,214,150,.8)');
      // racket arm swings when the shuttle comes back
      const a = -0.25 - swing * 1.05, sx = x + 4, sy = y - 50 - hop;
      const hx = sx + Math.cos(a) * 16, hy = sy + Math.sin(a) * 16, rx = hx + Math.cos(a - 0.35) * 15, ry = hy + Math.sin(a - 0.35) * 15;
      limb(g, [sx, sy, hx, hy], '#b98263', 4.5);
      line(g, [hx, hy, rx - Math.cos(a - 0.35) * 6, ry - Math.sin(a - 0.35) * 6], '#ded2c0', 1.6);
      g.strokeStyle = '#f2ead9'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(rx, ry, 8, 6, a - 0.35, 0, TAU); g.stroke();
      // shuttle flies up and over, then comes back
      const u = out ? k : 1 - k;
      const qx = 128 + u * 92, qy = 78 + u * 10 - Math.sin(u * Math.PI) * 48;
      const back = out ? 1 : -1;
      poly(g, [qx, qy, qx - back * 8, qy - 4, qx - back * 8, qy + 4], 'rgba(255,250,240,.92)'); dot(g, qx, qy, 2.4, '#e0a95a');
    },
  },
  // two friends up late with laptops
  hack: {
    draw(g) {
      shell(g, '#37305a', '#2a2446', '#4a3040', '#231d38');
      boards(g, 'rgba(0,0,0,.25)');
      cityWindow(g, 150, 30, 56, 52, 23);
      // string lights
      g.strokeStyle = '#150f1c'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(22, 22); g.quadraticCurveTo(70, 44, 120, 22); g.quadraticCurveTo(170, 40, 218, 21); g.stroke();
      [[36, 28.5], [52, 32.5], [70, 33.5], [88, 32], [104, 28], [136, 27], [154, 30.5], [172, 31], [192, 28]].forEach(([x, y]) => { glow(g, x, y + 2, 11, '255,190,90', 0.5); dot(g, x, y + 2, 1.7, '#ffe2a0'); });
      // trophy shelf
      box(g, 40, 76, 74, 3.5, '#5a3826'); box(g, 40, 79.5, 74, 2, 'rgba(0,0,0,.35)');
      [[54, 1.15], [76, 0.85], [97, 1]].forEach(([x, s]) => {
        box(g, x - 6 * s, 72, 12 * s, 4, '#241a18'); box(g, x - 1.2, 72 - 7 * s, 2.4, 7 * s, '#b98a24');
        g.fillStyle = grad(g, x - 7 * s, 0, x + 7 * s, 0, '#8a6116', '#ffe08a', '#b9861f'); g.beginPath(); g.moveTo(x - 7 * s, 72 - 19 * s); g.lineTo(x + 7 * s, 72 - 19 * s); g.quadraticCurveTo(x + 6 * s, 72 - 6 * s, x, 72 - 6 * s); g.quadraticCurveTo(x - 6 * s, 72 - 6 * s, x - 7 * s, 72 - 19 * s); g.fill();
      });
      // chairs
      box(g, 52, 86, 34, 50, '#1a1426', 8); box(g, 148, 86, 34, 50, '#1a1426', 8);
      pendant(g, 120, 44, 106);
    },
    live(g, t) {
      [[69, '#a8433f', '#140d0d', 0], [165, '#3c7f78', '#3a2114', 1.7]].forEach(([x, top, hair, ph], i) => {
        const bob = Math.sin(t * 1.6 + ph) * 0.9, tap = Math.sin(t * 13 + ph * 3) * 1.2;
        limb(g, [x, 128, x, 108 + bob], top, 24);
        head(g, x + (i ? -2 : 2), 89 + bob, 10, hair, 'rgba(150,200,255,.8)');
        limb(g, [x - 10, 108 + bob, x - 17, 124, x - 6, 128 + tap * 0.5], top, 6);
        limb(g, [x + 10, 108 + bob, x + 17, 124, x + 6, 128 - tap * 0.5], top, 6);
      });
      // the table sits in front of them
      poly(g, [30, 130, 210, 130, 224, 142, 16, 142], '#7a4c30'); box(g, 16, 142, 208, 5, '#4a2c1e');
      box(g, 30, 147, 5, 28, '#2c1a13'); box(g, 205, 147, 5, 28, '#2c1a13');
      [[69, 0], [165, 1]].forEach(([x, i]) => {
        glow(g, x, 112, 40, '120,180,255', 0.2 + Math.sin(t * 2.3 + i * 2) * 0.03);
        // laptop lid, seen from behind, with a small glowing mark
        poly(g, [x - 21, 112, x + 21, 112, x + 18, 136, x - 18, 136], grad(g, 0, 112, 0, 136, '#8d8fa8', '#4a4a64'));
        line(g, [x - 20, 112, x + 20, 112], '#cfe2ff', 1.2); dot(g, x, 124, 2.6, i ? GREEN : GOLD);
        box(g, x - 24, 136, 48, 3, '#a2a4bc', 1);
      });
      // mugs and a pizza box
      box(g, 112, 124, 9, 11, '#d8cfc2', 2); box(g, 100, 136, 34, 5, '#b98a55', 1); box(g, 203, 124, 8, 10, '#a8433f', 2);
      for (let i = 0; i < 3; i++) { const k = (t * 0.35 + i / 3) % 1; dot(g, 116 + Math.sin(k * 7 + i) * 2.5, 122 - k * 18, 1.2 + k * 2, `rgba(255,235,220,${0.16 * (1 - k)})`); }
    },
  },
  // physics lab: pendulum, prism, blackboard
  lab: {
    draw(g) {
      shell(g, '#2f5258', '#233f46', '#3a3436', '#1e3238');
      for (let i = 0; i <= 8; i++) line(g, [BX + BW * i / 8, FY, -40 + 320 * i / 8, RH], 'rgba(0,0,0,.28)', 0.8);
      line(g, [12, 151, 228, 151], 'rgba(0,0,0,.28)', 0.8);
      // blackboard with a sketch: wave, triangle, a few strokes of working
      box(g, 40, 28, 92, 54, '#6a4326', 2); box(g, 43, 31, 86, 48, '#15261f');
      g.strokeStyle = 'rgba(230,238,225,.75)'; g.lineWidth = 0.9; g.beginPath(); for (let i = 0; i <= 44; i++) g.lineTo(48 + i, 45 + Math.sin(i / 4.2) * 7); g.stroke();
      line(g, [48, 45, 94, 45], 'rgba(230,238,225,.35)'); line(g, [100, 55, 122, 55, 122, 36, 100, 55], 'rgba(230,238,225,.7)', 0.9);
      g.fillStyle = 'rgba(235,240,230,.8)'; g.font = 'italic 8px Georgia, serif'; g.fillText('T = 2π√(l/g)', 50, 70); g.fillText('θ', 106, 53);
      box(g, 43, 81, 86, 2, '#8a5a34');
      cityWindow(g, 156, 30, 48, 46, 37);
      // bench
      box(g, 30, 122, 184, 6, '#a9774a'); box(g, 30, 128, 184, 4, '#5a3b27'); box(g, 36, 132, 6, 38, '#33231b'); box(g, 202, 132, 6, 38, '#33231b'); box(g, 42, 148, 160, 3, '#2a1d17');
      // pendulum stand
      box(g, 52, 118, 38, 5, '#1a1a20', 1); line(g, [58, 119, 58, 62, 88, 62], '#aab4bc', 2.4);
      // prism throwing a spectrum
      glow(g, 148, 110, 24, '190,220,255', 0.3);
      line(g, [108, 116, 142, 108], 'rgba(255,255,245,.95)', 1.6);
      ['#ff4d3d', '#ff9a2e', '#ffe14a', '#55d777', '#4fb4ff', '#9a6cff'].forEach((c, i) => line(g, [153, 108, 196, 103 + i * 3.6], c, 1.7));
      poly(g, [136, 122, 148, 99, 160, 122], 'rgba(180,225,255,.32)'); line(g, [136, 122, 148, 99, 160, 122, 136, 122], 'rgba(235,250,255,.9)', 1);
      // glassware
      [[176, '#4fc07a'], [192, '#c75ad0']].forEach(([x, c]) => { poly(g, [x - 2.5, 106, x + 2.5, 106, x + 8, 122, x - 8, 122], 'rgba(220,240,255,.22)'); poly(g, [x - 5.5, 115, x + 5.5, 115, x + 8, 122, x - 8, 122], c); box(g, x - 3.5, 104, 7, 2.5, '#cfe0ea'); });
      pendant(g, 106, 16, 130);
    },
    live(g, t) {
      const a = Math.sin(t * 2.2) * 0.52, px = 86, py = 63, bx = px + Math.sin(a) * 42, by = py + Math.cos(a) * 42;
      g.strokeStyle = 'rgba(255,220,150,.22)'; g.lineWidth = 0.7; g.beginPath(); g.arc(px, py, 42, Math.PI / 2 - 0.52, Math.PI / 2 + 0.52); g.stroke();
      line(g, [px, py, bx, by], '#e7e0d2', 0.9); dot(g, bx, by, 6, '#b9861f'); dot(g, bx - 1.8, by - 2, 2, '#ffe9a8'); dot(g, px, py, 2, '#ddd');
      [[176, 0], [192, 0.5]].forEach(([x, o]) => { for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3 + o) % 1; dot(g, x + Math.sin(k * 9 + i) * 2, 120 - k * 14, 0.9, `rgba(255,255,255,${0.7 * (1 - k)})`); } });
    },
  },
  // the desk: market screens and maths on the board
  desk: {
    draw(g) {
      shell(g, '#4a2f45', '#362234', '#5a3a2e', '#2c1d2c');
      boards(g, 'rgba(0,0,0,.28)');
      // white board with maths
      box(g, 34, 28, 80, 46, '#a99c92', 2); box(g, 36, 30, 76, 42, '#e9e0d0');
      g.fillStyle = '#3a3358'; g.font = 'italic 8px Georgia, serif'; g.fillText('dS = μS dt + σS dW', 40, 42); g.fillText('E[X] = Σ xᵢpᵢ', 40, 55);
      line(g, [42, 67, 106, 67], '#8a8098', 0.7); g.strokeStyle = '#c24434'; g.lineWidth = 0.9; g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(44 + i, 67 - 9 * Math.exp(-((i - 30) ** 2) / 140)); g.stroke();
      cityWindow(g, 156, 28, 50, 46, 41);
      plant(g, 206, 139, 1.2);
      box(g, 22, 100, 20, 38, '#3a2420'); books(g, 24, 112, 4, 8); books(g, 24, 130, 4, 9);
      // desk lamp
      line(g, [58, 128, 52, 108, 64, 96], '#14121a', 2); poly(g, [60, 91, 70, 96, 66, 104, 56, 97], '#b9861f'); glow(g, 66, 104, 32, '255,200,100', 0.55);
      // desk
      box(g, 40, 128, 160, 6, '#9a6a42'); box(g, 40, 134, 160, 4, '#54361f'); box(g, 46, 138, 5, 34, '#2d1d14'); box(g, 189, 138, 5, 34, '#2d1d14');
      // monitor bodies
      [68, 124].forEach((x) => { box(g, x, 82, 52, 38, '#0b0a10', 2); box(g, x + 22, 120, 8, 7, '#15131b'); box(g, x + 14, 126, 24, 2.5, '#1d1a24'); });
    },
    live(g, t) {
      glow(g, 122, 102, 66, '110,170,255', 0.14);
      // left screen: candlesticks
      box(g, 70, 84, 48, 34, '#07121a');
      for (let i = 0; i < 11; i++) {
        const base = 106 - i * 1.4 + Math.sin(i * 2.1) * 5, last = i === 10 ? Math.sin(t * 2.4) * 3 : 0, up = i === 10 ? last < 1 : Math.cos(i * 2.6) < 0.4;
        const c = up ? GREEN : '#dd4632', x = 73 + i * 4.1;
        line(g, [x + 1.2, base - 7 + last, x + 1.2, base + 7], c, 0.6); box(g, x, base - 4 + last, 2.4, 8 - last, c);
      }
      // right screen: a moving line chart
      box(g, 126, 84, 48, 34, '#0d0f1e');
      g.strokeStyle = GOLD; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 44; i++) g.lineTo(128 + i, 101 + Math.sin(i / 5 + t * 1.3) * 5 + Math.sin(i / 2.1 + t * 0.7) * 3 - i * 0.12); g.stroke();
      for (let i = 0; i < 4; i++) box(g, 128, 87 + i * 3, 8 + ((i * 7) % 11), 1, 'rgba(180,200,255,.5)');
      // chair and the person, seen from behind
      const bob = Math.sin(t * 1.4) * 0.7;
      limb(g, [121, 140, 121, 122 + bob], '#25283f', 30);
      limb(g, [108, 124, 103, 136, 112, 127], '#25283f', 7);
      head(g, 121, 103 + bob, 11, '#140d0d'); dot(g, 121, 102 + bob, 11, '#1a1110');
      g.strokeStyle = 'rgba(150,200,255,.75)'; g.lineWidth = 1; g.beginPath(); g.arc(121, 102 + bob, 11, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      box(g, 104, 126, 34, 30, '#171320', 9); box(g, 118, 155, 6, 14, '#0e0c14'); line(g, [104, 171, 121, 167, 138, 171], '#0e0c14', 3);
    },
  },
};

/* ---------- the tower ---------- */
export function createLift(canvas, { still = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, phone = false, list = [], rooms = [], L = null;
  let bg = null, car = null, target = null, carY = null, lastT = null, dirty = true;

  function resize(w, h) {
    W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1); phone = w < 160;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    build();
  }
  function floors(f) { list = [...f].sort((a, b) => a.y - b.y); build(); }

  function build() {
    if (!W || !H) return;
    // measurements
    const tx = phone ? 4 : 8, tw = W - tx * 2;
    const sx = phone ? 8 : tx + 8, sw = phone ? W - 16 : clamp(tw * 0.22, 50, 74);
    const roof = clamp(list.length ? list[0].y - 120 : 80, 46, 84);
    const lobby = H - 78;
    const rx = sx + sw + 8, rw = W - tx - 8 - rx;
    let gap = Infinity; for (let i = 1; i < list.length; i++) gap = Math.min(gap, list[i].y - list[i - 1].y);
    const rh = Math.min(rw * RH / RW, gap - 24);
    const cw = sw - 8, ch = Math.round(cw * (phone ? 1.5 : 1.28));
    L = { tx, tw, sx, sw, roof, lobby, rx, rw, rh, cw, ch };

    // room pictures, once lit and once dark
    const old = new Map(rooms.map((r) => [r.id, r]));
    rooms = list.map((f) => {
      const def = ROOMS[f.id], o = old.get(f.id);
      const r = { id: f.id, y: f.y, def, on: o?.on ?? (still ? 1 : 0), woke: o?.woke ?? still };
      if (!phone && def && rh > 40) {
        // keep the room's shape: crop a little top and bottom if the slot is short
        r.w = rw; r.h = rh; r.x = rx; r.top = Math.round(f.y - rh / 2); r.s = rw / RW; r.oy = (rh - RH * r.s) / 2;
        const make = () => { const [c, g] = layer(r.w, r.h, dpr); g.translate(0, r.oy); g.scale(r.s, r.s); def.draw(g); return [c, g]; };
        const [lit] = make(), [dark, d] = make();
        d.globalCompositeOperation = 'source-over'; box(d, -5, -40, RW + 10, RH + 80, 'rgba(8,6,22,.83)');
        glow(d, 150, 60, 90, '100,90,200', 0.12); // a little street light through the window
        r.lit = lit; r.dark = dark;
      }
      return r;
    });
    buildShell();
    buildCar();
    if (target == null) target = rooms[0]?.y ?? roof + 100;
    if (carY == null) carY = clampCar(target);
    carY = clampCar(carY); dirty = true;
  }
  const clampCar = (y) => clamp(y, L.roof + L.ch / 2 + 10, H - 8 - L.ch / 2);

  // everything that never moves: walls, windows, shaft, roof, lobby
  function buildShell() {
    const { tx, tw, sx, sw, roof, lobby } = L;
    const [c, g] = layer(W, H, dpr); bg = c;
    const r = rng(9);
    box(g, tx, roof, tw, H - roof, grad(g, tx, 0, tx + tw, 0, '#1d1530', '#140f22', '#0f0b19'));
    // ordinary floors: dim windows, a few with someone still up
    if (!phone) {
      const ax = sx + sw + 10, aw = tx + tw - 8 - ax, n = Math.max(3, Math.floor(aw / 44)), ww = aw / n;
      for (let y = roof + 16; y < lobby - 30; y += 52) {
        box(g, tx, y + 40, tw, 5, '#241b33'); box(g, tx, y + 40, tw, 1, 'rgba(255,190,130,.16)');
        for (let i = 0; i < n; i++) {
          const x = ax + i * ww + 5, w = ww - 10, on = r() < 0.16, cool = r() < 0.18;
          box(g, x - 2, y + 4, w + 4, 32, '#0b0813');
          if (on) {
            box(g, x, y + 6, w, 28, cool ? grad(g, 0, y, 0, y + 34, '#6d63b8', '#332a5e') : grad(g, 0, y, 0, y + 34, '#f0ae4c', '#7a4326'));
            if (r() < 0.6) box(g, x, y + 6, w * (0.2 + r() * 0.35), 28, 'rgba(40,14,22,.55)'); // curtain
            else { box(g, x + w * 0.55, y + 22, w * 0.25, 12, 'rgba(25,10,14,.7)', 3); dot(g, x + w * 0.67, y + 19, 3.5, 'rgba(25,10,14,.7)'); }
            box(g, x, y + 6, w, 2, 'rgba(255,240,200,.35)');
            glow(g, x + w / 2, y + 22, w * 0.9, cool ? '130,110,230' : '255,170,70', 0.16);
          } else box(g, x, y + 6, w, 28, grad(g, x, y, x + w, y + 34, '#1d1936', '#0e0b1c'));
          line(g, [x + w / 2, y + 6, x + w / 2, y + 34], '#0b0813', 1.6);
          // little balconies and air units break up the repetition
          const extra = r();
          if (extra < 0.14) { box(g, x - 4, y + 30, w + 8, 2, '#4a3a5c'); for (let k = x - 3; k < x + w + 4; k += 5) box(g, k, y + 30, 1, 10, '#3a2d4c'); }
          else if (extra < 0.22) { box(g, x + w - 12, y + 35, 11, 6, '#352a46', 1); box(g, x + w - 10, y + 37, 7, 1, '#1a1426'); }
          else if (extra < 0.27) plant(g, x + 8, y + 35, 0.5);
          box(g, x - 3, y + 35, w + 6, 2, '#30253e');
        }
      }
    }
    // cut-open rooms: thick slab above and below, green candle trim on the slab edge
    rooms.forEach((m) => {
      if (!m.lit) return;
      box(g, m.x - 6, m.top - 9, m.w + 12, m.h + 18, '#0a0710');
      box(g, m.x - 6, m.top - 11, m.w + 12, 5, '#3a2c48'); box(g, m.x - 6, m.top + m.h + 6, m.w + 12, 7, '#2e2240');
      box(g, m.x - 6, m.top - 11, m.w + 12, 1, 'rgba(255,210,160,.3)');
    });
    // lift shaft
    const top = roof + 4;
    box(g, sx - 3, top, sw + 6, H - top, '#2b2140');
    box(g, sx, top, sw, H - top, grad(g, sx, 0, sx + sw, 0, '#0c0916', '#171027', '#0c0916'));
    for (let y = top + 20; y < H; y += 52) {
      line(g, [sx, y, sx + sw, y + 26], 'rgba(130,110,170,.13)'); line(g, [sx + sw, y, sx, y + 26], 'rgba(130,110,170,.13)');
      box(g, sx, y + 26, sw, 2, '#241b36'); dot(g, sx + 4, y + 27, 1.1, 'rgba(255,190,90,.55)');
    }
    [sx + 5, sx + sw - 7].forEach((x) => box(g, x, top, 2, H - top, '#3b3154'));
    // tower edges lit green, like the candle towers in the city
    [tx, tx + tw - 1.5].forEach((x) => { box(g, x, roof, 1.5, H - roof - 60, grad(g, 0, roof, 0, H, 'rgba(79,192,122,.95)', 'rgba(79,192,122,.2)')); });
    glow(g, tx, roof + 40, 40, '79,192,122', 0.12); glow(g, tx + tw, roof + 40, 40, '79,192,122', 0.12);
    // roof: parapet, water tank, lift house and the antenna (the candle's wick)
    box(g, tx - 3, roof - 6, tw + 6, 8, '#2c2040'); box(g, tx - 3, roof - 6, tw + 6, 1.5, GREEN); glow(g, W / 2, roof - 4, tw * 0.55, '79,192,122', 0.1);
    box(g, sx - 2, roof - 24, sw + 4, 18, '#1b1429'); box(g, sx + sw / 2 - 4, roof - 18, 8, 12, 'rgba(255,190,90,.75)'); box(g, sx - 4, roof - 26, sw + 8, 3, '#33254a');
    const ax = phone ? W - 12 : W * 0.6;
    line(g, [ax, roof - 6, ax, 8], '#6a5a86', 1.4); line(g, [ax - 9, roof - 6, ax, roof - 30, ax + 9, roof - 6], '#4a3d66', 1);
    [20, 30].forEach((y) => line(g, [ax - 5, y, ax + 5, y], '#6a5a86', 1));
    L.ax = ax;
    if (!phone) {
      const wx = tx + tw - 62;
      line(g, [wx + 6, roof - 6, wx + 9, roof - 18], '#3a2d52', 2); line(g, [wx + 30, roof - 6, wx + 27, roof - 18], '#3a2d52', 2);
      box(g, wx + 4, roof - 38, 28, 22, grad(g, wx, 0, wx + 36, 0, '#4a3050', '#22172e'), 2); poly(g, [wx + 2, roof - 37, wx + 18, roof - 46, wx + 34, roof - 37], '#2c1e3a');
    }
    // lobby: glass doors, warm light spilling onto the pavement
    box(g, tx, lobby, tw, H - lobby, '#181022'); box(g, tx, lobby, tw, 4, '#3a2c48');
    const dx = phone ? sx + 3 : sx + sw + (L.rw - 96) / 2 + 8, dw = phone ? sw - 6 : 96;
    if (!phone) {
      box(g, dx - 5, H - 60, dw + 10, 54, '#0c0912');
      box(g, dx, H - 56, dw, 50, grad(g, 0, H - 56, 0, H, '#ffd079', '#a95c2c'));
      for (let i = 0; i <= 4; i++) box(g, dx + (dw - 2) * i / 4, H - 56, 2, 50, '#1a1016');
      box(g, dx, H - 44, dw, 1.5, '#1a1016'); box(g, dx + dw / 2 - 6, H - 30, 2, 9, '#f8e4b0'); box(g, dx + dw / 2 + 5, H - 30, 2, 9, '#f8e4b0');
      poly(g, [dx - 16, H - 60, dx + dw + 16, H - 60, dx + dw + 8, H - 68, dx - 8, H - 68], '#6a2f3a'); box(g, dx - 16, H - 60, dw + 32, 2, GOLD);
      glow(g, dx + dw / 2, H - 20, 96, '255,180,80', 0.38);
      [dx - 24, dx + dw + 24].forEach((x) => { if (x > tx + 6 && x < tx + tw - 6) { plant(g, x, H - 6, 1); } });
    } else glow(g, W / 2, H - 20, 40, '255,180,80', 0.3);
    box(g, 0, H - 6, W, 6, '#2a2030'); box(g, 0, H - 6, W, 1, 'rgba(255,200,130,.35)');
    // haze: the lower floors sit in the city's warm mist, the top in purple
    g.save(); g.globalCompositeOperation = 'source-atop';
    g.fillStyle = grad(g, 0, 0, 0, Math.min(H, 520), 'rgba(110,40,110,.2)', 'rgba(110,40,110,0)'); g.fillRect(0, 0, W, Math.min(H, 520));
    g.fillStyle = grad(g, 0, H - 360, 0, H, 'rgba(150,60,90,0)', 'rgba(150,60,90,.14)'); g.fillRect(0, H - 360, W, 360);
    g.restore();
  }

  // the glass car with the person in a suit, drawn once
  function buildCar() {
    const { cw, ch } = L, pad = 2;
    const [c, g] = layer(cw + pad * 2, ch + pad * 2, dpr);
    g.translate(pad, pad);
    box(g, 0, 0, cw, ch, grad(g, 0, 0, 0, ch, '#ffdf9a', '#d68d42', '#6a3624'), 5);
    box(g, cw * 0.14, ch * 0.12, cw * 0.72, ch * 0.7, 'rgba(90,40,30,.22)', 3);
    glow(g, cw / 2, ch * 0.08, cw * 0.8, '255,240,200', 0.55);
    // person, facing out
    const cx = cw / 2, u = ch / 78, y = ch - 7 * u;
    g.fillStyle = 'rgba(40,14,8,.45)'; g.beginPath(); g.ellipse(cx, y, 13 * u, 2.6 * u, 0, 0, TAU); g.fill();
    line(g, [cx - 4 * u, y - 24 * u, cx - 5 * u, y - u], '#171a30', 5.5 * u); line(g, [cx + 4 * u, y - 24 * u, cx + 5 * u, y - u], '#171a30', 5.5 * u);
    poly(g, [cx - 11 * u, y - 45 * u, cx + 11 * u, y - 45 * u, cx + 9 * u, y - 22 * u, cx - 9 * u, y - 22 * u], '#232845');
    line(g, [cx - 11 * u, y - 42 * u, cx - 13 * u, y - 24 * u], '#232845', 5 * u); line(g, [cx + 11 * u, y - 42 * u, cx + 13 * u, y - 24 * u], '#1c2038', 5 * u);
    dot(g, cx - 13 * u, y - 22 * u, 2.2 * u, '#b98263'); dot(g, cx + 13 * u, y - 22 * u, 2.2 * u, '#b98263');
    poly(g, [cx - 5 * u, y - 45 * u, cx + 5 * u, y - 45 * u, cx, y - 33 * u], '#f4ecdf');
    poly(g, [cx - 1.4 * u, y - 44 * u, cx + 1.4 * u, y - 44 * u, cx + 2 * u, y - 36 * u, cx, y - 33 * u, cx - 2 * u, y - 36 * u], GOLD);
    head(g, cx, y - 53 * u, 7.4 * u, '#150d0c', 'rgba(255,225,170,.9)');
    dot(g, cx - 2.6 * u, y - 52.5 * u, 0.9 * u, '#2a1510'); dot(g, cx + 2.6 * u, y - 52.5 * u, 0.9 * u, '#2a1510');
    // glass, frame, handrail
    poly(g, [3, ch * 0.5, cw * 0.46, 3, cw * 0.66, 3, 3, ch * 0.75], 'rgba(255,255,255,.09)');
    line(g, [2, ch * 0.64, cw * 0.2, ch * 0.64], '#ffe9b8', 1.4); line(g, [cw * 0.8, ch * 0.64, cw - 2, ch * 0.64], '#ffe9b8', 1.4);
    g.strokeStyle = '#b9a6d8'; g.lineWidth = 1.6; g.beginPath(); g.roundRect(0.8, 0.8, cw - 1.6, ch - 1.6, 5); g.stroke();
    box(g, 0, 0, cw, 5 * u, '#241a36', 3); box(g, cw * 0.25, 4 * u, cw * 0.5, 1.6 * u, '#fff2cc'); box(g, 0, ch - 5 * u, cw, 5 * u, '#241a36', 3);
    box(g, 2, ch - 2 * u, cw - 4, 1.2, GREEN);
    car = c;
  }

  function set(y) {
    target = y;
    if (!L) return;
    if (still) { carY = clampCar(y); dirty = true; }
  }

  function draw(t) {
    if (!L || !bg) return;
    if (still && !dirty) return;
    const dt = lastT == null ? 0 : clamp(t - lastT, 0, 0.1); lastT = t;
    // the car eases toward where the reader is
    carY = still ? clampCar(target) : carY + (clampCar(target) - carY) * (1 - Math.exp(-dt * 6));
    const { sx, sw, cw, ch, roof, ax } = L, time = still ? 0.4 : t;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const m of rooms) {
      // arriving (or having passed) switches the light on for good
      if (!m.woke && carY > m.y - Math.max(70, (m.h || 100) * 0.55)) m.woke = true;
      m.on = still ? 1 : clamp(m.on + (m.woke ? dt * 2.2 : 0), 0, 1);
      if (!m.lit) {
        // phone: just a floor lamp beside the shaft
        const lit = m.on;
        box(ctx, sx - 3, m.y - 14, sw + 6, 2, `rgba(255,201,90,${0.2 + lit * 0.8})`);
        if (lit > 0) { glow(ctx, sx + 3, m.y, 26, '255,190,90', 0.5 * lit); glow(ctx, sx + sw - 3, m.y, 26, '255,190,90', 0.5 * lit); }
        dot(ctx, sx + 2, m.y - 6, 2, lit > 0.5 ? WARM : '#3b3154'); dot(ctx, sx + sw - 2, m.y - 6, 2, lit > 0.5 ? WARM : '#3b3154');
        continue;
      }
      ctx.save(); ctx.beginPath(); ctx.rect(m.x, m.top, m.w, m.h); ctx.clip();
      ctx.drawImage(m.dark, m.x, m.top, m.w, m.h);
      if (m.on > 0) {
        // a quick flicker as the lamp catches
        ctx.globalAlpha = m.on < 0.35 ? (Math.sin(m.on * 60) > 0 ? m.on * 2 : m.on * 0.4) : m.on;
        ctx.drawImage(m.lit, m.x, m.top, m.w, m.h);
        ctx.translate(m.x, m.top + m.oy); ctx.scale(m.s, m.s); m.def.live(ctx, time);
      }
      ctx.restore();
      // front of the room: glass wall with frames and mullions
      const fx = m.x, fy = m.top;
      poly(ctx, [fx + m.w * 0.58, fy, fx + m.w * 0.74, fy, fx + m.w * 0.4, fy + m.h, fx + m.w * 0.3, fy + m.h], 'rgba(190,200,255,.045)');
      ctx.strokeStyle = '#241a34'; ctx.lineWidth = 3; ctx.strokeRect(fx, fy, m.w, m.h);
      box(ctx, fx + m.w / 3, fy, 1.6, m.h, 'rgba(22,15,32,.75)'); box(ctx, fx + m.w * 2 / 3, fy, 1.6, m.h, 'rgba(22,15,32,.75)');
      box(ctx, fx, fy - 7, m.w, 1.5, m.on ? GREEN : 'rgba(79,192,122,.3)');
      if (m.on) { glow(ctx, fx + m.w / 2, fy + m.h + 12, m.w * 0.42, '255,175,80', 0.13 * m.on); glow(ctx, fx - 4, fy + m.h / 2, 34, '255,175,80', 0.3 * m.on); }
    }

    // counterweight goes the other way, cables, then the car
    const cwY = clamp(roof + (H - carY) * 0.96, roof + 8, H - 50);
    line(ctx, [sx + 10, roof + 4, sx + 10, cwY], 'rgba(170,160,200,.35)', 0.8);
    box(ctx, sx + 8, cwY, 4, 24, 'rgba(90,76,122,.7)', 1);
    const x = sx + (sw - cw) / 2, y = carY - ch / 2;
    line(ctx, [x + cw * 0.4, roof + 4, x + cw * 0.4, y], '#8e82ac', 1); line(ctx, [x + cw * 0.6, roof + 4, x + cw * 0.6, y], '#8e82ac', 1);
    glow(ctx, sx + sw / 2, carY, ch * 1.1, '255,180,80', 0.34);
    ctx.drawImage(car, x - 2, y - 2, cw + 4, ch + 4);
    box(ctx, x + cw * 0.3, y - 5, cw * 0.4, 5, '#33284a');
    glow(ctx, sx + sw / 2, y + ch + 8, sw * 0.5, '79,192,122', 0.25);

    // red light on the antenna
    const blink = still ? 1 : 0.35 + 0.65 * (Math.sin(t * 2.6) > 0.3 ? 1 : 0);
    glow(ctx, ax, 8, 12, '255,70,50', 0.7 * blink); dot(ctx, ax, 8, 2, '#ff5a46');
    dirty = false;
  }

  return { resize, floors, set, draw };
}
