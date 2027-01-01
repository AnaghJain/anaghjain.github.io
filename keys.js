/* Round arcade keys.
   Any <a class="key"> or <button class="key"> with a <canvas> inside becomes one.
     data-c  colour of the cap      data-i  picture on the cap      data-on="deck"  sits on the yellow machine
   They dip as the pointer gets close, and go all the way down when pressed.
   A key with aria-pressed="true" stays down. */
(() => {
  const W = 30, H = 31, CX = 14.5, BASE = 18.5;      // size of the drawing, in "art pixels"
  const REST = 8, NEAR = 4, LATCH = 2, DOWN = 1;     // how far the cap sticks out
  const REACH = 150;                                 // how close the pointer has to be, in screen pixels
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;

  const caps = { green: "#3a9a5e", purple: "#8454c4", cream: "#f1eee2", red: "#dd4632", yellow: "#ffc21a" };
  const pics = {
    trophy: "..#######../###########/#.#######.#/#.#######.#/.#########./...#####.../....###..../.....#...../...#####...",
    wrench: "..##...##../.###...###./.###...###./.#########./..#######../....###..../....###..../....###..../....###....",
    talk:   ".#########./###########/##.##.##.##/###########/###########/.#########./..###....../..##......./..#........",
    mail:   "###########/#.#######.#/##.#####.##/###.###.###/####.#.####/#####.#####/###########/###########",
    person: "..###....../.#####..#../.#####..#../..###.#####/........#../.#####..#../#######..../#######....",
    code:   "......#..../..#...#.#../.#...#...#./#....#....#/.#...#...#./..#.#...#../....#......",
    card:   "###########/#.........#/#.##..###.#/#.##......#/#.....###.#/#.###.....#/#.###.###.#/#.........#/###########",
    qr:     "####.#.####/#..#.#.#..#/#..#...#..#/####.#.####/...#.##..../####.#.#.##/#..#..#.#../#..#.#..##./####.##.#.#",
    stick:  "....###..../....###..../....###..../.....#...../.....#...../..#######../.#########./.#########."
  };

  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("") };
  const oval = (x, y, cy, rx, ry) => ((x - CX) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

  /* Draw one key. lift = how far the cap sticks out, glow = 0 to 3 for the light around it. */
  function paint(k, lift, glow) {
    const g = k.cv.getContext("2d"), c = caps[k.el.dataset.c] || caps.cream, deck = k.el.dataset.on === "deck";
    const collar = deck ? "#2c262c" : "#26342c", edge = deck ? "#574d57" : "#5d7565", foot = deck ? "#120e12" : "#121a15";
    const light = mix(c, "#000000", .72 - glow * .24), top = c, rim = mix(c, "#ffffff", .5), side = mix(c, "#000000", .3), low = mix(c, "#000000", .5);
    const dot = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1) };
    g.clearRect(0, 0, W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let col = null;
      if (oval(x, y, BASE + 1.6, 14.6, 10.6)) col = foot;
      if (oval(x, y, BASE, 14.6, 10.6)) col = !oval(x + 1, y + 1, BASE, 14.6, 10.6) || !oval(x, y - 1, BASE, 14.6, 10.6) ? edge : collar;
      if (oval(x, y, BASE, 12.4, 8.8)) col = light;
      if (oval(x, y, BASE, 11, 7.6)) col = "#0a070a";
      for (let d = 0; d < lift; d++) if (oval(x, y, BASE - d, 10, 7)) col = d < lift * .45 ? low : side;
      if (oval(x, y, BASE - lift, 10, 7)) {
        const t = BASE - lift;
        col = top;
        if (!oval(x, y, t, 8.9, 6)) col = x + (y - t) * 1.4 < CX ? rim : mix(c, "#000000", .14);
      }
      if (col) dot(x, y, col);
    }
    const rows = (pics[k.el.dataset.i] || "").split("/"), w = rows[0].length;
    const ink = k.el.dataset.c === "cream" || k.el.dataset.c === "yellow" ? "#1c161c" : "#fbf9f0";
    const x0 = Math.round(CX - (w - 1) / 2), y0 = Math.round(BASE - lift - (rows.length - 1) / 2);
    rows.forEach((r, j) => [...r].forEach((v, i) => v === "#" && dot(x0 + i, y0 + j, ink)));
  }

  /* Keep every art pixel a whole number of screen pixels, so the drawing stays sharp. */
  function size(k) {
    const dpr = devicePixelRatio || 1, room = k.cv.parentElement.clientWidth || 120, want = parseFloat(getComputedStyle(k.el).getPropertyValue("--key")) || 120;
    const n = Math.max(1, Math.floor(Math.min(room, want) * dpr / W + .02));
    k.cv.style.width = W * n / dpr + "px"; k.cv.style.height = H * n / dpr + "px";
  }

  const keys = [...document.querySelectorAll(".key")].map(el => {
    const cv = el.querySelector("canvas"); cv.width = W; cv.height = H;
    return { el, cv, lift: REST, glow: 0, near: 0, held: false, pulse: 0, drawn: "" };
  });
  let px = -1e4, py = -1e4, running = false, told = "";

  const closeness = k => {
    const r = k.cv.getBoundingClientRect(), d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height * .5)), t = 1 - Math.min(1, Math.max(0, (d - r.width * .32) / REACH));
    return t * t * (3 - 2 * t);
  };

  function frame(now) {
    let busy = false, best = null;
    for (const k of keys) {
      k.near = closeness(k);
      if (k.el.matches(":focus-visible")) k.near = Math.max(k.near, 1);
      const beat = k.pulse ? (now - k.pulse) / 420 : -1, bump = beat > 0 && beat < 1 ? Math.sin(beat * Math.PI) : 0;
      if (k.pulse) { if (beat >= 1) k.pulse = 0; else busy = true }
      const latched = k.el.getAttribute("aria-pressed") === "true", n = Math.max(k.near, bump);
      const want = k.held ? DOWN : latched ? LATCH : REST - (REST - NEAR) * n;
      k.lift = still || Math.abs(want - k.lift) < .05 ? want : k.lift + (want - k.lift) * (k.held ? .6 : .3);
      if (k.lift !== want) busy = true;
      const g = latched || k.held ? 3 : Math.round(n * 3), look = Math.round(k.lift) + "," + g;
      if (look !== k.drawn) { k.drawn = look; paint(k, Math.round(k.lift), g) }
      if (k.near > .3 && (!best || k.near > best.near)) best = k;
    }
    /* Tell the page which key the pointer is closest to. */
    const say = best ? keys.indexOf(best) + ":" + Math.round(best.near * 6) : "";
    if (say !== told) { told = say; document.dispatchEvent(new CustomEvent("keynear", { detail: { el: best && best.el, near: best ? best.near : 0 } })) }
    if (busy) requestAnimationFrame(frame); else running = false;
  }
  const wake = () => { if (!running) { running = true; requestAnimationFrame(frame) } };

  const move = e => { px = e.clientX; py = e.clientY; wake() };
  const away = () => { px = py = -1e4; keys.forEach(k => k.held = false); wake() };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerdown", move, { passive: true });
  addEventListener("pointerup", e => { keys.forEach(k => k.held = false); if (e.pointerType !== "mouse") away(); wake() });
  addEventListener("pointercancel", away);
  document.documentElement.addEventListener("pointerleave", away);
  addEventListener("scroll", wake, { passive: true });
  addEventListener("focusin", wake); addEventListener("focusout", wake);
  addEventListener("resize", () => { keys.forEach(size); wake() });
  for (const k of keys) {
    k.el.addEventListener("pointerdown", () => { k.held = true; wake() });
    k.el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { k.held = true; wake() } });
    k.el.addEventListener("keyup", () => { k.held = false; wake() });
    k.el.addEventListener("blur", () => { k.held = false; wake() });
    k.el.addEventListener("click", () => { try { navigator.vibrate && navigator.vibrate(10) } catch { } wake() });
    size(k); paint(k, REST, 0); k.drawn = REST + ",0";
  }

  /* wave(list): dip the keys one after another. The page uses it to say "press one of these". */
  window.roundKeys = {
    wake,
    fit() { keys.forEach(size) },
    wave(list) { if (still) return; const now = performance.now(); keys.filter(k => list.includes(k.el)).forEach((k, i) => k.pulse = now + i * 130); wake() }
  };
})();
