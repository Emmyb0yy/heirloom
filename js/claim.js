// =========================================================
// Heirloom · Claim page (claim.html)
// The gift secret is read from the part of the address after "#",
// which browsers never send to any server.
// =========================================================
(() => {
  const H = window.Heirloom;
  const { ethers } = H;
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = { link: null, gift: null, token: null, conn: null, claimable: false, done: false };

  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }
  function fail(msg) {
    $("stateBox").hidden = false;
    $("giftView").hidden = true;
    $("stateText").textContent = msg;
    $("stateBox").classList.add("is-error");
  }
  const showError = (msg) => ($("formError").textContent = msg || "");

  // ---------- load the gift (no wallet needed) ----------
  async function load() {
    await H.loadNetworks();
    if (H.devChainAvailable()) $$(".dev-only").forEach((b) => (b.hidden = false));

    const link = H.parseLink();
    if (!link) return fail("This gift link looks incomplete. Ask the sender to copy the whole link again.");
    const n = H.net(link.chainId);
    // The vault address always comes from Heirloom's own config, never from the link.
    if (!n || !n.vault) return fail("This gift is on a network Heirloom doesn't support.");
    state.link = link;

    let gift;
    try {
      gift = await H.vaultAt(link.chainId, H.readProvider(link.chainId)).getGift(link.id);
    } catch (e) {
      return fail("Couldn't reach Robinhood Chain right now. Check your connection and reload.");
    }
    if (Number(gift.status) === 0) return fail("We couldn't find this gift. Check the link is complete.");
    const linkAddress = new ethers.Wallet(link.privateKey).address;
    if (linkAddress.toLowerCase() !== gift.claimKey.toLowerCase()) {
      return fail("This link doesn't match the gift. Check you copied the whole link.");
    }
    state.gift = gift;
    state.token = H.tokenByAddress(link.chainId, gift.token);
    render();
  }

  function render() {
    const { link, gift, token } = state;
    const note = link.note || {};
    const now = Math.floor(Date.now() / 1000);
    const status = Number(gift.status);
    const sealed = status === 1 && Number(gift.unlockAt) > now;
    const expired = status === 1 && Number(gift.expiresAt) && Number(gift.expiresAt) <= now;
    state.claimable = status === 1 && !sealed && !expired;

    const amt = H.fmtAmount(gift.amount, 6);
    const from = note.f || "Someone";
    $("hFrom").textContent = from;
    $("occasionLine").textContent = note.o && note.o !== "Just because" ? note.o + " gift" : "A gift for you";
    $("eFrom").textContent = from;
    $("eAmt").textContent = amt;
    $("eSym").textContent = token.symbol;
    $("certNo").textContent = "No. " + String(link.id).padStart(6, "0");
    $("certChain").textContent = H.net(link.chainId).name;
    $("cTo").textContent = note.t || "you";
    $("cFrom").textContent = from;
    $("cAmount").textContent = amt;
    $("cTicker").textContent = token.symbol;
    $("cName").textContent = token.name + " stock token";
    $("cMsg").textContent = note.m ? "“" + note.m + "”" : "";

    const statusText =
      status === 2 ? "Already claimed" :
      status === 3 ? "Returned to sender" :
      sealed ? "Sealed until " + H.fmtDate(gift.unlockAt) :
      expired ? "Link expired" : "Ready to claim";
    $("cStatus").textContent = statusText;
    $("eHint").textContent = sealed ? "Sealed until " + H.fmtDate(gift.unlockAt) : "Tap to open";

    const line = $("statusLine");
    if (status === 2) line.textContent = "This gift has already been claimed.";
    else if (status === 3) line.textContent = "The sender took this gift back, so it can't be claimed.";
    else if (sealed) line.textContent = `This heirloom is sealed. It opens on ${H.fmtDate(gift.unlockAt)}. Keep this link safe until then.`;
    else if (expired) line.textContent = "This link has expired. Ask the sender to send a new one.";
    else line.textContent = Number(gift.expiresAt) ? `Claim before ${H.fmtDate(gift.expiresAt)}.` : "";

    $("claimBtn").hidden = !state.claimable;
    $$(".alt-recipient").forEach((d) => (d.hidden = !state.claimable));
    updateClaimButton();

    $("stateBox").hidden = true;
    $("giftView").hidden = false;
  }

  function updateClaimButton() {
    const label = $("claimBtn").querySelector(".btn-label");
    if (!state.conn) label.textContent = "Connect wallet to claim";
    else label.textContent = "Claim to " + H.shortAddr(recipient() || state.conn.address);
  }
  function recipient() {
    const alt = $("altAddress").value.trim();
    if (alt) return ethers.isAddress(alt) ? ethers.getAddress(alt) : null;
    return state.conn?.address || null;
  }

  // ---------- envelope ----------
  function confetti() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = $("confetti");
    box.innerHTML = "";
    const colors = ["#f0c36a", "#ffe2a3", "#c18b34", "#b3262e", "#f6efe2"];
    for (let i = 0; i < 60; i++) {
      const p = document.createElement("i");
      const a = Math.random() * Math.PI * 2, d = 140 + Math.random() * 260;
      p.style.setProperty("--x", Math.cos(a) * d + "px");
      p.style.setProperty("--y", Math.sin(a) * d - 80 + "px");
      p.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = Math.random() * 0.15 + "s";
      box.appendChild(p);
    }
  }
  function openEnvelope() {
    const env = $("envelope");
    if (env.classList.contains("open")) return;
    env.classList.add("open");
    setTimeout(confetti, 500);
    setTimeout(() => {
      $("claimCard").hidden = false;
      $("claimCard").scrollIntoView({ behavior: "smooth", block: "start" });
    }, 900);
  }

  // ---------- connect & claim ----------
  async function connect(kind) {
    $("connectMenu").hidden = true;
    showError("");
    try {
      state.conn = kind === "wallet" ? await H.connectInjected() : await H.connectDev(kind === "dev1" ? 1 : 0);
      if (kind === "wallet" && window.ethereum?.on) {
        window.ethereum.on("accountsChanged", () => location.reload());
        window.ethereum.on("chainChanged", () => location.reload());
      }
      $("connectBtn").textContent = H.shortAddr(state.conn.address);
      $("netPill").hidden = false;
      $("netName").textContent = H.net(state.conn.chainId)?.name || "Wrong network";
      updateClaimButton();
    } catch (e) {
      showError(H.friendlyError(e));
    }
  }

  async function claim() {
    showError("");
    if (!state.conn) {
      if (H.devChainAvailable() && state.link.chainId === 31337) $("connectMenu").hidden = false;
      else await connect("wallet");
      return;
    }
    const to = recipient();
    if (!to) return showError("That wallet address doesn't look right.");

    const btn = $("claimBtn");
    const label = btn.querySelector(".btn-label");
    btn.disabled = true;
    btn.classList.add("busy");
    try {
      if (state.conn.chainId !== state.link.chainId) {
        if (state.conn.kind !== "wallet") throw new Error("This gift is on a different network.");
        label.textContent = "Switching network…";
        await H.switchChain(state.link.chainId);
        return; // page reloads on chain change
      }
      label.textContent = "Signing with your gift link…";
      const signature = await H.signClaim({ chainId: state.link.chainId, id: state.link.id, recipient: to, privateKey: state.link.privateKey });
      label.textContent = "Confirm in your wallet…";
      const tx = await H.vaultAt(state.link.chainId, state.conn.signer).claim(state.link.id, to, signature);
      label.textContent = "Claiming…";
      const receipt = await tx.wait();

      state.done = true;
      $("claimActions").hidden = true;
      $("claimedBox").hidden = false;
      $("claimedText").textContent = `${H.fmtAmount(state.gift.amount, 6)} ${state.token.symbol} is now in ${H.shortAddr(to)}.`;
      $("cStatus").textContent = "Claimed";
      const url = H.explorerTx(state.link.chainId, receipt.hash);
      $("claimTx").hidden = !url;
      if (url) $("claimTx").href = url;
      confetti();
    } catch (e) {
      showError(H.friendlyError(e));
    } finally {
      btn.disabled = false;
      btn.classList.remove("busy");
      if (!state.done) updateClaimButton();
    }
  }

  async function watchToken() {
    if (!window.ethereum || state.conn?.kind !== "wallet") return toast("Open your wallet app to see it.");
    try {
      await window.ethereum.request({
        method: "wallet_watchAsset",
        params: { type: "ERC20", options: { address: state.gift.token, symbol: state.token.symbol.slice(0, 11), decimals: H.DECIMALS } },
      });
    } catch (e) {
      toast(H.friendlyError(e));
    }
  }

  // ---------- boot ----------
  document.addEventListener("DOMContentLoaded", () => {
    const env = $("envelope");
    env.addEventListener("click", openEnvelope);
    env.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEnvelope(); } });
    $("claimBtn").addEventListener("click", claim);
    $("altAddress").addEventListener("input", updateClaimButton);
    $("watchToken").addEventListener("click", watchToken);
    $("connectBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!H.devChainAvailable()) return connect("wallet");
      $("connectMenu").hidden = !$("connectMenu").hidden;
    });
    $$("[data-connect]").forEach((b) => b.addEventListener("click", () => connect(b.dataset.connect)));
    document.addEventListener("click", (e) => { if (!e.target.closest(".connect")) $("connectMenu").hidden = true; });
    load();
  });
})();
