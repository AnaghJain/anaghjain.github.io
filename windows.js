// "Knock on a window": an apartment building at night with nine big windows.
// Eight hold a question. The ninth is my room, set by the real clock in Waterloo.
// The page lays out the windows in HTML and hands their places over with place(); this file only draws.

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const GREEN = '#4fc07a', RED = '#dd4632', GOLD = '#ffc21a';

/* ---------- small drawing helpers (the same kind lift.js uses) ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function layer(w, h, dpr) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); const g = c.getContext('2d'); g.scale(dpr, dpr); return [c, g]; }
function box(g, x, y, w, h, fill, r = 0) { g.fillStyle = fill; if (r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); } else g.fillRect(x, y, w, h); }
function path(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); }
function poly(g, p, fill) { g.fillStyle = fill; path(g, p); g.closePath(); g.fill(); }
function line(g, p, color, w = 1) { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; path(g, p); g.stroke(); }
function dot(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function oval(g, x, y, rx, ry, fill, a = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); }
function grad(g, x0, y0, x1, y1, ...stops) { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; }
// soft round light ("rgb" is like '255,190,90')
function glow(g, x, y, r, rgb, a) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.4, `rgba(${rgb},${a * 0.42})`); q.addColorStop(1, `rgba(${rgb},0)`);
  const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = op;
}
// blend two '#rrggbb' colours
function mix(a, b, t) { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join(''); }

/* ---------- room parts ----------
   Every room is 180 units high. x = 0 is the middle and hw is half the width, so a room fits a tall or a wide window. */
const RH = 180, FY = 142;
function shell(g, hw, wall, side, floor, ceil) {
  const b = hw - 14;
  box(g, -hw, 0, hw * 2, RH, side);
  poly(g, [-hw, 0, hw, 0, b, 11, -b, 11], ceil); poly(g, [-hw, RH, hw, RH, b, FY, -b, FY], floor);
  box(g, -b, 11, b * 2, FY - 11, wall);
  box(g, -b, 11, b * 2, 44, grad(g, 0, 11, 0, 55, 'rgba(0,0,0,.34)', 'rgba(0,0,0,0)'));
  for (const s of [-1, 1]) poly(g, [s * hw, 0, s * b, 11, s * b, FY, s * hw, RH], grad(g, s * hw, 0, s * b, 0, 'rgba(0,0,0,.5)', 'rgba(0,0,0,.12)'));
  const n = Math.max(8, Math.round(hw / 9)); for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1; line(g, [b * u, FY, (hw + 34) * u, RH], 'rgba(20,8,12,.3)', 0.7); }
  box(g, -b, FY - 4, b * 2, 4, 'rgba(0,0,0,.3)');
}
function pendant(g, x, y, reach = 120) {
  line(g, [x, 0, x, y], '#0d0a0e', 1); g.save(); g.globalCompositeOperation = 'lighter';
  poly(g, [x - 9, y + 7, x + 9, y + 7, x + 52, y + reach, x - 52, y + reach], grad(g, 0, y, 0, y + reach, 'rgba(255,196,100,.2)', 'rgba(255,196,100,0)')); g.restore();
  poly(g, [x - 4, y, x + 4, y, x + 12, y + 8, x - 12, y + 8], '#2b1c22'); box(g, x - 10, y + 7.4, 20, 1.8, '#ffe6ac'); glow(g, x, y + 9, 40, '255,205,120', 0.5);
}
function plant(g, x, y, s = 1) {
  const r = rng(x * 7 + y + 900);
  for (let i = 0; i < 13; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.5, d = (9 + r() * 13) * s; oval(g, x + Math.cos(a) * d * 0.6, y - 11 * s + Math.sin(a) * d * 0.75, d * 0.44, d * 0.18, i % 2 ? '#22523b' : '#33704e', a); }
  poly(g, [x - 7 * s, y - 11 * s, x + 7 * s, y - 11 * s, x + 5 * s, y, x - 5 * s, y], '#9a5238'); box(g, x - 7.6 * s, y - 12 * s, 15.2 * s, 2.6 * s, '#b4664a');
}
const SPINES = ['#8e3b35', '#2f5d6b', '#b9873a', '#4b3a6e', '#3f6b48', '#c7b9a0'];
function books(g, x, y, n, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const w = 3 + r() * 2.6, h = 11 + r() * 7; box(g, x, y - h, w, h, SPINES[(r() * 6) | 0]); box(g, x, y - h + 2, w, 0.9, 'rgba(255,230,180,.5)'); x += w + 0.6; } }
function shelf(g, x, y, w) { box(g, x, y, w, 3.4, '#6a4430'); box(g, x, y + 3.4, w, 2.4, 'rgba(0,0,0,.35)'); }
function trophy(g, x, y, s) {
  glow(g, x, y - 20 * s, 24 * s, '255,200,80', 0.28);
  box(g, x - 8 * s, y - 6 * s, 16 * s, 6 * s, '#241a18', 1); box(g, x - 4.5 * s, y - 4.4 * s, 9 * s, 2.4 * s, '#d8b45a'); box(g, x - 1.6 * s, y - 14 * s, 3.2 * s, 9 * s, '#b98a24');
  g.strokeStyle = '#d8a63a'; g.lineWidth = 1.8 * s; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * 9 * s, y - 26 * s, 4.4 * s, 5.4 * s, 0, 0, TAU); g.stroke(); }
  g.fillStyle = grad(g, x - 10 * s, 0, x + 10 * s, 0, '#8a6116', '#ffe79a', '#e0a92c', '#8f6518'); g.beginPath(); g.moveTo(x - 10 * s, y - 34 * s); g.lineTo(x + 10 * s, y - 34 * s); g.quadraticCurveTo(x + 9 * s, y - 13 * s, x, y - 13 * s); g.quadraticCurveTo(x - 9 * s, y - 13 * s, x - 10 * s, y - 34 * s); g.fill();
  oval(g, x, y - 34 * s, 10 * s, 2 * s, '#7a5412');
}
function candles(g, x, y, w, h, n, seed, bg = '#07121a') {
  box(g, x, y, w, h, bg); const r = rng(seed), q = w / (n + 0.6); let p = h * 0.62;
  for (let i = 1; i < 4; i++) box(g, x, y + (h * i) / 4, w, 0.5, 'rgba(150,180,220,.13)');
  for (let i = 0; i < n; i++) { const d = (r() - 0.56) * h * 0.34, a = clamp(p, h * 0.16, h * 0.84), b = clamp(p + d, h * 0.12, h * 0.88), c = d < 0 ? GREEN : RED, cx = x + q * (i + 0.8); line(g, [cx, y + Math.min(a, b) - h * 0.07, cx, y + Math.max(a, b) + h * 0.07], c, 0.8); box(g, cx - q * 0.31, y + Math.min(a, b), q * 0.62, Math.max(1.4, Math.abs(a - b)), c); p = b; }
}
function table(g, x0, x1, y) { box(g, x0, y, x1 - x0, 5, '#a06c44'); box(g, x0, y + 5, x1 - x0, 4, '#55361f'); box(g, x0 + 5, y + 9, 5, RH - y, '#2d1d14'); box(g, x1 - 10, y + 9, 5, RH - y, '#2d1d14'); }
function shuttle(g, x, y, s, a) { g.save(); g.translate(x, y); g.rotate(a); poly(g, [-3 * s, 0, 3 * s, 0, 7 * s, -13 * s, -7 * s, -13 * s], '#f4efe4'); for (const k of [-3, 0, 3]) line(g, [k * 0.6 * s, -1, k * 1.7 * s, -12 * s], 'rgba(90,80,100,.5)', 0.6 * s); box(g, -4.4 * s, -7 * s, 8.8 * s, 1 * s, '#4fc07a'); oval(g, 0, 0.6 * s, 3.4 * s, 3.4 * s, '#e0a95a'); g.restore(); }
function racket(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  line(g, [0, 0, 0, -13], '#c24434', 3.4); line(g, [0, -13, 0, -31], '#d8d2c6', 1.6); g.fillStyle = 'rgba(255,250,235,.1)'; g.beginPath(); g.ellipse(0, -45, 11, 14, 0, 0, TAU); g.fill();
  g.save(); g.clip(); for (let i = -10; i <= 10; i += 3.3) { line(g, [i, -60, i, -30], 'rgba(255,250,235,.6)', 0.5); line(g, [-12, -45 + i * 1.3, 12, -45 + i * 1.3], 'rgba(255,250,235,.6)', 0.5); } g.restore();
  g.strokeStyle = '#f2ead9'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -45, 11, 14, 0, 0, TAU); g.stroke(); g.restore();
}

