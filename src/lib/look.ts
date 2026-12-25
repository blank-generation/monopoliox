import { PIECES, type Piece } from '../../shared/pieces';
import { BANK, type GameState, type Tx } from '../../shared/protocol';

export const BANK_COLOR = '#2b2838';

export const colorOf = (piece: Piece | null) => (piece && PIECES[piece]?.color) || BANK_COLOR;
export const emojiOf = (piece: Piece | null) => (piece && PIECES[piece]?.emoji) || '🏦';
export const money = (n: number) => n.toLocaleString('en');

export function nameOf(state: GameState, id: string, me: string): string {
  if (id === BANK) return 'the bank';
  if (id === me) return 'you';
  return state.players.find((p) => p.id === id)?.name ?? 'someone';
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

export function describe(state: GameState, tx: Tx, me: string): string {
  const from = nameOf(state, tx.from, me);
  const to = nameOf(state, tx.to, me);
  if (tx.kind === 'start') return `${capital(to)} joined the game`;
  if (tx.kind === 'undo') return `Undone: ${from === 'you' ? 'you' : from} returned it to ${to}`;
  if (tx.kind === 'request') return `${capital(to)} took from the bank`;
  return `${capital(from)} paid ${to}`;
}
