# Monopoliox

A phone bank for board game night. See [PLAN.md](PLAN.md) for the rules and design.

```sh
npm install
npm run dev          # prints a QR code; scan it with any phone on the same wifi
npm test             # money rules
npm run check        # types
```

Two-phone browser test (uses your installed Chrome):

```sh
npm run build && npm run preview
npm run e2e          # in a second terminal
```

Deploy to Cloudflare's free plan:

```sh
npx cf auth login    # once
npm run deploy
```

- `shared/protocol.ts`: messages and limits used by both sides
- `worker/game.ts`: the money rules, one Durable Object per game
- `src/`: the Svelte app
