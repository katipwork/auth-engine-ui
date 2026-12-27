// An application on another origin that signs its people in through the OAuth2 provider of a
// Tenant, written by hand: the authorization code flow with PKCE, and RP-initiated logout.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Client {
  issuer: string;
  id: string;
  secret: string;
}

const random = () => randomBytes(32).toString('base64url');

export async function startClientApp() {
  /** By the name that `?client=` gives. */
  const clients = new Map<string, Client>();
  const entering = new Map<string, { name: string; verifier: string }>();
  /** The ID token of each session of this application. */
  const sessions = new Map<string, string>();
  let origin = '';

  const server = createServer(async (incoming, outgoing) => {
    const { pathname, searchParams } = new URL(incoming.url!, origin);
    const page = (words: string) => {
      outgoing.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      outgoing.end(`<!doctype html><title>Application</title><h1>${words}</h1>`);
    };
    const go = (location: string, cookie?: string) => {
      outgoing.writeHead(302, {
        Location: location,
        ...(cookie ? { 'Set-Cookie': cookie } : {}),
      });
      outgoing.end();
    };
    // A name of its own: cookies are kept by host, and auth-engine is on this one too.
    const cookieOf = (name: string) =>
      incoming.headers.cookie?.match(new RegExp(`client_app_${name}=([\\w-]+)`))?.[1];
    const name = searchParams.get('client') ?? '';
    const client = clients.get(name);

    try {
      if (pathname === '/enter' && client) {
        const state = random();
        const verifier = random();
        entering.set(state, { name, verifier });
        const query = new URLSearchParams({
          client_id: client.id,
          response_type: 'code',
          redirect_uri: `${origin}/callback`,
          scope: searchParams.get('scope') ?? 'openid',
          state,
          nonce: random(),
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
          code_challenge_method: 'S256',
        });
        // What a request may carry besides, as the test gives it.
        for (const extra of ['login_hint', 'prompt', 'max_age', 'ui_locales']) {
          const value = searchParams.get(extra);
          if (value) query.set(extra, value);
        }
        return go(`${client.issuer}/oauth2/auth?${query}`);
      }
      if (pathname === '/callback') {
        const entry = entering.get(searchParams.get('state') ?? '');
        const code = searchParams.get('code');
        if (!entry || !code) return page(`Not entered: ${searchParams.get('error')}`);
        const { issuer, id, secret } = clients.get(entry.name)!;
        const response = await fetch(`${issuer}/oauth2/token`, {
          method: 'POST',
          headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}` },
          body: new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: `${origin}/callback`,
            code_verifier: entry.verifier,
          }),
        });
        const { id_token: token } = (await response.json()) as { id_token?: string };
        if (!token) return page(`Not entered: ${response.status}`);
        const session = random();
        sessions.set(session, token);
        return go(
          `/inside?client=${entry.name}`,
          `client_app_${entry.name}=${session}; Path=/; HttpOnly`,
        );
      }
      if (pathname === '/inside') {
        return page(sessions.has(cookieOf(name) ?? '') ? 'Inside' : 'Outside');
      }
      // Ends its own session, and sends the person on to sign out where they signed in.
      // `back=no` names no address to come back to.
      if (pathname === '/leave' && client) {
        const session = cookieOf(name) ?? '';
        const query = new URLSearchParams({ id_token_hint: sessions.get(session) ?? '' });
        sessions.delete(session);
        if (searchParams.get('back') !== 'no') {
          query.set('post_logout_redirect_uri', `${origin}/left`);
          query.set('state', 'left');
        }
        const locales = searchParams.get('ui_locales');
        if (locales) query.set('ui_locales', locales);
        return go(
          `${client.issuer}/oauth2/sessions/logout?${query}`,
          `client_app_${name}=; Path=/; Max-Age=0`,
        );
      }
      if (pathname === '/left') return page('Left');
      // A page to put anything on, as another site would.
      return page('Another site');
    } catch (error) {
      console.error(error);
      outgoing.destroy();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    origin,
    clients,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
