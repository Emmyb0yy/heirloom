// =========================================================
// Heirloom · demo logic
// Everything here runs in the visitor's browser. Nothing is
// sent anywhere and no real money moves. Prices are illustrative.
// =========================================================

// Illustrative prices only — NOT live market data.
const STOCKS = [
  { ticker: "NVDA", name: "NVIDIA", price: 186.2 },
  { ticker: "TSLA", name: "Tesla", price: 412.5 },
  { ticker: "AAPL", name: "Apple", price: 268.4 },
  { ticker: "AMZN", name: "Amazon", price: 231.1 },
  { ticker: "MSFT", name: "Microsoft", price: 498.7 },
  { ticker: "GOOGL", name: "Alphabet", price: 252.3 },
  { ticker: "HOOD", name: "Robinhood", price: 128.4 },
  { ticker: "PLTR", name: "Palantir", price: 182.5 },
];
const AMOUNTS = [10, 25, 50, 100];
const LOCKS = [
  { id: "now", label: "Right away" },
  { id: "date", label: "On a date" },
];

const state = {
  stock: STOCKS[0],
  amount: 25,
  lock: "now",
  certNo: 427,
};

const $ = (id) => document.getElementById(id);

// ---------- build the chip buttons ----------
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
      container.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", "false"));
      b.setAttribute("aria-checked", "true");
      update();
    });
    container.appendChild(b);
  });
}

function setupChips() {
  makeChips(
    $("stockChips"), STOCKS,
    (b, s) => {
      const t = document.createElement("span"); t.textContent = s.ticker;
      const n = document.createElement("small"); n.textContent = s.name;
      b.append(t, n);
    },
    (s) => s === state.stock,
    (s) => { state.stock = s; }
  );
  makeChips(
    $("amountChips"), AMOUNTS,
    (b, a) => { b.textContent = "$" + a; },
    (a) => a === state.amount,
    (a) => { state.amount = a; $("customAmount").value = ""; }
  );
  makeChips(
    $("lockChips"), LOCKS,
    (b, l) => { b.textContent = l.label; },
    (l) => l.id === state.lock,
    (l) => { state.lock = l.id; $("lockDateWrap").hidden = l.id !== "date"; }
  );
}

// ---------- helpers ----------
function formatShares(n) {
  if (n >= 1) return n.toFixed(3);
  return n.toFixed(4);
}
function formatDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
function randomString(len) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (x) => chars[x % chars.length]).join("");
}
function clean(value, fallback) {
  const v = value.trim();
  return v.length ? v : fallback;
}

// ---------- keep the certificate in sync with the form ----------
function update() {
  const custom = Number($("customAmount").value);
  const amount = custom > 0 ? Math.min(custom, 10000) : state.amount;
  const shares = amount / state.stock.price;

  const to = clean($("toName").value, "Someone special");
  const from = clean($("fromName").value, "You");
  const msg = clean($("message").value, "");
  const occasion = $("occasion").value;

  let lockText = "Opens instantly";
  if (state.lock === "date") {
    const d = $("lockDate").value;
    lockText = d ? "Opens " + formatDate(d) : "Pick a date";
  }

  // textContent (never innerHTML) so typed text can't inject code
  $("cTo").textContent = to;
  $("cFrom").textContent = from;
  $("cShares").textContent = formatShares(shares);
  $("cTicker").textContent = state.stock.ticker;
  $("cName").textContent = "a share of " + state.stock.name;
  $("cMsg").textContent = msg ? "“" + msg + "”" : "";
  $("cSeal").textContent = occasion;
  $("cLock").textContent = lockText;
  $("certNo").textContent = "No. " + String(state.certNo).padStart(6, "0");
  $("priceNote").textContent =
    "≈ $" + amount.toLocaleString() + " at an illustrative $" + state.stock.price.toFixed(2) + " per share";

  // recipient view mirrors the same gift
  $("eFrom").textContent = from;
  $("rShares").textContent = formatShares(shares);
  $("rTicker").textContent = state.stock.ticker;
  $("rMsg").textContent = msg ? "“" + msg + "”" : "";
  $("eHint").textContent = state.lock === "date" && $("lockDate").value
    ? "Sealed until " + formatDate($("lockDate").value)
    : "Tap to open";

  // any edit after wrapping hides the old link
  $("linkBox").hidden = true;
}

// ---------- "Wrap it" ----------
function wrapGift(e) {
  e.preventDefault();
  if (state.lock === "date" && !$("lockDate").value) {
    $("lockDate").focus();
    return;
  }
  state.certNo = 400 + Math.floor(Math.random() * 9000);
  update();
  // In the real app, the part after # is a secret key that unlocks the gift vault.
  $("giftLink").textContent = "getheirloom.xyz/g/" + randomString(8) + "#k=" + randomString(22);
  $("linkBox").hidden = false;
  const cert = $("certificate");
  cert.classList.remove("pop"); void cert.offsetWidth; cert.classList.add("pop");
  resetEnvelope();
}

function copyLink() {
  const text = $("giftLink").textContent;
  const btn = $("copyLink");
  navigator.clipboard?.writeText(text).then(
    () => { btn.textContent = "Copied"; setTimeout(() => (btn.textContent = "Copy"), 1500); },
    () => { btn.textContent = "Select & copy"; }
  );
}

// ---------- sender / recipient tabs ----------
function showView(view) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
  $("senderView").hidden = view !== "sender";
  $("recipientView").hidden = view !== "recipient";
}
function resetEnvelope() {
  $("envelope").classList.remove("open");
  $("claim").hidden = true;
}
function openEnvelope() {
  const locked = state.lock === "date" && $("lockDate").value &&
    new Date($("lockDate").value + "T00:00:00") > new Date();
  if (locked) {
    $("eHint").textContent = "Still sealed. Come back on " + formatDate($("lockDate").value);
    return;
  }
  $("envelope").classList.add("open");
  $("eHint").textContent = "Opened";
  setTimeout(() => { $("claim").hidden = false; }, 450);
}

// ---------- wire everything up ----------
function init() {
  setupChips();
  ["customAmount", "toName", "fromName", "message", "occasion", "lockDate"].forEach((id) => {
    $(id).addEventListener("input", () => {
      if (id === "customAmount" && $("customAmount").value) {
        $("amountChips").querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-checked", "false"));
      }
      update();
    });
  });
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  $("lockDate").min = tomorrow;

  $("builder").addEventListener("submit", wrapGift);
  $("copyLink").addEventListener("click", copyLink);
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
  $("envelope").addEventListener("click", openEnvelope);
  $("year").textContent = new Date().getFullYear();
  update();
}

document.addEventListener("DOMContentLoaded", init);
