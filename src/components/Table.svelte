<script lang="ts">
  import { onDestroy } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { BANK, type Op, type Player, type Session } from '../../shared/protocol';
  import { LiveGame } from '../lib/game.svelte';
  import { BANK_COLOR, colorOf, emojiOf, money } from '../lib/look';
  import { forgetSession } from '../lib/sessions';
  import GameSheet from './GameSheet.svelte';
  import History from './History.svelte';
  import HowItWorks from './HowItWorks.svelte';
  import MoneySheet from './MoneySheet.svelte';
  import PlayerRow from './PlayerRow.svelte';
  import Sheet from './Sheet.svelte';

  let { session, go }: { session: Session; go: (path: string) => void } = $props();

  // App remounts this component for each session, so the first value is the only one.
  // svelte-ignore state_referenced_locally
  const game = new LiveGame(session);
  onDestroy(() => game.destroy());

  type Tab = 'wallet' | 'bank' | 'history';
  type Open = { at: 'game' } | { at: 'help' } | { at: 'request' } | { at: 'pay' | 'bankPay'; to: Player | null } | { at: 'handover' };

  let wanted = $state<Tab>('wallet');
  let open = $state.raw<Open | null>(null);
  let busy = $state(false);

  const me = $derived(game.me);
  const players = $derived(game.state?.players ?? []);
  const holders = $derived(players.filter((p) => p.piece));
  const others = $derived(holders.filter((p) => p.id !== session.playerId));
  const requests = $derived(game.state?.requests ?? []);
  const mine = $derived(requests.filter((r) => r.playerId === session.playerId));
  const banker = $derived(players.find((p) => p.id === game.state?.bankerId));

  const tabs = $derived<Tab[]>([...(me?.piece ? ['wallet' as const] : []), ...(game.isBanker ? ['bank' as const] : []), 'history']);
  const tab = $derived(tabs.includes(wanted) ? wanted : tabs[0]);
  const labels = { wallet: 'Wallet', bank: 'Bank', history: 'History' };
  const color = $derived(tab === 'bank' ? BANK_COLOR : colorOf(me?.piece ?? null));

  const shown = new Tween(0, { duration: 600, easing: cubicOut });
  let started = false;
  $effect(() => {
    if (!me) return;
    shown.set(me.balance, started && !prefersReducedMotion.current ? undefined : { duration: 0 });
    started = true;
  });

  async function run(op: Op) {
    busy = true;
    const error = await game.do(op);
    busy = false;
    if (error) game.toast(error, 'error');
    return !error;
  }

  const close = () => (open = null);
  const away = (p: Player) => (p.online ? undefined : 'Not connected');
</script>

