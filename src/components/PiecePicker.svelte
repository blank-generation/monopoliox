<script lang="ts">
  import { PIECE_GROUPS, PIECES, type Piece, type PieceGroup } from '../../shared/pieces';

  let { piece = $bindable(), taken }: { piece: Piece | null; taken: Set<Piece | null> } = $props();

  const groups = Object.keys(PIECE_GROUPS) as PieceGroup[];
  const groupOf = (p: Piece | null) => groups.find((g) => p && PIECE_GROUPS[g].includes(p)) ?? groups[0];
  // Starts on the tab holding the current pick, then follows the person's taps.
  // svelte-ignore state_referenced_locally
  let group = $state<PieceGroup>(groupOf(piece));

  export function shuffle() {
    const free = Object.keys(PIECES).filter((p) => p !== piece && !taken.has(p));
    piece = free[Math.floor(Math.random() * free.length)];
    group = groupOf(piece);
  }
</script>

<fieldset>
  <legend class="visually-hidden">Your piece</legend>
  <div class="top">
    <span>Your piece: <b>{piece ? PIECES[piece].label : 'pick one'}</b></span>
    <button type="button" class="second" onclick={shuffle}>Surprise me</button>
  </div>
  <div class="groups">
    {#each groups as g (g)}
      <button type="button" aria-pressed={group === g} onclick={() => (group = g)}>{g}</button>
    {/each}
  </div>
  <div class="pieces">
    {#each PIECE_GROUPS[group] as p (p)}
      <label class={['piece', { gone: taken.has(p) }]} style:--c={PIECES[p].color}>
        <input class="visually-hidden" type="radio" name="piece" value={p} bind:group={piece} disabled={taken.has(p)} />
        <span aria-hidden="true">{PIECES[p].emoji}</span>
        <span class="visually-hidden">{PIECES[p].label}{taken.has(p) ? ', taken' : ''}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset { border: 0; margin: 0; padding: 0; display: grid; gap: 10px; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .top b { font-weight: 750; }
  .top button { flex: none; }
  .groups { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .groups button { min-height: 44px; border-radius: 12px; border: 2px solid var(--line); font-weight: 650; font-size: 16px; }
  .groups [aria-pressed='true'] { background: var(--button); color: var(--button-ink); border-color: var(--button); }
  .pieces { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
  .piece { position: relative; aspect-ratio: 1; display: grid; place-items: center; font-size: clamp(26px, 8vw, 34px); line-height: 1; border-radius: 13px; background: var(--raised); cursor: pointer; }
  .piece:has(:checked) { background: var(--c); }
  .piece:has(:focus-visible) { outline: 3px solid light-dark(#1766b5, #8cc4ff); outline-offset: 2px; }
  .gone { opacity: .25; filter: grayscale(1); cursor: default; }
</style>
