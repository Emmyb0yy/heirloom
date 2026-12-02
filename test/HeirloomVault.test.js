// Tests for HeirloomVault. Run with:  npm test
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const ONE = ethers.parseUnits("1", 18);
const DAY = 24 * 60 * 60;

describe("HeirloomVault", function () {
  async function deploy() {
    const [owner, sender, recipient, relayer, stranger, other] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MockStockToken");
    const nvda = await Token.deploy("NVIDIA Robinhood Token", "NVDA");
    const fake = await Token.deploy("NVIDIA Robinhood Coin", "NVDA"); // look-alike scam token

    const Vault = await ethers.getContractFactory("HeirloomVault");
    const vault = await Vault.deploy(owner.address, [await nvda.getAddress()]);

    await nvda.mint(sender.address, ONE * 100n);
    await fake.mint(sender.address, ONE * 100n);
    await nvda.connect(sender).approve(await vault.getAddress(), ethers.MaxUint256);
    await fake.connect(sender).approve(await vault.getAddress(), ethers.MaxUint256);

    return { vault, nvda, fake, owner, sender, recipient, relayer, stranger, other };
  }

  // What the website does: make a fresh one-time key for the link.
  const newLinkKey = () => ethers.Wallet.createRandom();

  // What the claim page does: sign "gift #id goes to <recipient>" with the link key.
  async function signClaim(linkKey, vault, id, recipient) {
    const { chainId } = await ethers.provider.getNetwork();
    const inner = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["bytes32", "uint256", "address", "uint256", "address"],
        [await vault.CLAIM_TAG(), chainId, await vault.getAddress(), id, recipient]
      )
    );
    return linkKey.signMessage(ethers.getBytes(inner));
  }

  async function wrap(ctx, { amount = ONE * 5n, unlockAt = 0, expiresAt = 0, token } = {}) {
    const key = newLinkKey();
    const t = token || ctx.nvda;
    const tx = await ctx.vault.connect(ctx.sender).createGift(await t.getAddress(), amount, key.address, unlockAt, expiresAt);
    await tx.wait();
    const id = (await ctx.vault.nextGiftId()) - 1n;
    return { key, id };
  }

  describe("setup", function () {
    it("sets the owner and the allowed token list", async function () {
      const { vault, nvda, fake, owner } = await loadFixture(deploy);
      expect(await vault.owner()).to.equal(owner.address);
      expect(await vault.allowedToken(await nvda.getAddress())).to.equal(true);
      expect(await vault.allowedToken(await fake.getAddress())).to.equal(false);
    });

    it("only the owner can change the token list", async function () {
      const { vault, fake, stranger } = await loadFixture(deploy);
      await expect(vault.connect(stranger).setTokenAllowed(await fake.getAddress(), true))
        .to.be.revertedWithCustomError(vault, "OwnableUnauthorizedAccount");
    });

    it("ownership moves in two steps (new owner must accept)", async function () {
      const { vault, owner, other } = await loadFixture(deploy);
      await vault.connect(owner).transferOwnership(other.address);
      expect(await vault.owner()).to.equal(owner.address);
      await vault.connect(other).acceptOwnership();
      expect(await vault.owner()).to.equal(other.address);
    });
  });

  describe("wrapping a gift", function () {
    it("locks the tokens in the vault and records the gift", async function () {
      const ctx = await loadFixture(deploy);
      const key = newLinkKey();
      const amount = ONE * 5n;
      await expect(ctx.vault.connect(ctx.sender).createGift(await ctx.nvda.getAddress(), amount, key.address, 0, 0))
        .to.emit(ctx.vault, "GiftCreated")
        .withArgs(1n, ctx.sender.address, await ctx.nvda.getAddress(), amount, key.address, 0, 0);

      expect(await ctx.nvda.balanceOf(await ctx.vault.getAddress())).to.equal(amount);
      const g = await ctx.vault.getGift(1);
      expect(g.sender).to.equal(ctx.sender.address);
      expect(g.claimKey).to.equal(key.address);
      expect(g.amount).to.equal(amount);
      expect(g.status).to.equal(1n); // Open
    });

    it("refuses look-alike tokens that aren't on the official list", async function () {
      const ctx = await loadFixture(deploy);
      await expect(wrap(ctx, { token: ctx.fake })).to.be.revertedWithCustomError(ctx.vault, "TokenNotAllowed");
    });

    it("refuses a zero amount", async function () {
      const ctx = await loadFixture(deploy);
      await expect(wrap(ctx, { amount: 0n })).to.be.revertedWithCustomError(ctx.vault, "ZeroAmount");
    });

    it("refuses an empty link key", async function () {
      const ctx = await loadFixture(deploy);
      await expect(ctx.vault.connect(ctx.sender).createGift(await ctx.nvda.getAddress(), ONE, ethers.ZeroAddress, 0, 0))
        .to.be.revertedWithCustomError(ctx.vault, "ZeroAddress");
    });

    it("never lets one link key open two gifts", async function () {
      const ctx = await loadFixture(deploy);
      const key = newLinkKey();
      const token = await ctx.nvda.getAddress();
      await ctx.vault.connect(ctx.sender).createGift(token, ONE, key.address, 0, 0);
      await expect(ctx.vault.connect(ctx.sender).createGift(token, ONE, key.address, 0, 0))
        .to.be.revertedWithCustomError(ctx.vault, "ClaimKeyAlreadyUsed");
    });

    it("refuses an expiry in the past or before the unlock time", async function () {
      const ctx = await loadFixture(deploy);
      const now = await time.latest();
      await expect(wrap(ctx, { expiresAt: now - 1 })).to.be.revertedWithCustomError(ctx.vault, "BadExpiry");
      await expect(wrap(ctx, { unlockAt: now + 10 * DAY, expiresAt: now + 5 * DAY }))
        .to.be.revertedWithCustomError(ctx.vault, "BadExpiry");
    });
  });

  describe("claiming a gift", function () {
    it("sends the gift to the recipient; anyone (a relayer) can pay the gas", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);

      await expect(ctx.vault.connect(ctx.relayer).claim(id, ctx.recipient.address, sig))
        .to.emit(ctx.vault, "GiftClaimed")
        .withArgs(id, ctx.recipient.address, ctx.relayer.address);

      expect(await ctx.nvda.balanceOf(ctx.recipient.address)).to.equal(ONE * 5n);
      expect(await ctx.nvda.balanceOf(ctx.relayer.address)).to.equal(0n);
      expect((await ctx.vault.getGift(id)).status).to.equal(2n); // Claimed
    });

    it("rejects a signature from the wrong key", async function () {
      const ctx = await loadFixture(deploy);
      const { id } = await wrap(ctx);
      const sig = await signClaim(newLinkKey(), ctx.vault, id, ctx.recipient.address);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.revertedWithCustomError(ctx.vault, "BadSignature");
    });

    it("can't be hijacked: a copied claim can't be redirected to another wallet", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const sigForRecipient = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await expect(ctx.vault.connect(ctx.stranger).claim(id, ctx.stranger.address, sigForRecipient))
        .to.be.revertedWithCustomError(ctx.vault, "BadSignature");
    });

    it("can only be claimed once", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await ctx.vault.claim(id, ctx.recipient.address, sig);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.revertedWithCustomError(ctx.vault, "NotOpen");
    });

    it("a signature for one gift can't open a different gift", async function () {
      const ctx = await loadFixture(deploy);
      const a = await wrap(ctx);
      const b = await wrap(ctx);
      const sigA = await signClaim(a.key, ctx.vault, a.id, ctx.recipient.address);
      await expect(ctx.vault.claim(b.id, ctx.recipient.address, sigA)).to.be.revertedWithCustomError(ctx.vault, "BadSignature");
    });

    it("a signature for one vault can't be replayed on another vault", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const Vault = await ethers.getContractFactory("HeirloomVault");
      const vault2 = await Vault.deploy(ctx.owner.address, [await ctx.nvda.getAddress()]);
      await ctx.nvda.connect(ctx.sender).approve(await vault2.getAddress(), ethers.MaxUint256);
      // same gift id (1) and same link key on a second vault
      await vault2.connect(ctx.sender).createGift(await ctx.nvda.getAddress(), ONE, key.address, 0, 0);
      expect(id).to.equal(1n);
      const sigForVault1 = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await expect(vault2.claim(id, ctx.recipient.address, sigForVault1)).to.be.revertedWithCustomError(vault2, "BadSignature");
    });

    it("refuses a zero recipient", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const sig = await signClaim(key, ctx.vault, id, ethers.ZeroAddress);
      await expect(ctx.vault.claim(id, ethers.ZeroAddress, sig)).to.be.revertedWithCustomError(ctx.vault, "ZeroAddress");
    });
  });

  describe("time-locked heirlooms and expiry", function () {
    it("stays sealed until the unlock date, then opens", async function () {
      const ctx = await loadFixture(deploy);
      const unlockAt = (await time.latest()) + 30 * DAY;
      const { key, id } = await wrap(ctx, { unlockAt });
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);

      await expect(ctx.vault.claim(id, ctx.recipient.address, sig))
        .to.be.revertedWithCustomError(ctx.vault, "NotYetUnlocked")
        .withArgs(unlockAt);

      await time.increaseTo(unlockAt);
      await ctx.vault.claim(id, ctx.recipient.address, sig);
      expect(await ctx.nvda.balanceOf(ctx.recipient.address)).to.equal(ONE * 5n);
    });

    it("can't be claimed after it expires, but the sender can still take it back", async function () {
      const ctx = await loadFixture(deploy);
      const expiresAt = (await time.latest()) + 30 * DAY;
      const { key, id } = await wrap(ctx, { expiresAt });
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);

      await time.increaseTo(expiresAt);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.revertedWithCustomError(ctx.vault, "Expired");

      await ctx.vault.connect(ctx.sender).refund(id);
      expect(await ctx.nvda.balanceOf(ctx.sender.address)).to.equal(ONE * 100n);
    });
  });

  describe("return to sender", function () {
    it("the sender can take back an unclaimed gift any time, even while sealed", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx, { unlockAt: (await time.latest()) + 365 * DAY });
      await expect(ctx.vault.connect(ctx.sender).refund(id)).to.emit(ctx.vault, "GiftRefunded").withArgs(id, ctx.sender.address);
      expect(await ctx.nvda.balanceOf(ctx.sender.address)).to.equal(ONE * 100n);

      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.revertedWithCustomError(ctx.vault, "NotOpen");
    });

    it("nobody else can take it back, not even the vault owner", async function () {
      const ctx = await loadFixture(deploy);
      const { id } = await wrap(ctx);
      await expect(ctx.vault.connect(ctx.stranger).refund(id)).to.be.revertedWithCustomError(ctx.vault, "NotSender");
      await expect(ctx.vault.connect(ctx.owner).refund(id)).to.be.revertedWithCustomError(ctx.vault, "NotSender");
    });

    it("a claimed gift can't be refunded, and a refund can't happen twice", async function () {
      const ctx = await loadFixture(deploy);
      const a = await wrap(ctx);
      await ctx.vault.claim(a.id, ctx.recipient.address, await signClaim(a.key, ctx.vault, a.id, ctx.recipient.address));
      await expect(ctx.vault.connect(ctx.sender).refund(a.id)).to.be.revertedWithCustomError(ctx.vault, "NotOpen");

      const b = await wrap(ctx);
      await ctx.vault.connect(ctx.sender).refund(b.id);
      await expect(ctx.vault.connect(ctx.sender).refund(b.id)).to.be.revertedWithCustomError(ctx.vault, "NotOpen");
    });
  });

  describe("owner powers stay small", function () {
    it("removing a token from the list doesn't trap existing gifts", async function () {
      const ctx = await loadFixture(deploy);
      const a = await wrap(ctx);
      const b = await wrap(ctx);
      await ctx.vault.connect(ctx.owner).setTokenAllowed(await ctx.nvda.getAddress(), false);

      await expect(wrap(ctx)).to.be.revertedWithCustomError(ctx.vault, "TokenNotAllowed");
      await ctx.vault.claim(a.id, ctx.recipient.address, await signClaim(a.key, ctx.vault, a.id, ctx.recipient.address));
      await ctx.vault.connect(ctx.sender).refund(b.id);
      expect(await ctx.nvda.balanceOf(await ctx.vault.getAddress())).to.equal(0n);
    });

    it("gifts are kept separate: claiming one doesn't touch another", async function () {
      const ctx = await loadFixture(deploy);
      const a = await wrap(ctx, { amount: ONE * 3n });
      const b = await wrap(ctx, { amount: ONE * 7n });
      await ctx.vault.claim(a.id, ctx.recipient.address, await signClaim(a.key, ctx.vault, a.id, ctx.recipient.address));
      expect(await ctx.nvda.balanceOf(ctx.recipient.address)).to.equal(ONE * 3n);
      expect(await ctx.nvda.balanceOf(await ctx.vault.getAddress())).to.equal(ONE * 7n);
      expect((await ctx.vault.getGift(b.id)).status).to.equal(1n);
    });
  });

  describe("Robinhood Stock Token rules", function () {
    it("while Robinhood pauses transfers, claims wait; after unpause they work", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);

      await ctx.nvda.setPaused(true);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.revertedWithCustomError(ctx.nvda, "IsPaused");
      expect((await ctx.vault.getGift(id)).status).to.equal(1n); // still Open, nothing lost

      await ctx.nvda.setPaused(false);
      await ctx.vault.claim(id, ctx.recipient.address, sig);
      expect(await ctx.nvda.balanceOf(ctx.recipient.address)).to.equal(ONE * 5n);
    });

    it("a blocked recipient can't receive, but can claim to another wallet", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx);
      await ctx.nvda.setBlocked(ctx.recipient.address, true);

      const sigBlocked = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sigBlocked))
        .to.be.revertedWithCustomError(ctx.nvda, "Blocked")
        .withArgs(ctx.recipient.address);

      const sigOther = await signClaim(key, ctx.vault, id, ctx.other.address);
      await ctx.vault.claim(id, ctx.other.address, sigOther);
      expect(await ctx.nvda.balanceOf(ctx.other.address)).to.equal(ONE * 5n);
    });

    it("a blocked sender can't wrap new gifts", async function () {
      const ctx = await loadFixture(deploy);
      await ctx.nvda.setBlocked(ctx.sender.address, true);
      await expect(wrap(ctx)).to.be.revertedWithCustomError(ctx.nvda, "Blocked");
    });

    it("if the issuer burns from the vault, that gift fails safely instead of paying out wrong amounts", async function () {
      const ctx = await loadFixture(deploy);
      const { key, id } = await wrap(ctx, { amount: ONE * 5n });
      await ctx.nvda.adminBurn(await ctx.vault.getAddress(), ONE * 2n);
      const sig = await signClaim(key, ctx.vault, id, ctx.recipient.address);
      await expect(ctx.vault.claim(id, ctx.recipient.address, sig)).to.be.reverted;
      expect((await ctx.vault.getGift(id)).status).to.equal(1n);
    });
  });
});
