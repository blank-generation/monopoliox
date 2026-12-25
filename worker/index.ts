import { exports } from 'cloudflare:workers';
import { CODE_ALPHABET, CODE_LENGTH, CODE_PATTERN } from '../shared/protocol';

export { Game } from './game';

function newCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Mask to 5 bits and reject the leftover value to keep codes uniform.
    const index = byte & 31;
    if (index < CODE_ALPHABET.length) code += CODE_ALPHABET[index];
  }
  return code;
}

const fail = (status: number, message: string) => Response.json({ error: message }, { status });

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export default {
  async fetch(request): Promise<Response> {
    const parts = new URL(request.url).pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api' || parts[1] !== 'games') return fail(404, 'Not found');

    if (parts.length === 2 && request.method === 'POST') {
      const body = await readBody(request);
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        const result = await exports.Game.getByName(code).create(code, body);
        if (result === 'taken') continue;
        return 'error' in result ? fail(400, result.error) : Response.json(result);
      }
      return fail(503, 'Could not find a free game code. Try again.');
    }

    const code = (parts[2] ?? '').toUpperCase();
    if (!CODE_PATTERN.test(code)) return fail(404, 'No game with that code');
    const game = exports.Game.getByName(code);

    if (parts.length === 3 && request.method === 'GET') {
      const preview = await game.preview();
      return preview ? Response.json(preview) : fail(404, 'No game with that code');
    }
    if (parts[3] === 'join' && request.method === 'POST') {
      const result = await game.join(await readBody(request));
      return 'error' in result ? fail(400, result.error) : Response.json(result);
    }
    if (parts[3] === 'ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return fail(426, 'Expected a WebSocket');
      return game.fetch(request);
    }
    return fail(404, 'Not found');
  },
} satisfies ExportedHandler<Env>;
