// Hardhat settings for Heirloom.
// No private keys live in this file. A deployer key is only read from the
// DEPLOYER_PRIVATE_KEY environment variable, and only when you deploy.
require("@nomicfoundation/hardhat-toolbox");

const deployer = process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [];

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    // Robinhood Chain mainnet (real money)
    robinhood: {
      url: process.env.ROBINHOOD_RPC_URL || "https://rpc.mainnet.chain.robinhood.com",
      chainId: 4663,
      accounts: deployer,
    },
    // Robinhood Chain testnet (free test money)
    robinhoodTestnet: {
      url: process.env.ROBINHOOD_TESTNET_RPC_URL || "https://rpc.testnet.chain.robinhood.com",
      chainId: 46630,
      accounts: deployer,
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
  },
};
