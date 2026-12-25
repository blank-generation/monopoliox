<script lang="ts">
  import { DEFAULT_CASH, MAX_AMOUNT, MAX_NAME, type GamePreview, type Session } from '../../shared/protocol';
  import { PIECES, type Piece } from '../../shared/pieces';
  import { ApiError, createGame, joinGame, previewGame } from '../lib/api';
  import { BANK_COLOR, colorOf, emojiOf, money } from '../lib/look';
  import { lastName, rememberName } from '../lib/sessions';
  import HowItWorks from './HowItWorks.svelte';
  import PiecePicker from './PiecePicker.svelte';

  let { code, go, enter }: { code: string | null; go: (path: string) => void; enter: (s: Session, name: string) => void } = $props();

  const ids = Object.keys(PIECES);
  let picker = $state<ReturnType<typeof PiecePicker>>();
  let name = $state(lastName());
  // Start with a random piece, so picking one is optional.
  let piece = $state<Piece | null>(ids[Math.floor(Math.random() * ids.length)]);
  let bankOnly = $state(false);
  let cash = $state<number | null>(DEFAULT_CASH);
  let preview = $state.raw<GamePreview | null>(null);
  let missing = $state('');
  let error = $state('');
  let busy = $state(false);
  let help = $state(false);

  const taken = $derived(new Set(preview?.players.map((p) => p.piece)));
  const color = $derived(bankOnly || !piece ? BANK_COLOR : colorOf(piece));

  async function load() {
    if (!code) return;
    missing = '';
    try {
      preview = await previewGame(code);
      if (piece && taken.has(piece)) picker?.shuffle();
    } catch (e) {
      missing = (e as ApiError).message;
    }
  }

  $effect(() => void load());

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    const clean = name.trim();
    if (!clean) return void (error = 'Enter a name');
    if (!piece && !bankOnly) return void (error = 'Pick a piece');
    if (!code && (cash === null || !Number.isInteger(cash) || cash < 0 || cash > MAX_AMOUNT)) {
      return void (error = `Starting cash must be a whole number up to ${money(MAX_AMOUNT)}`);
    }
    busy = true;
    try {
      const session = code
        ? await joinGame(code, { name: clean, piece: piece! })
        : await createGame({ name: clean, piece: bankOnly ? null : piece, startingCash: cash! });
      if (!bankOnly) rememberName(clean);
      enter(session, clean);
    } catch (e) {
      error = (e as ApiError).message;
      await load();
    } finally {
      busy = false;
    }
  }
</script>

<main style:--mine={color}>
  <header>
    <button class="text-button" onclick={() => go('/')}>Back</button>
    <h1>{#if code}Join<br />{code}{:else}New game{/if}</h1>
    {#if preview}
      <p>With {preview.players.map((p) => p.name).join(', ')}. You start with {money(preview.startingCash)}.</p>
    {:else if !code}
      <p>You'll be the banker. You can hand that over later.</p>
    {/if}
    {#if !missing}<span class="giant" aria-hidden="true">{emojiOf(bankOnly ? null : piece)}</span>{/if}
  </header>

  {#if missing}
    <section class="stack">
      <p class="error" role="alert">{missing}</p>
      <button class="second" onclick={load}>Try again</button>
    </section>
  {:else}
    <form class="stack" onsubmit={submit} novalidate>
      {#if !code}
        <label class="check">
          <input type="checkbox" bind:checked={bankOnly} />
          <span>This device is only the bank<small class="soft">For a tablet in the middle, or a banker who isn't playing</small></span>
        </label>
      {/if}

      <label class="field" for="name">{bankOnly ? 'Name for this device' : 'Your name'}
        <input id="name" bind:value={name} maxlength={MAX_NAME} autocomplete="off" />
      </label>

      {#if !bankOnly}
        <PiecePicker bind:this={picker} bind:piece {taken} />
      {/if}

      {#if !code}
        <label class="field" for="cash">Starting cash for each player
          <input id="cash" class="num" type="number" inputmode="numeric" min="0" step="1" bind:value={cash} />
        </label>
      {/if}

      {#if code}<button type="button" class="text-button" onclick={() => (help = true)}>New to this? See how it works</button>{/if}

      <p class="error" role="alert" hidden={!error}>{error}</p>
      <button class="main" disabled={busy || (!!code && !preview)}>{busy ? 'One moment…' : code ? 'Join game' : 'Start game'}</button>
    </form>
  {/if}
</main>

{#if help}<HowItWorks onclose={() => (help = false)} />{/if}

<style>
  header { position: relative; overflow: hidden; background: var(--mine); color: #fff; padding: calc(12px + env(safe-area-inset-top)) var(--side) 24px; transition: background .25s; }
  h1 { font-size: 40px; font-stretch: 116%; font-weight: 800; line-height: 1.05; margin-top: 8px; position: relative; z-index: 1; }
  header p { margin-top: 8px; max-width: 24ch; position: relative; z-index: 1; }
  .giant { position: absolute; right: calc(var(--side) - 44px); top: 12px; font-size: 140px; line-height: 1; transform: rotate(-10deg); }
  form, section { padding: 24px var(--side) calc(32px + env(safe-area-inset-bottom)); gap: 22px; }
  .check { display: flex; gap: 12px; align-items: start; font-weight: 650; }
  .check input { width: 24px; height: 24px; margin: 0; flex: none; accent-color: var(--ink); }
  small { display: block; font-size: 15px; font-weight: 450; }
</style>
