import { DurableObject } from 'cloudflare:workers';
import {
  BANK,
  MAX_AMOUNT,
  MAX_NAME,
  MAX_NOTE,
  MAX_PLAYERS,
  type ClientMessage,
  type GamePreview,
  type GameState,
  type MoneyRequest,
  type Op,
  type ServerMessage,
  type Session,
  type Tx,
  type TxKind,
} from '../shared/protocol';
import { PIECES, type Piece } from '../shared/pieces';

const IDLE_LIFETIME = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING_PER_PLAYER = 3;
/** How often one player may ask the bank for money, approved or not. */
const ASKS_PER_WINDOW = 3;
const ASK_WINDOW = 60_000;

/** A rule was broken. The message is shown to the player as is. */
class Refused extends Error {}

type GameRow = { code: string; starting_cash: number; auto_approve: number; banker_id: string };
type PlayerRow = { id: string; name: string; piece: Piece | null; balance: number; secret_hash: string };

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? [...value.trim().replace(/\s+/g, ' ')].slice(0, max).join('') : '';
}

function cleanAmount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Refused('Enter a whole number above zero');
  }
  if (value > MAX_AMOUNT) throw new Refused(`The most you can move at once is ${MAX_AMOUNT.toLocaleString('en')}`);
  return value;
}

function isPiece(value: unknown): value is Piece {
  return typeof value === 'string' && Object.hasOwn(PIECES, value);
}

