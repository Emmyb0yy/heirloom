// =========================================================
// Heirloom · Wrap page (app.html)
// =========================================================
(() => {
  const H = window.Heirloom;
  const { ethers } = H;
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const OCCASIONS = ["Birthday", "Graduation", "New baby", "Wedding", "Holidays", "Just because"];
  const EXPIRIES = [
    { label: "7 days", days: 7 },
    { label: "30 days", days: 30 },
    { label: "1 year", days: 365 },
    { label: "Never", days: 0 },
  ];

  const state = {
    conn: null,
    chainId: null,
    symbol: null,
    balance: 0n,
    occasion: "Birthday",
    lock: "now",
    expiryDays: 30,
    busy: false,
  };

  // ---------- small UI helpers ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }
  function showError(msg) { $("formError").textContent = msg || ""; }
  function setNotice(html) {
    const n = $("notice");
    n.hidden = !html;
    n.innerHTML = html || "";
  }
  function chips(container, items, label, isActive, onPick) {
    container.innerHTML = "";
    items.forEach((item) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip plain";
      b.setAttribute("role", "radio");
      b.textContent = label(item);
      b.setAttribute("aria-checked", String(isActive(item)));
      b.addEventListener("click", () => {
        onPick(item);
        $$(".chip", container).forEach((c) => c.setAttribute("aria-checked", String(c === b)));
        render();
      });
      container.appendChild(b);
    });
  }
  const network = () => H.net(state.chainId);
  const tokenInfo = () => (state.symbol ? network()?.tokens?.[state.symbol] : null);
  const ready = () => !!(state.conn && network()?.vault);

  // ---------- connect ----------
  async function connect(kind) {
    $("connectMenu").hidden = true;
    showError("");
    try {
      state.conn = kind === "wallet" ? await H.connectInjected() : await H.connectDev(kind === "dev1" ? 1 : 0);
      state.chainId = state.conn.chainId;
      if (kind === "wallet" && window.ethereum?.on) {
        window.ethereum.on("accountsChanged", () => location.reload());
        window.ethereum.on("chainChanged", () => location.reload());
      }
      await afterConnect();
    } catch (e) {
      showError(H.friendlyError(e));
    }
  }

  async function afterConnect() {
    const n = network();
    $("connectBtn").textContent = H.shortAddr(state.conn.address);
    $("acctLabel").textContent = H.shortAddr(state.conn.address) + (state.conn.kind === "dev" ? " · test account" : "");
    $("netPill").hidden = false;
    $("netName").textContent = n ? n.name : "Unsupported network";

    if (!n || !n.vault) {
      const live = H.liveNetworks();
      const buttons = live
        .filter((l) => l.chainId !== 31337 || state.conn.kind === "dev")
        .map((l) => `<button type="button" class="btn btn-sm btn-gold" data-switch="${l.chainId}">Switch to ${l.name}</button>`)
        .join(" ");
      setNotice(
        n
          ? `<b>Heirloom isn't live on ${n.name} yet.</b> The gift vault hasn't been deployed there. ${buttons}`
          : `<b>This network isn't supported.</b> Heirloom runs on Robinhood Chain. ${buttons}`
      );
      $$("[data-switch]").forEach((b) => b.addEventListener("click", async () => {
        try { await H.switchChain(Number(b.dataset.switch)); } catch (e) { showError(H.friendlyError(e)); }
      }));
      state.symbol = null;
      renderTokens();
      render();
      return;
    }
    setNotice(state.conn.kind === "dev"
      ? "<b>Local test mode.</b> You're using a pretend blockchain on this computer with fake tokens. Nothing here is real."
      : "");
    $("certChain").textContent = n.name;
    state.symbol = state.symbol && n.tokens[state.symbol] ? state.symbol : Object.keys(n.tokens)[0];
    renderTokens();
    await refreshBalance();
    render();
    loadMyGifts();
  }

  function renderTokens() {
    const tokens = network()?.tokens || {};
    const box = $("tokenChips");
    if (!ready()) {
      box.innerHTML = '<p class="tiny muted-inline">Connect a wallet on Robinhood Chain to see your Stock Tokens.</p>';
      return;
    }
    box.innerHTML = "";
    Object.entries(tokens).forEach(([symbol, t]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.setAttribute("role", "radio");
      b.title = t.name;
      b.innerHTML = `<i>${symbol.slice(0, 2)}</i>`;
      b.append(symbol);
      b.setAttribute("aria-checked", String(symbol === state.symbol));
      b.addEventListener("click", async () => {
        state.symbol = symbol;
        $$(".chip", box).forEach((c) => c.setAttribute("aria-checked", String(c === b)));
        await refreshBalance();
        render();
      });
      box.appendChild(b);
    });
  }

  async function refreshBalance() {
    const t = tokenInfo();
    if (!ready() || !t) { $("balanceLine").textContent = ""; return; }
    try {
      state.balance = await H.tokenAt(t.address, state.conn.provider).balanceOf(state.conn.address);
      $("balanceLine").textContent = `You hold ${H.fmtAmount(state.balance, 6)} ${state.symbol}`;
    } catch (e) {
      state.balance = 0n;
      $("balanceLine").textContent = "Couldn't read your balance.";
    }
  }

  // ---------- live preview ----------
  function parsedAmount() {
    const v = $("amount").value.trim();
    if (!v) return 0n;
    try { return ethers.parseUnits(v, H.DECIMALS); } catch (_) { return null; }
  }
  function unlockAt() {
    if (state.lock !== "date" || !$("lockDate").value) return 0;
    return Math.floor(new Date($("lockDate").value + "T00:00:00").getTime() / 1000);
  }
  function expiresAt() {
    if (!state.expiryDays) return 0;
    const start = Math.max(Math.floor(Date.now() / 1000), unlockAt());
    return start + state.expiryDays * 86400;
  }

  function render() {
    const amt = parsedAmount();
    const t = tokenInfo();
    $("amountSym").textContent = state.symbol || "—";
    $("cAmount").textContent = amt ? H.fmtAmount(amt, 6) : "0";
    $("cTicker").textContent = state.symbol || "—";
    $("cName").textContent = t ? `${t.name} stock token` : "Stock token";
    $("cTo").textContent = $("toName").value.trim() || "someone special";
    $("cFrom").textContent = $("fromName").value.trim() || "you";
    const msg = $("message").value.trim();
    $("cMsg").textContent = msg ? "“" + msg + "”" : "";
    $("msgCount").textContent = $("message").value.length + "/140";
    $("cLock").textContent = unlockAt() ? "Opens " + H.fmtDate(unlockAt()) : state.lock === "date" ? "Pick a date" : "Opens instantly";

    const label = $("wrapBtn").querySelector(".btn-label");
    if (state.busy) return;
    if (!state.conn) label.textContent = "Connect wallet";
    else if (!ready()) label.textContent = "Switch network to wrap";
    else label.textContent = "Wrap it";
  }

  // ---------- wrap ----------
  function setStep(step, status) {
    const li = $("txSteps").querySelector(`[data-s="${step}"]`);
    if (li) li.dataset.state = status;
  }

  async function wrap(e) {
    e.preventDefault();
    showError("");
    if (!state.conn) {
      if (H.devChainAvailable()) $("connectMenu").hidden = false;
      else connect("wallet");
      return;
    }
    if (!ready()) { showError("Switch to a network where Heirloom is live."); return; }

    const amt = parsedAmount();
    if (amt === null) return showError("That amount doesn't look like a number.");
    if (!amt || amt <= 0n) return showError("Enter how many tokens to gift.");
    if (amt > state.balance) return showError(`You only hold ${H.fmtAmount(state.balance, 6)} ${state.symbol}.`);
    if (state.lock === "date" && !$("lockDate").value) return showError("Pick the date it opens.");

    const t = tokenInfo();
    const vaultAddr = network().vault;
    const token = H.tokenAt(t.address, state.conn.signer);
    const vault = H.vaultAt(state.chainId, state.conn.signer);

    // A brand-new key, made in this browser, just for this gift. Its secret half goes in the link.
    const linkKey = ethers.Wallet.createRandom();

    state.busy = true;
    const btn = $("wrapBtn");
    btn.disabled = true;
    btn.classList.add("busy");
    $("resultBox").hidden = true;
    $("txSteps").hidden = false;
    ["approve", "wrap", "link"].forEach((s) => setStep(s, ""));

    try {
      // 1. approval (skipped if already enough)
      setStep("approve", "active");
      btn.querySelector(".btn-label").textContent = "Confirm in your wallet…";
      const allowance = await token.allowance(state.conn.address, vaultAddr);
      if (allowance < amt) {
        const tx = await token.approve(vaultAddr, amt);
        btn.querySelector(".btn-label").textContent = "Approving…";
        await tx.wait();
      }
      setStep("approve", "done");

      // 2. lock the gift
      setStep("wrap", "active");
      btn.querySelector(".btn-label").textContent = "Confirm the gift in your wallet…";
      const tx = await vault.createGift(t.address, amt, linkKey.address, unlockAt(), expiresAt());
      btn.querySelector(".btn-label").textContent = "Wrapping…";
      const receipt = await tx.wait();
      const ev = receipt.logs.map((l) => { try { return vault.interface.parseLog(l); } catch (_) { return null; } }).find((x) => x && x.name === "GiftCreated");
      if (!ev) throw new Error("The gift was sent but its number couldn't be read. Check 'Your gifts' below.");
      const id = ev.args.id;
      setStep("wrap", "done");

      // 3. build the link
      setStep("link", "active");
      const note = {
        t: $("toName").value.trim() || undefined,
        f: $("fromName").value.trim() || undefined,
        m: $("message").value.trim() || undefined,
        o: state.occasion,
      };
      const link = H.buildLink({ chainId: state.chainId, id, privateKey: linkKey.privateKey, note });
      setStep("link", "done");

      $("certNo").textContent = "No. " + String(id).padStart(6, "0");
      const cert = $("certificate");
      cert.classList.remove("sealing"); void cert.offsetWidth; cert.classList.add("sealing");
      $("giftLink").textContent = link;
      $("openClaim").href = link;
      const txUrl = H.explorerTx(state.chainId, receipt.hash);
      $("txLink").hidden = !txUrl;
      if (txUrl) $("txLink").href = txUrl;
      $("resultBox").hidden = false;
      $("resultBox").scrollIntoView({ behavior: "smooth", block: "center" });
      toast("Gift #" + id + " wrapped. Copy your link!");

      await refreshBalance();
      loadMyGifts();
    } catch (err) {
      ["approve", "wrap", "link"].forEach((s) => { if ($("txSteps").querySelector(`[data-s="${s}"]`).dataset.state === "active") setStep(s, "error"); });
      showError(H.friendlyError(err));
    } finally {
      state.busy = false;
      btn.disabled = false;
      btn.classList.remove("busy");
      render();
    }
  }

  // ---------- your gifts ----------
  async function loadMyGifts() {
    const list = $("giftList");
    if (!ready()) { list.innerHTML = '<p class="sub">Connect a wallet on Robinhood Chain to see gifts you\'ve wrapped.</p>'; return; }
    list.innerHTML = '<p class="sub">Loading your gifts…</p>';
    try {
      const vault = H.vaultAt(state.chainId, state.conn.provider);
      const logs = await vault.queryFilter(vault.filters.GiftCreated(null, state.conn.address), network().deployBlock || 0);
      if (!logs.length) { list.innerHTML = '<p class="sub">No gifts yet. Your first heirloom is one wrap away.</p>'; return; }
      const gifts = await Promise.all(logs.map(async (l) => ({ id: l.args.id, g: await vault.getGift(l.args.id) })));
      gifts.sort((a, b) => (a.id < b.id ? 1 : -1));
      const now = Math.floor(Date.now() / 1000);
      list.innerHTML = "";
      gifts.forEach(({ id, g }) => {
        const tok = H.tokenByAddress(state.chainId, g.token);
        let status = H.STATUS[Number(g.status)];
        if (status === "Open" && g.expiresAt && Number(g.expiresAt) <= now) status = "Expired";
        else if (status === "Open" && Number(g.unlockAt) > now) status = "Sealed";
        const row = document.createElement("div");
        row.className = "gift-row spot";
        row.innerHTML = `
          <span class="gr-id">#${id}</span>
          <span class="gr-amt"><b></b> <em></em></span>
          <span class="gr-status" data-status="${status}">${status}</span>
          <span class="gr-dates"></span>
          <span class="gr-act"></span>`;
        row.querySelector(".gr-amt b").textContent = H.fmtAmount(g.amount, 6);
        row.querySelector(".gr-amt em").textContent = tok.symbol;
        const bits = [];
        if (Number(g.unlockAt) > now) bits.push("opens " + H.fmtDate(g.unlockAt));
        if (Number(g.expiresAt)) bits.push((Number(g.expiresAt) > now ? "expires " : "expired ") + H.fmtDate(g.expiresAt));
        row.querySelector(".gr-dates").textContent = bits.join(" · ");
        if (Number(g.status) === 1) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "btn btn-sm btn-ghost";
          b.textContent = "Take back";
          b.addEventListener("click", () => refund(id, b));
          row.querySelector(".gr-act").appendChild(b);
        }
        list.appendChild(row);
      });
    } catch (e) {
      list.innerHTML = "";
      const p = document.createElement("p");
      p.className = "sub";
      p.textContent = "Couldn't load your gifts: " + H.friendlyError(e);
      list.appendChild(p);
    }
  }

  async function refund(id, btn) {
    if (!confirm(`Take back gift #${id}? The link will stop working and the tokens return to your wallet.`)) return;
    btn.disabled = true;
    btn.textContent = "Confirm in wallet…";
    try {
      const tx = await H.vaultAt(state.chainId, state.conn.signer).refund(id);
      btn.textContent = "Returning…";
      await tx.wait();
      toast(`Gift #${id} is back in your wallet.`);
      await refreshBalance();
      loadMyGifts();
    } catch (e) {
      toast(H.friendlyError(e));
      btn.disabled = false;
      btn.textContent = "Take back";
    }
  }

  // ---------- boot ----------
  async function init() {
    await H.loadNetworks();
    if (H.devChainAvailable()) $$(".dev-only").forEach((b) => (b.hidden = false));

    chips($("occasionChips"), OCCASIONS, (o) => o, (o) => o === state.occasion, (o) => (state.occasion = o));
    chips($("expiryChips"), EXPIRIES, (x) => x.label, (x) => x.days === state.expiryDays, (x) => (state.expiryDays = x.days));

    const seg = $("lockSeg");
    $$("button", seg).forEach((b, i) => b.addEventListener("click", () => {
      state.lock = b.dataset.lock;
      $$("button", seg).forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      seg.dataset.pos = String(i);
      $("lockDateWrap").hidden = state.lock !== "date";
      render();
    }));
    $("lockDate").min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

    ["amount", "toName", "fromName", "message", "lockDate"].forEach((id) => $(id).addEventListener("input", render));
    $("maxBtn").addEventListener("click", () => {
      if (state.balance > 0n) { $("amount").value = ethers.formatUnits(state.balance, H.DECIMALS); render(); }
    });

    $("connectBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (!H.devChainAvailable()) return connect("wallet");
      $("connectMenu").hidden = !$("connectMenu").hidden;
    });
    $$("[data-connect]").forEach((b) => b.addEventListener("click", () => connect(b.dataset.connect)));
    document.addEventListener("click", (e) => { if (!e.target.closest(".connect")) $("connectMenu").hidden = true; });

    $("wrapForm").addEventListener("submit", wrap);
    $("copyLink").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("giftLink").textContent); toast("Link copied. Send it only to the person it's for."); }
      catch (_) { toast("Select the link and copy it manually."); }
    });
    $("refreshGifts").addEventListener("click", loadMyGifts);

    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
