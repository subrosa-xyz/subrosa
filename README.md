![Subrosa: pay someone without telling everyone](brand/x-banner.png)

[![subrosa on HEY Research Lab](https://heyresearch.xyz/api/badge/subrosa-xyz-subrosa)](https://heyresearch.xyz/project/subrosa-xyz-subrosa?utm_source=badge&utm_medium=readme)

# Subrosa

Send ETH on Robinhood Chain to a one-time address, so the chain doesn't show who you paid.

[Website](https://usesubrosa.xyz) · [App](https://usesubrosa.xyz/app) · [Docs](https://usesubrosa.xyz/docs) · [X](https://x.com/usesubrosa)

> Live on Robinhood Chain mainnet. Payments use real ETH.

## How it works

1. You share a quiet address. It holds two public keys, one for spending and one for viewing.
2. The sender's browser uses it to make a new address for that one payment.
3. The payment and a small public note go out in a single transaction.
4. Your viewing key finds the payment, and your spending key moves it.

Your keys come from a wallet signature and stay in the browser tab. There's no backend and no Subrosa contract.

## What it hides

Only the recipient. The sender, the amount and the time are public. If you withdraw to a wallet people know is yours, they can connect it to the payment. The [limits page](https://usesubrosa.xyz/docs/limits) has the full list.

## Contracts

Subrosa uses contracts that were already on Robinhood Chain (chain ID 4663):

| Contract | Address |
|---|---|
| ERC5564Announcer | `0x55649E01B5Df198D18D95b5cc5051630cfD45564` |
| ERC6538Registry | `0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538` |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |

## Run it locally

```sh
npm install
npm run dev            # http://localhost:5199
npm run build          # static files in dist/
npm test               # key math, checked against the ScopeLift reference SDK
npm run test:mainnet   # simulates a payment on live chain state, sends nothing
```

## Where things are

| Path | What it does |
|---|---|
| `src/js/stealth.js` | Keys and one-time addresses |
| `src/js/pay.js` | Building, finding and withdrawing payments |
| `src/js/net.js` | Network endpoints and contract addresses |
| `src/js/app.js` | The app page |
| `src/js/film.js`, `src/js/film-world.js` | The particle film on the home page |
| `src/js/figure.js`, `src/js/rose.js` | The moving figures on the other pages, and the rose they share with the film |
| `src/css/site.css` | Colours and shared styles |
| `deploy/` | Nginx configuration |
| `brand/` | Artwork for X, and the page that renders it |

Subrosa is an independent project. It isn't affiliated with or endorsed by Robinhood Markets.
