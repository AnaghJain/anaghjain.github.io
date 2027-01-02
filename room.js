// The night trading room you land in after flying through the window.
// Everything is pixel art drawn in code on a 480 x 270 canvas.
// draw(t, nx, ny) depends only on its inputs, so a frozen t gives a still picture.

const W = 480, H = 270;
const GOLD = '#ffc21a', UP = '#4fc07a', DOWN = '#dd4632';

// ---------- tiny drawing helpers ----------
let g;                                   // the context we are painting on
const B = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const R = (x, y, x2, y2, c) => B(x, y, x2 - x + 1, y2 - y + 1, c);
const P = (c, ...q) => q.forEach(([x, y]) => B(x, y, 1, 1, c));
const line = (a, b, p, q, c, s = 1) => {
  const n = Math.max(Math.abs(p - a), Math.abs(q - b)) || 1;
  for (let i = 0; i <= n; i++) B(Math.round(a + (p - a) * i / n), Math.round(b + (q - b) * i / n), s, s, c);
};
// a repeatable "random" number from 0 to 1 for a whole number
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const layer = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const text = (rows, x, y, c) => rows.forEach((t, j) => [...t].forEach((v, i) => v === '#' && B(x + i, y + j, 1, 1, c)));

// ---------- Anagh: the same pixels and colours as the LinkedIn banner ----------
const K = '#0c0a0c', WHITE = '#f8f6ec', DIM = '#ced4cc';

/* One big eye. nx and ny say where it looks, from -1 to 1. */
function eye(nx, ny, shut, skin, [iris, dark, spark]) {
  R(12, 11, 19, 11, K); R(10, 12, 21, 12, K); R(9, 13, 9, 17, K); R(22, 13, 22, 17, K); R(10, 18, 21, 18, K); R(12, 19, 19, 19, K);
  if (shut) { R(10, 13, 21, 17, skin); R(12, 12, 19, 12, skin); R(12, 18, 19, 18, skin); R(10, 16, 21, 16, K); return; }
  R(10, 13, 21, 17, WHITE); R(12, 12, 19, 12, WHITE); R(12, 18, 19, 18, WHITE); R(10, 17, 10, 17, DIM); R(20, 16, 21, 17, DIM);
  const L = 12 + Math.round(nx * 2), T = 12 + Math.round(ny);
  const white = (x, y) => y > 12 && y < 18 ? x > 9 && x < 22 : (y === 12 || y === 18) && x > 11 && x < 20;
  const D = (x, y, x2, y2, c) => { for (let j = y; j <= y2; j++) for (let i = x; i <= x2; i++) if (white(L + i, T + j)) B(L + i, T + j, 1, 1, c); };
  D(1, 0, 6, 6, dark); D(0, 1, 7, 5, dark); D(1, 1, 6, 5, iris);
  [[1, 4], [2, 5], [5, 5], [6, 4], [6, 2]].forEach(([x, y]) => D(x, y, x, y, spark));
  D(2, 2, 5, 4, K); D(3, 1, 4, 5, K); D(1, 1, 2, 2, WHITE);
}

