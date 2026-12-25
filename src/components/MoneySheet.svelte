<script lang="ts">
  import { MAX_AMOUNT, MAX_NOTE, type Op } from '../../shared/protocol';
  import type { LiveGame } from '../lib/game.svelte';
  import { money } from '../lib/look';
  import Sheet from './Sheet.svelte';

  interface Props {
    game: LiveGame;
    title: string;
    verb: string;
    color: string;
    /** The most this payer can spend, or null when the bank pays. */
    limit: number | null;
    toOp: (amount: number, note: string) => Op;
    onclose: () => void;
  }
  let { game, title, verb, color, limit, toOp, onclose }: Props = $props();

  let digits = $state('');
  let note = $state('');
  let error = $state('');
  let busy = $state(false);

  const amount = $derived(Number(digits || 0));
  const short = $derived(limit !== null && amount > limit);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];

  function press(key: string) {
    error = '';
    if (key === '⌫') digits = digits.slice(0, -1);
    else {
      const next = String(Number(digits + key));
      if (Number(next) <= MAX_AMOUNT) digits = next === '0' ? '' : next;
    }
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === 'Backspace') press('⌫');
  }

  async function submit() {
    if (busy || !amount || short) return;
    busy = true;
    error = (await game.do(toOp(amount, note))) ?? '';
    busy = false;
    if (!error) onclose();
  }
</script>

<svelte:window {onkeydown} />

<Sheet {title} {onclose}>
  <div class="amount" style:--c={color}>
    <output class={['num', { empty: !digits }]}>{money(amount)}</output>
    {#if limit !== null}<p>{short ? `You only have ${money(limit)}` : `${money(limit - amount)} left after this`}</p>{/if}
  </div>

  <div class="quick">
    {#each [10, 50, 100, 200, 500] as step (step)}
      <button class="num" disabled={amount + step > MAX_AMOUNT} onclick={() => { digits = String(amount + step); error = ''; }}>+{step}</button>
    {/each}
  </div>

  <div class="pad">
    {#each keys as key (key)}
      <button class="num" aria-label={key === '⌫' ? 'Delete last digit' : key} onclick={() => press(key)}>{key}</button>
    {/each}
  </div>

  <input class="note" bind:value={note} maxlength={MAX_NOTE} placeholder="What for? (optional)" aria-label="What for? (optional)" autocomplete="off" />

  <p class="error" role="alert" hidden={!error}>{error}</p>
  <button class="main" disabled={!amount || short || busy || !game.connected} onclick={submit}>
    {!game.connected ? 'Reconnecting…' : busy ? 'Sending…' : amount ? `${verb} ${money(amount)}` : 'Enter an amount'}
  </button>
</Sheet>

<style>
  .amount { background: var(--c); color: #fff; border-radius: 18px; padding: 12px 18px 14px; }
  output { display: block; font-size: 54px; line-height: 1.05; }
  .empty { opacity: .5; }
  .quick { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
  .quick button { min-height: 44px; border-radius: 12px; border: 2px solid var(--line); font-size: 15px; font-stretch: 100%; }
  .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .pad button { min-height: 52px; border-radius: 14px; background: var(--raised); font-size: 23px; user-select: none; }
  .pad button:active { background: var(--line); }
  .note { min-height: 48px; padding: 8px 14px; border-radius: 14px; border: 2px solid var(--line); background: var(--bg); width: 100%; }
  .note::placeholder { color: var(--soft); opacity: 1; }
  @media (max-height: 620px) {
    .pad button { min-height: 44px; }
    output { font-size: 38px; }
  }
</style>
