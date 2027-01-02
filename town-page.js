/* Joins the street, the lift, the roads, the apartment windows and the skyline to the page. Each one only draws while it is on screen. */
import { MONTHS as months } from "./months.js";
import { createStreet } from "./street.js";
import { createLift } from "./lift.js";
import { createRoad, createSkyline } from "./strip.js";
import { createWindows } from "./windows.js";
import { ANSWERS } from "./answers.js";

const { $, still, clamp, visit } = window.site;
const parts = [];
/* Keep a drawing the right size, and run it only when it can be seen */
function add(canvas, thing, onSize) {
  const part = { canvas, thing, seen: false }; parts.push(part);
  const size = () => { thing.resize(canvas.clientWidth, canvas.clientHeight); onSize && onSize(); thing.draw(still ? 0 : performance.now() / 1000) };
  let w = canvas.clientWidth, h = canvas.clientHeight, timer; size();
  /* Redrawing everything is slow, so wait until the window stops changing size */
  new ResizeObserver(() => { if (canvas.clientWidth === w && canvas.clientHeight === h) return; clearTimeout(timer); timer = setTimeout(() => { w = canvas.clientWidth; h = canvas.clientHeight; size() }, 160) }).observe(canvas);
  new IntersectionObserver(e => { part.seen = e.at(-1).isIntersecting; wake() }, { rootMargin: "80px" }).observe(canvas);
  return thing;
}
let on = false;
const wake = () => { if (!still && !on) { on = true; requestAnimationFrame(loop) } };
function loop(now) { let any = false; for (const p of parts) if (p.seen) { any = true; p.thing.draw(now / 1000) } if (any && !document.hidden) requestAnimationFrame(loop); else on = false }
document.addEventListener("visibilitychange", wake);

/* ---------- My street ---------- */
const names = innerWidth < 600 ? { scam: "Scams", usd: "USD/CAD", tutor: "Tutor", bots: "Bots" } : { scam: "Scam checker", usd: "USD/CAD study", tutor: "Voice tutor", bots: "Chatbots" }, map = $("map"), sc = $("street");
const tags = Object.entries(names).map(([id, name]) => { const b = document.createElement("button"); b.textContent = name; b.onclick = () => visit(id); map.append(b); return { id, b } });
const street = createStreet(sc, { months, still });
function light(id) { street.hover(id); tags.forEach(t => t.b.classList.toggle("near", t.id === id)); sc.style.setProperty("cursor", id ? "pointer" : "default", "important"); if (still) street.draw(0) }
add(sc, street, () => { const d = street.doors(); tags.forEach(({ id, b }) => { const w = b.offsetWidth; b.style.transform = `translate(${clamp(d[id].x - w / 2, 6, sc.clientWidth - w - 6)}px,${Math.max(4, d[id].y - 54)}px)` }) });
const at = e => { const r = sc.getBoundingClientRect(); return street.pick(e.clientX - r.left, e.clientY - r.top) };
sc.onpointermove = e => light(at(e)); sc.onpointerleave = () => light(null); sc.onclick = e => { const id = at(e); if (id) visit(id) };
tags.forEach(({ id, b }) => { b.onpointerenter = b.onfocus = () => light(id); b.onpointerleave = b.onblur = () => light(null) });

/* ---------- The lift beside my story ---------- */
const lc = $("lift"), lift = createLift(lc, { still }), stops = [...document.querySelectorAll("[data-floor]")];
const ride = () => { const r = lc.getBoundingClientRect(); lift.set(clamp(innerHeight * .55 - r.top, 0, r.height)); if (still) lift.draw(0) };
add(lc, lift, () => { const top = lc.getBoundingClientRect().top; lift.floors(stops.map(s => { const r = s.getBoundingClientRect(), cs = parseFloat(getComputedStyle(s).paddingTop); return { id: s.dataset.floor, y: (r.top + cs + r.bottom) / 2 - top } })); ride() });
addEventListener("scroll", ride, { passive: true });

/* ---------- Roads and the last skyline ---------- */
document.querySelectorAll(".road").forEach(c => add(c, createRoad(c, { still, seed: +c.dataset.seed })));
const kc = $("skyline"), sky = createSkyline(kc, { months, still }); add(kc, sky);
const dusk = () => { const r = kc.getBoundingClientRect(); sky.lights(clamp((innerHeight - r.top) / r.height)); if (still) sky.draw(0) }; addEventListener("scroll", dusk, { passive: true }); dusk();

