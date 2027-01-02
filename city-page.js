/* Joins the city to the page: scrolling drives the camera, captions fade in and out, and the same city comes back for the roof. */
import { MONTHS } from "./months.js";
import { createRoom } from "./room.js";
import { createCity } from "./city.js";

const { $, still, clamp, ease, jump } = window.site;
const canvas = $("city"), ride = $("stage"), roof = $("roof"), pin1 = $("pin1"), pin2 = $("pin2"), tip = $("tip");
const caps = [...document.querySelectorAll(".ridecap")].map(el => ({ el, at: el.dataset.at.split(" ").map(Number) }));
const phone = Math.min(innerWidth, innerHeight) < 600;
const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let city, room, here = 1;

const progress = el => { const pin = el.firstElementChild; return clamp((scrollY + (el === roof ? 53 : 0) - el.offsetTop) / Math.max(1, el.offsetHeight - pin.offsetHeight)) };
const near = el => { const r = el.getBoundingClientRect(); return r.bottom > -40 && r.top < innerHeight + 40 };
const end = () => ride.offsetTop + ride.offsetHeight - innerHeight;

function update() {
  const onRide = near(ride), onRoof = near(roof), p = progress(ride), q = progress(roof);
  $("intro").style.opacity = clamp(1 - p * 9); $("intro").style.visibility = p > .11 ? "hidden" : "";
  caps.forEach(({ el, at: [a, b] }) => el.style.opacity = ease(clamp((p - a) / .04)) * ease(clamp((b - p) / .04)));
  $("inside").style.opacity = ease(clamp((p - .955) / .035));
  const skip = p > .05 && p < .95; $("skipride").style.opacity = skip ? 1 : 0; $("skipride").style.visibility = skip ? "visible" : "hidden";
  if (!city) return;
  /* One drawing, two places: move the canvas to whichever part is on screen */
  const want = onRoof && !onRide ? 2 : 1;
  if (want !== here) { here = want; (want === 2 ? pin2 : pin1).prepend(canvas); hideTip() }
  if (onRide || onRoof) { here === 2 ? city.setRoof(q) : city.setRide(p); city.start() } else city.stop();
}

const hideTip = () => { tip.style.opacity = 0; canvas.style.cursor = ""; if (room) { room.hover(null); if (still && city) city.redraw() } };
function showTip(hit, x, y) {
  if (!hit) return hideTip();
  canvas.style.cursor = "pointer"; room.hover(hit.kind === "screen" ? hit.id : null); if (still) city.redraw();
  if (hit.kind !== "building") { tip.style.opacity = 0; return }
  const [yr, mo] = hit.month.split("-"), up = hit.change >= 0;
  tip.innerHTML = `<b>${MON[mo - 1]} ${yr}</b><span class="${up ? "up" : "down"}">${up ? "Up" : "Down"} ${Math.abs(hit.change).toFixed(1)}%</span>, closed at ${hit.close.toFixed(4)}`;
  (here === 2 ? pin2 : pin1).append(tip); const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.transform = `translate(${clamp(x + 16, 8, innerWidth - w - 8)}px,${clamp(y - h - 14, 60, innerHeight - h - 8)}px)`; tip.style.opacity = 1;
}

function flat() { document.documentElement.classList.add("flat"); const img = new Image(); img.src = "city.jpg"; img.alt = ""; img.id = "city"; canvas.replaceWith(img); pin2.prepend(Object.assign(new Image(), { src: "city.jpg", alt: "", id: "" })); pin2.firstChild.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover"; update() }

try {
  room = createRoom({ months: MONTHS });
  city = createCity(canvas, { months: MONTHS, room, still, small: phone });
  const size = () => { city.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight); update() };
  size(); new ResizeObserver(size).observe(canvas);
  window.city = city;
} catch (e) { console.warn("City needs WebGL, showing a picture instead.", e); city = null; flat() }

/* Remember how far along the ride you are, so turning the phone doesn't jump you somewhere else */
let wide = innerWidth, spot = null;
const remember = () => { spot = near(ride) ? [ride, progress(ride)] : near(roof) ? [roof, progress(roof)] : null };
addEventListener("scroll", () => { if (innerWidth === wide) remember(); hideTip(); update() }, { passive: true });
addEventListener("resize", () => {
  if (innerWidth !== wide) { const was = spot; wide = innerWidth; if (was) requestAnimationFrame(() => { const [el, p] = was, bar = el === roof ? 53 : 0; scrollTo(0, el.offsetTop - bar + p * (el.offsetHeight - el.firstElementChild.offsetHeight)); remember(); update() }) }
  update();
});
update();
let px = 0, py = 0, due = 0;
addEventListener("pointermove", e => {
  if (!city) return; city.setPointer(clamp(e.clientX / innerWidth * 2 - 1, -1, 1), clamp(e.clientY / innerHeight * 2 - 1, -1, 1));
  if (e.pointerType === "touch") return; px = e.clientX; py = e.clientY;
  if (e.target !== canvas) return hideTip();
  if (!due) due = requestAnimationFrame(() => { due = 0; const r = canvas.getBoundingClientRect(); showTip(city.pick(px - r.left, py - r.top), px, py) });
}, { passive: true });
document.addEventListener("click", e => {
  if (!city || e.target !== canvas) return; const r = canvas.getBoundingClientRect(), hit = city.pick(e.clientX - r.left, e.clientY - r.top);
  if (!hit) return; if (hit.kind === "window") city.toggleWindow(hit); else if (hit.kind === "screen") window.site.visit("work"); else showTip(hit, e.clientX, e.clientY);
});
/* The button plays the whole ride. Scrolling or touching stops it. */
$("dive").onclick = () => { $("inside").focus({ preventScroll: true }); jump(end(), 16000) };
/* Shift+F shows how smoothly the city is running (for testing) */
addEventListener("keydown", e => { if (!e.shiftKey || e.key !== "F" || !city || e.target.matches("input,textarea")) return; let b = $("fps"); if (b) return b.remove(); b = document.createElement("div"); b.id = "fps"; b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:30;background:#000;color:#fff;padding:6px 10px;font:14px monospace"; document.body.append(b); const t = setInterval(() => { if (!b.isConnected) return clearInterval(t); const s = city.stats(); b.textContent = `${Math.round(s.fps || 0)} frames a second, sharpness ${Math.round((s.scale || 1) * 100)}%` }, 500) });
