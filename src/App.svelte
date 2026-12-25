<script lang="ts">
  import { CODE_PATTERN, type Session } from '../shared/protocol';
  import Home from './components/Home.svelte';
  import Setup from './components/Setup.svelte';
  import Table from './components/Table.svelte';
  import { getSession, saveSession } from './lib/sessions';

  type Screen = { at: 'home' } | { at: 'new' } | { at: 'join'; code: string } | { at: 'table'; session: Session };

  let screen = $state.raw<Screen>(read());

  function read(): Screen {
    const path = location.pathname.slice(1);
    if (path === 'new') return { at: 'new' };
    const code = path.toUpperCase();
    if (!CODE_PATTERN.test(code)) return { at: 'home' };
    // A "use another phone" link carries the player's key after the #.
    const [playerId, secret] = location.hash.slice(1).split('.');
    if (playerId && secret) {
      saveSession({ code, playerId, secret }, getSession(code)?.name ?? '');
      history.replaceState(null, '', `/${code}`);
    }
    const session = getSession(code);
    return session ? { at: 'table', session } : { at: 'join', code };
  }

  function go(path: string) {
    history.pushState(null, '', path);
    screen = read();
    scrollTo(0, 0);
  }

  function enter(session: Session, name: string) {
    saveSession(session, name);
    history.replaceState(null, '', `/${session.code}`);
    screen = { at: 'table', session };
  }
</script>

<svelte:window onpopstate={() => (screen = read())} />

{#if screen.at === 'home'}
  <Home {go} />
{:else if screen.at === 'table'}
  {#key screen.session}
    <Table session={screen.session} {go} />
  {/key}
{:else}
  <Setup code={screen.at === 'join' ? screen.code : null} {go} {enter} />
{/if}
