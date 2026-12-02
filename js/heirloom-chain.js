// =========================================================
// Heirloom · shared blockchain helpers (used by app.html and claim.html)
// Needs vendor/ethers-*.umd.min.js loaded first (window.ethers).
// =========================================================
window.Heirloom = (() => {
  const { ethers } = window;

  const VAULT_ABI = [
    "function createGift(address token, uint256 amount, address claimKey, uint64 unlockAt, uint64 expiresAt) returns (uint256 id)",
    "function claim(uint256 id, address recipient, bytes signature)",
    "function refund(uint256 id)",
    "function getGift(uint256 id) view returns (tuple(address sender, address token, address claimKey, uint64 unlockAt, uint64 expiresAt, uint8 status, uint256 amount))",
    "function CLAIM_TAG() view returns (bytes32)",
    "function nextGiftId() view returns (uint256)",
    "event GiftCreated(uint256 indexed id, address indexed sender, address indexed token, uint256 amount, address claimKey, uint64 unlockAt, uint64 expiresAt)",
    "event GiftClaimed(uint256 indexed id, address indexed recipient, address indexed relayer)",
    "event GiftRefunded(uint256 indexed id, address indexed sender)",
    "error TokenNotAllowed()",
    "error ZeroAmount()",
    "error ZeroAddress()",
    "error ClaimKeyAlreadyUsed()",
    "error BadExpiry()",
    "error NotOpen()",
    "error NotYetUnlocked(uint64 unlockAt)",
    "error Expired()",
    "error BadSignature()",
    "error NotSender()",
  ];
  const TOKEN_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function balanceOfUI(address) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 value) returns (bool)",
    "error IsPaused()",
    "error Blocked(address account)",
    "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
    "error ERC20InsufficientAllowance(address spender, uint256 allowance, uint256 needed)",
  ];
  const STATUS = ["None", "Open", "Claimed", "Refunded"];
  const DECIMALS = 18; // every Robinhood Stock Token uses 18 decimals

  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  let networks = null;

  // ---------- config ----------
  async function loadNetworks() {
    if (networks) return networks;
    const main = await fetch("config/deployments.json", { cache: "no-store" }).then((r) => r.json());
    networks = { ...main };
    if (isLocalHost) {
      try {
        const local = await fetch("config/deployments.local.json", { cache: "no-store" });
        if (local.ok) Object.assign(networks, await local.json());
      } catch (_) { /* no local chain, fine */ }
    }
    delete networks._note;
    return networks;
  }
  const net = (chainId) => networks && networks[String(chainId)];
  const liveNetworks = () => Object.entries(networks || {}).filter(([, n]) => n.vault).map(([id, n]) => ({ chainId: Number(id), ...n }));
  const devChainAvailable = () => isLocalHost && !!net(31337);

  // ---------- providers & wallets ----------
  function readProvider(chainId) {
    const n = net(chainId);
    if (!n) throw new Error("Unsupported network " + chainId);
    return new ethers.JsonRpcProvider(n.rpc, Number(chainId), { staticNetwork: true });
  }

  async function connectInjected() {
    if (!window.ethereum) throw new Error("No wallet found. Install a browser wallet like MetaMask or Rabby, then reload.");
    const provider = new ethers.BrowserProvider(window.ethereum, "any");
    await provider.send("eth_requestAccounts", []);
    const signer = await provider.getSigner();
    const { chainId } = await provider.getNetwork();
    return { provider, signer, address: await signer.getAddress(), chainId: Number(chainId), kind: "wallet" };
  }

  // Local testing only: Hardhat's built-in test accounts (public keys, worthless fake money).
  async function connectDev(index = 0) {
    if (!devChainAvailable()) throw new Error("Local test chain not available.");
    const provider = new ethers.JsonRpcProvider(net(31337).rpc, 31337, { staticNetwork: true });
    const signer = await provider.getSigner(index);
    return { provider, signer, address: await signer.getAddress(), chainId: 31337, kind: "dev" };
  }

  async function switchChain(chainId) {
    const n = net(chainId);
    const hex = "0x" + Number(chainId).toString(16);
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
    } catch (e) {
      if (e && (e.code === 4902 || e?.data?.originalError?.code === 4902)) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: hex,
            chainName: n.name,
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [n.rpc],
            blockExplorerUrls: n.explorer ? [n.explorer] : [],
          }],
        });
      } else {
        throw e;
      }
    }
  }

  const vaultAt = (chainId, runner) => new ethers.Contract(net(chainId).vault, VAULT_ABI, runner);
  const tokenAt = (address, runner) => new ethers.Contract(address, TOKEN_ABI, runner);

  function tokenByAddress(chainId, address) {
    const tokens = net(chainId)?.tokens || {};
    for (const [symbol, t] of Object.entries(tokens)) {
      if (t.address.toLowerCase() === String(address).toLowerCase()) return { symbol, ...t };
    }
    return { symbol: "?", name: "Unknown token", address };
  }

  // ---------- gift link ----------
  const b64url = {
    encode(obj) {
      const bytes = new TextEncoder().encode(JSON.stringify(obj));
      let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    decode(str) {
      const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))));
    },
  };

  // Everything after "#" stays in the browser: it is never sent to any server.
  function buildLink({ chainId, id, privateKey, note }) {
    const base = location.origin + location.pathname.replace(/[^/]*$/, "") + "claim.html";
    const params = new URLSearchParams({ c: String(chainId), g: String(id), k: privateKey });
    if (note) params.set("n", b64url.encode(note));
    return base + "#" + params.toString();
  }

  function parseLink(hash = location.hash) {
    const p = new URLSearchParams(hash.replace(/^#/, ""));
    const chainId = Number(p.get("c")), id = p.get("g"), key = p.get("k");
    if (!chainId || !id || !key || !/^0x[0-9a-fA-F]{64}$/.test(key) || !/^\d+$/.test(id)) return null;
    let note = null;
    try { if (p.get("n")) note = b64url.decode(p.get("n")); } catch (_) { note = null; }
    return { chainId, id: BigInt(id), privateKey: key, note };
  }

  // The link key signs "gift #id goes to <recipient>". Must match HeirloomVault.claimDigest.
  async function signClaim({ chainId, id, recipient, privateKey }) {
    const linkKey = new ethers.Wallet(privateKey);
    const inner = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["bytes32", "uint256", "address", "uint256", "address"],
        [ethers.id("HEIRLOOM_CLAIM_V1"), chainId, net(chainId).vault, id, recipient]
      )
    );
    return linkKey.signMessage(ethers.getBytes(inner));
  }

  // ---------- formatting ----------
  function fmtAmount(raw, digits = 4) {
    const n = Number(ethers.formatUnits(raw, DECIMALS));
    if (n === 0) return "0";
    if (n < 0.0001) return "<0.0001";
    return n.toLocaleString(undefined, { maximumFractionDigits: digits });
  }
  const shortAddr = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "");
  const fmtDate = (secs) => new Date(Number(secs) * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const explorerTx = (chainId, hash) => (net(chainId)?.explorer ? `${net(chainId).explorer}/tx/${hash}` : null);

  // Turn blockchain errors into plain English.
  const errIface = new ethers.Interface([...VAULT_ABI.filter((x) => x.startsWith("error")), ...TOKEN_ABI.filter((x) => x.startsWith("error"))]);
  const MESSAGES = {
    TokenNotAllowed: "That token isn't on Heirloom's official Robinhood Stock Token list.",
    ZeroAmount: "Enter an amount above zero.",
    ZeroAddress: "Missing a wallet address.",
    ClaimKeyAlreadyUsed: "This gift key was already used. Please try wrapping again.",
    BadExpiry: "The expiry date has to be in the future and after the opening date.",
    NotOpen: "This gift has already been claimed or returned.",
    NotYetUnlocked: "This heirloom is still sealed. It can be opened on its unlock date.",
    Expired: "This gift link has expired. The sender can still take it back.",
    BadSignature: "This link doesn't match the gift. Check you copied the whole link.",
    NotSender: "Only the person who sent this gift can take it back.",
    IsPaused: "Robinhood has paused Stock Token transfers right now. Nothing is lost. Try again later.",
    Blocked: "Robinhood has blocked one of the wallets involved, so the transfer can't go through.",
    ERC20InsufficientBalance: "Your wallet doesn't hold enough of that token.",
    ERC20InsufficientAllowance: "The vault wasn't approved to move that much. Try again.",
  };
  function friendlyError(e) {
    if (e?.code === "ACTION_REJECTED" || e?.code === 4001 || e?.info?.error?.code === 4001) return "You cancelled the request in your wallet.";
    const data = e?.data || e?.info?.error?.data || e?.error?.data || e?.revert?.data;
    const name = e?.revert?.name || (() => { try { return data ? errIface.parseError(data)?.name : null; } catch (_) { return null; } })();
    if (name && MESSAGES[name]) return MESSAGES[name];
    if (/insufficient funds/i.test(e?.message || "")) return "Your wallet needs a little ETH on this network to pay the gas fee.";
    return e?.shortMessage || e?.reason || e?.message || "Something went wrong.";
  }

  return {
    ethers, STATUS, DECIMALS, loadNetworks, net, liveNetworks, devChainAvailable, readProvider,
    connectInjected, connectDev, switchChain, vaultAt, tokenAt, tokenByAddress,
    buildLink, parseLink, signClaim, fmtAmount, shortAddr, fmtDate, explorerTx, friendlyError,
  };
})();
