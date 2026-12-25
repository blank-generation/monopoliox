// Everything the phones and the server agree on.

import type { Piece } from './pieces';

export const BANK = 'bank';
export const MAX_AMOUNT = 1_000_000;
export const MAX_PLAYERS = 20;
export const MAX_NAME = 16;
export const MAX_NOTE = 40;
export const DEFAULT_CASH = 1500;

/** No 0/O, 1/I/L: codes get read aloud across a table. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 5;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export interface Player {
  id: string;
  name: string;
  /** null for a device that only runs the bank and holds no money. */
  piece: Piece | null;
  balance: number;
  online: boolean;
}

export type TxKind = 'start' | 'pay' | 'request' | 'undo';

export interface Tx {
  id: number;
  /** Player id, or BANK. */
  from: string;
  to: string;
  amount: number;
  kind: TxKind;
  note: string;
  at: number;
  /** For kind 'undo': the transaction this one reverses. */
  reverses: number | null;
}

export interface MoneyRequest {
  id: number;
  playerId: string;
  amount: number;
  note: string;
  at: number;
}

export interface GameState {
  code: string;
  startingCash: number;
  autoApprove: boolean;
  bankerId: string;
  players: Player[];
  requests: MoneyRequest[];
}

export interface Session {
  code: string;
  playerId: string;
  secret: string;
}

export interface GamePreview {
  code: string;
  players: { name: string; piece: Piece | null }[];
  startingCash: number;
}

export interface CreateInput {
  name: string;
  piece: Piece | null;
  startingCash: number;
}

export interface JoinInput {
  name: string;
  piece: Piece;
}

export type Op =
  | { type: 'pay'; to: string; amount: number; note?: string }
  | { type: 'bankPay'; to: string; amount: number; note?: string }
  | { type: 'request'; amount: number; note?: string }
  | { type: 'cancelRequest'; requestId: number }
  | { type: 'resolve'; requestId: number; approve: boolean }
  | { type: 'undo'; txId: number }
  | { type: 'autoApprove'; on: boolean }
  | { type: 'handover'; to: string };

export type ClientMessage =
  | { t: 'hello'; playerId: string; secret: string }
  /** `id` is unique per intent, so resending after a dropped connection is safe. */
  | { t: 'op'; id: string; op: Op };

export type ServerMessage =
  /** `full` replaces the client's history; otherwise `txs` holds only new entries. */
  | { t: 'state'; state: GameState; txs: Tx[]; full: boolean }
  | { t: 'ack'; id: string }
  | { t: 'err'; id: string; message: string }
  | { t: 'denied' };
