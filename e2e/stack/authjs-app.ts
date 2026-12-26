// An application that signs its people in with Auth.js, as its documentation has it for a
// provider of OpenID Connect, on a server of Node with nothing else.
import { Auth, type AuthConfig } from '@auth/core';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
import type { Client } from './client-app.js';

export async function startAuthjsApp() {
  let client: Client | undefined;
  let origin = '';
  const secret = randomBytes(32).toString('base64');

  const config = (): AuthConfig => ({
    basePath: '/auth',
    secret,
    trustHost: true,
    providers: [
      {
        id: 'auth-engine',
        name: 'Tea House',
        type: 'oidc',
        issuer: client!.issuer,
        clientId: client!.id,
        clientSecret: client!.secret,
        // Named, since the default of an OIDC provider holds a scope this Client does not have.
        authorization: { params: { scope: 'openid email' } },
      },
    ],
    callbacks: {
      // Keeps the `sub` of the ID token as the id, which is the same at every sign-in.
      jwt({ token, account }) {
        if (account) token.sub = account.providerAccountId;
        return token;
      },
      session({ session, token }) {
        session.user.id = token.sub!;
        return session;
      },
    },
  });

  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url!, origin);
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        headers.set(name, String(value));
      }
      if (url.pathname.startsWith('/auth/')) {
        const sent = incoming.method === 'POST';
        const response = await Auth(
          new Request(url, {
            method: incoming.method!,
            headers,
            ...(sent ? { body: Readable.toWeb(incoming) as BodyInit, duplex: 'half' } : {}),
          }),
          config(),
        );
        for (const [name, value] of response.headers) {
          if (name !== 'set-cookie') outgoing.setHeader(name, value);
        }
        outgoing.setHeader('Set-Cookie', response.headers.getSetCookie());
        outgoing.writeHead(response.status);
        if (!response.body) return outgoing.end();
        return void Readable.fromWeb(response.body as ReadableStream).pipe(outgoing);
      }
      // Who is signed in here, as Auth.js tells its application.
      const session = await Auth(
        new Request(new URL('/auth/session', origin), { headers }),
        config(),
      );
      const who = (await session.json()) as { user?: { id: string; email: string } } | null;
      outgoing.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      outgoing.end(
        '<!doctype html><title>Application</title>' +
          (who?.user
            ? `<h1>Signed in</h1><p id="email">${who.user.email}</p><p id="id">${who.user.id}</p>`
            : '<h1>Signed out</h1><a href="/auth/signin">Sign in</a>'),
      );
    } catch (error) {
      console.error(error);
      outgoing.destroy();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    origin,
    redirectUri: `${origin}/auth/callback/auth-engine`,
    /** The Client that it was registered as, which needs its address first. */
    use(registered: Client) {
      client = registered;
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
