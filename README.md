# Heirloom

**Gift a share. Start an heirloom.**

Heirloom wraps a slice of a real company (Tesla, NVIDIA, Apple) into a gift link anyone can open, built on Robinhood Chain.

> Status: early development. The site has an interactive demo with illustrative prices. Nothing moves real money yet.

## Run it on your computer

You need [Node.js](https://nodejs.org) installed. Then, from this folder:

```bash
node serve.js
```

Open http://localhost:5173 in your browser.

## Smart contract

```bash
npm install     # first time only
npm test        # compiles HeirloomVault and runs the test suite
```

`contracts/HeirloomVault.sol` holds gifted Robinhood Stock Tokens until the gift link is used.
Only canonical token addresses (`config/stock-tokens.mainnet.json`) are accepted.

## Try the real app locally (fake money)

Three terminals in this folder:

```bash
npx hardhat node                                          # 1. a pretend blockchain on your computer
npx hardhat run scripts/deploy-local.js --network localhost   # 2. fake stock tokens + the vault
node serve.js                                             # 3. the website
```

Open http://localhost:5173/app.html → **Connect wallet** → **Local test account A**, wrap a gift,
then open the link and claim it with **Local test account B**.

- `app.html` wraps gifts and lists "Your gifts" (with Take back)
- `claim.html` opens a gift link and claims it
- `config/deployments.json` says where the vault lives on each network (`vault: null` = not deployed yet)

## What's in here

| File | What it does |
|---|---|
| `index.html` | The page structure: all the sections and text |
| `styles.css` | The look: colours, fonts, layout, animations |
| `app.js` | The interactive gift demo |
| `assets/logo.svg` | The Heirloom seal logo |
| `serve.js` | A tiny local server for previewing the site |

## Roadmap

- [x] Landing page and interactive gift demo
- [ ] Gift vault smart contract (tested on testnet 46630, launched on mainnet 4663)
- [ ] Real gift links and claim flow on Robinhood Chain mainnet
- [x] X (Twitter) brand kit: see [`brand/x-kit.md`](brand/x-kit.md)
- [ ] $HEIRLOOM token

## Ticker

`$HEIRLOOM` has not launched. No contract address is official until it's posted on this site and on our X account.

*Nothing here is financial advice.*