/* ---------- people ---------- */
const SKIN = '#b9805c', SKIN2 = '#97623f';
// thick curly hair: a cap of hair with round curls along its edge
function curls(g, x, y, r, back) {
  const q = rng(77), c = '#15100f';
  oval(g, x, y - r * 0.86, r * 1.1, r * 0.6, c); if (back) oval(g, x, y, r * 1.06, r * 1.1, c);
  for (let i = 0; i <= 12; i++) { const a = Math.PI * (0.94 + (i / 12) * 1.12), d = r * (1.02 + q() * 0.16); dot(g, x + Math.cos(a) * d * 1.03, y - r * 0.44 + Math.sin(a) * d * 0.9, r * (0.25 + q() * 0.1), c); }
  for (let i = 0; i < 9; i++) { const a = Math.PI * (1.1 + q() * 0.8), d = r * (0.55 + q() * 0.5); g.strokeStyle = 'rgba(120,92,88,.5)'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(x + Math.cos(a) * d, y - r * 0.35 + Math.sin(a) * d, r * 0.2, a - 1, a + 1.4); g.stroke(); }
}
// me, in a black suit, seen from the thighs up. arm: 'wave', 'sill' or 'racket'
function anagh(g, x, t, { wave = 0, talk = 0, held = '', walk = 0 } = {}) {
  const bob = walk ? Math.abs(Math.sin(t * 9)) * 2.4 : Math.sin(t * 1.7) * 0.6, lean = walk * -2;
  g.save(); g.translate(x, 180 - bob); g.scale(0.88, 0.88); g.translate(0, -180);
  const suit = grad(g, -24, 0, 24, 0, '#1d1a26', '#0f0d15', '#121019', '#242030'), rim = 'rgba(255,214,150,.55)';
  // arm that rests on the sill
  line(g, [-20, 113, -28, 143, -19, 170], '#15121c', 11); line(g, [-25.5, 113, -33.4, 143, -26, 166], rim, 0.8); oval(g, -17, 173, 5.4, 3.8, SKIN); box(g, -25, 165, 12, 3, '#f1ece2', 1);
  // jacket, shirt, tie
  g.fillStyle = suit; g.beginPath(); g.moveTo(-7, 101); g.quadraticCurveTo(-23, 103, -25, 114); g.lineTo(-20, 190); g.lineTo(20, 190); g.lineTo(25, 114); g.quadraticCurveTo(23, 103, 7, 101); g.closePath(); g.fill();
  poly(g, [-8, 100, 8, 100, 1.5, 146, -1.5, 146], '#f3efe6'); poly(g, [-8, 100, 8, 100, 5, 108, -5, 108], 'rgba(120,80,70,.25)');
  box(g, -5, 90, 10, 13, SKIN2, 3); poly(g, [-5, 99, 5, 99, 0, 106], SKIN2);
  poly(g, [-7.5, 97, 0, 105, -5, 111], '#fffdf6'); poly(g, [7.5, 97, 0, 105, 5, 111], '#fffdf6');
  poly(g, [-2.6, 104.5, 2.6, 104.5, 1.8, 109, -1.8, 109], '#23202c'); poly(g, [-1.7, 109, 1.7, 109, 3.3, 138, 0, 144, -3.3, 138], '#1b1822');
  poly(g, [-8, 99, -14, 104, -12, 117, -15, 120, -1, 148, -3, 130], '#2a2635'); poly(g, [8, 99, 14, 104, 12, 117, 15, 120, 1, 148, 3, 130], '#2a2635');
  line(g, [0, 148, 0, 180], '#07060a', 1); dot(g, 2.6, 153, 1.1, '#4a4458'); dot(g, 2.6, 164, 1.1, '#4a4458'); poly(g, [12, 122, 18, 120.5, 18, 123, 12, 124.5], '#f3efe6');
  // head
  g.save(); g.translate(0, 82); g.rotate((lean + Math.sin(t * 0.9) * 1.2) * Math.PI / 180); g.translate(0, -82);
  oval(g, -11.6, 84, 2.4, 3.6, SKIN2); oval(g, 11.6, 84, 2.4, 3.6, SKIN);
  g.fillStyle = grad(g, -11, 0, 11, 0, '#a46d4a', '#c68c66', '#bd8460'); g.beginPath(); g.moveTo(-11.4, 76); g.bezierCurveTo(-11.8, 90, -7, 97.5, 0, 97.5); g.bezierCurveTo(7, 97.5, 11.8, 90, 11.4, 76); g.closePath(); g.fill();
  const blink = (t % 4.3) < 0.13 && t > 1;
  for (const k of [-1, 1]) { line(g, [k * 7.2, 79.3, k * 5, 78.2, k * 2.6, 78.7], '#1b1210', 1.5); if (blink) line(g, [k * 6.4, 83, k * 3.2, 83], '#2a1812', 1); else { oval(g, k * 4.8, 83, 2.2, 1.5, '#f6efe6'); dot(g, k * 4.8, 83, 1.35, '#24130d'); } }
  line(g, [0.4, 84, 1.2, 88, -0.8, 88.4], 'rgba(110,62,40,.7)', 0.8);
  const open = talk ? Math.max(0, Math.sin(t * 11) * Math.sin(t * 3.1)) * 1.8 : 0;
  if (open > 0.5) oval(g, 0, 92, 2.8, open, '#5a2620'); else { g.strokeStyle = '#7a3a2c'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-3.4, 91.2); g.quadraticCurveTo(0, 93.6, 3.6, 91); g.stroke(); }
  curls(g, 0, 79, 12);
  g.restore();
  // the other arm: up for a wave, or down on the sill
  const e = ease(wave), sw = Math.sin(t * 8.5) * 5 * e;
  const ex = lerp(28, 35, e), ey = lerp(143, 129, e), hx = lerp(19, 41 + sw, e), hy = lerp(171, 99, e);
  line(g, [20, 113, ex, ey, hx, hy], '#15121c', 11); line(g, [25.5, 112, ex + 5.4, ey + e * 3, hx + 5.2, hy], rim, 0.8);
  const ux = hx - ex, uy = hy - ey, ul = Math.hypot(ux, uy), nx = hx + (ux / ul) * 7, ny = hy + (uy / ul) * 7;
  line(g, [hx, hy, hx + ux / ul * 2, hy + uy / ul * 2], '#f1ece2', 9);
  if (held === 'racket') { racket(g, nx, ny + 3, 0.95, 0.25 + Math.sin(t * 2) * 0.05); dot(g, nx, ny, 4.6, SKIN); }
  else if (e > 0.5) { dot(g, nx, ny, 4.8, SKIN); for (let i = -1.5; i <= 1.5; i++) line(g, [nx + i * 2, ny - 2, nx + i * 3 + sw * 0.15, ny - 9 + Math.abs(i)], SKIN, 2.1); line(g, [nx - 3, ny, nx - 7.5, ny - 3], SKIN, 2.1); }
  else oval(g, hx - 1, hy + 2.5, 5.4, 3.8, SKIN);
  g.restore();
}
// someone else in the room
function friend(g, x, y, s, top, hair, kind, t) {
  g.save(); g.translate(x, y + Math.sin(t * 1.5 + x) * 0.7); g.scale(s, s);
  g.fillStyle = top; g.beginPath(); g.moveTo(-20, 46); g.quadraticCurveTo(-20, 15, -7, 13); g.lineTo(7, 13); g.quadraticCurveTo(20, 15, 20, 46); g.fill(); line(g, [-19.4, 40, -17, 20, -8, 14], 'rgba(255,214,150,.45)', 1);
  const skin = kind === 1 ? '#8d5a3c' : '#d3a07e';
  if (kind === 2) { box(g, -12, -10, 24, 28, hair, 11); }
  box(g, -4, 7, 8, 9, skin, 3); oval(g, 0, 0, 10, 11.5, skin);
  if (kind === 2) { g.fillStyle = hair; g.beginPath(); g.ellipse(0, -3.4, 11.4, 9.6, 0, Math.PI, TAU); g.quadraticCurveTo(5, -6, -1, -7); g.quadraticCurveTo(-7, -5, -11.4, -2); g.fill(); }
  else { g.fillStyle = hair; g.beginPath(); g.ellipse(0, -3, 11, 10.5, 0, Math.PI, TAU); g.quadraticCurveTo(4, -5, -11, -3); g.fill(); g.strokeStyle = '#1b1520'; g.lineWidth = 1; for (const k of [-4.4, 4.4]) { g.beginPath(); g.arc(k, 1, 3.1, 0, TAU); g.stroke(); } }
  for (const k of [-4.2, 4.2]) dot(g, k, 1, 1.2, '#24130d'); g.strokeStyle = '#7a3a2c'; g.lineWidth = 1.1; g.beginPath(); g.arc(0, 4, 3.4, 0.35, Math.PI - 0.35); g.stroke();
  g.restore();
}

/* ---------- the eight rooms, in the same order as answers.js ----------
   draw = things that never move (drawn once), live = things that move, front = things on the sill in front of me */
