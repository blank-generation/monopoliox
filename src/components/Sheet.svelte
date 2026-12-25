<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
  let dialog: HTMLDialogElement;

  $effect(() => dialog.showModal());
</script>

<!-- Escape and Android's back gesture close a dialog natively; the click handler adds tapping outside. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} aria-label={title} {onclose} onclick={(e) => e.target === dialog && dialog.close()}>
  <div class="body">
    <header>
      <h2>{title}</h2>
      <button class="text-button" onclick={() => dialog.close()}>Close</button>
    </header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    margin: auto auto 0; padding: 0; border: 0; width: 100%; max-width: 520px; max-height: 94dvh;
    background: var(--bg); color: var(--ink); border-radius: 24px 24px 0 0; overscroll-behavior: contain;
    animation: rise .22s cubic-bezier(.2, .8, .2, 1);
  }
  dialog::backdrop { background: rgb(10 8 18 / .55); }
  .body { padding: 14px var(--gutter) calc(20px + env(safe-area-inset-bottom)); display: grid; gap: 14px; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h2 { overflow-wrap: anywhere; }
  @keyframes rise { from { transform: translateY(40px); opacity: 0; } }
  @media (min-width: 620px) { dialog { margin: auto; border-radius: 24px; } }
</style>