/* Player 1: the same pixel me as on my GitHub */
function anagh(nx, ny, shut) {
  const H1 = '#1c1618', H2 = '#3e3030', S = '#c4885c', S2 = '#a46a46', J = '#262b38', J2 = '#3d4457', T = '#c83430', T2 = '#962222';
  R(6, 27, 25, 31, J); R(5, 28, 26, 31, J); R(4, 29, 27, 31, J); R(8, 26, 23, 26, J);
  R(13, 24, 18, 26, S2); R(12, 26, 19, 27, WHITE); R(13, 28, 18, 29, WHITE); R(14, 30, 17, 31, WHITE);
  P(J2, [11, 26], [11, 27], [12, 28], [12, 29], [13, 30], [13, 31], [20, 26], [20, 27], [19, 28], [19, 29], [18, 30], [18, 31]);
  R(15, 27, 16, 31, T); P(T2, [14, 27], [17, 27], [16, 29], [16, 30]); P(WHITE, [22, 29], [23, 29], [23, 28]);
  R(8, 9, 23, 22, S); R(9, 23, 22, 23, S); R(11, 24, 20, 24, S); R(22, 10, 23, 22, S2); R(10, 24, 20, 24, S2);
  R(6, 14, 7, 18, S); R(24, 14, 25, 18, S2); P(S2, [7, 15], [7, 16]);
  R(9, 3, 22, 8, H1); R(7, 5, 24, 10, H1); R(7, 11, 8, 13, H1); R(23, 11, 24, 13, H1);
  P(H1, [11, 2], [12, 2], [15, 2], [16, 2], [17, 2], [20, 2], [6, 7], [6, 8], [25, 6], [25, 7], [8, 4], [23, 4], [9, 11], [10, 11], [13, 11], [14, 11], [18, 11], [22, 11]);
  P(H2, [11, 4], [12, 4], [13, 5], [17, 4], [18, 4], [19, 5], [9, 7], [10, 6], [15, 7], [21, 7], [22, 8]);
  eye(nx, ny, shut, S, ['#3f9a5f', '#22623c', '#8cce78']);
  R(13, 22, 18, 22, K); P(K, [19, 21], [20, 21]); P('#e27860', [9, 20], [10, 20], [21, 20], [22, 20]);
}

// ---------- the two screens (turned a little towards us) ----------
// outer edge is taller than inner edge, which makes the angle
const SCREENS = {
  ai:    { x: 118, w: 96, left: true,  body: '#150f2b', glow: '150,110,255' },
  quant: { x: 274, w: 96, left: false, body: '#0b1a13', glow: '80,210,140' },
};
// top and bottom of screen s at column i
const edge = (s, i) => {
  const inner = s.left ? i / (s.w - 1) : 1 - i / (s.w - 1);   // 0 at outer edge, 1 at inner
  return [Math.round(114 + 7 * inner), Math.round(186 - 6 * inner)];
};
function panel(s, pad, c) {
  for (let i = -pad; i < s.w + pad; i++) {
    const [a, b] = edge(s, Math.max(0, Math.min(s.w - 1, i)));
    B(s.x + i, a - pad, 1, b - a + pad * 2, c);
  }
}

// ---------- the room that never moves (painted once) ----------
const WIN = { x: 146, y: 18, w: 188, h: 90 };
const winLights = [];                     // city windows; some switch on and off

