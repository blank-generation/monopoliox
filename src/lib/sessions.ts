import type { Session } from '../../shared/protocol';

export interface SavedSession extends Session {
  name: string;
  at: number;
}

const KEY = 'monopoliox:sessions';
const NAME_KEY = 'monopoliox:name';

function read(): Record<string, SavedSession> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

function write(all: Record<string, SavedSession>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage is blocked. The game still works until this tab closes.
  }
}

export const listSessions = () => Object.values(read()).sort((a, b) => b.at - a.at);
export const getSession = (code: string): SavedSession | undefined => read()[code];

export function saveSession(session: Session, name: string) {
  write({ ...read(), [session.code]: { ...session, name, at: Date.now() } });
}

export function forgetSession(code: string) {
  const all = read();
  delete all[code];
  write(all);
}

export function lastName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Not important enough to report.
  }
}

/** The secret sits after the #, so it never reaches the server's logs. */
export const inviteLink = (code: string) => `${location.origin}/${code}`;
export const switchLink = (s: Session) => `${location.origin}/${s.code}#${s.playerId}.${s.secret}`;
