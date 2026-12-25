<script lang="ts">
  import { type Tx } from '../../shared/protocol';
  import type { LiveGame } from '../lib/game.svelte';
  import { describe, money } from '../lib/look';

  let { game }: { game: LiveGame } = $props();

  const me = $derived(game.session.playerId);
  let onlyMine = $state(false);
  let confirming = $state<number | null>(null);
  let busy = $state(false);

  const shown = $derived(game.txs.filter((t) => !onlyMine || t.from === me || t.to === me).toReversed());
  const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const sign = (t: Tx) => (t.to === me ? '+' : t.from === me ? '−' : '');

  async function undo(txId: number) {
    busy = true;
    const error = await game.do({ type: 'undo', txId });
    busy = false;
    confirming = null;
    if (error) game.toast(error, 'error');
  }
</script>

<section class="stack">
  <div class="top">
    <h2>History</h2>
    {#if game.me?.piece}
      <label><input type="checkbox" bind:checked={onlyMine} /> Only mine</label>
    {/if}
  </div>
  {#if !shown.length}<p class="soft">Nothing has moved yet. Payments show up here for everyone.</p>{/if}
  <ul>
    {#each shown as tx (tx.id)}
      {const undone = $derived(game.undone.has(tx.id))}
      <li>
        <div class={['line', { undone }]}>
          <span>{describe(game.state!, tx, me)}<small class="soft">{time(tx.at)}{tx.note ? ` · ${tx.note}` : ''}{undone ? ' · undone' : ''}</small></span>
          <b class={['num', { in: tx.to === me && !undone }]}>{sign(tx)}{money(tx.amount)}</b>
        </div>
        {#if game.isBanker && !undone && (tx.kind === 'pay' || tx.kind === 'request')}
          {#if confirming === tx.id}
            <div class="confirm">
              <button class="second" disabled={busy || !game.connected} onclick={() => undo(tx.id)}>Undo this payment</button>
              <button class="text-button" onclick={() => (confirming = null)}>Keep it</button>
            </div>
          {:else}
            <button class="text-button soft" onclick={() => (confirming = tx.id)} aria-label="Undo: {describe(game.state!, tx, me)} {money(tx.amount)}">Undo</button>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
</section>

<style>
  .top { display: flex; justify-content: space-between; align-items: center; min-height: 44px; }
  label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
  input { width: 22px; height: 22px; margin: 0; accent-color: var(--ink); }
  li { border-top: 1px solid var(--line); padding: 12px 0 8px; }
  .line { display: flex; justify-content: space-between; align-items: start; gap: 16px; }
  .undone > * { opacity: .6; }
  .undone b { text-decoration: line-through; }
  small { display: block; font-size: 14px; overflow-wrap: anywhere; }
  b { flex: none; font-size: 19px; }
  .in { color: var(--in); }
  .text-button.soft { font-size: 15px; }
  .confirm { display: flex; gap: 14px; margin: 8px 0; }
</style>
