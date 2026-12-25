<script lang="ts">
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const steps = [
    { emoji: '🎲', color: '#9c1f2e', title: 'Play the board as usual', text: 'This app replaces the paper money. Dice, properties and houses stay on the table.' },
    { emoji: '👋', color: '#1766b5', title: 'Get everyone in', text: 'One person starts the game and taps Invite. Everyone else scans the code with their phone camera.' },
    { emoji: '💸', color: '#1b7a43', title: 'Pay someone', text: 'In Wallet, tap Pay next to a player and enter the amount. For taxes or buying property, pay the bank.' },
    { emoji: '🏦', color: '#2b2838', title: 'Get money from the bank', text: 'Passed GO or drew a lucky card? Tap Get money from the bank. The banker approves it, unless automatic approval is on.' },
    { emoji: '👑', color: '#6a3fb0', title: 'If you are the banker', text: 'You have an extra Bank tab. Answer requests, give out money, or hand the job to someone else.' },
    { emoji: '↩️', color: '#0b7285', title: 'Made a mistake?', text: 'Everyone can see every payment in History. The banker can undo one there.' },
  ];
</script>

<Sheet title="How it works" {onclose}>
  <ol>
    {#each steps as step (step.title)}
      <li>
        <span class="chip" style:background={step.color} aria-hidden="true">{step.emoji}</span>
        <div><h3>{step.title}</h3><p>{step.text}</p></div>
      </li>
    {/each}
  </ol>
  <p class="soft">Phone locked or page closed? Open the app again and you're back in your seat with your money.</p>
</Sheet>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 18px; }
  li { display: flex; gap: 14px; }
  .chip { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 25px; line-height: 1; }
  h3 { font-size: 17px; font-weight: 700; line-height: 1.3; }
</style>
