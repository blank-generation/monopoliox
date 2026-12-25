<script lang="ts">
  import { CODE_LENGTH, CODE_PATTERN } from '../../shared/protocol';
  import { install } from '../lib/install.svelte';
  import { listSessions } from '../lib/sessions';
  import HowItWorks from './HowItWorks.svelte';

  let { go }: { go: (path: string) => void } = $props();

  const sessions = listSessions();
  let typed = $state('');
  let error = $state('');
  let help = $state(false);

  function join(event: SubmitEvent) {
    event.preventDefault();
    const text = typed.trim();
    // Accept a pasted invite link as well as a bare code.
    if (text.includes('/')) {
      try {
        const url = new URL(text);
        if (CODE_PATTERN.test(url.pathname.slice(1).toUpperCase())) return go(url.pathname + url.hash);
      } catch {
        // Falls through to the message below.
      }
    }
    const code = text.toUpperCase();
    if (CODE_PATTERN.test(code)) go(`/${code}`);
    else error = `Codes are ${CODE_LENGTH} letters and numbers. Check the banker's screen.`;
  }
</script>

<main>
  <header>
    <img src="/icon.svg" alt="" />
    <h1>Monopoliox</h1>
    <p>Your board game's bank. Everyone pays from their own phone.</p>
  </header>

  <section class="stack">
    <button class="main" onclick={() => go('/new')}>Start a game</button>

    <form class="stack" onsubmit={join} novalidate>
      <label class="field" for="code">Join with a code
        <input id="code" bind:value={typed} oninput={() => (error = '')} placeholder="K7PQ4" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="code-error" />
      </label>
      <p id="code-error" class="error" role="alert" hidden={!error}>{error}</p>
      <button class="second" disabled={!typed.trim()}>Join game</button>
    </form>

    {#if sessions.length}
      <h2>Your games</h2>
      <ul>
        {#each sessions.slice(0, 4) as s (s.code)}
          <li>
            <button class="row" onclick={() => go(`/${s.code}`)}>
              <b class="num">{s.code}</b>
              <span class="soft">{s.name ? `as ${s.name}, ` : ''}{new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <button class="second" onclick={() => (help = true)}>How it works</button>

    {#if install.offer === 'button'}
      <button class="second" onclick={() => install.ask()}>Install the app</button>
    {:else if install.offer === 'steps'}
      <details>
        <summary>Install the app</summary>
        <p>In Safari, tap Share, then Add to Home Screen. Do this before you join a game, because the installed app won't know about games you joined in Safari.</p>
      </details>
    {/if}
  </section>
</main>

{#if help}<HowItWorks onclose={() => (help = false)} />{/if}

<style>
  main { min-height: 100%; display: grid; grid-template-rows: auto 1fr; }
  header { background: var(--sun); color: var(--sun-ink); padding: calc(28px + env(safe-area-inset-top)) var(--side) 32px; }
  img { width: 190px; margin: -22px 0 0 -34px; display: block; }
  h1 { font-size: clamp(38px, 12vw, 52px); font-stretch: 118%; font-weight: 820; line-height: 1; letter-spacing: -.02em; }
  header p { margin-top: 12px; font-size: 18px; max-width: 28ch; }
  section { padding: 24px var(--side) calc(32px + env(safe-area-inset-bottom)); }
  #code { text-transform: uppercase; }
  #code::placeholder { color: var(--soft); opacity: .7; }
  details { border-radius: 14px; background: var(--raised); padding: 0 18px; }
  summary { min-height: 48px; line-height: 48px; font-weight: 650; cursor: pointer; }
  details p { padding-bottom: 16px; }
  .row { width: 100%; min-height: 56px; display: flex; justify-content: space-between; align-items: center; gap: 12px; border-top: 1px solid var(--line); }
</style>
