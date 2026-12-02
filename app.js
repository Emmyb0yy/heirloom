// =========================================================
// Heirloom · interactions v2
// Runs entirely in the visitor's browser. No data is sent anywhere
// and no real money moves. Prices are illustrative, not live.
// =========================================================

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

// Illustrative prices only. NOT live market data.
const STOCKS = [
  { ticker: "NVDA", name: "NVIDIA", price: 186.2 },
  { ticker: "TSLA", name: "Tesla", price: 412.5 },
  { ticker: "AAPL", name: "Apple", price: 268.4 },
  { ticker: "AMZN", name: "Amazon", price: 231.1 },
  { ticker: "MSFT", name: "Microsoft", price: 498.7 },
  { ticker: "GOOGL", name: "Alphabet", price: 252.3 },
  { ticker: "META", name: "Meta", price: 712.9 },
  { ticker: "PLTR", name: "Palantir", price: 182.5 },
];
// Every ticker here is a canonical Robinhood Stock Token (see config/stock-tokens.mainnet.json).
const MARQUEE = [...STOCKS, { ticker: "AMD", name: "AMD" }, { ticker: "AVGO", name: "Broadcom" }, { ticker: "COIN", name: "Coinbase" }, { ticker: "NFLX", name: "Netflix" }, { ticker: "SPY", name: "S&P 500 ETF" }, { ticker: "QQQ", name: "Nasdaq-100 ETF" }];
const AMOUNTS = [10, 25, 50, 100];
const OCCASIONS = ["Birthday", "Graduation", "New baby", "Wedding", "Holidays", "Just because"];

const state = { stock: STOCKS[0], amount: 25, occasion: "Birthday", lock: "now", certNo: 427, wrapped: false };

/* =========================================================
   1. Text splitting (word-by-word reveals)
   ========================================================= */
function splitWords(el, { keepWrappers = false } = {}) {
  let i = 0;
  const walk = (node, extraClass) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
          const s = document.createElement("span");
          s.className = "w" + (extraClass ? " " + extraClass : "");
          s.style.setProperty("--i", i++);
          s.textContent = part;
          frag.appendChild(s);
        });
        node.replaceChild(frag, child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (!keepWrappers && child.classList.contains("accent")) {
          // move the accent style onto each word so the gold gradient survives the animation
          const inner = document.createElement("span");
          inner.textContent = child.textContent;
          child.replaceWith(inner);
          walk(inner, "accent");
          inner.replaceWith(...inner.childNodes);
        } else {
          walk(child, extraClass);
        }
      }
    });
  };
  walk(el);
  return i;
}

/* =========================================================
   2. Splash → page reveal
   ========================================================= */
function startPage() {
  document.body.classList.remove("is-loading");
  document.body.classList.add("ready");
  $$("[data-split]:not([data-onview])").forEach((el) => el.classList.add("in"));
}

/* =========================================================
   3. Gold dust in the hero
   ========================================================= */
