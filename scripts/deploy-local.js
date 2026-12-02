// LOCAL TESTING ONLY. Deploys pretend stock tokens + the vault to a Hardhat node on your computer.
//   Terminal 1:  npx hardhat node
//   Terminal 2:  npx hardhat run scripts/deploy-local.js --network localhost
// Writes config/deployments.local.json (ignored by Git) so the website can find them.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

async function main() {
  if (network.config.chainId !== 31337 && network.name !== "localhost" && network.name !== "hardhat") {
    throw new Error("deploy-local.js is for the local Hardhat chain only.");
  }
  const signers = await ethers.getSigners();
  const [owner] = signers;
  const Token = await ethers.getContractFactory("MockStockToken");
  const list = [
    ["NVDA", "NVIDIA"],
    ["TSLA", "Tesla"],
    ["AAPL", "Apple"],
  ];

  const tokens = {};
  for (const [symbol, name] of list) {
    const t = await Token.deploy(`${name} (local test)`, symbol);
    await t.waitForDeployment();
    for (const s of signers.slice(0, 3)) await (await t.mint(s.address, ethers.parseUnits("1000", 18))).wait();
    tokens[symbol] = { name, address: await t.getAddress() };
  }

  const Vault = await ethers.getContractFactory("HeirloomVault");
  const vault = await Vault.deploy(owner.address, Object.values(tokens).map((t) => t.address));
  await vault.waitForDeployment();
  const deployBlock = (await vault.deploymentTransaction().wait()).blockNumber;

  const out = {
    31337: {
      name: "Local test chain",
      rpc: "http://127.0.0.1:8545",
      explorer: null,
      vault: await vault.getAddress(),
      deployBlock,
      tokens,
    },
  };
  const file = path.join(__dirname, "..", "config", "deployments.local.json");
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  console.log("Vault:", out[31337].vault);
  console.log("Tokens:", tokens);
  console.log("Wrote", file);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
