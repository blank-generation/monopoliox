import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { PIECE_GROUPS, PIECES } from '../shared/pieces';
import { BANK, type GameState, type Op, type ServerMessage, type Session, type Tx } from '../shared/protocol';

const api = (path: string, body?: unknown) =>
  exports.default.fetch(`https://x/api/games${path}`, body === undefined ? undefined : { method: 'POST', body: JSON.stringify(body) });

async function create(extra = {}): Promise<Session> {
  const res = await api('', { name: 'Ana', piece: 'fox', startingCash: 1500, ...extra });
  expect(res.status).toBe(200);
  return res.json();
}

async function join(code: string, name: string, piece: string): Promise<Session> {
  const res = await api(`/${code}/join`, { name, piece });
  expect(res.status).toBe(200);
  return res.json();
}

/** A fake phone. */
class Phone {
  state!: GameState;
  txs: Tx[] = [];
  denied = false;
  private seen: ServerMessage[] = [];
  private wake: (() => void)[] = [];
  private constructor(private ws: WebSocket, readonly id: string) {}

  static async open(s: Session): Promise<Phone> {
    const res = await exports.default.fetch(`https://x/api/games/${s.code}/ws`, { headers: { Upgrade: 'websocket' } });
    const phone = new Phone(res.webSocket!, s.playerId);
    phone.ws.accept();
    phone.ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data as string) as ServerMessage;
      if (m.t === 'state') {
        phone.state = m.state;
        phone.txs = m.full ? m.txs : [...phone.txs, ...m.txs];
      }
      if (m.t === 'denied') phone.denied = true;
      phone.seen.push(m);
      phone.wake.splice(0).forEach((f) => f());
    });
    phone.ws.send(JSON.stringify({ t: 'hello', playerId: s.playerId, secret: s.secret }));
    await phone.until(() => phone.denied || !!phone.state);
    return phone;
  }

  async until(check: () => boolean): Promise<void> {
    while (!check()) await new Promise<void>((r) => this.wake.push(r));
  }

  /** Resolves to null on success, or the refusal message. */
  async op(op: Op, id: string = crypto.randomUUID()): Promise<string | null> {
    const start = this.seen.length;
    const reply = () => this.seen.slice(start).find((m) => (m.t === 'ack' || m.t === 'err') && m.id === id);
    this.ws.send(JSON.stringify({ t: 'op', id, op }));
    await this.until(() => !!reply());
    const m = reply()!;
    return m.t === 'err' ? m.message : null;
  }

  close() { this.ws.close(1000); }
  balance(id = this.id) { return this.state.players.find((p) => p.id === id)!.balance; }
}

async function table() {
  const a = await create();
  const b = await join(a.code, 'Ben', 'bee');
  return { a, b, ana: await Phone.open(a), ben: await Phone.open(b), stub: exports.Game.getByName(a.code) };
}

