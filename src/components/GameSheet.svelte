<script lang="ts">
  import QRCode from 'qrcode';
  import type { LiveGame } from '../lib/game.svelte';
  import { install } from '../lib/install.svelte';
  import { forgetSession, inviteLink, switchLink } from '../lib/sessions';
  import Sheet from './Sheet.svelte';

  let { game, go, onclose }: { game: LiveGame; go: (path: string) => void; onclose: () => void } = $props();

  let view = $state<'invite' | 'switch' | 'leave'>('invite');
  let copied = $state(false);

  const code = $derived(game.session.code);
  const link = $derived(view === 'switch' ? switchLink(game.session) : inviteLink(code));
  const titles = { invite: 'Invite players', switch: 'Move to another phone', leave: 'Remove from this phone?' };

  async function share() {
    try {
      if (navigator.share) await navigator.share({ url: link });
      else {
        await navigator.clipboard.writeText(link);
        copied = true;
        setTimeout(() => (copied = false), 2000);
      }
    } catch {
      // The person dismissed the share menu.
    }
  }

  function leave() {
    forgetSession(code);
    go('/');
  }
</script>

<Sheet title={titles[view]} {onclose}>
  {#if view === 'leave'}
    <p>You won't be able to get back in as {game.me?.name} unless you moved to another phone first.
      {#if game.isBanker}<strong>You're the banker, so hand over the bank before you go.</strong>{/if}</p>
    <button class="main" onclick={leave}>Remove from this phone</button>
    <button class="second" onclick={() => (view = 'invite')}>Stay in the game</button>
  {:else}
    {#if view === 'invite'}
      <p>Scan with a phone camera, or enter this code.</p>
      <p class="code num">{code}</p>
    {:else}
      <p>Scan this with your other phone to continue as {game.me?.name}. Keep it private: anyone who scans it can spend your money.</p>
    {/if}
    <div class="qr" role="img" aria-label={view === 'invite' ? `QR code to join game ${code}` : 'Private QR code for your seat'}>
      {#await QRCode.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }) then svg}{@html svg}{/await}
    </div>
    <button class="second" onclick={share}>{copied ? 'Link copied' : 'Share link'}</button>
    <div class="more">
      {#if view === 'invite'}
        <button class="text-button" onclick={() => (view = 'switch')}>Move to another phone</button>
        <button class="text-button" onclick={() => (view = 'leave')}>Leave game</button>
        <!-- Not offered on iPhone here: the installed app would lose this seat. -->
        {#if install.offer === 'button'}<button class="text-button" onclick={() => install.ask()}>Install the app</button>{/if}
      {:else}
        <button class="text-button" onclick={() => (view = 'invite')}>Back to invite</button>
      {/if}
    </div>
  {/if}
</Sheet>

<style>
  .code { font-size: 46px; line-height: 1; letter-spacing: .06em; }
  .qr { background: #fff; padding: 18px; border-radius: 18px; width: min(100%, 270px); aspect-ratio: 1; margin-inline: auto; border: 1px solid var(--line); }
  .qr :global(svg) { display: block; width: 100%; height: 100%; }
  .more { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 16px; }
</style>