{#if game.denied}
  <main class="lost stack">
    <h1>This game has ended</h1>
    <p>Games are deleted after a week without any activity.</p>
    <button class="main" onclick={() => { forgetSession(session.code); go('/'); }}>Back to start</button>
  </main>
{:else if !game.state || !me}
  <main class="lost stack">
    <p role="status">Connecting to {session.code}…</p>
    <button class="text-button" onclick={() => go('/')}>Back to start</button>
  </main>
{:else}
  <div class="table" style:--mine={color}>
    <header>
      <div class="bar">
        <button class="invite" onclick={() => (open = { at: 'game' })} aria-label="Game {session.code}. Invite players and more">
          <span class="num">{session.code}</span> Invite
        </button>
        <button class="invite" onclick={() => (open = { at: 'help' })}>Help</button>
        <span class="status" role="status">{game.connected ? '' : 'Reconnecting…'}</span>
      </div>
      {#if tab === 'bank'}
        <p class="name">The bank</p>
        <p class="big words">{requests.length ? `${requests.length} waiting` : 'All settled'}</p>
      {:else}
        <p class="name">{me.name}{game.isBanker && me.piece ? ', banker' : ''}</p>
        {#if me.piece}
          <p class="big num" aria-hidden="true">{money(Math.round(shown.current))}</p>
          <p class="visually-hidden">Balance {money(me.balance)}</p>
        {:else}
          <p class="big words">Watching</p>
        {/if}
      {/if}
      <span class="giant" aria-hidden="true">{tab === 'bank' ? '🏦' : emojiOf(me.piece)}</span>
    </header>

    {#if tabs.length > 1}
      <nav aria-label="Sections">
        {#each tabs as t (t)}
          <button aria-current={tab === t ? 'page' : undefined} onclick={() => (wanted = t)}>
            {labels[t]}{#if t === 'bank' && requests.length}<span class="badge">{requests.length}<span class="visually-hidden"> waiting</span></span>{/if}
          </button>
        {/each}
      </nav>
    {/if}

    <main>
      {#if tab === 'wallet'}
        <section class="stack">
          <button class="main" disabled={!game.connected} onclick={() => (open = { at: 'request' })}>Get money from the bank</button>
          {#each mine as r (r.id)}
            <div class="waiting">
              <span>Waiting for {game.isBanker ? 'your own approval in Bank' : (banker?.name ?? 'the banker')}: <b class="num">{money(r.amount)}</b></span>
              <button class="text-button" disabled={busy || !game.connected} onclick={() => run({ type: 'cancelRequest', requestId: r.id })}>Cancel</button>
            </div>
          {/each}
          <ul aria-label="Pay someone">
            <PlayerRow name="The bank" piece={null} detail={banker ? `Run by ${game.isBanker ? 'you' : banker.name}` : ''} action="Pay" disabled={!game.connected} onclick={() => (open = { at: 'pay', to: null })} />
            {#each others as p (p.id)}
              <PlayerRow name={p.name} piece={p.piece} balance={p.balance} detail={away(p)} action="Pay" disabled={!game.connected} onclick={() => (open = { at: 'pay', to: p })} />
            {/each}
          </ul>
          {#if !others.length}
            <div class="empty stack">
              <p>You're the only one here. Everyone else can join from their phone.</p>
              <button class="second" onclick={() => (open = { at: 'game' })}>Show the invite code</button>
            </div>
          {/if}
        </section>
      {:else if tab === 'bank'}
        <section class="stack">
          {#each requests as r (r.id)}
            {const who = $derived(players.find((p) => p.id === r.playerId))}
            <div class="request">
              <p><b>{r.playerId === session.playerId ? 'You' : who?.name}</b> {r.playerId === session.playerId ? 'want' : 'wants'} <b class="num">{money(r.amount)}</b>{#if r.note}<span class="soft"> for {r.note}</span>{/if}</p>
              <div>
                <button class="second" disabled={busy || !game.connected} onclick={() => run({ type: 'resolve', requestId: r.id, approve: false })}>Decline</button>
                <button class="main" disabled={busy || !game.connected} onclick={() => run({ type: 'resolve', requestId: r.id, approve: true })}>Approve</button>
              </div>
            </div>
          {/each}
          <label class="switch">
            <span>Approve requests automatically<small class="soft">{game.state.autoApprove ? 'Players get bank money right away. You can still undo it.' : 'You approve each request for bank money.'}</small></span>
            <input type="checkbox" role="switch" checked={game.state.autoApprove} disabled={busy || !game.connected}
              onchange={async (e) => { const box = e.currentTarget; await run({ type: 'autoApprove', on: box.checked }); box.checked = game.state!.autoApprove; }} />
          </label>
          <h2>Pay from the bank</h2>
          <ul>
            {#each holders as p (p.id)}
              <PlayerRow name={p.id === session.playerId ? `${p.name} (you)` : p.name} piece={p.piece} balance={p.balance} detail={away(p)} action="Give" disabled={!game.connected} onclick={() => (open = { at: 'bankPay', to: p })} />
            {:else}
              <li class="soft">No players yet. Share the invite code to get started.</li>
            {/each}
          </ul>
          {#if players.length > 1}
            <button class="second" onclick={() => (open = { at: 'handover' })}>Hand over the bank</button>
          {/if}
        </section>
      {:else}
        <History {game} />
      {/if}
    </main>
  </div>

  {#if open?.at === 'game'}
    <GameSheet {game} {go} onclose={close} />
  {:else if open?.at === 'help'}
    <HowItWorks onclose={close} />
  {:else if open?.at === 'request'}
    <MoneySheet {game} title="Get money from the bank" verb={game.state.autoApprove ? 'Take' : 'Ask for'} color={BANK_COLOR} limit={null}
      toOp={(amount, note) => ({ type: 'request', amount, note })} onclose={close} />
  {:else if open?.at === 'pay'}
    {const to = $derived(open.to)}
    <MoneySheet {game} title="Pay {to?.name ?? 'the bank'}" verb="Pay" color={colorOf(to?.piece ?? null)} limit={me.balance}
      toOp={(amount, note) => ({ type: 'pay', to: to?.id ?? BANK, amount, note })} onclose={close} />
  {:else if open?.at === 'bankPay' && open.to}
    {const to = $derived(open.to)}
    <MoneySheet {game} title="Bank pays {to.name}" verb="Give" color={colorOf(to.piece)} limit={null}
      toOp={(amount, note) => ({ type: 'bankPay', to: to.id, amount, note })} onclose={close} />
  {:else if open?.at === 'handover'}
    <Sheet title="Hand over the bank" onclose={close}>
      <p>The new banker approves requests and can undo payments. Only they can hand it back.</p>
      <ul>
        {#each players.filter((p) => p.id !== session.playerId) as p (p.id)}
          <PlayerRow name={p.name} piece={p.piece} detail={away(p)} action="Choose" disabled={busy || !game.connected} onclick={async () => { if (await run({ type: 'handover', to: p.id })) close(); }} />
        {/each}
      </ul>
    </Sheet>
  {/if}

  <div class="toasts" role="log" aria-live="polite">
    {#each game.toasts as t (t.id)}
      <p class={t.tone}><span>{t.text}</span>{#if t.amount}<b class="num">{t.amount}</b>{/if}</p>
    {/each}
  </div>
{/if}

<style>
  .lost { padding: calc(48px + env(safe-area-inset-top)) var(--side); }
  .lost h1 { font-size: 36px; line-height: 1.05; }
  .table { height: 100%; display: grid; grid-template-rows: auto auto 1fr; }
  header { position: relative; overflow: hidden; background: var(--mine); color: #fff; padding: calc(12px + env(safe-area-inset-top)) var(--side) 24px; transition: background .25s; }
  .bar { display: flex; align-items: center; gap: 12px; position: relative; z-index: 1; }
  .invite { min-height: 44px; padding: 0 14px; border-radius: 12px; background: rgb(0 0 0 / .28); font-weight: 650; }
  .invite span { margin-right: 6px; letter-spacing: .04em; }
  .status { font-weight: 650; text-shadow: 0 0 8px var(--mine), 0 0 3px var(--mine); }
  .name { margin-top: 26px; font-size: 19px; font-weight: 600; position: relative; z-index: 1; }
  .big { font-size: clamp(44px, 16vw, 72px); font-weight: 800; line-height: 1; letter-spacing: -.02em; position: relative; z-index: 1; text-shadow: 0 1px 12px var(--mine); }
  .words { font-size: 40px; max-width: 58%; }
  .giant { position: absolute; right: calc(var(--side) - 48px); top: 8px; font-size: 168px; line-height: 1; transform: rotate(-10deg); }
  main { grid-row: 3; overflow-y: auto; overscroll-behavior: contain; }
  main > :global(section) { padding: 20px var(--side) calc(28px + env(safe-area-inset-bottom)); }
  .waiting { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 14px; background: var(--sun); color: var(--sun-ink); }
  .request { padding: 16px; border-radius: 18px; background: var(--sun); color: var(--sun-ink); display: grid; gap: 12px; font-size: 19px; }
  .request .soft { color: inherit; }
  .request div { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .request button { min-height: 50px; font-size: 17px; }
  .request .main { background: var(--sun-ink); color: #fff; }
  .request .second { background: rgb(0 0 0 / .1); }
  .empty { padding-top: 4px; }
  .switch { display: flex; justify-content: space-between; align-items: center; gap: 16px; font-weight: 650; min-height: 56px; }
  .switch small { display: block; font-size: 15px; font-weight: 450; }
  .switch input { appearance: none; flex: none; width: 56px; height: 34px; margin: 0; border-radius: 17px; background: var(--soft); position: relative; cursor: pointer; transition: background .15s; }
  .switch input::after { content: ''; position: absolute; inset: 4px auto auto 4px; width: 26px; height: 26px; border-radius: 50%; background: #fff; transition: translate .15s; }
  .switch input:checked { background: #157347; }
  .switch input:checked::after { translate: 22px; }
  nav { display: flex; border-bottom: 1px solid var(--line); background: var(--bg); padding: 6px var(--side); gap: 6px; }
  nav button { flex: 1; min-height: 48px; border-radius: 12px; font-weight: 650; color: var(--soft); }
  nav [aria-current] { color: var(--ink); background: var(--raised); }
  .badge { display: inline-block; min-width: 24px; margin-left: 7px; padding: 0 7px; border-radius: 12px; background: var(--sun); color: var(--sun-ink); font-size: 15px; line-height: 24px; }
  .toasts { position: fixed; inset: auto var(--side) calc(20px + env(safe-area-inset-bottom)); display: grid; gap: 8px; pointer-events: none; }
  .toasts p { display: flex; justify-content: space-between; gap: 16px; padding: 13px 16px; border-radius: 14px; background: var(--ink); color: var(--bg); font-weight: 600; box-shadow: 0 6px 20px rgb(0 0 0 / .25); animation: pop .2s ease-out; }
  .toasts .in { background: #157347; color: #fff; }
  .toasts .error { background: #b3261e; color: #fff; }
  @keyframes pop { from { transform: translateY(12px); opacity: 0; } }
</style>