export class Game extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  /** False until create() runs, so probing random codes never writes to storage. */
  private exists: boolean;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.exists = this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'game'").toArray().length > 0;
    // Lets phones check the connection without waking a hibernated game.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // --- Creating and joining -------------------------------------------------

  async create(code: string, input: Record<string, unknown>): Promise<Session | { error: string } | 'taken'> {
    const secret = crypto.randomUUID();
    const secretHash = await sha256(secret);
    if (this.exists) return 'taken';

    const name = cleanText(input.name, MAX_NAME);
    const piece = input.piece === null ? null : isPiece(input.piece) ? input.piece : undefined;
    const cash = input.startingCash;
    if (!name) return { error: 'Enter a name' };
    if (piece === undefined) return { error: 'Pick a piece' };
    if (typeof cash !== 'number' || !Number.isInteger(cash) || cash < 0 || cash > MAX_AMOUNT) {
      return { error: 'Starting cash must be a whole number' };
    }

    const playerId = crypto.randomUUID();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`
        CREATE TABLE game (
          code TEXT NOT NULL,
          starting_cash INTEGER NOT NULL,
          auto_approve INTEGER NOT NULL DEFAULT 0,
          banker_id TEXT NOT NULL
        );
        CREATE TABLE players (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          piece TEXT UNIQUE,
          balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
          secret_hash TEXT NOT NULL
        );
        CREATE TABLE transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          from_id TEXT NOT NULL,
          to_id TEXT NOT NULL,
          amount INTEGER NOT NULL CHECK (amount > 0),
          kind TEXT NOT NULL,
          note TEXT NOT NULL,
          at INTEGER NOT NULL,
          reverses INTEGER UNIQUE
        );
        CREATE TABLE requests (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          player_id TEXT NOT NULL,
          amount INTEGER NOT NULL,
          note TEXT NOT NULL,
          at INTEGER NOT NULL
        );
        CREATE TABLE done_ops (id TEXT PRIMARY KEY);
      `);
      this.sql.exec('INSERT INTO game (code, starting_cash, banker_id) VALUES (?, ?, ?)', code, cash, playerId);
      this.addPlayer(playerId, name, piece, secretHash, cash);
    });
    this.exists = true;
    await this.keepAlive();
    return { code, playerId, secret };
  }

  async join(input: Record<string, unknown>): Promise<Session | { error: string }> {
    const secret = crypto.randomUUID();
    const secretHash = await sha256(secret);
    if (!this.exists) return { error: 'No game with that code' };

    const name = cleanText(input.name, MAX_NAME);
    if (!name) return { error: 'Enter a name' };
    const piece = input.piece;
    if (!isPiece(piece)) return { error: 'Pick a piece' };
    const players = this.players();
    if (players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { error: `Someone is already called ${name}` };
    }
    if (players.length >= MAX_PLAYERS) return { error: 'This game is full' };
    if (players.some((p) => p.piece === piece)) return { error: 'That piece was just taken. Try another' };

    const game = this.game();
    const playerId = crypto.randomUUID();
    const before = this.lastTxId();
    this.ctx.storage.transactionSync(() => this.addPlayer(playerId, name, piece, secretHash, game.starting_cash));
    await this.keepAlive();
    this.broadcast(before);
    return { code: game.code, playerId, secret };
  }

  async preview(): Promise<GamePreview | null> {
    if (!this.exists) return null;
    const game = this.game();
    return {
      code: game.code,
      startingCash: game.starting_cash,
      players: this.players().map(({ name, piece }) => ({ name, piece })),
    };
  }

  // --- Connections ----------------------------------------------------------

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let message: ClientMessage;
    try {
      if (typeof raw !== 'string' || raw.length > 2000) return;
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message?.t === 'hello') return this.hello(ws, message.playerId, message.secret);
    if (message?.t !== 'op' || typeof message.id !== 'string' || !message.id) return;

    const playerId = this.playerOf(ws);
    if (!playerId || !this.exists) return this.deny(ws);

    const before = this.lastTxId();
    try {
      const changed = this.ctx.storage.transactionSync(() => this.applyOnce(playerId, message.id, message.op));
      if (changed) {
        await this.keepAlive();
        this.broadcast(before);
      }
      this.send(ws, { t: 'ack', id: message.id });
    } catch (error) {
      if (!(error instanceof Refused)) console.error('Operation failed', error);
      const text = error instanceof Refused ? error.message : 'Something went wrong. Nothing was moved';
      this.send(ws, { t: 'err', id: message.id, message: text });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    if (this.playerOf(ws) && this.exists) this.broadcast(this.lastTxId(), ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }

  private async hello(ws: WebSocket, playerId: unknown, secret: unknown): Promise<void> {
    if (typeof playerId !== 'string' || typeof secret !== 'string') return this.deny(ws);
    const hash = await sha256(secret);
    const player = this.exists ? this.players().find((p) => p.id === playerId) : undefined;
    if (!player || player.secret_hash !== hash) return this.deny(ws);
    ws.serializeAttachment({ playerId });
    this.send(ws, { t: 'state', state: this.state(), txs: this.txsAfter(0), full: true });
    this.broadcast(this.lastTxId());
  }

  private deny(ws: WebSocket): void {
    this.send(ws, { t: 'denied' });
    ws.close(4001, 'Not a player in this game');
  }

  private playerOf(ws: WebSocket): string | null {
    return (ws.deserializeAttachment() as { playerId: string } | null)?.playerId ?? null;
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket is already closing. The phone gets a full copy when it reconnects.
    }
  }

  /** Sends current state plus any transactions newer than `afterTx` to everyone but `except`. */
  private broadcast(afterTx: number, except?: WebSocket): void {
    const message: ServerMessage = { t: 'state', state: this.state(except), txs: this.txsAfter(afterTx), full: false };
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && this.playerOf(ws)) this.send(ws, message);
    }
  }

  // --- Rules ----------------------------------------------------------------

  /** Returns false if this intent was already applied. Runs inside a transaction. */
  private applyOnce(playerId: string, opId: string, op: Op): boolean {
    const key = `${playerId}:${opId.slice(0, 64)}`;
    if (this.sql.exec('SELECT 1 FROM done_ops WHERE id = ?', key).toArray().length) return false;
    this.apply(playerId, op);
    this.sql.exec('INSERT INTO done_ops (id) VALUES (?)', key);
    return true;
  }

  private apply(me: string, op: Op): void {
    const note = cleanText((op as { note?: unknown })?.note, MAX_NOTE);
    switch (op?.type) {
      case 'pay': {
        if (op.to === me) throw new Refused("You can't pay yourself");
        this.holder(me);
        this.move(me, op.to, cleanAmount(op.amount), 'pay', note);
        return;
      }
      case 'bankPay': {
        this.requireBanker(me);
        if (op.to === BANK) throw new Refused("The bank can't pay itself");
        this.move(BANK, op.to, cleanAmount(op.amount), 'pay', note);
        return;
      }
      case 'request': {
        this.holder(me);
        const amount = cleanAmount(op.amount);
        this.limitAsking(me);
        if (this.game().auto_approve) {
          this.move(BANK, me, amount, 'request', note);
          return;
        }
        const pending = this.requests().filter((r) => r.playerId === me).length;
        if (pending >= MAX_PENDING_PER_PLAYER) throw new Refused('Wait for the bank to answer your other requests');
        this.sql.exec('INSERT INTO requests (player_id, amount, note, at) VALUES (?, ?, ?, ?)', me, amount, note, Date.now());
        return;
      }
      case 'cancelRequest': {
        const request = this.requests().find((r) => r.id === op.requestId);
        if (!request || request.playerId !== me) throw new Refused('That request was already answered');
        this.sql.exec('DELETE FROM requests WHERE id = ?', request.id);
        return;
      }
      case 'resolve': {
        this.requireBanker(me);
        const request = this.requests().find((r) => r.id === op.requestId);
        if (!request) throw new Refused('That request was already answered');
        this.sql.exec('DELETE FROM requests WHERE id = ?', request.id);
        if (op.approve === true) this.move(BANK, request.playerId, request.amount, 'request', request.note);
        return;
      }
      case 'undo': {
        this.requireBanker(me);
        const tx = typeof op.txId === 'number' ? this.txsAfter(op.txId - 1).find((t) => t.id === op.txId) : undefined;
        if (!tx) throw new Refused('That transaction no longer exists');
        if (tx.kind === 'undo' || tx.kind === 'start') throw new Refused("That one can't be undone");
        if (this.sql.exec('SELECT 1 FROM transactions WHERE reverses = ?', tx.id).toArray().length) {
          throw new Refused('That was already undone');
        }
        this.move(tx.to, tx.from, tx.amount, 'undo', tx.note, tx.id);
        return;
      }
      case 'autoApprove': {
        this.requireBanker(me);
        this.sql.exec('UPDATE game SET auto_approve = ?', op.on === true ? 1 : 0);
        return;
      }
      case 'handover': {
        this.requireBanker(me);
        if (!this.players().some((p) => p.id === op.to)) throw new Refused('Pick someone in this game');
        this.sql.exec('UPDATE game SET banker_id = ?', op.to);
        return;
      }
      default:
        throw new Refused('Update the app and try again');
    }
  }

  /** Stored, not kept in memory, because an idle game is unloaded within seconds. */
  private limitAsking(playerId: string): void {
    const key = `asks:${playerId}`;
    const now = Date.now();
    const recent = (this.ctx.storage.kv.get<number[]>(key) ?? []).filter((at) => at > now - ASK_WINDOW);
    if (recent.length >= ASKS_PER_WINDOW) {
      const seconds = Math.ceil((recent[0] + ASK_WINDOW - now) / 1000);
      throw new Refused(`You can ask the bank ${ASKS_PER_WINDOW} times a minute. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`);
    }
    this.ctx.storage.kv.put(key, [...recent, now]);
  }

  private requireBanker(playerId: string): void {
    if (this.game().banker_id !== playerId) throw new Refused('Only the banker can do that');
  }

  /** A player who holds money, as opposed to a bank-only device. */
  private holder(id: unknown): PlayerRow {
    const player = this.players().find((p) => p.id === id);
    if (!player || player.piece === null) throw new Refused('Pick a player in this game');
    return player;
  }

  /** The only place balances change. */
  private move(from: string, to: string, amount: number, kind: TxKind, note: string, reverses: number | null = null): void {
    if (to !== BANK) this.holder(to);
    if (from !== BANK) {
      const payer = this.holder(from);
      if (payer.balance < amount) {
        const has = payer.balance.toLocaleString('en');
        throw new Refused(kind === 'undo' ? `${payer.name} only has ${has} left, so this can't be undone` : `Not enough money. You have ${has}`);
      }
      this.sql.exec('UPDATE players SET balance = balance - ? WHERE id = ?', amount, from);
    }
    if (to !== BANK) this.sql.exec('UPDATE players SET balance = balance + ? WHERE id = ?', amount, to);
    this.sql.exec(
      'INSERT INTO transactions (from_id, to_id, amount, kind, note, at, reverses) VALUES (?, ?, ?, ?, ?, ?, ?)',
      from, to, amount, kind, note, Date.now(), reverses,
    );
  }

  private addPlayer(id: string, name: string, piece: Piece | null, secretHash: string, cash: number): void {
    this.sql.exec('INSERT INTO players (id, name, piece, secret_hash) VALUES (?, ?, ?, ?)', id, name, piece, secretHash);
    if (piece !== null && cash > 0) this.move(BANK, id, cash, 'start', '');
  }

  // --- Reads ----------------------------------------------------------------

  private game(): GameRow {
    return this.sql.exec<GameRow>('SELECT * FROM game').one();
  }

  private players(): PlayerRow[] {
    return this.sql.exec<PlayerRow>('SELECT * FROM players ORDER BY rowid').toArray();
  }

  private requests(): MoneyRequest[] {
    return this.sql
      .exec<MoneyRequest & Record<string, SqlStorageValue>>('SELECT id, player_id AS playerId, amount, note, at FROM requests ORDER BY id')
      .toArray();
  }

  private txsAfter(id: number): Tx[] {
    return this.sql
      .exec<Tx & Record<string, SqlStorageValue>>(
        'SELECT id, from_id AS "from", to_id AS "to", amount, kind, note, at, reverses FROM transactions WHERE id > ? ORDER BY id',
        id,
      )
      .toArray();
  }

  private lastTxId(): number {
    if (!this.exists) return 0;
    return this.sql.exec<{ id: number }>('SELECT COALESCE(MAX(id), 0) AS id FROM transactions').one().id;
  }

  private state(except?: WebSocket): GameState {
    const game = this.game();
    const online = new Set(this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN).map((ws) => this.playerOf(ws)));
    return {
      code: game.code,
      startingCash: game.starting_cash,
      autoApprove: game.auto_approve === 1,
      bankerId: game.banker_id,
      players: this.players().map(({ id, name, piece, balance }) => ({ id, name, piece, balance, online: online.has(id) })),
      requests: this.requests(),
    };
  }

  // --- Cleanup --------------------------------------------------------------

  private async keepAlive(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + IDLE_LIFETIME);
  }

  async alarm(): Promise<void> {
    this.exists = false;
    for (const ws of this.ctx.getWebSockets()) this.deny(ws);
    await this.ctx.storage.deleteAll();
  }
}
