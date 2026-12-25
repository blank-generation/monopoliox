<script lang="ts">
  import type { Piece } from '../../shared/pieces';
  import { colorOf, emojiOf, money } from '../lib/look';

  interface Props {
    name: string;
    piece: Piece | null;
    balance?: number;
    detail?: string;
    action: string;
    disabled?: boolean;
    onclick: () => void;
  }
  let { name, piece, balance, detail, action, disabled = false, onclick }: Props = $props();
</script>

<li>
  <button {onclick} {disabled}>
    <span class="chip" style:background={colorOf(piece)} aria-hidden="true">{emojiOf(piece)}</span>
    <span class="who"><b>{name}</b>{#if detail}<small class="soft">{detail}</small>{/if}</span>
    {#if balance !== undefined}<span class="num">{money(balance)}</span>{/if}
    <span class="do">{action}</span>
  </button>
</li>

<style>
  button { width: 100%; min-height: 68px; display: flex; align-items: center; gap: 12px; text-align: start; border-top: 1px solid var(--line); }
  .chip { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 26px; line-height: 1; }
  .who { flex: 1; }
  b { display: block; font-weight: 680; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { display: block; font-size: 14px; }
  .do { flex: none; min-width: 58px; text-align: center; padding: 8px 12px; border-radius: 11px; background: var(--raised); font-weight: 680; font-size: 16px; }
</style>