function dust() {
  const canvas = $("dust");
  if (!canvas || reduceMotion) return;
  const ctx = canvas.getContext("2d");
  let w, h, dpr, parts = [], running = true;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.offsetWidth; h = canvas.offsetHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round((w * h) / 16000);
    parts = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.6 + 0.3, s: Math.random() * 0.35 + 0.08,
      a: Math.random() * 0.6 + 0.15, t: Math.random() * Math.PI * 2,
    }));
  };
  const tick = () => {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.y -= p.s; p.t += 0.01; p.x += Math.sin(p.t) * 0.15;
      if (p.y < -5) { p.y = h + 5; p.x = Math.random() * w; }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(240, 195, 106, ${p.a * (0.6 + Math.sin(p.t * 3) * 0.4)})`;
      ctx.fill();
    }
    requestAnimationFrame(tick);
  };
  resize();
  window.addEventListener("resize", resize);
  new IntersectionObserver(([e]) => {
    const was = running; running = e.isIntersecting;
    if (running && !was) tick();
  }).observe(canvas);
  tick();
}

/* =========================================================
   4. 3D tilt + foil shine on certificates
   ========================================================= */
function tilt(area, target, strength = 12) {
  if (!area || !target || !finePointer || reduceMotion) return;
  const cert = target.querySelector(".cert");
  area.addEventListener("pointermove", (e) => {
    const r = target.getBoundingClientRect();
    const px = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    const py = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
    target.style.transform = `rotateY(${(px - 0.5) * strength}deg) rotateX(${(0.5 - py) * strength}deg)`;
    cert.style.setProperty("--mx", px * 100 + "%");
    cert.style.setProperty("--my", py * 100 + "%");
    cert.style.setProperty("--fx", px * 100 + "%");
  });
  area.addEventListener("pointerleave", () => {
    target.style.transform = "";
    cert.style.removeProperty("--mx"); cert.style.removeProperty("--my"); cert.style.removeProperty("--fx");
  });
}

/* =========================================================
   5. Scroll effects
   ========================================================= */
function scrollEffects() {
  // fade-up blocks
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
  $$(".reveal-up, [data-onview]").forEach((el) => io.observe(el));

  // count-up stats
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      counter.unobserve(e.target);
      const el = e.target, end = Number(el.dataset.count), prefix = el.dataset.prefix || "";
      if (reduceMotion || end === 0) { el.textContent = prefix + end; return; }
      const t0 = performance.now(), dur = 1400;
      const step = (t) => {
        const k = Math.min((t - t0) / dur, 1), eased = 1 - Math.pow(1 - k, 4);
        el.textContent = prefix + Math.round(end * eased);
        if (k < 1) requestAnimationFrame(step);
      };
      el.textContent = prefix + "0";
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  $$("[data-count]").forEach((el) => counter.observe(el));

  // lore words light up as you scroll
  const lore = document.querySelector("[data-scrub]");
  const loreWords = lore ? $$(".w", lore) : [];

  // sticky story steps
  const steps = $$(".story-step"), scenes = $$(".stage-scene");
  const stepIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const n = e.target.dataset.step;
      steps.forEach((s) => s.classList.toggle("is-active", s === e.target));
      scenes.forEach((s) => s.classList.toggle("is-active", s.dataset.scene === n));
    });
  }, { rootMargin: "-45% 0px -45% 0px" });
  steps.forEach((s) => stepIO.observe(s));

  // nav hide/show + token bar
  const nav = $("nav"), bar = $("tokenBar");
  let lastY = window.scrollY, barClosed = sessionStorage.getItem("hl-bar") === "closed";
  $("tbClose").addEventListener("click", () => { barClosed = true; sessionStorage.setItem("hl-bar", "closed"); bar.classList.remove("show"); });

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY, vh = window.innerHeight;
    nav.classList.toggle("hide", y > lastY && y > 200);
    lastY = y;
    bar.classList.toggle("show", !barClosed && y > vh * 0.8);

    if (lore) {
      const r = lore.getBoundingClientRect();
      const progress = (vh * 0.85 - r.top) / (r.height + vh * 0.25);
      const lit = Math.floor(Math.min(Math.max(progress, 0), 1) * loreWords.length);
      loreWords.forEach((w, i) => w.classList.toggle("lit", i < lit));
    }
    ticking = false;
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
}

/* =========================================================
   6. Small delights: spotlight cards, magnetic buttons, marquee
   ========================================================= */
function delights() {
  if (finePointer) {
    $$(".spot").forEach((el) => el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--sx", e.clientX - r.left + "px");
      el.style.setProperty("--sy", e.clientY - r.top + "px");
    }));
    if (!reduceMotion) {
      $$(".magnetic").forEach((el) => {
        el.addEventListener("pointermove", (e) => {
          const r = el.getBoundingClientRect();
          el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
        });
        el.addEventListener("pointerleave", () => { el.style.transform = ""; });
      });
    }
  }

  const track = $("marquee");
  const html = MARQUEE.map((s) => `<span class="tick"><i>${s.ticker.slice(0, 2)}</i><b>${s.ticker}</b><span>${s.name}</span></span>`).join("");
  track.innerHTML = html + html; // doubled so the loop is seamless
}

/* =========================================================
   7. The gift demo
   ========================================================= */
function makeChips(container, items, render, isActive, onPick) {
  container.innerHTML = "";
  items.forEach((item) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("role", "radio");
    render(b, item);
    b.setAttribute("aria-checked", String(isActive(item)));
    b.addEventListener("click", () => {
      onPick(item);
      $$(".chip", container).forEach((c) => c.setAttribute("aria-checked", "false"));
      b.setAttribute("aria-checked", "true");
      update();
    });
    container.appendChild(b);
  });
}

const fmtShares = (n) => (n >= 1 ? n.toFixed(3) : n.toFixed(4));
const fmtDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const clean = (v, fallback) => (v.trim().length ? v.trim() : fallback);
function randomString(len) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), (x) => chars[x % chars.length]).join("");
}
function currentAmount() {
  const custom = Number($("customAmount").value);
  return custom > 0 ? Math.min(custom, 10000) : state.amount;
}
function isSealed() {
  const d = $("lockDate").value;
  return state.lock === "date" && d && new Date(d + "T00:00:00") > new Date();
}

let sharesAnim;
function animateNumber(el, to) {
  cancelAnimationFrame(sharesAnim);
  const from = parseFloat(el.textContent) || 0;
  if (reduceMotion || from === to) { el.textContent = fmtShares(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min((t - t0) / 450, 1), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmtShares(from + (to - from) * e);
    if (k < 1) sharesAnim = requestAnimationFrame(step);
  };
  sharesAnim = requestAnimationFrame(step);
}

function update() {
  const amount = currentAmount();
  const shares = amount / state.stock.price;
  const to = clean($("toName").value, "Someone special");
  const from = clean($("fromName").value, "You");
  const msg = $("message").value.trim();
  const quoted = msg ? "“" + msg + "”" : "";

  let lockText = "Opens instantly";
  if (state.lock === "date") lockText = $("lockDate").value ? "Opens " + fmtDate($("lockDate").value) : "Pick a date";

  // textContent (never innerHTML) so typed text can't inject code
  $("cTo").textContent = to;
  $("cFrom").textContent = from;
  animateNumber($("cShares"), shares);
  $("cTicker").textContent = state.stock.ticker;
  $("cName").textContent = state.stock.name + " stock token";
  $("cMsg").textContent = quoted;
  $("cLock").textContent = lockText;
  $("certNo").textContent = "No. " + String(state.certNo).padStart(6, "0");
  $("priceNote").textContent = `≈ $${amount.toLocaleString()} at an illustrative $${state.stock.price.toFixed(2)} per token`;
  $("msgCount").textContent = $("message").value.length + "/140";

  $("eFrom").textContent = from;
  ["rShares", "rShares2"].forEach((id) => ($(id).textContent = fmtShares(shares)));
  ["rTicker", "rTicker2"].forEach((id) => ($(id).textContent = state.stock.ticker));
  $("rMsg").textContent = quoted;
  $("eHint").textContent = isSealed() ? "Sealed until " + fmtDate($("lockDate").value) : "Tap to open";

  // editing after wrapping un-seals the preview
  if (state.wrapped) {
    state.wrapped = false;
    $("linkBox").hidden = true;
    $("certificate").classList.remove("sealing");
  }
  resetEnvelope();
}

function typeInto(el, text) {
  if (reduceMotion) { el.textContent = text; return; }
  el.textContent = "";
  let i = 0;
  const id = setInterval(() => {
    el.textContent = text.slice(0, ++i);
    if (i >= text.length) clearInterval(id);
  }, 18);
}

function wrapGift(e) {
  e.preventDefault();
  if (state.lock === "date" && !$("lockDate").value) { $("lockDate").focus(); return; }
  const btn = $("wrapBtn");
  btn.classList.add("busy"); btn.disabled = true;
  showView("sender");
  setTimeout(() => {
    state.certNo = 400 + Math.floor(Math.random() * 9000);
    update();
    const cert = $("certificate");
    cert.classList.remove("sealing"); void cert.offsetWidth; cert.classList.add("sealing");
    state.wrapped = true;
    $("linkBox").hidden = false;
    // In the real app, the part after # is the secret key that opens the gift vault.
    typeInto($("giftLink"), "getheirloom.xyz/g/" + randomString(8) + "#k=" + randomString(22));
    btn.classList.remove("busy"); btn.disabled = false;
    btn.querySelector(".btn-label").textContent = "Wrap another";
  }, 650);
}

function copyLink() {
  const btn = $("copyLink");
  navigator.clipboard?.writeText($("giftLink").textContent).then(
    () => { btn.textContent = "Copied ✓"; setTimeout(() => (btn.textContent = "Copy"), 1600); },
    () => { btn.textContent = "Select & copy"; }
  );
}

function showView(view) {
  const tabs = document.querySelector(".tabs");
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
  tabs.dataset.pos = view === "recipient" ? "1" : "0";
  $("senderView").hidden = view !== "sender";
  $("recipientView").hidden = view !== "recipient";
}

function resetEnvelope() {
  $("envelope").classList.remove("open");
  $("claim").hidden = true;
  $("confetti").innerHTML = "";
}

function confetti() {
  if (reduceMotion) return;
  const box = $("confetti");
  box.innerHTML = "";
  const colors = ["#f0c36a", "#ffe2a3", "#c18b34", "#b3262e", "#f6efe2"];
  for (let i = 0; i < 44; i++) {
    const p = document.createElement("i");
    const angle = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 200;
    p.style.setProperty("--x", Math.cos(angle) * dist + "px");
    p.style.setProperty("--y", Math.sin(angle) * dist - 60 + "px");
    p.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.15 + "s";
    box.appendChild(p);
  }
}

function openEnvelope() {
  const env = $("envelope");
  if (env.classList.contains("open")) return;
  if (isSealed()) {
    $("eHint").textContent = "Still sealed until " + fmtDate($("lockDate").value);
    env.classList.remove("shake"); void env.offsetWidth; env.classList.add("shake");
    return;
  }
  env.classList.add("open");
  setTimeout(confetti, 550);
  setTimeout(() => { $("claim").hidden = false; }, 900);
}

function demo() {
  makeChips($("stockChips"), STOCKS,
    (b, s) => { b.innerHTML = `<i>${s.ticker.slice(0, 2)}</i>${s.ticker}`; b.title = s.name; },
    (s) => s === state.stock, (s) => { state.stock = s; });
  makeChips($("amountChips"), AMOUNTS,
    (b, a) => { b.classList.add("plain"); b.textContent = "$" + a; },
    (a) => a === state.amount && !$("customAmount").value,
    (a) => { state.amount = a; $("customAmount").value = ""; });
  makeChips($("occasionChips"), OCCASIONS,
    (b, o) => { b.classList.add("plain"); b.textContent = o; },
    (o) => o === state.occasion, (o) => { state.occasion = o; });

  // segmented lock control
  const seg = $("lockSeg");
  $$("button", seg).forEach((b, i) => b.addEventListener("click", () => {
    state.lock = b.dataset.lock;
    $$("button", seg).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    seg.dataset.pos = String(i);
    $("lockDateWrap").hidden = state.lock !== "date";
    update();
  }));

  ["customAmount", "toName", "fromName", "message", "lockDate"].forEach((id) => {
    $(id).addEventListener("input", () => {
      if (id === "customAmount") {
        const has = !!$("customAmount").value;
        $$(".chip", $("amountChips")).forEach((c) => c.setAttribute("aria-checked", String(!has && c.textContent === "$" + state.amount)));
      }
      update();
    });
  });
  $("lockDate").min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  $("builder").addEventListener("submit", wrapGift);
  $("copyLink").addEventListener("click", copyLink);
  $$(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
  const env = $("envelope");
  env.addEventListener("click", openEnvelope);
  env.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEnvelope(); } });
  update();
}

/* =========================================================
   Boot
   ========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  $$("[data-split]").forEach((el) => splitWords(el));
  const lore = document.querySelector("[data-scrub]");
  if (lore) splitWords(lore, { keepWrappers: true });

  $("year").textContent = new Date().getFullYear();
  demo();
  delights();
  scrollEffects();
  dust();
  tilt($("hero"), $("heroTilt"), 16);
  tilt(document.querySelector(".preview"), $("previewTilt"), 10);

  // splash: short on repeat visits, skipped for reduced motion
  const seen = sessionStorage.getItem("hl-seen");
  sessionStorage.setItem("hl-seen", "1");
  setTimeout(startPage, reduceMotion ? 0 : seen ? 350 : 1500);
});
