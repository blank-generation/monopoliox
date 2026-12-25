import type { CreateInput, GamePreview, JoinInput, Session } from '../../shared/protocol';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/games${path}`, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the game. Check your internet connection.", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

export const createGame = (input: CreateInput) => call<Session>('', input);
export const previewGame = (code: string) => call<GamePreview>(`/${code}`);
export const joinGame = (code: string, input: JoinInput) => call<Session>(`/${code}/join`, input);
