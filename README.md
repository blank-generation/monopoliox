
# Monopoliox

A little app I built for board game nights so we don't have to deal with paper money.

Everyone joins a game by scanning a QR code and gets a wallet on their phone. You can pay other players, pay the bank or request money from the banker. That's pretty much it.

I wanted to keep it as simple as possible. No accounts, no downloading apps and no trying to digitise the entire board game.

Having spent a fair amount of time building cashless payment systems at work, I thought it would be fun to apply some of those same ideas to something considerably less serious.

## How it works

- Svelte, TypeScript and Vite for the frontend
- Cloudflare Workers and Durable Objects for the backend
- WebSockets for real-time updates
- An append-only ledger for transactions
- Reversals for undoing payments
- Idempotent requests so reconnecting doesn't accidentally pay someone twice

The whole thing is designed to run on Cloudflare's free tier.

## Running it locally

```sh
npm install
npm run dev
```

Scan the QR code in your terminal with a phone connected to the same Wi-Fi network.

## Tests

```sh
npm test
npm run check
```

There's also a two-phone browser test:

```sh
npm run build && npm run preview
```

In a separate terminal:

```sh
npm run e2e
```

## Deployment

```sh
npx cf auth login
npm run deploy
```

More about the architecture and some of the decisions I made in [PLAN.md](PLAN.md).