function paintRoom() {
  // wall, darker at the edges
  B(0, 0, W, H, '#100c19');
  for (let x = 0; x < W; x += 24) B(x, 0, 1, 192, '#130f1e');

  // window: sky, moon, two rows of buildings
  const { x: X, y: Y, w, h } = WIN;
  B(X - 5, Y - 5, w + 10, h + 10, '#2b2436'); B(X - 4, Y - 4, w + 8, h + 8, '#3b3347');
  ['#0a0716', '#0f0a1f', '#160d2a', '#1f1136', '#2a1546', '#3c1a4e', '#521f53'].forEach((c, i) => B(X, Y + i * 13, w, 13, c));
  for (let i = 0; i < 45; i++) B(X + hash(i) * w | 0, Y + hash(i + 99) * 40 | 0, 1, 1, i % 5 ? '#5a527e' : '#c9c2e6');
  const mx = X + 158, my = Y + 10;        // moon
  R(mx + 3, my, mx + 8, my + 11, '#f4f2ea'); R(mx, my + 3, mx + 11, my + 8, '#f4f2ea'); R(mx + 1, my + 1, mx + 10, my + 10, '#f4f2ea');
  R(mx + 3, my + 3, mx + 4, my + 4, '#cfcabb'); B(mx + 7, my + 7, 2, 2, '#cfcabb'); B(mx + 8, my + 3, 1, 1, '#cfcabb');
  for (let row = 0; row < 2; row++) {
    let bx = X, n = row * 50;
    while (bx < X + w) {
      const bw = Math.min(8 + (hash(n) * 12 | 0), X + w - bx);
      const bh = row ? 14 + (hash(n + 7) * 32 | 0) : 30 + (hash(n + 7) * 38 | 0);
      const top = Y + h - bh;
      B(bx, top, bw, bh, row ? '#120c20' : '#27183f');
      if (row) {                          // front row reads as candles: trim + wick
        const c = hash(n + 3) < .55 ? UP : DOWN;
        B(bx, top, bw - 1, 1, c); B(bx + (bw >> 1), top - 5, 1, 5, c);
      }
      for (let yy = top + 4; yy < Y + h - 3; yy += 5)
        for (let xx = bx + 2; xx < bx + bw - 2; xx += 4) {
          const r = hash(xx * 13 + yy * 7 + row);
          if (r < (row ? .36 : .18)) {
            const c = !row ? '#8a6a70' : r < .04 ? '#a98af0' : r < .08 ? '#9fd8ff' : '#ffc95a';
            B(xx, yy, 2, 2, c);
            if (row && hash(xx + yy * 31) < .16) winLights.push([xx, yy, c]);
          }
        }
      bx += bw + 1; n++;
    }
  }
  // haze and window bars
  B(X, Y + h - 10, w, 10, 'rgba(160,50,120,.16)');
  B(X + 62, Y, 2, h, '#3b3347'); B(X + 125, Y, 2, h, '#3b3347');
  B(X - 8, Y + h + 4, w + 16, 4, '#4a4056'); B(X - 8, Y + h + 8, w + 16, 2, '#08060e');

  // left wall: shelf of books with a small Canadian maple leaf flag
  const shelf = (x, y, len) => { B(x, y, len, 4, '#6d4529'); B(x, y + 4, len, 2, '#08060e'); B(x + 6, y + 4, 2, 6, '#3f2818'); B(x + len - 8, y + 4, 2, 6, '#3f2818'); };
  const books = (x, y, n, seed) => {
    const cols = ['#7a3b45', '#36557a', '#8a6f35', '#3f6b55', '#5c4a82', '#b9ae98'];
    for (let i = 0; i < n; i++) {
      const bh = 17 + (hash(seed + i) * 9 | 0), c = cols[(seed + i * 5) % 6], bw = 4 + (i % 3);
      B(x, y - bh, bw, bh, c); B(x, y - bh + 3, bw, 1, 'rgba(255,240,200,.45)'); B(x + bw - 1, y - bh, 1, bh, 'rgba(0,0,0,.35)');
      x += bw + 1;
    }
    return x;
  };
  shelf(30, 74, 96);
  let bx = books(36, 74, 7, 2);
  line(bx + 7, 73, bx + 1, 55, '#36557a', 4);                      // one leaning book
  B(104, 44, 1, 30, '#a9a4b8'); B(100, 73, 9, 1, '#a9a4b8');      // flag pole
  B(105, 45, 24, 14, '#f4f2ea'); B(105, 45, 6, 14, '#d52b1e'); B(123, 45, 6, 14, '#d52b1e');
  text(['....#....', '...###...', '#.#####.#', '#########', '.#######.', '..#####..', '....#....', '....#....'], 113, 48, '#d52b1e');
  shelf(24, 126, 72);
  books(52, 126, 5, 11);
  B(32, 116, 12, 10, '#9a5b3c'); B(31, 115, 14, 3, '#b06c47');    // plant
  [[37, 104], [33, 108], [42, 107], [29, 112], [45, 111], [39, 110]].forEach(([x, y]) => { B(x, y, 3, 6, '#3f8a5a'); B(x + 1, y + 1, 1, 4, '#5fae72'); });
  // two pinned notes
  B(60, 142, 20, 22, '#d9c889'); B(69, 141, 2, 3, DOWN); for (let i = 0; i < 4; i++) B(63, 148 + i * 4, 14 - i * 2, 1, '#6b5f3c');
  B(34, 148, 18, 16, '#8fb7c9'); B(42, 147, 2, 3, GOLD); line(37, 160, 41, 156, '#2d4a5a'); line(41, 156, 44, 158, '#2d4a5a'); line(44, 158, 49, 152, '#2d4a5a');

  // right wall: badminton racket on a hook
  const cx = 418, cy = 66;
  B(cx - 1, cy - 35, 3, 3, '#a9a4b8');
  for (let y = -30; y <= 30; y++) for (let x = -20; x <= 20; x++) {
    const d = (x / 19) ** 2 + (y / 29) ** 2;
    if (d <= 1) {
      if (d > .8) B(cx + x, cy + y, 1, 1, y < 0 ? '#e0533d' : '#b93b2b');
      else if ((x + 40) % 4 === 0 || (y + 40) % 4 === 0) B(cx + x, cy + y, 1, 1, '#77718c');
    }
  }
  line(cx - 7, cy + 28, cx - 1, cy + 40, '#c9c4d8', 2); line(cx + 6, cy + 28, cx, cy + 40, '#c9c4d8', 2);
  B(cx - 1, cy + 40, 3, 24, '#c9c4d8');
  B(cx - 3, cy + 62, 7, 30, '#20232e'); for (let i = 0; i < 7; i++) line(cx - 3, cy + 65 + i * 4, cx + 3, cy + 63 + i * 4, GOLD);

  // chair back behind him
  B(212, 152, 56, 40, '#1b1420'); B(216, 148, 48, 4, '#1b1420'); B(214, 154, 2, 38, '#3a2c40'); B(264, 154, 2, 38, '#3a2c40'); B(218, 150, 44, 2, '#3a2c40');

  // screen stands and bodies
  for (const s of Object.values(SCREENS)) {
    const m = s.x + s.w / 2;
    B(m - 5, 178, 10, 14, '#2b2e3a'); B(m - 16, 190, 32, 3, '#3b3f4f');
    panel(s, 3, '#3b3f4f'); panel(s, 2, '#2b2e3a'); panel(s, 0, s.body);
  }

  // desk: wooden top, front edge, legs, floor
  B(0, 232, W, 38, '#0a0710');
  for (let y = 250; y < H; y += 9) B(0, y, W, 1, '#140f1c');
  B(0, 192, W, 32, '#6d4529'); B(0, 192, W, 2, '#a8713f');
  for (let i = 0; i < 70; i++) B(hash(i + 5) * W | 0, 196 + (hash(i + 80) * 26 | 0), 10 + (hash(i) * 30 | 0), 1, i % 2 ? '#5f3b23' : '#7a4e2e');
  B(0, 224, W, 9, '#4b2e1a'); B(0, 224, W, 1, '#8a5a34'); B(0, 233, W, 4, 'rgba(0,0,0,.6)');
  B(22, 233, 10, 37, '#3a2414'); B(448, 233, 10, 37, '#3a2414');
  // a drawer, and a sports bag under the desk
  B(356, 233, 76, 24, '#44291a'); B(358, 235, 72, 9, '#523322'); B(358, 246, 72, 9, '#523322'); B(388, 238, 12, 2, '#b9ae98'); B(388, 249, 12, 2, '#b9ae98');
  B(70, 246, 58, 22, '#2d2a4a'); B(74, 243, 50, 3, '#2d2a4a'); line(86, 243, 92, 237, '#6a6690', 2); line(92, 237, 106, 237, '#6a6690', 2); line(106, 237, 112, 243, '#6a6690', 2); B(70, 255, 58, 2, GOLD);
  // chair pole and feet
  B(236, 233, 8, 24, '#1b1420'); B(214, 256, 52, 4, '#241b2b'); B(214, 260, 5, 4, '#08060e'); B(261, 260, 5, 4, '#08060e');

  // soft shadows, then things on the desk
  const shadow = (x, y, w) => B(x, y, w, 2, 'rgba(0,0,0,.35)');
  // mouse pad and mouse
  B(284, 206, 26, 13, '#1d1a28'); B(292, 208, 9, 9, '#c9c4d8'); B(296, 208, 1, 4, '#6a6690');
  // keyboard
  shadow(210, 216, 62); B(210, 202, 60, 14, '#20232e'); B(212, 200, 56, 2, '#2b2e3a');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) B(213 + i * 4 + r % 2, 204 + r * 3, 3, 2, '#8891a8');
  B(228, 213, 24, 2, '#8891a8');
  // red notebook and pen (left, like the banner)
  shadow(160, 214, 30); B(160, 201, 30, 13, DOWN); B(160, 212, 30, 2, '#e9e4d6'); B(164, 201, 2, 11, '#962222'); line(170, 210, 186, 203, '#f4f2ea', 2);
  // mug with a little maple leaf
  shadow(176 + 134, 206, 17);
  B(312, 188, 14, 19, '#f4f2ea'); B(326, 192, 4, 2, '#f4f2ea'); B(328, 194, 2, 6, '#f4f2ea'); B(326, 200, 4, 2, '#f4f2ea'); B(323, 189, 3, 18, DIM); B(313, 188, 12, 2, '#4a2a1a');
  text(['..#..', '#.#.#', '#####', '.###.', '..#..'], 316, 195, '#d52b1e');
  // shuttlecock resting on its cork
  shadow(386, 216, 18);
  B(392, 211, 8, 5, '#c99a63'); B(391, 209, 10, 2, UP);
  for (let i = 0; i < 12; i++) B(391 - (i >> 1), 208 - i, 10 + (i >> 1) * 2, 1, i % 4 === 3 ? '#b9b4a6' : '#f4f2ea');
  for (let i = -2; i <= 2; i++) line(396 + i * 2, 208, 396 + i * 4, 197, '#9d978c');
  // stack of books
  shadow(66, 214, 52);
  [[66, 206, 52, '#36557a'], [70, 199, 44, '#8a6f35'], [68, 192, 46, '#5c4a82']].forEach(([x, y, w, c]) => { B(x, y, w, 7, c); B(x + w - 7, y + 1, 6, 5, '#e9e4d6'); B(x + 8, y + 2, 2, 3, GOLD); });
}

