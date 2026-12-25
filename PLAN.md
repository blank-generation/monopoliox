# Monopoliox: plan

A phone-based banking app that replaces paper money in a property-trading board game. It is a PWA, so it works on Android and iPhone without an app store.

## Decisions

- Money only. No property, rent or house tracking in V1.
- Bank is a role held by one player, or by a separate non-playing device.
- No accounts. Join by QR code or room code, then pick a name and token.
- Internet connection required.
- Must run on Cloudflare's free plan.

## Stack

- Frontend: Svelte + Vite + TypeScript, a small hand-written service worker
- Backend: one Cloudflare Worker, which also serves the static frontend
- Game rooms: one SQLite-backed Durable Object per game
- Realtime: WebSockets, using the Durable Object Hibernation API

## Money rules

| Action | Approval |
|---|---|
| Player pays player or the bank | None |
| Player requests money from the bank | Banker approves, or automatic if the banker turns that on |
| Bank pays a player directly | None, the banker initiated it |

- There are no special GO or Free Parking features. Collecting for GO is a normal bank request.
- Every transaction is announced on everyone's phone, and the banker can undo it.
- Each player can ask the bank 3 times a minute, with up to 3 requests waiting.
- Amounts are positive whole numbers.
- A player's balance cannot go below zero. The bank has unlimited funds.
- The host sets starting cash (default 1500).

## Architecture

- The server is authoritative. Phones send intents; the Durable Object validates, records and broadcasts them.
- Money moves only through an append-only transaction ledger. Undo adds a reversing transaction instead of deleting one.
- Each intent has a unique client-generated ID, so a retry after a dropped connection never pays twice.
- Each phone stores a secret player token and uses it to rejoin as the same player.
- Only the current banker's token can approve, undo or hand over the bank.

### Data

- `game`: room code, starting cash, auto-approve, current banker
- `players`: id, name, token piece, secret hash
- `transactions`: id, from, to, amount, kind, created at, reverses
- `requests`: id, player, amount, note, created at (deleted once answered)

## Screens

1. Home: create or join
2. Setup: name, piece, starting cash. Invite sheet with QR code
3. Wallet: balance, pay, request money, other players
4. Bank: pending requests, auto-approve switch, pay a player, hand over the bank
5. History: all transactions, undo for the banker

## Free plan limits (checked 2026-12-25)

- Workers: 100,000 requests/day; static assets free and unlimited
- Durable Objects: 100,000 requests/day (20 incoming WebSocket messages count as 1), 13,000 GB-s/day
- SQLite: 5 million rows read/day, 100,000 rows written/day, 5 GB stored
- Going over a limit causes errors until the reset at 00:00 UTC, not charges
- Use WebSocket hibernation so idle games do not consume the duration allowance
- Delete abandoned games after 7 days with a Durable Object alarm

## Build order

1. Scaffold the frontend, Worker and Durable Object
2. Ledger and money rules, with tests
3. Create, join and reconnect over WebSockets
4. Wallet and Bank screens
5. Requests, undo, bank handover and history
6. PWA install, then a real-phone test on Android and iPhone
7. Deploy to a free `workers.dev` address

## Later

Properties and rent, trades, auctions, end-of-game stats.
