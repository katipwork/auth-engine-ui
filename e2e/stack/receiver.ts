// The Tenants' HTTP Sender: auth-engine hands it every email and SMS, and the tests read them
// from it. The setup and the tests are different processes, so they read over HTTP too.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { breachedPassword } from './flow-sign-up.js';

/** What the tests read of a message. */
export interface Message {
  recipient: { kind: 'email' | 'phone'; value: string };
  language: 'en' | 'th';
  code?: string;
  link?: string;
}

/** The lines `SUFFIX:COUNT` for the first five characters of a SHA-1 hash. */
function breachedRange(prefix: string) {
  const hash = createHash('sha1').update(breachedPassword).digest('hex').toUpperCase();
  return prefix.toUpperCase() === hash.slice(0, 5) ? `${hash.slice(5)}:3` : '';
}

/** Listens on `host`, which the containers and this machine both reach. */
export async function startReceiver(host: string) {
  const messages: Message[] = [];
  const server = createServer((incoming, outgoing) => {
    let body = '';
    incoming.on('data', (chunk: Buffer) => (body += chunk.toString()));
    incoming.on('end', () => {
      if (incoming.method === 'POST') {
        messages.push(JSON.parse(body) as Message);
        return outgoing.end();
      }
      const { pathname, searchParams } = new URL(incoming.url!, 'http://receiver.invalid');
      // Also in the place of Have I Been Pwned, so that no test goes out for it.
      if (pathname.startsWith('/range/')) return outgoing.end(breachedRange(pathname.slice(7)));
      const to = searchParams.get('to');
      outgoing.end(JSON.stringify(messages.filter(({ recipient }) => recipient.value === to)));
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    port,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