// a soft round light, made once and stamped with "lighter"
function glowSprite(rgb, a) {
  const c = layer(200, 200), x = c.getContext('2d'), r = x.createRadialGradient(100, 100, 0, 100, 100, 100);
  r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(.5, `rgba(${rgb},${a * .4})`); r.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = r; x.fillRect(0, 0, 200, 200); return c;
}

// ---------- AI screen: a small network, one path lit ----------
const NET = [[0, [22, 36, 50]], [19, [16, 29, 42, 55]], [38, [22, 36, 50]], [55, [36]]];   // [x, node heights]
const pathAt = t => {
  const k = Math.floor(t / 4);
  return [Math.floor(hash(k * 3 + 1) * 3), Math.floor(hash(k * 3 + 2) * 4), Math.floor(hash(k * 3 + 3) * 3), 0];
};
function drawAI(t) {
  const s = SCREENS.ai, X = s.x + 12, Y = 118, on = pathAt(t);
  for (let l = 0; l < 3; l++) NET[l][1].forEach(y => NET[l + 1][1].forEach(z => line(X + NET[l][0], Y + y, X + NET[l + 1][0], Y + z, '#3b2d6b')));
  for (let l = 0; l < 3; l++) line(X + NET[l][0], Y + NET[l][1][on[l]], X + NET[l + 1][0], Y + NET[l + 1][1][on[l + 1]], GOLD);
  // two pulses run along the lit path
  for (const off of [0, .5]) {
    const u = ((t / 1.6 + off) % 1) * 3;
    for (let tail = 3; tail >= 0; tail--) {
      const v = u - tail * .07; if (v < 0) continue;
      const l = Math.min(2, v | 0), f = v - l;
      const x = Math.round(X + NET[l][0] + (NET[l + 1][0] - NET[l][0]) * f);
      const y = Math.round(Y + NET[l][1][on[l]] + (NET[l + 1][1][on[l + 1]] - NET[l][1][on[l]]) * f);
      if (tail) B(x - 1, y - 1, 2, 2, '#c9962a'); else { B(x - 2, y - 1, 5, 3, WHITE); B(x - 1, y - 2, 3, 5, WHITE); }
    }
  }
  NET.forEach(([x, ys], l) => ys.forEach((y, i) => {
    const o = i === on[l], c = o ? '#ffe08a' : '#a98af0';
    B(X + x - 2, Y + y - 3, 5, 7, c); B(X + x - 3, Y + y - 2, 7, 5, c); B(X + x - 1, Y + y - 1, 2, 2, '#fff');
  }));
  // big pixel letters "AI"
  const ax = s.x + 73;
  text(['..####....####', '.##..##....##.', '##....##...##.', '##....##...##.', '########...##.', '##....##...##.', '##....##...##.', '##....##..####'], ax, 141, '#ffe08a');
}