describe('pieces', () => {
  it('has no duplicates and no missing details', () => {
    const listed = Object.values(PIECE_GROUPS).flat();
    expect(new Set(listed).size).toBe(listed.length);
    const all = Object.values(PIECES);
    expect(new Set(all.map((p) => p.emoji)).size).toBe(listed.length);
    for (const p of all) expect(p).toEqual({ emoji: expect.any(String), label: expect.any(String), color: expect.stringMatching(/^#/) });
    for (const group of Object.values(PIECE_GROUPS)) expect(group).toHaveLength(24);
  });
});

describe('joining', () => {
  it('gives every player the starting cash', async () => {
    const { ana, ben } = await table();
    expect(ana.balance()).toBe(1500);
    expect(ana.balance(ben.id)).toBe(1500);
    expect(ana.state.bankerId).toBe(ana.id);
    expect(ana.state.autoApprove).toBe(false);
  });

  it('rejects taken names, taken pieces and unknown games', async () => {
    const { code } = await create();
    expect((await api(`/${code}/join`, { name: 'ana', piece: 'bee' })).status).toBe(400);
    expect((await api(`/${code}/join`, { name: 'Ben', piece: 'fox' })).status).toBe(400);
    expect((await api(`/${code}/join`, { name: 'Ben', piece: 'toString' })).status).toBe(400);
    expect((await api('/ZZZZZ')).status).toBe(404);
    expect((await api('/ZZZZZ/join', { name: 'Ben', piece: 'bee' })).status).toBe(400);
  });

  it('turns away a wrong secret', async () => {
    const a = await create();
    expect((await Phone.open({ ...a, secret: 'guess' })).denied).toBe(true);
  });

  it('supports a bank-only device that holds no money', async () => {
    const bank = await create({ name: 'Tablet', piece: null });
    const ben = await Phone.open(await join(bank.code, 'Ben', 'bee'));
    const tablet = await Phone.open(bank);
    expect(tablet.txs).toHaveLength(1);
    expect(await tablet.op({ type: 'request', amount: 5 })).toMatch(/Pick a player/);
    expect(await ben.op({ type: 'pay', to: bank.playerId, amount: 5 })).toMatch(/Pick a player/);
    expect(await tablet.op({ type: 'bankPay', to: ben.id, amount: 50 })).toBeNull();
    await ben.until(() => ben.balance() === 1550);
  });
});

describe('money', () => {
  it('moves between players and reaches every phone', async () => {
    const { ana, ben } = await table();
    expect(await ana.op({ type: 'pay', to: ben.id, amount: 200, note: '  rent ' })).toBeNull();
    await ben.until(() => ben.balance() === 1700);
    expect(ben.balance(ana.id)).toBe(1300);
    expect(ben.txs.at(-1)).toMatchObject({ from: ana.id, to: ben.id, amount: 200, note: 'rent', kind: 'pay' });
  });

  it('refuses overspending and nonsense amounts', async () => {
    const { ana, ben } = await table();
    expect(await ana.op({ type: 'pay', to: ben.id, amount: 1501 })).toMatch(/Not enough/);
    for (const amount of [0, -5, 1.5, NaN, '5' as unknown as number, 1e9]) {
      expect(await ana.op({ type: 'pay', to: ben.id, amount })).not.toBeNull();
    }
    expect(await ana.op({ type: 'pay', to: ana.id, amount: 1 })).not.toBeNull();
    expect(await ana.op({ type: 'pay', to: 'ghost', amount: 1 })).not.toBeNull();
    expect(ana.balance()).toBe(1500);
  });

  it('pays once when an intent is resent', async () => {
    const { ana } = await table();
    expect(await ana.op({ type: 'pay', to: BANK, amount: 100 }, 'same')).toBeNull();
    expect(await ana.op({ type: 'pay', to: BANK, amount: 100 }, 'same')).toBeNull();
    expect(ana.balance()).toBe(1400);
  });

  it('keeps balances equal to the ledger', async () => {
    const { ana, ben, stub } = await table();
    await Promise.all([
      ana.op({ type: 'pay', to: ben.id, amount: 70 }),
      ben.op({ type: 'pay', to: ana.id, amount: 30 }),
      ana.op({ type: 'pay', to: BANK, amount: 10 }),
      ana.op({ type: 'bankPay', to: ben.id, amount: 500 }),
    ]);
    await runInDurableObject(stub, (_, state) => {
      const rows = state.storage.sql.exec(`
        SELECT balance, (SELECT COALESCE(SUM(CASE WHEN to_id = p.id THEN amount ELSE -amount END), 0)
          FROM transactions WHERE to_id = p.id OR from_id = p.id) AS ledger FROM players p`).toArray();
      expect(rows).toHaveLength(2);
      for (const r of rows) expect(r.balance).toBe(r.ledger);
    });
  });
});

describe('the bank', () => {
  it('holds requests for approval by default', async () => {
    const { ana, ben } = await table();
    await ben.op({ type: 'request', amount: 200 });
    await ana.until(() => ana.state.requests.length === 1);
    expect(ana.balance(ben.id)).toBe(1500);
    const requestId = ana.state.requests[0].id;
    expect(await ben.op({ type: 'resolve', requestId, approve: true })).toMatch(/Only the banker/);
    expect(await ana.op({ type: 'resolve', requestId, approve: true })).toBeNull();
    expect(ana.balance(ben.id)).toBe(1700);
    expect(await ana.op({ type: 'resolve', requestId, approve: true })).toMatch(/already answered/);
  });

  it('declines and cancels without moving money', async () => {
    const { ana, ben } = await table();
    await ben.op({ type: 'request', amount: 200 });
    await ana.until(() => ana.state.requests.length === 1);
    await ana.op({ type: 'resolve', requestId: ana.state.requests[0].id, approve: false });
    await ben.op({ type: 'request', amount: 300 });
    expect(await ben.op({ type: 'cancelRequest', requestId: ben.state.requests[0].id })).toBeNull();
    expect(ben.state.requests).toHaveLength(0);
    expect(ben.balance()).toBe(1500);
  });

  it('pays straight away once the banker turns auto-approve on', async () => {
    const { ana, ben } = await table();
    expect(await ben.op({ type: 'autoApprove', on: true })).toMatch(/Only the banker/);
    await ana.op({ type: 'autoApprove', on: true });
    await ben.op({ type: 'request', amount: 200 });
    expect(ben.balance()).toBe(1700);
    expect(ben.state.requests).toHaveLength(0);
  });

  it('limits each player to three bank requests a minute', async () => {
    const { ana, ben, stub } = await table();
    const ask = (phone: Phone, amount = 10) => phone.op({ type: 'request', amount });
    await ana.op({ type: 'autoApprove', on: true });
    // A refused amount doesn't use up a turn.
    expect(await ask(ben, 0)).toMatch(/whole number/);
    for (let i = 0; i < 3; i++) expect(await ask(ben)).toBeNull();
    expect(await ask(ben)).toMatch(/3 times a minute. Try again in \d+ seconds/);
    expect(ben.balance()).toBe(1530);
    // Survives the game being unloaded, and leaves everyone and everything else alone.
    await evictDurableObject(stub);
    expect(await ask(ben)).toMatch(/3 times a minute/);
    expect(await ask(ana)).toBeNull();
    expect(await ben.op({ type: 'pay', to: ana.id, amount: 1 })).toBeNull();
    // A minute later.
    await runInDurableObject(stub, (_, { storage }) => {
      const key = `asks:${ben.id}`;
      storage.kv.put(key, storage.kv.get<number[]>(key)!.map((at) => at - 60_000));
    });
    expect(await ask(ben)).toBeNull();
  });

  it("can't be dodged by cancelling and asking again", async () => {
    const { ben } = await table();
    for (let i = 0; i < 3; i++) {
      expect(await ben.op({ type: 'request', amount: 10 })).toBeNull();
      expect(await ben.op({ type: 'cancelRequest', requestId: ben.state.requests[0].id })).toBeNull();
    }
    expect(await ben.op({ type: 'request', amount: 10 })).toMatch(/3 times a minute/);
  });

  it('undoes a payment once, and only if the money is still there', async () => {
    const { ana, ben } = await table();
    await ana.op({ type: 'pay', to: ben.id, amount: 200 });
    const txId = ana.txs.at(-1)!.id;
    expect(await ben.op({ type: 'undo', txId })).toMatch(/Only the banker/);
    await ben.op({ type: 'pay', to: BANK, amount: 1600 });
    expect(await ana.op({ type: 'undo', txId })).toMatch(/Ben only has 100/);
    await ana.op({ type: 'bankPay', to: ben.id, amount: 100 });
    expect(await ana.op({ type: 'undo', txId })).toBeNull();
    expect(ana.balance()).toBe(1500);
    expect(await ana.op({ type: 'undo', txId })).toMatch(/already undone/);
    expect(await ana.op({ type: 'undo', txId: ana.txs.at(-1)!.id })).toMatch(/can't be undone/);
  });

  it('moves with a handover', async () => {
    const { ana, ben } = await table();
    expect(await ana.op({ type: 'handover', to: ben.id })).toBeNull();
    expect(await ana.op({ type: 'bankPay', to: ana.id, amount: 1 })).toMatch(/Only the banker/);
    expect(await ben.op({ type: 'bankPay', to: ben.id, amount: 1 })).toBeNull();
  });
});

describe('staying alive', () => {
  it('survives hibernation and reconnects with full history', async () => {
    const { a, ana, ben, stub } = await table();
    await ana.op({ type: 'pay', to: ben.id, amount: 200 });
    await evictDurableObject(stub);
    expect(await ana.op({ type: 'pay', to: ben.id, amount: 1 })).toBeNull();
    const again = await Phone.open(a);
    expect(again.balance()).toBe(1299);
    expect(again.txs).toHaveLength(4);
  });

  it('shows who is connected', async () => {
    const { ana, ben } = await table();
    await ana.until(() => ana.state.players[1].online);
    ben.close();
    await ana.until(() => !ana.state.players[1].online);
  });

  it('deletes an abandoned game', async () => {
    const { a, ana, stub } = await table();
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    await ana.until(() => ana.denied);
    expect((await api(`/${a.code}`)).status).toBe(404);
  });
});