/* ---------- Knock on a window ---------- */
const fc = $("flats"), sills = $("sills"), flats = createWindows(fc, { still }), redraw = () => { if (still) flats.draw(0) };
const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e };
/* Each question is a real button that covers its window. The empty box after it gets the answer, so screen readers read it out. */
const flatsList = ANSWERS.map(({ q, a }, i) => {
  const cell = make("div", "cell"), b = make("button", "win"), glass = make("span", "glass"), reply = make("div", "reply");
  reply.id = "reply" + i; reply.setAttribute("aria-live", "polite"); b.setAttribute("aria-expanded", false); b.setAttribute("aria-controls", reply.id);
  b.append(glass, make("span", "ask", q)); cell.append(b, reply); sills.append(cell);
  b.onclick = () => knock(i === openNow ? -1 : i); b.onpointerenter = e => { if (e.pointerType === "mouse") { flats.hover(i); redraw() } }; b.onpointerleave = () => { flats.hover(-1); redraw() };
  return { cell, b, glass, reply, a };
});
/* The ninth window is my room. Its words come from the clock in Waterloo, not from a camera. */
const mine = make("div", "cell live"), myGlass = make("span", "glass"), myText = make("p", "ask now"), what = make("span", ""); myText.append(what, make("small", "", "Just a guess from the clock, not a camera.")); mine.append(myGlass, myText); sills.append(mine);
const pretend = new URLSearchParams(location.search).get("t"); /* ?t=21:30 shows another time, for testing */
const tick = () => { const n = flats.setTime(new Date(), pretend), words = `${n.time} in Waterloo. ${n.doing}`; if (what.textContent !== words) what.textContent = words; redraw() };

let openNow = -1, side = null;
function knock(i) {
  const old = flatsList[openNow]; if (old) { old.b.setAttribute("aria-expanded", false); old.reply.textContent = "" }
  openNow = i; side = null; flats.open(i);
  if (i >= 0) {
    const { b, reply, a } = flatsList[i], card = make("div", "card"), x = make("button", "shut", "\u00d7"); x.setAttribute("aria-label", "Close this answer"); x.onclick = () => { knock(-1); b.focus({ preventScroll: true }) };
    card.append(x, make("p", "", a)); reply.append(card); b.setAttribute("aria-expanded", true); seat();
  }
  redraw();
}
/* Put the answer beside the window that was knocked on, over the next window's glass but never over its question.
   A phone is too narrow for that, so there it goes under the question, or above the window if there is no room below. */
function seat() {
  const f = flatsList[openNow]; if (!f) return;
  const card = f.reply.firstChild, home = sills.getBoundingClientRect(), g = f.glass.getBoundingClientRect(), c = f.cell.getBoundingClientRect(), set = (x, y, tx, ty) => { card.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; card.style.setProperty("--tx", tx + "px"); card.style.setProperty("--ty", ty + "px") };
  if (innerWidth > 600) {
    const gap = parseFloat(getComputedStyle(sills).columnGap), right = c.right + gap < home.right - 20, w = c.width + gap - 20; card.style.width = w + "px";
    const h = card.offsetHeight, y = g.top - home.top + Math.min((g.height - h) / 2, g.height - h); set(right ? c.right - home.left + 20 : c.left - home.left - 20 - w, y, right ? -9 : w - 11, h / 2 - 10);
  } else {
    card.style.width = home.width + "px"; const h = card.offsetHeight, tail = g.left - home.left + g.width / 2 - 10;
    /* Choose once, when it opens, so it never jumps while you read */
    side ||= c.bottom + 10 + h < innerHeight - 8 || g.top - h - 26 < 56 && innerHeight - c.bottom > g.top - 56 ? "under" : "over";
    side === "under" ? set(0, c.bottom - home.top + 12, tail, -9) : set(0, g.top - home.top - h - 22, tail, h - 11);
  }
}
sills.onkeydown = e => { if (e.key === "Escape" && openNow >= 0) { e.stopPropagation(); const { b } = flatsList[openNow]; knock(-1); b.focus({ preventScroll: true }) } };
tick(); add(fc, flats, () => {
  const o = fc.getBoundingClientRect(), spot = (glass, cell) => { const g = glass.getBoundingClientRect(); return { x: g.left - o.left, y: g.top - o.top, w: g.width, h: g.height, foot: cell.getBoundingClientRect().bottom - o.top } };
  flats.place([...flatsList.map(f => spot(f.glass, f.cell)), spot(myGlass, mine)]); seat();
});
/* Check the clock just after each new minute, and again when someone comes back to this tab */
const minute = () => setTimeout(() => { tick(); minute() }, 60200 - Date.now() % 60000); minute();
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick() });

/* ---------- The light in my window ---------- */
$("lights").onclick = e => { const pane = e.target.closest(".pane"), off = pane.classList.toggle("off"); e.target.setAttribute("aria-pressed", !off); e.target.textContent = off ? "Turn on the light" : "Turn off the light" };