// ---------- quant screen: real USD/CAD months, the newest still forming ----------
const STEP = 5, SHOW = 16, SECS = 1.6;
function drawQuant(t, months) {
  const s = SCREENS.quant, X = s.x + 4, Y = 128, HH = 46;
  const n = months.length, T = t / SECS + 40, k = Math.floor(T), f = T - k;
  const at = i => months[((i % n) + n) % n];
  // price range slides gently from one window of months to the next
  const range = end => {
    let lo = 9, hi = 0;
    for (let i = end - SHOW + 1; i <= end; i++) { lo = Math.min(lo, at(i)[3]); hi = Math.max(hi, at(i)[2]); }
    return [lo, hi];
  };
  const a = range(k), b = range(k + 1), lo = a[0] + (b[0] - a[0]) * f, hi = a[1] + (b[1] - a[1]) * f;
  const y = p => Math.round(Math.max(Y - 2, Math.min(Y + HH + 2, Y + (hi - p) / (hi - lo) * HH)));
  for (let i = 0; i < 4; i++) B(X, Y + i * 15, 88, 1, '#14301f');
  const slide = Math.round(f * STEP);
  let last = 0, up = true;
  for (let i = 0; i <= SHOW; i++) {
    let [, o, h, l, c] = at(k - SHOW + 1 + i);
    if (i === SHOW) {                     // the forming candle wiggles towards its close
      const now = o + (c - o) * f + Math.sin(f * 19) * (h - l) * .22 * (1 - f);
      h = Math.max(o, now, o + (h - o) * f); l = Math.min(o, now, o + (l - o) * f); c = now;
      last = y(c); up = c >= o;
    }
    const x = X + 2 + i * STEP - slide + STEP - 2, col = c >= o ? UP : DOWN;
    if (x < X || x > X + 84) continue;
    B(x + 1, y(h), 1, Math.max(1, y(l) - y(h)), col);
    B(x, Math.min(y(o), y(c)), 3, Math.max(1, Math.abs(y(o) - y(c))), col);
  }
  for (let x = X; x < X + 88; x += 4) B(x, last, 2, 1, up ? '#2f7a4d' : '#8a2f24');
  B(X + 86, last - 1, 4, 3, up ? UP : DOWN);
  // label
  ['U', 'S', 'D', '/', 'C', 'A', 'D'].forEach((ch, i) => text(FONT[ch], s.x + 2 + i * 4, 120, '#9fdcb4'));
}
const FONT = {
  U: ['#.#', '#.#', '#.#', '#.#', '###'], S: ['###', '#..', '###', '..#', '###'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  '/': ['..#', '..#', '.#.', '#..', '#..'], C: ['###', '#..', '#..', '#..', '###'], A: ['###', '#.#', '###', '#.#', '#.#'],
};

// ---------- the room object ----------
export function createRoom({ months }) {
  const canvas = layer(W, H), ctx = canvas.getContext('2d');
  const still = layer(W, H);
  g = still.getContext('2d'); winLights.length = 0; paintRoom();
  const glowAI = glowSprite(SCREENS.ai.glow, .22), glowQ = glowSprite(SCREENS.quant.glow, .18), glowW = glowSprite('255,190,110', .1);
  let hovered = null, last = [0, 0, 0];

  function draw(t = 0, nx = 0, ny = 0) {
    last = [t, nx, ny];
    g = ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(still, 0, 0);

    // a few city windows switch, and a plane blinks past
    winLights.forEach(([x, y, c], i) => { if (hash(i * 17 + Math.floor(t / 3 + hash(i) * 5)) < .45) B(x, y, 2, 2, '#1a1230'); else B(x, y, 2, 2, c); });
    const px = WIN.x + Math.floor((t * 4 + 30) % (WIN.w - 2));
    if (Math.floor(t * 2) % 2 === 0 && Math.abs(px - WIN.x - 63) > 2 && Math.abs(px - WIN.x - 126) > 2) B(px, WIN.y + 7, 2, 1, '#ff8a70');

    // screen contents
    drawAI(t);
    drawQuant(t, months);

    // him, at exactly 2x so every pixel stays square
    ctx.setTransform(2, 0, 0, 2, 208, 128);
    anagh(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)), (t + 2) % 4.7 < .14);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // steam from the mug
    for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) {
      const up = (j / 9 + t * .18 + i * .33) % 1;
      const x = Math.round(315 + i * 4 + Math.sin(up * 7 + i * 2 + t * .8) * 2.5);
      B(x, Math.round(186 - up * 26), 2, 2, `rgba(244,242,234,${(.34 * (1 - up)).toFixed(3)})`);
    }

    // screen light on the wall, desk and him
    ctx.globalCompositeOperation = 'lighter';
    const breathe = .92 + .08 * Math.sin(t * 2.3);
    for (const [id, img] of [['ai', glowAI], ['quant', glowQ]]) {
      const s = SCREENS[id], m = s.x + s.w / 2;
      ctx.globalAlpha = hovered === id ? 1.0 : .7 * breathe;
      ctx.drawImage(img, m - 120, 60, 240, 190);
      ctx.drawImage(img, m - 90, 180, 180, 60);
      if (hovered === id) panel(s, 0, 'rgba(255,255,255,.07)');
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(glowW, 140, -20);
    ctx.globalCompositeOperation = 'source-over';

    // yellow frame on the hovered screen
    if (hovered && SCREENS[hovered]) {
      const s = SCREENS[hovered];
      for (let i = -3; i < s.w + 3; i++) {
        const [a, b] = edge(s, Math.max(0, Math.min(s.w - 1, i)));
        if (i < -1 || i > s.w) B(s.x + i, a - 3, 1, b - a + 6, GOLD);
        else { B(s.x + i, a - 3, 1, 2, GOLD); B(s.x + i, b + 1, 1, 2, GOLD); }
      }
    }
  }

  // u, v go from 0 to 1, v from the top
  function hit(u, v) {
    const x = u * W, y = v * H;
    for (const id in SCREENS) {
      const s = SCREENS[id], i = Math.floor(x - s.x);
      if (i < -3 || i >= s.w + 3) continue;
      const [a, b] = edge(s, Math.max(0, Math.min(s.w - 1, i)));
      if (y >= a - 3 && y <= b + 3) return id;
    }
    return null;
  }

  function hover(id) {
    if (id === hovered) return;
    hovered = id; draw(...last);        // redraw so it also works in still mode
  }

  draw(0, 0, 0);
  return { canvas, draw, hit, hover };
}
