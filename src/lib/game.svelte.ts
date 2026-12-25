import { BANK, type ClientMessage, type GameState, type Op, type ServerMessage, type Session, type Tx } from '../../shared/protocol';
import { describe, money } from './look';

export interface Toast {
  id: number;
  text: string;
  amount?: string;
  tone: 'in' | 'out' | 'plain' | 'error';
}

const PING_EVERY = 25_000;
const PONG_WITHIN = 4_000;

// Not crypto.randomUUID: browsers hide it when testing over plain http on home wifi.
const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('-');

/** One phone's live connection to a game. Reconnects by itself. */
export class LiveGame {
  readonly session: Session;
  state = $state.raw<GameState | null>(null);
  txs = $state.raw<Tx[]>([]);
  connected = $state(false);
  denied = $state(false);
  toasts = $state<Toast[]>([]);

  me = $derived.by(() => this.state?.players.find((p) => p.id === this.session.playerId) ?? null);
  isBanker = $derived.by(() => this.state?.bankerId === this.session.playerId);
  /** Ids of transactions that have since been reversed. */
  undone = $derived(new Set(this.txs.flatMap((t) => (t.reverses === null ? [] : [t.reverses]))));

  private ws: WebSocket | null = null;
  private waiting = new Map<string, { op: Op; done: (error: string | null) => void }>();
  private retry = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pongTimer?: ReturnType<typeof setTimeout>;
  private pingTimer: ReturnType<typeof setInterval>;
  private closed = false;
  private toastId = 0;

  constructor(session: Session) {
    this.session = session;
    this.connect();
    this.pingTimer = setInterval(() => this.ping(), PING_EVERY);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    window.addEventListener('offline', this.sleep);
  }

  destroy() {
    this.closed = true;
    clearInterval(this.pingTimer);
    clearTimeout(this.retryTimer);
    clearTimeout(this.pongTimer);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    window.removeEventListener('offline', this.sleep);
    this.drop();
  }

  /** Resolves to null on success, or to the reason it was refused. */
  do(op: Op): Promise<string | null> {
    return new Promise((done) => {
      const id = newId();
      this.waiting.set(id, { op, done });
      if (this.connected) this.send({ t: 'op', id, op });
    });
  }

  toast(text: string, tone: Toast['tone'] = 'plain', amount?: string) {
    const id = ++this.toastId;
    this.toasts = [...this.toasts.slice(-1), { id, text, tone, amount }];
    setTimeout(() => (this.toasts = this.toasts.filter((t) => t.id !== id)), 4500);
  }

  // Phones freeze sockets while locked, so check the line the moment the screen is back.
  private wake = () => {
    if (document.visibilityState !== 'visible') return;
    if (this.connected) this.ping();
    else {
      this.retry = 0;
      this.connect();
    }
  };

  private sleep = () => this.lost();

  private ping() {
    if (!this.connected || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send('ping');
    clearTimeout(this.pongTimer);
    this.pongTimer = setTimeout(() => this.lost(), PONG_WITHIN);
  }

  private drop() {
    const ws = this.ws;
    this.ws = null;
    this.connected = false;
    clearTimeout(this.pongTimer);
    ws?.close();
  }

  private lost() {
    this.drop();
    if (this.closed || this.denied) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), Math.min(500 * 2 ** this.retry++, 10_000));
  }

  private connect() {
    if (this.closed || this.denied) return;
    clearTimeout(this.retryTimer);
    this.drop();
    const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/games/${this.session.code}/ws`);
    this.ws = ws;
    ws.onopen = () => this.send({ t: 'hello', playerId: this.session.playerId, secret: this.session.secret });
    ws.onclose = () => this.ws === ws && this.lost();
    ws.onmessage = (event) => this.ws === ws && this.receive(event.data);
    // A half-open network can leave a socket connecting for a very long time.
    this.pongTimer = setTimeout(() => this.ws === ws && !this.connected && this.lost(), 10_000);
  }

  private send(message: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  private receive(data: string) {
    if (data === 'pong') return clearTimeout(this.pongTimer);
    const message = JSON.parse(data) as ServerMessage;
    if (message.t === 'denied') {
      this.denied = true;
      this.drop();
    } else if (message.t === 'state') {
      this.update(message);
    } else {
      const entry = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      entry?.done(message.t === 'err' ? message.message : null);
    }
  }

  private update({ state, txs, full }: Extract<ServerMessage, { t: 'state' }>) {
    const before = this.state;
    const lastSeen = this.txs.at(-1)?.id ?? 0;
    const fresh = txs.filter((t) => t.id > lastSeen);
    this.state = state;
    this.txs = full ? txs : [...this.txs, ...fresh];
    if (full) {
      clearTimeout(this.pongTimer);
      this.connected = true;
      this.retry = 0;
      // The server ignores ids it has already handled, so nothing is paid twice.
      for (const [id, { op }] of this.waiting) this.send({ t: 'op', id, op });
    }
    if (before) this.announce(before, state, fresh.slice(-2));
  }

  private announce(before: GameState, state: GameState, fresh: Tx[]) {
    const me = this.session.playerId;
    for (const tx of fresh) {
      const tone = tx.to === me ? 'in' : tx.from === me ? 'out' : 'plain';
      const sign = tone === 'in' ? '+' : tone === 'out' ? '−' : '';
      this.toast(describe(state, tx, me), tone, sign + money(tx.amount));
      if (tone === 'in') navigator.vibrate?.([40, 60, 40]);
    }
    if (before.bankerId !== state.bankerId) {
      const banker = state.players.find((p) => p.id === state.bankerId);
      this.toast(state.bankerId === me ? "You're the banker now" : `${banker?.name} is the banker now`);
    }
    if (before.autoApprove !== state.autoApprove) {
      this.toast(state.autoApprove ? 'Bank requests now pay out right away' : 'Bank requests now need approval');
    }
    if (state.bankerId === me) {
      const known = new Set(before.requests.map((r) => r.id));
      for (const r of state.requests) {
        if (known.has(r.id) || r.playerId === me) continue;
        const who = state.players.find((p) => p.id === r.playerId)?.name;
        this.toast(`${who} is asking the bank`, 'plain', money(r.amount));
        navigator.vibrate?.(60);
      }
    }
    // Only a request that vanished without a payout was declined (or cancelled by me).
    const mine = (s: GameState) => s.requests.filter((r) => r.playerId === me);
    const paid = fresh.some((t) => t.kind === 'request' && t.to === me && t.from === BANK);
    if (mine(state).length < mine(before).length && !paid) this.toast('Your bank request was closed without a payout');
  }
}
