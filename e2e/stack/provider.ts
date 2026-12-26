// A provider that speaks OpenID Connect, as far as auth-engine asks: discovery, a page where a
// person says who they are, and a token endpoint whose ID token is signed with the client secret.
// It is one to the browser and to auth-engine alike, at `http://127.0.0.1:<port>`.
import { createHmac, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const clientSecret = 'a client secret that only the browser tests know';

const read = (incoming: IncomingMessage) =>
  new Promise<string>((resolve) => {
    let body = '';
    incoming.on('data', (chunk: Buffer) => (body += chunk.toString()));
    incoming.on('end', () => resolve(body));
  });

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

function idToken(claims: object) {
  const signed = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(claims)}`;
  return `${signed}.${createHmac('sha256', clientSecret).update(signed).digest('base64url')}`;
}

/** Listens on 127.0.0.1, for the browser, and on `gateway`, for the containers. */
export async function startProvider(gateway: string) {
  const given = new Map<string, Record<string, string>>();
  let issuer = '';

  const answer = async (incoming: IncomingMessage, outgoing: ServerResponse) => {
    const { pathname, searchParams } = new URL(incoming.url!, issuer);
    // Not kept for the next request: what stands between auth-engine and this server in the tests
    // does not tell auth-engine that a connection it keeps was closed.
    outgoing.setHeader('Connection', 'close');
    const json = (status: number, body: object) => {
      outgoing.writeHead(status, { 'Content-Type': 'application/json' });
      outgoing.end(JSON.stringify(body));
    };
    if (pathname === '/.well-known/openid-configuration') {
      return json(200, {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/jwks`,
        token_endpoint_auth_methods_supported: ['client_secret_post'],
      });
    }
    if (pathname === '/jwks') return json(200, { keys: [] });
    if (pathname === '/authorize') {
      const kept = ['redirect_uri', 'state', 'nonce', 'client_id']
        .map((name) => {
          const value = (searchParams.get(name) ?? '').replaceAll('"', '&quot;');
          return `<input type="hidden" name="${name}" value="${value}">`;
        })
        .join('');
      outgoing.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return outgoing.end(
        `<!doctype html><title>Provider</title><h1>Another service</h1>
<form action="/decide">${kept}
<label>Account <input name="email" type="email"></label>
<label><input name="verified" type="checkbox" checked> Vouches for the address</label>
<button name="answer" value="allow">Allow</button>
<button name="answer" value="wrong">Answer wrongly</button>
<button name="answer" value="refuse">Refuse</button>
</form>`,
      );
    }
    if (pathname === '/decide') {
      const to = new URL(searchParams.get('redirect_uri')!);
      to.searchParams.set('state', searchParams.get('state')!);
      if (searchParams.get('answer') === 'refuse') {
        to.searchParams.set('error', 'access_denied');
      } else {
        const code = randomBytes(16).toString('hex');
        given.set(code, Object.fromEntries(searchParams));
        to.searchParams.set('code', code);
      }
      outgoing.writeHead(303, { Location: to.href });
      return outgoing.end();
    }
    if (pathname === '/token') {
      const form = new URLSearchParams(await read(incoming));
      if (form.get('client_secret') !== clientSecret) return json(401, { error: 'invalid_client' });
      const person = given.get(form.get('code') ?? '');
      if (!person) return json(400, { error: 'invalid_grant' });
      const now = Math.floor(Date.now() / 1000);
      return json(200, {
        access_token: 'unused',
        token_type: 'Bearer',
        id_token: idToken({
          iss: issuer,
          sub: person['email'],
          aud: person['client_id'],
          // A token for another sign-in than this one, which auth-engine does not accept.
          nonce: person['answer'] === 'wrong' ? 'another' : person['nonce'],
          iat: now,
          exp: now + 300,
          email: person['email'],
          email_verified: person['verified'] !== undefined,
        }),
      });
    }
    return json(404, {});
  };

  const listen = (host: string, port: number) =>
    new Promise<ReturnType<typeof createServer>>((resolve, reject) => {
      const server = createServer((incoming, outgoing) => void answer(incoming, outgoing));
      server.once('error', reject);
      server.listen(port, host, () => resolve(server));
    });
  const own = await listen('127.0.0.1', 0);
  const { port } = own.address() as AddressInfo;
  issuer = `http://127.0.0.1:${port}`;
  const servers = [own, await listen(gateway, port)];
  return {
    port,
    issuer,
    stop: () =>
      Promise.all(
        servers.map(
          (server) =>
            new Promise<void>((resolve) => {
              server.close(() => resolve());
              server.closeAllConnections();
            }),
        ),
      ),
  };
}