const side = (hw) => Math.min(hw - 25, 78); // where the main props go, left and right of me
const ROOMS = [
  { // why hire a first-year: two finalist trophies, books and late work
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#8a4f45', '#5d343a', '#8a5636', '#4a2b34');
      // string lights
      g.strokeStyle = '#2a161c'; g.lineWidth = 0.9; g.beginPath(); for (let i = 0; i <= 60; i++) { const u = i / 60; g.lineTo((u * 2 - 1) * (hw - 14), 16 + Math.abs(Math.sin(u * Math.PI * 3)) * 11); } g.stroke();
      for (let i = 1; i < 18; i++) { const u = i / 18, x = (u * 2 - 1) * (hw - 14), y = 18 + Math.abs(Math.sin(u * Math.PI * 3)) * 11; glow(g, x, y, 10, '255,190,90', 0.5); dot(g, x, y, 1.6, '#ffe2a0'); }
      shelf(g, -s - 20, 84, 44); books(g, -s - 17, 84, 7, 5); shelf(g, s - 22, 72, 44); books(g, s - 18, 72, 4, 12); plant(g, s + 13, 72, 0.7);
      if (far) { box(g, -s + 32, 42, 26, 32, '#3a2119'); box(g, -s + 34, 44, 22, 28, '#f0e2c4'); poly(g, [-s + 45, 50, -s + 52, 64, -s + 38, 64], '#c24434'); plant(g, hw - 26, 158, 1.6); }
      table(g, -hw + 10, -hw + 64, 128); box(g, -s - 14, 110, 28, 17, '#3c3c52', 2); box(g, -s - 12, 112, 24, 13, '#9fd0ff'); for (let i = 0; i < 4; i++) box(g, -s - 10, 114 + i * 2.8, 8 + ((i * 7) % 11), 1.2, i % 2 ? '#2a5a8a' : '#1e7a4c'); glow(g, -s, 118, 30, '130,190,255', 0.25);
    },
    front(g, hw) { const s = side(hw); trophy(g, s - 5, 179, 1.3); trophy(g, s + 21, 179, 0.95); trophy(g, -s - 4, 179, 1.05); },
  },
  { // the hardest fix: a barrel of oil, and prices with a gap in them
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#2f5a5e', '#21424a', '#4d3f3c', '#1b343b');
      // big wall screen: oil prices as dots, with some missing, and the flat "no change" line
      const w = far ? 96 : 62, x = hw - 18 - w; box(g, x - 3, 21, w + 6, 52, '#0b0a10', 2); box(g, x, 24, w, 46, '#0a1420'); glow(g, x + w / 2, 47, 58, '90,170,255', 0.2);
      line(g, [x + 4, 51, x + w - 4, 51], 'rgba(255,255,255,.35)', 0.8); let px = null;
      for (let i = 0; i < 15; i++) { const X = x + 5 + (i * (w - 10)) / 14, Y = 48 - i * 0.5 + Math.sin(i * 1.3) * 8, gone = i === 5 || i === 6 || i === 10; if (gone) { g.setLineDash([1.6, 1.8]); g.strokeStyle = RED; g.lineWidth = 1; g.beginPath(); g.arc(X, Y, 2.6, 0, TAU); g.stroke(); g.setLineDash([]); px = null; continue; } if (px) line(g, [...px, X, Y], GOLD, 1.4); dot(g, X, Y, 1.9, GOLD); px = [X, Y]; }
      box(g, -hw + 20, 30, 34, 42, '#e9e0d0'); box(g, -hw + 20, 30, 34, 8, '#c24434'); for (let i = 0; i < 20; i++) if (![6, 7, 13].includes(i)) box(g, -hw + 23 + (i % 5) * 6, 42 + ((i / 5) | 0) * 7, 4, 4, 'rgba(60,50,88,.55)');
      pendant(g, far ? -28 : -14, 14); if (far) { shelf(g, -hw + 20, 100, 44); books(g, -hw + 22, 100, 8, 9); }
    },
    front(g, hw) {
      const x = -side(hw) - 2; // the barrel
      g.fillStyle = grad(g, x - 20, 0, x + 20, 0, '#1a4a36', '#3f9a68', '#256546', '#0f2e22'); g.beginPath(); g.roundRect(x - 20, 118, 40, 66, 4); g.fill(); oval(g, x, 119, 20, 5, '#4fae78'); oval(g, x, 119, 16.5, 3.6, '#163d2d'); oval(g, x + 6, 119, 3, 1.1, '#0a1f17');
      for (const y of [137, 158]) { box(g, x - 21, y, 42, 3, grad(g, x - 21, 0, x + 21, 0, '#17402f', '#6cc594', '#17402f')); }
      g.fillStyle = GOLD; g.beginPath(); g.moveTo(x, 141); g.quadraticCurveTo(x + 7, 149, x + 5, 153); g.arc(x, 152, 5, 0.2, Math.PI - 0.2); g.quadraticCurveTo(x - 7, 149, x, 141); g.fill();
      const q = side(hw); box(g, q - 20, 171, 42, 9, '#3a2c48', 2); box(g, q - 16, 138, 34, 34, '#e9e0d0', 1); box(g, q - 13, 142, 24, 1.6, '#7a7090'); box(g, q - 13, 147, 27, 1.6, '#7a7090'); box(g, q - 13, 152, 18, 1.6, '#7a7090'); g.strokeStyle = GREEN; g.lineWidth = 2.6; g.beginPath(); g.moveTo(q - 9, 162); g.lineTo(q - 4, 167); g.lineTo(q + 8, 156); g.stroke();
    },
  },
  { // how much was AI: a robot at the keyboard
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#3c3468', '#2a2450', '#473350', '#211c3c');
      const w = far ? 78 : 50, x = -hw + 18; box(g, x - 3, 24, w + 6, 58, '#0b0a10', 2); box(g, x, 27, w, 52, '#0c1022'); const r = rng(4);
      for (let i = 0; i < 9; i++) { const c = ['#8f86e0', '#4fc07a', '#ffc95a', '#6fb6ff'], a = (i % 3) * 5; box(g, x + 4 + a, 31 + i * 5.2, 8 + r() * 12, 1.8, c[(r() * 4) | 0]); box(g, x + 6 + a + 18, 31 + i * 5.2, r() * (w - 44) + 6, 1.8, 'rgba(210,215,240,.5)'); } glow(g, x + w / 2, 52, 56, '120,130,255', 0.25);
      // notes with ideas and a bulb
      [[0, 30, '#ffe08a'], [17, 36, '#f4a6a0'], [4, 50, '#a8dcb8']].forEach(([a, y, c], i) => { g.save(); g.translate(s - 14 + a, y); g.rotate((i - 1) * 0.07); box(g, 0, 0, 14, 14, c); line(g, [3, 4, 11, 4], 'rgba(40,20,50,.5)', 0.8); line(g, [3, 7.5, 9, 7.5], 'rgba(40,20,50,.5)', 0.8); g.restore(); });
      if (far) { shelf(g, hw - 66, 92, 46); books(g, hw - 63, 92, 9, 31); }
    },
    live(g, hw, t) {
      const x = side(hw) - 1, y = 148 + Math.sin(t * 2) * 1.2, look = Math.sin(t * 0.8) * 2; // the robot
      box(g, x - 15, y - 6, 30, 42, grad(g, x - 15, 0, x + 15, 0, '#8d8fae', '#d8daee', '#9a9cbc'), 6); box(g, x - 9, y + 2, 18, 11, '#1b1a30', 2); for (let i = 0; i < 4; i++) box(g, x - 7 + i * 4, y + 11 - 3 - Math.abs(Math.sin(t * 3 + i)) * 5, 2.4, 3 + Math.abs(Math.sin(t * 3 + i)) * 5, GREEN);
      box(g, x - 3, y - 12, 6, 7, '#6a6c8a'); box(g, x - 18, y - 40, 36, 29, grad(g, 0, y - 40, 0, y - 11, '#eceefb', '#a9abc8'), 9); box(g, x - 14, y - 35, 28, 18, '#15142a', 6);
      for (const k of [-6, 6]) { glow(g, x + k + look, y - 26, 9, '120,230,255', 0.5); (t % 3.7) < 0.14 && t > 0.2 ? box(g, x + k + look - 3, y - 26.6, 6, 1.4, '#9ff0ff') : oval(g, x + k + look, y - 26, 2.7, 3.4, '#9ff0ff'); }
      line(g, [x, y - 40, x, y - 49], '#a9abc8', 1.8); dot(g, x, y - 50, 3, GOLD); glow(g, x, y - 50, 12, '255,194,26', 0.3 + 0.2 * Math.sin(t * 4));
      line(g, [x - 15, y, x - 22, y + 14, x - 14, y + 25], '#8d8fae', 5); line(g, [x + 15, y, x + 21, y + 13, x + 12, y + 25], '#8d8fae', 5);
    },
    front(g, hw) { const s = side(hw); box(g, s - 20, 173, 40, 5, '#2b2a40', 1.5); for (let i = 0; i < 9; i++) box(g, s - 17 + i * 4, 174.2, 2.8, 1.6, '#8f90ac'); const x = -s; poly(g, [x - 17, 146, x + 15, 146, x + 18, 174, x - 14, 174], grad(g, 0, 146, 0, 174, '#9a9cb8', '#54546e')); dot(g, x + 1, 160, 3.4, GOLD); box(g, x - 19, 174, 42, 4, '#b4b6cc', 1); },
  },
  { // when can you start: a packed suitcase and a date with a ring around it
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#8b6a45', '#5f4636', '#6f4430', '#4b3630');
      // calendar page for April
      const x = s - 19; box(g, x + 2, 29, 38, 46, 'rgba(0,0,0,.3)'); box(g, x, 26, 38, 46, '#f4ecda'); box(g, x, 26, 38, 12, '#c24434'); g.fillStyle = '#fff6e6'; g.font = '700 8.5px "Schibsted Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText('APRIL', x + 19, 35);
      for (let i = 0; i < 30; i++) { const X = x + 4 + ((i + 3) % 7) * 4.6, Y = 42 + (((i + 3) / 7) | 0) * 5.6; box(g, X, Y, 2.8, 2.8, i < 27 ? 'rgba(70,50,60,.35)' : 'rgba(70,50,60,.8)'); if (i < 26) line(g, [X, Y + 2.8, X + 2.8, Y], 'rgba(194,68,52,.75)', 0.6); }
      g.strokeStyle = '#1f7a4a'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x + 21, 65.6, 9, 4.6, -0.1, 0, TAU); g.stroke();
      // map with a route
      const m = far ? 66 : 44, a = -hw + 19; box(g, a, 28, m, 42, '#d9cba6'); g.save(); g.beginPath(); g.rect(a, 28, m, 42); g.clip(); oval(g, a + m * 0.3, 42, m * 0.3, 11, '#a9c09a', 0.3); oval(g, a + m * 0.78, 60, m * 0.3, 12, '#a9c09a', -0.3); g.setLineDash([2.4, 2]); g.strokeStyle = '#c24434'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(a + m * 0.2, 58); g.quadraticCurveTo(a + m * 0.45, 30, a + m * 0.8, 46); g.stroke(); g.setLineDash([]); g.restore(); dot(g, a + m * 0.8, 44, 2.6, '#c24434'); dot(g, a + m * 0.2, 58, 2, '#3a2a30');
      // coat and hook
      if (far) { box(g, hw - 42, 44, 22, 2.5, '#3a2420'); line(g, [hw - 31, 46, hw - 31, 52], '#c7b9a0', 1.4); poly(g, [hw - 38, 54, hw - 24, 54, hw - 19, 108, hw - 43, 108], '#2b3a52'); line(g, [hw - 31, 54, hw - 31, 108], '#1a2436', 1); }
      pendant(g, far ? 24 : 0, 12);
    },
    front(g, hw) {
      const x = -side(hw) - 1; line(g, [x - 7, 136, x - 7, 127, x + 7, 127, x + 7, 136], '#3a2018', 3);
      box(g, x - 23, 135, 46, 45, grad(g, 0, 135, 0, 180, '#c8703a', '#8c4322'), 5); for (const k of [-14, 10]) box(g, x + k, 135, 4, 45, '#6d3118'); box(g, x - 23, 153, 46, 1.6, '#5a2613'); for (const k of [-14, 10]) box(g, x + k - 0.6, 151, 5.2, 5.4, '#e8c069', 1);
      g.save(); g.translate(x + 2, 166); g.rotate(-0.18); box(g, -6, -5, 13, 9, '#f0e2c4', 1); g.restore(); dot(g, x - 4, 144, 4, '#3f9a5f');
      const q = side(hw); g.save(); g.translate(q, 172); g.rotate(-0.1); box(g, -19, -10, 38, 17, '#f4ecda', 1.5); box(g, -19, -10, 9, 17, '#3f9a5f', 1.5); line(g, [-5, -4, 13, -4], '#6a5a68', 1.4); line(g, [-5, 0, 7, 0], '#6a5a68', 1.4); g.restore();
    },
  },
  { // not good at yet: a fat C++ book and plenty of crumpled tries
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#45604a', '#2f4438', '#6a4a34', '#26352d');
      const w = far ? 74 : 50, x = -hw + 18; box(g, x - 3, 24, w + 6, 48, '#0b0a10', 2); box(g, x, 27, w, 42, '#160d14'); // an error on the screen
      for (let i = 0; i < 6; i++) box(g, x + 4 + (i % 3) * 4, 31 + i * 5, 12 + ((i * 13) % (w - 30)), 1.8, i === 3 ? RED : 'rgba(210,215,240,.45)'); box(g, x + 1, 44.5, w - 2, 5, 'rgba(221,70,50,.28)'); g.strokeStyle = RED; g.lineWidth = 1.4; g.beginPath(); g.arc(x + w - 9, 61, 4, 0, TAU); g.stroke(); line(g, [x + w - 11, 59, x + w - 7, 63], RED, 1.2); line(g, [x + w - 7, 59, x + w - 11, 63], RED, 1.2); glow(g, x + w / 2, 48, 46, '255,110,90', 0.14);
      shelf(g, s - 24, 76, 46); books(g, s - 21, 76, 8, 21); if (far) { plant(g, hw - 24, 157, 1.5); books(g, s - 20, 117, 7, 44); shelf(g, s - 24, 117, 46); }
      pendant(g, far ? 20 : 2, 12);
    },
    front(g, hw) {
      const x = side(hw) - 1; // the book stands up on the sill, with two lying under it
      box(g, x - 23, 173, 46, 7, '#b9873a', 1); box(g, x - 21, 166, 42, 7, '#4b3a6e', 1); box(g, x - 23, 174.6, 46, 1, 'rgba(255,240,200,.5)');
      box(g, x - 17, 119, 37, 47, '#e9e0d0', 1); box(g, x - 20, 118, 36, 48, grad(g, x - 20, 0, x + 16, 0, '#123c66', '#2f79bf', '#2767a6'), 2); box(g, x - 20, 118, 5, 48, 'rgba(0,0,0,.28)'); g.fillStyle = '#fff'; g.font = '700 14px "Schibsted Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText('C++', x + 0.5, 142); box(g, x - 9, 149, 19, 1.6, 'rgba(255,255,255,.6)'); box(g, x - 6, 153, 13, 1.6, 'rgba(255,255,255,.4)'); poly(g, [x + 7, 118, x + 12, 118, x + 12, 131, x + 9.5, 128, x + 7, 131], GOLD);
      const q = -side(hw), r = rng(8); [[q - 10, 173, 7], [q + 6, 174, 6], [q - 1, 163, 6]].forEach(([a, b, c]) => { const p = []; for (let i = 0; i < 9; i++) { const k = (i / 9) * TAU, d = c * (0.8 + r() * 0.35); p.push(a + Math.cos(k) * d, b + Math.sin(k) * d); } poly(g, p, '#e6ddcb'); line(g, [a - c * 0.5, b - 1, a, b + 1, a + c * 0.5, b - c * 0.4], 'rgba(90,70,90,.45)', 0.8); line(g, [a - 1, b + c * 0.5, a, b + 1], 'rgba(90,70,90,.45)', 0.8); });
      box(g, q + 15, 162, 9, 17, '#c9654a', 2); g.strokeStyle = '#c9654a'; g.lineWidth = 2; g.beginPath(); g.arc(q + 25, 170, 4, -1.4, 1.4); g.stroke();
    },
  },
  { // why quant and AI: a price chart on one side, a neural network on the other
    draw(g, hw) {
      const far = hw > 110; shell(g, hw, '#50305a', '#382244', '#57382f', '#2a1a34');
      const w = far ? 92 : 50, x = -hw + 18; box(g, x - 3, 23, w + 6, 66, '#0b0a10', 2); candles(g, x, 26, w, 60, far ? 13 : 7, 6); glow(g, x + w / 2, 56, 62, '90,220,150', 0.16);
      const X = hw - 18 - w; box(g, X - 3, 23, w + 6, 66, '#6a4326', 2); box(g, X, 26, w, 60, '#14231f');
      pendant(g, 0, 10);
    },
    live(g, hw, t) {
      const far = hw > 110, w = far ? 92 : 50, X = hw - 18 - w, cols = [3, 4, 4, 2], at = (c, i) => [X + 9 + (c * (w - 18)) / 3, 56 + (i - (cols[c] - 1) / 2) * 13.5];
      for (let c = 0; c < 3; c++) for (let i = 0; i < cols[c]; i++) for (let j = 0; j < cols[c + 1]; j++) line(g, [...at(c, i), ...at(c + 1, j)], `rgba(200,225,210,${0.16 + 0.3 * Math.max(0, Math.sin(t * 2.2 - c * 1.3 + i * 2 + j))})`, 0.7);
      for (let c = 0; c < 4; c++) for (let i = 0; i < cols[c]; i++) { const [a, b] = at(c, i), on = 0.5 + 0.5 * Math.sin(t * 2.2 - c * 1.3 + i * 2); glow(g, a, b, 9, '255,201,90', 0.5 * on); dot(g, a, b, 2.9, mix('#a9a08a', '#ffc95a', on)); }
    },
    front(g, hw) {
      const s = side(hw); box(g, s - 20, 140, 40, 28, '#0b0a10', 2); box(g, s - 18, 142, 36, 23, '#0d1326'); line(g, [s - 15, 160, s - 9, 155, s - 3, 157, s + 3, 149, s + 9, 151, s + 15, 145], GOLD, 1.6); box(g, s - 3, 168, 6, 7, '#17141e'); box(g, s - 11, 175, 22, 4, '#1d1a24', 1); glow(g, s, 153, 32, '255,200,90', 0.15);
      const q = -s; [14, 20, 27, 18].forEach((h, i) => { const c = i === 3 ? RED : GREEN, X = q - 17 + i * 10; line(g, [X + 3, 179 - h - 9, X + 3, 178], c, 1.2); box(g, X, 176 - h, 6.4, h, c, 1); }); box(g, q - 22, 176, 46, 4, '#3a2420', 1);
    },
  },
  { // on a team: friends around, and a board full of notes
    draw(g, hw) {
      const far = hw > 110; shell(g, hw, '#9a5f3c', '#6a4034', '#70482f', '#55332c');
      const w = far ? 120 : 82; box(g, -w / 2 - 3, 18, w + 6, 48, '#c7b9a0', 2); box(g, -w / 2, 21, w, 42, '#f0e9da');
      const c = ['#ffd45a', '#f4a6a0', '#a8dcb8', '#a9c8f0']; for (let i = 0; i < (far ? 15 : 8); i++) { const n = far ? 5 : 4, X = -w / 2 + 6 + (i % n) * ((w - 8) / n), Y = 24 + ((i / n) | 0) * (far ? 12.6 : 17); g.save(); g.translate(X + 5, Y + 5); g.rotate(((i * 37) % 7 - 3) * 0.025); box(g, -6, -5, 13, far ? 10 : 13, c[(i * 3 + ((i / n) | 0)) % 4]); line(g, [-3, -1.5, 4, -1.5], 'rgba(40,20,50,.45)', 0.8); line(g, [-3, 1.6, 2, 1.6], 'rgba(40,20,50,.45)', 0.8); g.restore(); }
      if (far) { plant(g, hw - 24, 156, 1.6); pendant(g, -hw + 46, 14); pendant(g, hw - 46, 14); }
    },
    live(g, hw, t) { const s = side(hw) - 5; if (hw > 110) friend(g, -s - 38, 104, 0.95, '#7d4a8a', '#1a1214', 2, t); friend(g, -s, 111, 1.16, '#3c7f78', '#2a1714', 1, t); friend(g, s, 111, 1.16, '#c2544a', '#3b2016', 2, t + 1); },
    front(g, hw) { const s = side(hw); box(g, -s - 21, 172, 42, 6, '#c9955a', 1); for (let i = 0; i < 3; i++) poly(g, [-s - 14 + i * 12, 172, -s - 4 + i * 12, 172, -s - 9 + i * 12, 164], i % 2 ? '#e8b23a' : '#e0703a'); box(g, s - 16, 158, 32, 18, '#7f819c', 2); dot(g, s, 167, 2.8, GREEN); box(g, s - 20, 176, 40, 3.4, '#a2a4bc', 1); },
  },
  { // off work: badminton and cricket
    held: 'racket',
    draw(g, hw) {
      const s = side(hw), far = hw > 110; shell(g, hw, '#2f6a58', '#214b42', '#a0693c', '#1a3a34');
      // painted court lines and a net along the back
      line(g, [-hw + 4, 168, hw - 4, 168], 'rgba(255,245,220,.5)', 1.4); line(g, [-hw + 26, 148, hw - 26, 148], 'rgba(255,245,220,.5)', 1.1);
      box(g, -hw + 20, 96, hw * 2 - 40, 3.4, '#f1e9dc'); for (let x = -hw + 20; x <= hw - 20; x += 6) line(g, [x, 99, x, 124], 'rgba(240,232,215,.3)', 0.6); for (let y = 105; y < 126; y += 6) line(g, [-hw + 20, y, hw - 20, y], 'rgba(240,232,215,.3)', 0.6);
      for (const k of [-1, 1]) line(g, [k * (hw - 20), 94, k * (hw - 20), 146], '#d9cbb8', 2.4);
      // team pennant and a shelf with the tournament cup
      poly(g, [-s - 20, 28, -s + 16, 36, -s - 20, 46], '#c24434'); poly(g, [-s - 20, 28, -s - 14, 29.4, -s - 14, 44.6, -s - 20, 46], GOLD); shelf(g, far ? -s + 26 : -s - 20, 78, 34); trophy(g, far ? -s + 43 : -s - 4, 78, 0.72);
      pendant(g, far ? 30 : 4, 10);
    },
    live(g, hw, t) { const p = (t * 0.45) % 1, far = hw > 110, x = far ? lerp(hw - 30, 62, p) : lerp(hw - 16, 30, p), y = 60 - Math.sin(p * Math.PI) * 32; shuttle(g, x, y, 0.95, -2.2 - p * 1.6 + 3.14); },
    front(g, hw) {
      const x = -side(hw); g.save(); g.translate(x - 4, 181); g.rotate(-0.16); // cricket bat and ball
      box(g, -8.5, -48, 17, 48, grad(g, -8, 0, 8, 0, '#b98a50', '#f0cf94', '#c89c60'), 4); line(g, [0, -45, 0, -4], 'rgba(120,80,40,.4)', 1); box(g, -2.8, -74, 5.6, 27, '#2a4f86', 2.4); for (let i = 0; i < 5; i++) line(g, [-2.6, -70 + i * 4.6, 2.6, -72 + i * 4.6], '#6d95cc', 0.8); box(g, -8.5, -22, 17, 7, '#c24434'); g.restore();
      dot(g, x + 18, 172, 7.4, '#a52a24'); g.strokeStyle = '#f4dcc8'; g.lineWidth = 1; g.setLineDash([1.4, 1.2]); g.beginPath(); g.arc(x + 11, 172, 8, -0.8, 0.8); g.stroke(); g.setLineDash([]); dot(g, x + 15.6, 168.8, 1.8, 'rgba(255,200,180,.5)');
    },
  },
];

/* ---------- my room, by the clock in Waterloo ---------- */
// rough sunrise and sunset in Waterloo for each month, as local clock time
const SUN = [[7.8, 17.2], [7.2, 17.9], [7.5, 19.5], [6.6, 20.1], [5.9, 20.7], [5.7, 21.1], [5.9, 21], [6.5, 20.4], [7.05, 19.5], [7.6, 18.6], [7.3, 16.9], [7.8, 16.8]];
const up = (a, b, v) => ease(clamp((v - a) / (b - a)));
// what the clock says, and what I am probably doing then. test = 'HH:MM' pretends it is another time
function clockIn(date, test) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(date).map((x) => [x.type, x.value]));
  let h = +p.hour, m = +p.minute; const t = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(test || ''); if (t) { h = +t[1]; m = +t[2]; }
  const weekend = p.weekday === 'Sat' || p.weekday === 'Sun', v = h + m / 60, [rise, set] = SUN[p.month - 1];
  // class weeks are roughly 5 January to 5 April and 8 September to 4 December
  const md = p.month * 100 + +p.day, term = (md >= 105 && md <= 405) || (md >= 908 && md <= 1204);
  const [mode, doing] = h >= 1 && h < 8 ? ['sleep', 'Probably asleep.'] : h === 8 ? ['up', 'Probably just up.'] : term && !weekend && h < 17 && h > 8 ? ['out', 'Probably in class.'] : h > 8 && h < 17 ? ['desk', 'Probably on a side project.'] : h === 17 || h === 18 ? ['out', 'Probably out getting dinner.'] : ['desk', term ? 'Probably studying.' : 'Probably on a side project.'];
  return { h, m, mode, doing, time: `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, day: up(rise - 0.6, rise + 0.8, v) * (1 - up(set - 0.9, set + 0.5, v)), warm: Math.max(0, 1 - Math.abs(v - rise) / 1.1, 1 - Math.abs(v - set) / 1.1) };
}
const homeAt = (hw) => ({ bx: -hw + 12, bw: Math.min(108, hw * 0.8), wx: Math.min(-hw + 96, -16), ww: 62, dx: Math.max(30, hw - 122), dw: 106 });
function home(g, hw, n) {
  const d = n.day, { bx, bw, wx, ww, dx, dw } = homeAt(hw), c = (a, b) => mix(a, b, d * 0.85);
  shell(g, hw, c('#4b3554', '#a99bb0'), c('#35253f', '#7d7189'), c('#6a4330', '#b07f55'), c('#2b1f35', '#8d8296'));
  // the window on the back wall, with the sky outside
  box(g, wx - 4, 20, ww + 8, 68, c('#1f1526', '#efe6da'), 1); g.save(); g.beginPath(); g.rect(wx, 24, ww, 60); g.clip();
  box(g, wx, 24, ww, 60, grad(g, 0, 24, 0, 84, mix(mix('#0b0918', '#6fa6dc', d), '#5a4a8a', n.warm * 0.5), mix(mix('#2a1546', '#a9cdec', d), '#d9785a', n.warm * 0.7), mix(mix('#5a2450', '#dcebf5', d), '#ffbf7a', n.warm * 0.85)));
  if (d < 0.4) { const r = rng(3); for (let i = 0; i < 16; i++) dot(g, wx + r() * ww, 25 + r() * 30, 0.5, `rgba(255,255,255,${0.7 - d})`); dot(g, wx + ww * 0.74, 36, 5, `rgba(250,240,215,${1 - d * 2})`); glow(g, wx + ww * 0.74, 36, 18, '220,215,255', 0.35 * (1 - d * 2)); }
  else { oval(g, wx + 16, 38, 12, 3.6, 'rgba(255,255,255,.75)'); oval(g, wx + 24, 35.6, 9, 3.4, 'rgba(255,255,255,.75)'); oval(g, wx + 50, 47, 10, 2.8, 'rgba(255,255,255,.6)'); }
  const r = rng(12); for (let x = wx - 2; x < wx + ww;) { const w = 6 + r() * 9, h = 12 + r() * 27; box(g, x, 84 - h, w, h, mix('#0d0915', '#7d87a3', d)); box(g, x, 84 - h, w, 1, r() < 0.5 ? 'rgba(79,192,122,.8)' : 'rgba(221,70,50,.8)'); for (let y = 87 - h; y < 83; y += 3.6) for (let X = x + 1.6; X < x + w - 1.6; X += 3) if (r() < 0.36 * (1 - d * 0.7)) box(g, X, y, 1.4, 1.6, d > 0.5 ? '#dfe9f5' : '#e0a64c'); x += w + 0.6; }
  g.restore(); const fr = c('#1f1526', '#efe6da'); box(g, wx + ww / 2 - 1.2, 24, 2.4, 60, fr); box(g, wx, 50, ww, 2, fr); box(g, wx - 7, 87, ww + 14, 3.6, c('#3a2a40', '#fff8ee'));
  for (const k of [0, 1]) for (let i = 0; i < 4; i++) box(g, (k ? wx + ww + 1 : wx - 15) + i * 3.6, 17, 3.7, 84 - (i % 2) * 2, i % 2 ? c('#31506a', '#6f9cc0') : c('#3d6280', '#86b2d4'), 1.5); box(g, wx - 18, 15.4, ww + 36, 2.2, c('#8a6a3c', '#c79a55'));
  // racket and a picture over the bed
  if (wx - bx > 66) { racket(g, bx + 20, 88, 0.95, 0.5); }
  // bed
  box(g, bx, 104, 7, 60, c('#3a241c', '#8a5a3a'), 2); box(g, bx, 142, bw, 16, c('#4a2e22', '#9a6844'), 2); box(g, bx + bw - 6, 128, 6, 38, c('#3a241c', '#8a5a3a'), 2); box(g, bx + 5, 126, bw - 10, 18, c('#b9b0c4', '#f6f2ea'), 4); oval(g, bx + 21, 124, 14, 6.4, c('#d4cbdc', '#ffffff'));
  if (n.mode !== 'sleep') { g.fillStyle = c('#a8433f', '#d0605a'); g.beginPath(); g.moveTo(bx + 34, 146); g.lineTo(bx + 34, 126); g.quadraticCurveTo(bx + 42, 119, bx + 56, 121); g.lineTo(bx + bw - 9, 121); g.quadraticCurveTo(bx + bw - 4, 124, bx + bw - 5, 150); g.lineTo(bx + 36, 150); g.fill(); for (let i = 1; i < 5; i++) line(g, [bx + 34 + i * ((bw - 42) / 5), 122, bx + 34 + i * ((bw - 42) / 5), 149], 'rgba(255,230,190,.25)', 1); box(g, bx + 34, 126, 7, 22, c('#d8a24a', '#f0c674')); }
  // desk with a screen, lamp and books
  box(g, dx, 126, dw, 5.5, c('#9a6a42', '#c79263')); box(g, dx, 131.5, dw, 4, c('#54361f', '#8a5f3e')); box(g, dx + 5, 135, 5, 40, c('#2d1d14', '#6f4a30')); box(g, dx + dw - 10, 135, 5, 40, c('#2d1d14', '#6f4a30'));
  box(g, dx + 24, 84, 54, 36, '#0b0a10', 2); box(g, dx + 47, 120, 8, 5, '#15131b'); box(g, dx + 38, 124, 26, 2.4, '#1d1a24'); box(g, dx + 26.5, 86.5, 49, 31, '#10101a'); books(g, dx + 82, 126, 4, 15); line(g, [dx + 10, 125, dx + 5, 106, dx + 15, 96], '#14121a', 2.2); poly(g, [dx + 11, 91, dx + 22, 96, dx + 17, 105, dx + 7, 98], '#b9861f');
  // wall clock showing the real time
  const X = dx + dw - 20, Y = 46; dot(g, X, Y + 1, 13.4, 'rgba(0,0,0,.3)'); dot(g, X, Y, 13, c('#1a1220', '#3a2a40')); dot(g, X, Y, 11, c('#d8cdbb', '#fffaf0')); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; dot(g, X + Math.cos(a) * 9, Y + Math.sin(a) * 9, i % 3 ? 0.6 : 1.1, '#3a2a40'); }
  const ha = ((n.h % 12) + n.m / 60) / 12 * TAU - Math.PI / 2, ma = (n.m / 60) * TAU - Math.PI / 2; line(g, [X, Y, X + Math.cos(ha) * 5.4, Y + Math.sin(ha) * 5.4], '#241826', 1.9); line(g, [X, Y, X + Math.cos(ma) * 8.4, Y + Math.sin(ma) * 8.4], '#241826', 1.2); dot(g, X, Y, 1.3, '#c24434');
  if (hw > 190) { plant(g, 0, 156, 1.7); shelf(g, 30, 70, 50); books(g, 33, 70, 9, 52); }
  // daylight falling across the floor, or moonlight
  if (n.mode !== 'desk' || d > 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; const q = d > 0.3 ? `255,236,190` : '150,150,255', a = d > 0.3 ? 0.3 * d : 0.13; poly(g, [wx + 10, FY, wx + ww + 12, FY, wx + ww + 40, 176, wx + 24, 176], `rgba(${q},${a})`); poly(g, [wx, 92, wx + ww, 92, wx + ww + 12, FY, wx + 10, FY], `rgba(${q},${a * 0.22})`); g.restore(); }
}
function homeLive(g, hw, n, t) {
  const { bx, bw, dx } = homeAt(hw), chair = (y) => { box(g, dx + 36, y, 32, 32, '#1a1524', 9); box(g, dx + 49, y + 31, 6, 15, '#0e0c14'); line(g, [dx + 36, y + 50, dx + 52, y + 45, dx + 68, y + 50], '#0e0c14', 3); };
  if (n.mode === 'desk') {
    const X = dx + 26.5; box(g, X, 86.5, 49, 31, '#07121a'); candles(g, X, 86.5, 49, 31, 9, 18); box(g, X + 45, 98 + Math.sin(t * 2) * 3, 2.2, 7, GREEN); glow(g, X + 24, 102, 62, '110,170,255', 0.2);
    if (n.day < 0.5) { glow(g, dx + 16, 104, 54, '255,200,100', 0.6); g.save(); g.globalCompositeOperation = 'lighter'; poly(g, [dx + 8, 101, dx + 19, 105, dx + 44, 126, dx - 2, 126], 'rgba(255,205,110,.2)'); g.restore(); }
    const b = Math.sin(t * 1.4) * 0.7, x = dx + 52; // me from behind, in a hoodie at this hour
    g.fillStyle = '#2b3a5a'; g.beginPath(); g.moveTo(x - 22, 170); g.quadraticCurveTo(x - 23, 126 + b, x - 8, 122 + b); g.lineTo(x + 8, 122 + b); g.quadraticCurveTo(x + 23, 126 + b, x + 22, 170); g.fill(); line(g, [x - 21, 145, x - 19, 131 + b, x - 9, 123 + b], 'rgba(255,214,150,.6)', 1.2);
    line(g, [x - 19, 136, x - 25, 148, x - 15, 130 + Math.sin(t * 12) * 0.7], '#2b3a5a', 7); line(g, [x + 19, 136, x + 25, 148, x + 15, 130 - Math.sin(t * 12) * 0.7], '#2b3a5a', 7);
    box(g, x - 5, 112 + b, 10, 12, SKIN2, 3); oval(g, x - 11.4, 107 + b, 2.2, 3.4, SKIN); oval(g, x + 11.4, 107 + b, 2.2, 3.4, SKIN); curls(g, x, 104 + b, 11.5, true); g.strokeStyle = 'rgba(160,205,255,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(x, 100 + b, 14, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); chair(143);
  } else chair(128);
  if (n.mode === 'up') { g.save(); g.translate(Math.min(dx - 8, 24), 30); g.scale(0.84, 0.84); anagh(g, 0, t, { wave: 0 }); g.restore(); }
  if (n.mode === 'sleep') {
    const b = Math.sin(t * 1.3) * 1.3, e = bx + bw; // asleep under the blanket, breathing slowly
    g.save(); g.translate(bx + 25, 117); g.rotate(-1.25); oval(g, 0, 2, 8.5, 9.6, SKIN); curls(g, 0, 0, 9.4); line(g, [-5, 3.5, -2, 4], '#1b1210', 1); line(g, [2, 4, 5, 3.5], '#1b1210', 1); g.restore();
    g.fillStyle = '#b04a45'; g.beginPath(); g.moveTo(bx + 31, 150); g.quadraticCurveTo(bx + 30, 110 - b, bx + 52, 108 - b); g.quadraticCurveTo(e - 34, 106 - b, e - 24, 112); g.quadraticCurveTo(e - 12, 106, e - 6, 124); g.lineTo(e - 5, 151); g.fill(); line(g, [bx + 48, 112 - b, bx + 54, 149], 'rgba(0,0,0,.2)', 1.2); line(g, [e - 32, 114, e - 38, 149], 'rgba(0,0,0,.2)', 1.2); g.strokeStyle = '#e0aa55'; g.lineWidth = 5; g.beginPath(); g.moveTo(bx + 33.5, 147); g.quadraticCurveTo(bx + 33, 116 - b, bx + 48, 111.4 - b); g.stroke();
    box(g, -hw, 0, hw * 2, RH, `rgba(9,7,32,${0.62 - n.day * 0.4})`);
    glow(g, bx + 40, 112, 46, '150,150,255', 0.16); g.textAlign = 'center';
    for (let i = 0; i < 3; i++) { const k = (t * 0.22 + i / 3 + 0.12) % 1; g.font = `600 ${7 + k * 7}px "Schibsted Grotesk",sans-serif`; g.fillStyle = `rgba(214,208,255,${Math.sin(k * Math.PI) * 0.8})`; g.fillText('z', bx + 38 + k * 20, 101 - k * 32); }
  }
}

/* ---------- the building ---------- */
const CURTAINS = ['#a8524a', '#4a8a84', '#7a68b8', '#c0894a', '#5f9468', '#a2568a', '#c26a44', '#4b86a0'], BLINDS = [1, 4, 6];
export function createWindows(canvas, { still = false } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, bg = null, B = null, all = true, lastT = null, opened = -1, near = -1, now = clockIn(new Date()), lastBlink = -1;
  const wins = [...Array(9)].map((_, i) => ({ i, light: 0, curtain: 1, hover: 0, seen: false, since: 0, home: i === 8, dirty: true }));

  function resize(w, h) { W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); all = true; }

  // spots: for each window { x, y, w, h, foot } where foot is the bottom of the text under it
  function place(spots) {
    const xs = [...new Set(spots.slice(0, 8).map((p) => p.x))].sort((a, b) => a - b), pad = xs[1] ? clamp((xs[1] - xs[0] - spots[0].w) / 2 - 1, 6, 24) : 24; // never draw into the next window
    spots.forEach((p, i) => { const q = wins[i], keep = q.w === p.w && q.h === p.h && q.pic && q.dpr === dpr; Object.assign(q, p, { pad, hw: (p.w / p.h) * RH / 2, k: p.h / RH, dpr }); if (!keep) paintRoom(q); });
    build(); all = true;
  }
  // the parts of a room that never move are drawn once
  function paintRoom(q) { const [c, g] = layer(q.w, q.h, dpr); g.translate(q.w / 2, 0); g.scale(q.k, q.k); q.home ? home(g, q.hw, now) : ROOMS[q.i].draw(g, q.hw); q.pic = c; q.dirty = true; }

  function build() {
    const [c, g] = layer(W, H, dpr); bg = c; const r = rng(21), a = wins[0], z = wins[8];
    const left = Math.min(...wins.map((q) => q.x)), right = Math.max(...wins.map((q) => q.x + q.w)), m = Math.min(left * 0.82, 124), x0 = left - m, x1 = right + m, bw = x1 - x0;
    const attic = Math.min(78, a.y * 0.36), roof = a.y - attic, base = z.foot + 14, street = H - 34;
    const cols = [...new Set(wins.slice(0, 8).map((q) => q.x))].sort((p, q) => p - q), rows = [...new Set(wins.map((q) => q.y))].sort((p, q) => p - q);
    B = { roof, ax: x0 + bw * 0.66, ay: 12 };
    // haze behind the roof, then darker neighbours on both sides
    g.save(); g.translate(W / 2, roof + 20); g.scale(W / 260, 1); const hz = g.createRadialGradient(0, 0, 0, 0, 0, roof * 0.95); hz.addColorStop(0, 'rgba(120,48,118,.5)'); hz.addColorStop(0.5, 'rgba(70,34,104,.26)'); hz.addColorStop(1, 'rgba(50,24,90,0)'); g.fillStyle = hz; g.fillRect(-140, -roof, 280, roof * 2); g.restore();
    for (let i = 0; i < W / 16; i++) dot(g, r() * W, 6 + r() * (roof - 20), 0.5 + r() * 0.5, `rgba(235,225,255,${0.15 + r() * 0.5})`);
    const tower = (x, w, top) => {
      box(g, x, top, w, street - top, grad(g, 0, top, 0, street, '#151026', '#0b0814')); const col = r() < 0.6 ? GREEN : RED; box(g, x, top, w, 1.5, col); glow(g, x + w / 2, top, w * 0.6, col === GREEN ? '79,192,122' : '221,70,50', 0.14); line(g, [x + w / 2, top, x + w / 2, top - 30 - r() * 30], '#3f3560', 1.2);
      for (let y = top + 14; y < street - 14; y += 19) for (let X = x + 8; X < x + w - 12; X += 15) { const on = r() < 0.17; box(g, X, y, 7, 10, on ? (r() < 0.8 ? '#a8742e' : '#5d54a0') : '#1b1531'); }
    };
    for (let x = x0 - 12; x > -60;) { const w = 54 + r() * 60; x -= w; tower(x, w - 5, roof + 60 + r() * (H * 0.4)); } for (let x = x1 + 12; x < W + 20;) { const w = 54 + r() * 60; tower(x, w - 5, roof + 60 + r() * (H * 0.4)); x += w; }
    // the wall, with faint bricks
    box(g, x0, roof, bw, street - roof, grad(g, x0, 0, x1, 0, '#211838', '#1a132d', '#150f25', '#1b1430'));
    for (let y = roof + 6, n = 0; y < street; y += 7, n++) { box(g, x0, y, bw, 0.7, 'rgba(6,4,14,.34)'); for (let x = x0 + (n % 2) * 9; x < x1 - 16; x += 18) if (r() < 0.14) box(g, x, y + 0.7, 17, 6.3, r() < 0.5 ? 'rgba(150,120,190,.06)' : 'rgba(0,0,0,.16)'); }
    // attic: a row of small neighbour windows under the roof
    const sw = (x, y, w, h, p) => { box(g, x - 2.5, y - 2.5, w + 5, h + 5, '#0c0916'); const on = r() < p, cool = r() < 0.2; box(g, x, y, w, h, on ? grad(g, 0, y, 0, y + h, cool ? '#6d63b8' : '#d3953f', cool ? '#332a5e' : '#6f3d24') : grad(g, x, y, x + w, y + h, '#2a2348', '#120e20')); if (on) { glow(g, x + w / 2, y + h / 2, w * 1.5, cool ? '130,110,230' : '255,170,70', 0.13); if (r() < 0.6) box(g, x, y, w * 0.4, h, 'rgba(40,14,22,.5)'); } box(g, x + w / 2 - 0.7, y, 1.4, h, '#0c0916'); box(g, x, y + h * 0.4, w, 1.2, '#0c0916'); box(g, x - 4, y + h + 3, w + 8, 2.4, '#372b52'); };
    const n = Math.max(6, Math.round((right - left) / 62)), ah = Math.min(30, attic - 40); if (ah > 14) for (let i = 0; i < n; i++) sw(left + ((right - left) * (i + 0.5)) / n - 9, roof + 16, 18, ah, 0.2);
    // ledges between the floors
    const ledge = (y) => { box(g, x0 - 3, y, bw + 6, 6, grad(g, 0, y, 0, y + 6, '#4a3a68', '#2a2042')); box(g, x0 - 3, y, bw + 6, 1, 'rgba(255,214,170,.28)'); box(g, x0, y + 6, bw, 9, grad(g, 0, y + 6, 0, y + 15, 'rgba(0,0,0,.42)', 'rgba(0,0,0,0)')); };
    rows.forEach((y, i) => { const above = i ? Math.max(...wins.filter((q) => q.y === rows[i - 1]).map((q) => q.foot)) : y - 24; ledge(i ? (above + y) / 2 - 8 : y - 24); });
    // narrow stair windows or a drainpipe between the columns
    for (let i = 1; i < cols.length; i++) { const gl = cols[i - 1] + a.w, gw = cols[i] - gl, x = gl + gw / 2; if (gw > 44) rows.forEach((y, k) => { const q = wins.find((v) => v.y === y); if (!q.home) { sw(x - 6, y + q.h * 0.16, 12, 40, 0.24); sw(x - 6, y + q.h * 0.62, 12, 40, 0.24); } }); else { const end = Math.max(...wins.slice(0, 8).map((q) => q.foot)); box(g, x - 1.5, a.y - 16, 3, end - a.y + 8, '#31264a'); box(g, x - 1.5, a.y - 16, 1, end - a.y + 8, '#57487a'); for (let y = a.y + 20; y < end - 10; y += 90) box(g, x - 3.5, y, 7, 3, '#40335c'); } }
    // fire escape on the right: landings with rails, and stairs (or just a ladder when there is little room)
    const fw = m - 14, fx = right + 9; if (fw > 8) {
      const iron = '#5a4c7c', dim = '#3c3058', lands = rows.map((y) => y + a.h * 0.86), top = roof + 14; let prev = null;
      if (fw > 38) { let f = 1; lands.forEach((y) => { if (prev != null) { const turns = Math.max(2, Math.round((y - prev) / 92)), rise = (y - prev) / turns; for (let n = 0; n < turns; n++, f = -f) { const a0 = prev + n * rise, b0 = a0 + rise, p0 = f > 0 ? fx + 8 : fx + fw - 8, p1 = f > 0 ? fx + fw - 8 : fx + 8; for (let k = 1; k < 10; k++) { const X = lerp(p0, p1, k / 10), Y = lerp(a0, b0, k / 10); line(g, [X - 3.5, Y, X + 3.5, Y], dim, 1.5); } line(g, [p0 - 3.5, a0, p1 - 3.5, b0], dim, 1.5); line(g, [p0 + 3.5, a0, p1 + 3.5, b0], dim, 1.5); line(g, [p0, a0 - 15, p1, b0 - 15], iron, 1.3); if (n < turns - 1) { box(g, f > 0 ? p1 - 9 : p1 - 8, b0, 17, 2.6, '#4a3d6a'); line(g, [p1 + f * 8, b0, p1 + f * 8, b0 - 17], iron, 1.3); } } } prev = y; }); }
      else { for (const o of [0.2, 0.8]) line(g, [fx + fw * o, top, fx + fw * o, base + 24], iron, 1.6); for (let y = top + 6; y < base + 22; y += 9) line(g, [fx + fw * 0.2, y, fx + fw * 0.8, y], dim, 1.4); }
      lands.forEach((y) => { box(g, fx, y, fw, 3.4, '#4a3d6a'); box(g, fx, y, fw, 1, 'rgba(255,214,170,.3)'); if (fw > 20) { box(g, fx, y - 24, fw, 1.6, iron); for (let x = fx; x <= fx + fw; x += Math.max(6, fw / 9)) box(g, x, y - 24, 1.1, 24, dim); } line(g, [fx + 2, y + 3, fx + 2, y + 13, fx + Math.min(fw, 16), y + 3], dim, 1.4); });
      if (fw > 38) { for (const o of [10, 20]) line(g, [fx + o, lands.at(-1), fx + o, base + 52], iron, 1.5); for (let y = lands.at(-1) + 9; y < base + 52; y += 9) line(g, [fx + 10, y, fx + 20, y], dim, 1.3); plant(g, fx + fw - 12, lands[0], 0.72); }
    }
    // small dark windows on the left edge
    if (m > 46) for (let y = a.y + 6; y < base - 46; y += 84) sw(x0 + (m - 22) / 2 - 8, y, 20, 32, 0.22); else box(g, x0 + m * 0.36, roof + 10, 3, street - roof - 10, '#31264a');
    // green edges and roof line: the whole building is a candle that closed higher
    for (const x of [x0, x1 - 1.6]) { box(g, x, roof, 1.6, street - roof, grad(g, 0, roof, 0, street, 'rgba(79,192,122,.95)', 'rgba(79,192,122,.16)')); glow(g, x, roof + 50, 50, '79,192,122', 0.12); }
    box(g, x0 - 4, roof - 7, bw + 8, 9, '#33264c'); box(g, x0 - 4, roof - 7, bw + 8, 1.7, GREEN); glow(g, W / 2, roof - 4, Math.min(bw * 0.5, 420), '79,192,122', 0.09);
    // roof: stair house, water tank, vents and the antenna (the wick)
    const R = roof - 7, hx = x0 + bw * 0.14; box(g, hx, R - 32, 62, 32, '#1b1430'); box(g, hx - 3, R - 35, 68, 4, '#3a2d56'); box(g, hx + 24, R - 23, 14, 23, grad(g, 0, R - 23, 0, R, '#ffd079', '#a95c2c')); glow(g, hx + 31, R - 10, 40, '255,180,80', 0.28);
    const tx = x0 + bw * 0.86; for (const o of [-14, 0, 14]) line(g, [tx + o, R, tx + o * 0.8, R - 20], '#3f3260', 2.4); box(g, tx - 19, R - 52, 38, 33, grad(g, tx - 19, 0, tx + 19, 0, '#2c2145', '#564275', '#241a38'), 2); for (const y of [-44, -34, -25]) box(g, tx - 19, R + y, 38, 1, 'rgba(0,0,0,.35)'); poly(g, [tx - 22, R - 51, tx, R - 66, tx + 22, R - 51], '#3a2d56');
    line(g, [B.ax, R, B.ax, B.ay + 3], '#8674ac', 2); line(g, [B.ax - 13, R, B.ax, R - 38, B.ax + 13, R], '#54467a', 1.2); for (const [y, w] of [[0.3, 9], [0.45, 7]]) line(g, [B.ax - w, lerp(B.ay, R, y), B.ax + w, lerp(B.ay, R, y)], '#8674ac', 1.3);
    if (bw > 500) { box(g, x0 + bw * 0.4, R - 12, 26, 12, '#2a2042', 2); box(g, x0 + bw * 0.4 + 4, R - 9, 18, 1.6, '#120d20'); box(g, x0 + bw * 0.4 + 4, R - 6, 18, 1.6, '#120d20'); cat(g, x0 + bw * 0.52, R); }
    // ground floor: dark stone, a warm front door with lamps
    ledge(base); box(g, x0, base + 6, bw, street - base - 6, '#120c20'); for (let y = base + 24; y < street; y += 18) box(g, x0, y, bw, 1, 'rgba(0,0,0,.4)');
    const gh = street - base - 6, dw = 62, dh = Math.min(74, gh - 14), dx = W / 2 - dw / 2, dy = street - dh; box(g, dx - 7, dy - 7, dw + 14, dh + 7, '#33264c'); box(g, dx, dy, dw, dh, grad(g, 0, dy, 0, street, '#ffd684', '#b4642f')); box(g, dx, dy + 16, dw, 2.4, '#21152a'); box(g, W / 2 - 1.4, dy, 2.8, dh, '#21152a'); for (const k of [-1, 1]) { box(g, W / 2 + k * 15 - 10, dy + 24, 20, dh - 32, 'rgba(70,24,20,.34)', 2); box(g, W / 2 + k * 6 - 1, dy + dh * 0.56, 2, 9, '#fff0c4'); }
    poly(g, [dx - 16, dy - 6, dx + dw + 16, dy - 6, dx + dw + 8, dy - 17, dx - 8, dy - 17], '#7a2f38'); for (let i = 0; i < 5; i++) poly(g, [dx - 16 + i * 20.6, dy - 6, dx - 6 + i * 20.6, dy - 6, dx - 2 + i * 19, dy - 17, dx - 8 + i * 17.6, dy - 17], 'rgba(255,220,190,.2)');
    for (const k of [-1, 1]) { const x = W / 2 + k * 56; line(g, [x, dy + 20, x, dy + 11], '#57487a', 2); dot(g, x, dy + 24, 4.6, '#ffe2a0'); glow(g, x, dy + 24, 54, '255,190,90', 0.42); }
    const k = Math.floor((W / 2 - 84 - x0 - 10) / 74); for (const s of [-1, 1]) for (let i = 0; i < k; i++) sw(W / 2 + s * (122 + i * 74) - 21, base + 26, 42, Math.min(42, gh - 48), 0.16);
    // pavement, with the door light on it
    box(g, 0, street, W, 34, grad(g, 0, street, 0, H, '#1d1630', '#0c0916', '#08060f')); box(g, 0, street, W, 1.2, 'rgba(255,214,170,.22)'); g.save(); g.globalCompositeOperation = 'lighter'; poly(g, [dx, street, dx + dw, street, dx + dw + 42, H, dx - 42, H], grad(g, 0, street, 0, H, 'rgba(255,180,90,.3)', 'rgba(255,180,90,0)')); g.restore();
    wins.forEach((q) => sill(g, q));
  }
  function cat(g, x, y) { const c = '#0a0714'; oval(g, x, y - 7, 6, 8, c); dot(g, x + 1, y - 17, 5, c); poly(g, [x - 3.6, y - 19, x - 3, y - 25, x + 0.6, y - 21], c); poly(g, [x + 5.4, y - 19, x + 5, y - 25, x + 1.4, y - 21], c); g.strokeStyle = c; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x - 4, y - 2); g.quadraticCurveTo(x - 15, y - 1, x - 13, y - 12); g.stroke(); for (const k of [-0.8, 2.8]) dot(g, x + k, y - 17.4, 0.9, GOLD); }

  // the stone around a window: it never changes, so it is part of the wall
  function sill(g, { x, y, w, h }) {
    box(g, x - 9, y - 9, w + 18, h + 14, '#0b0815', 2); box(g, x - 8, y - 8, w + 16, h + 12, grad(g, 0, y - 8, 0, y + h, '#4b3b6c', '#302548'), 1); box(g, x - 8, y - 8, w + 16, 1, 'rgba(255,220,190,.25)');
    poly(g, [x - 12, y - 9, x + w + 12, y - 9, x + w + 8, y - 15, x - 8, y - 15], '#3a2d56'); box(g, x - 13, y + h + 4, w + 26, 7, grad(g, 0, y + h + 4, 0, y + h + 11, '#6a5790', '#3a2d56')); box(g, x - 13, y + h + 4, w + 26, 1.2, 'rgba(255,224,190,.4)'); box(g, x - 9, y + h + 11, w + 18, 7, 'rgba(0,0,0,.32)');
  }

  function drawCurtains(g, q, t) {
    if (BLINDS.includes(q.i)) { // slatted blinds that roll up
      const col = CURTAINS[q.i], b = q.hw, end = lerp(20, 171, ease(q.curtain)) + q.shake; for (let y = 4; y < end; y += 7) box(g, -b, y, b * 2, 6.2, grad(g, 0, y, 0, y + 6.2, mix(col, '#ffffff', 0.14), mix(col, '#0a0716', 0.45)));
      box(g, -b, end, b * 2, 4, mix(col, '#ffffff', 0.2)); for (const x of [-b * 0.6, b * 0.6]) box(g, x, 4, 1, end - 4, 'rgba(10,7,22,.5)'); line(g, [b - 14, 6, b - 14, end * 0.6], 'rgba(255,240,215,.5)', 0.8); dot(g, b - 14, end * 0.6, 2, '#e8d9bd'); return;
    }
    const closed = q.curtain, b = q.hw, part = lerp(b > 110 ? 0.085 : 0.045, 0.462, ease(closed)) * b * 2, col = CURTAINS[q.i], n = Math.max(5, Math.round(b / 12)), sway = still ? 0 : Math.sin(t * 1.1 + q.i) * 0.7 + q.shake;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const f = part / n, e = s < 0 ? -b + i * f : b - (i + 1) * f, d = (i / n) * sway;
      poly(g, [e, 4, e + f + 0.5, 4, e + f + 0.5 + d, 178 - (i % 2) * 2, e + d, 178 - ((i + 1) % 2) * 2], grad(g, e, 0, e + f, 0, mix(col, '#0a0716', 0.5), col, mix(col, '#0a0716', 0.28)));
    }
    box(g, -b, 2, b * 2, 3, '#b08a4c');
  }

  function paint(q, t) {
    const { x, y, w, h, k, hw } = q, pad = q.pad, on = q.light;
    // put the clean wall back first, then draw this window on top of it
    const X = Math.max(0, Math.floor((x - pad) * dpr)), Y = Math.max(0, Math.floor((y - pad) * dpr)), XX = Math.min(canvas.width, Math.ceil((x + w + pad) * dpr)), YY = Math.min(canvas.height, Math.ceil((q.foot + 3) * dpr));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(X, Y, XX - X, YY - Y); ctx.clip(); ctx.clearRect(X, Y, XX - X, YY - Y); ctx.drawImage(bg, X, Y, XX - X, YY - Y, X, Y, XX - X, YY - Y); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx, me = q.i === opened, e = still ? 9 : t - q.since - 0.3;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(q.pic, x, y, w, h); g.translate(x + w / 2, y); g.scale(k, k);
    if (q.home) homeLive(g, hw, now, t);
    else {
      const room = ROOMS[q.i]; if (on > 0.02) room.live?.(g, hw, t);
      if (me && e > 0) { const walk = clamp(e / 0.85), wave = room.held ? 1 : still ? 1 : clamp((e - 0.7) / 0.3) * (1 - clamp((e - 3.4) / 0.4)); anagh(g, lerp(hw + 30, 0, ease(walk)), t, { wave, talk: !still && e > 1 && e < 9, held: room.held, walk: walk < 1 ? 1 : 0 }); }
      room.front?.(g, hw); drawCurtains(g, q, t);
      const dark = (1 - on) * (0.64 - q.hover * 0.22); if (dark > 0.005) box(g, -hw, 0, hw * 2, RH, `rgba(10,7,26,${dark})`);
      if (on < 0.3) { const a = 1 - on / 0.3; if (!BLINDS.includes(q.i)) glow(g, 0, 100, 34, '255,180,90', (0.16 + q.hover * 0.2) * a); else for (let yy = 10.2; yy < 168; yy += 7) box(g, -hw, yy, hw * 2, 0.9, grad(g, -hw, 0, hw, 0, 'rgba(255,180,90,0)', `rgba(255,190,100,${(0.3 + q.hover * 0.3) * a})`, 'rgba(255,180,90,0)')); box(g, -hw, 110, hw * 2, 70, grad(g, 0, 110, 0, 180, 'rgba(255,180,100,0)', `rgba(255,180,100,${0.08 * a})`)); } // street lamp light from below
    }
    // glass: slanted reflections and a shadow along the top edge
    const a = q.home ? 0.05 : 0.1 - on * 0.055; poly(g, [-hw * 0.7, 0, -hw * 0.28, 0, -hw * 0.95, RH, -hw * 1.37, RH], `rgba(190,190,255,${a})`); poly(g, [-hw * 0.16, 0, -hw * 0.06, 0, -hw * 0.73, RH, -hw * 0.83, RH], `rgba(190,190,255,${a * 0.8})`);
    box(g, -hw, 0, hw * 2, 9, grad(g, 0, 0, 0, 9, 'rgba(6,4,14,.6)', 'rgba(6,4,14,0)')); g.restore();
    // frame: small panes along the top, one clear pane below so nothing crosses my face
    const bar = '#2c2142', lit = `rgba(255,214,150,${0.15 + on * 0.5})`, ty = y + h * 0.2, n = w > 230 ? 3 : 2;
    box(g, x, ty, w, 4, bar); box(g, x, ty + 4, w, 1, 'rgba(0,0,0,.4)'); box(g, x, ty, w, 0.9, lit); for (let i = 1; i < n; i++) box(g, x + (w * i) / n - 1.5, y, 3, h * 0.2, bar); g.strokeStyle = bar; g.lineWidth = 4; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    // things left outside on the ledge, where there is room
    if (w > 260) { const L = x + 16, Q = x + w - 14, b = y + h + 5; if (q.i === 0 || q.i === 5) plant(g, L, b, 1); if (q.i === 5) plant(g, L + 20, b, 0.75); if (q.i === 2) cat(g, Q, b); if (q.i === 3) plant(g, Q, b, 1.05); if (q.i === 7) plant(g, L, b, 0.8); }
    // light spilling onto the stone and the wall
    const spill = q.home ? (now.mode === 'sleep' ? 0.1 : now.mode === 'desk' ? 0.8 : 0.3 + now.day * 0.5) : on, rgb = q.home && now.day > 0.5 ? '225,225,255' : q.home && now.mode === 'sleep' ? '140,130,255' : '255,186,92';
    if (spill > 0.02) { g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.rect(x - pad, y - pad, w + pad * 2, q.foot - y + pad); g.rect(x, y, w, h); g.clip('evenodd'); for (let i = 1; i <= 4; i++) { const o = (pad * i) / 4; box(g, x - o, y - o, w + o * 2, h + o * 2, `rgba(${rgb},${0.05 * spill})`, 6 + o); } box(g, x - 13, y + h + 4, w + 26, 7, `rgba(${rgb},${0.34 * spill})`); g.beginPath(); g.rect(x - pad, y + h + 11, w + pad * 2, q.foot - y - h - 11); g.clip(); g.translate(x + w / 2, y + h + 8); g.scale(w / 110, 1); glow(g, 0, 0, Math.min(56, q.foot - y - h - 8), rgb, 0.2 * spill); g.restore(); }
    // three little arcs where the knock landed
    const kn = t - q.since; if (me && !still && kn < 0.5) { const cx = x + w * 0.5, cy = y + h * 0.56; for (let i = 0; i < 3; i++) { const u = clamp((kn - i * 0.07) / 0.32); if (u > 0 && u < 1) { g.strokeStyle = `rgba(255,240,205,${1 - u})`; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, cy, 8 + i * 9 + u * 12, 0, TAU); g.stroke(); } } }
    ctx.restore();
  }

  function draw(t) {
    if (!bg) return; const dt = lastT == null ? 0 : clamp(t - lastT, 0, 0.1); lastT = t;
    if (all) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bg, 0, 0); wins.forEach((q) => (q.dirty = true)); lastBlink = -1; all = false; }
    for (const q of wins) {
      const me = q.i === opened, goal = me ? 1 : q.seen ? 0.42 : 0, cur = me ? 0 : q.seen ? 0.26 : 1, hov = near === q.i && !me ? 1 : 0;
      if (me && q.since === null) q.since = t;
      if (still) { q.light = goal; q.curtain = cur; q.hover = hov; q.shake = 0; if (q.dirty) paint(q, 0.4); q.dirty = false; continue; }
      const age = t - q.since; q.shake = me && age < 0.5 ? Math.sin(age * 50) * 2.4 * (1 - age * 2) : 0;
      if (me && age < 0.62) q.light = age < 0.24 ? q.light : age < 0.32 ? 0.75 : age < 0.42 ? 0.3 : lerp(0.3, 1, (age - 0.42) / 0.2); // knock, flicker, on
      else q.light += (goal - q.light) * (1 - Math.exp(-dt * 7)); if (!(me && age < 0.24)) q.curtain += (cur - q.curtain) * (1 - Math.exp(-dt * 6)); q.hover += (hov - q.hover) * (1 - Math.exp(-dt * 12));
      const busy = me || q.home || Math.abs(goal - q.light) > 0.004 || Math.abs(cur - q.curtain) > 0.004 || Math.abs(hov - q.hover) > 0.01;
      if (busy || q.dirty) paint(q, t); q.dirty = busy && !me && !q.home; // one more clean pass after it settles
    }
    // red light on the antenna
    const blink = still ? 1 : Math.round((0.5 + 0.5 * Math.sin(t * 2.4)) * 12) / 12;
    if (blink !== lastBlink) { lastBlink = blink; const s = 20, X = Math.round((B.ax - s) * dpr), Y = 0, n = Math.round(s * 2 * dpr), hh = Math.round((B.ay + s) * dpr); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(X, Y, n, hh); ctx.drawImage(bg, X, Y, n, hh, X, Y, n, hh); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.beginPath(); ctx.rect(X / dpr, 0, n / dpr, hh / dpr); ctx.clip(); glow(ctx, B.ax, B.ay, 18, '255,80,60', 0.25 + 0.6 * blink); dot(ctx, B.ax, B.ay, 2.6, mix('#7a2018', '#ff7a5e', blink)); ctx.restore(); }
  }

  // open(i) turns on that window and leaves the last one softly lit. open(-1) closes them all.
  function open(i) { if (opened >= 0) { wins[opened].dirty = true; } opened = i; if (i >= 0) { wins[i].seen = wins[i].dirty = true; wins[i].since = still ? 0 : null; } }
  function hover(i) { if (still) { for (const k of [near, i]) if (k >= 0) wins[k].dirty = true; } near = i; }
  // returns the words the page shows under my window
  function setTime(date, test) { now = clockIn(date, test); const q = wins[8]; if (q.w) paintRoom(q); return { time: now.time, doing: now.doing }; }

  return { resize, place, draw, open, hover, setTime };
}
