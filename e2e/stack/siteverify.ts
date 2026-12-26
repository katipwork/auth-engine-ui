// A stand-in for Cloudflare's check of a Turnstile token, so that the tests do not go out to the
// internet. auth-engine asks Cloudflare's own address and takes no other, but it does ask through
// `HTTPS_PROXY`: this is that proxy, which answers for `challenges.cloudflare.com` with a
// certificate of an authority that is made for the run, and lets no other connection through.
// It does what Cloudflare documents of server-side validation, as far as the tests need.
import { execFile } from 'node:child_process';
import { chmod, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import type { AddressInfo, Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const host = 'challenges.cloudflare.com';

/** The secrets of Tenants. The first is a good one; the others say how the check goes wrong. */
export const turnstileSecrets = {
  good: 'turnstile-good',
  unknown: 'turnstile-unknown',
  down: 'turnstile-down',
};
/** A token that begins so is taken, once. Any other is not. */
export const goodToken = 'pass.';

async function certificates() {
  const folder = await mkdtemp(join(tmpdir(), 'ae-ui-e2e-ca-'));
  const at = (name: string) => join(folder, name);
  const openssl = (args: string) => run('openssl', args.split(' '), { cwd: folder });
  const key = '-newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes';
  await openssl(
    `req -x509 ${key} -days 1 -keyout ca.key -out ca.pem -subj /CN=ae-ui-e2e ` +
      '-addext basicConstraints=critical,CA:TRUE',
  );
  await openssl(
    `req -x509 ${key} -days 1 -CA ca.pem -CAkey ca.key -keyout leaf.key -out leaf.pem ` +
      `-subj /CN=${host} -addext subjectAltName=DNS:${host} -addext basicConstraints=CA:FALSE`,
  );
  // auth-engine runs as a user of its own in its container.
  await chmod(at('ca.pem'), 0o644);
  return {
    authority: at('ca.pem'),
    key: await readFile(at('leaf.key')),
    cert: await readFile(at('leaf.pem')),
    remove: () => rm(folder, { recursive: true, force: true }),
  };
}

export async function startSiteverify(address: string) {
  const { authority, key, cert, remove } = await certificates();
  const used = new Set<string>();

  const answers = createTlsServer({ key, cert }, (incoming, outgoing) => {
    let body = '';
    incoming.on('data', (chunk: Buffer) => (body += chunk.toString()));
    incoming.on('end', () => {
      const form = new URLSearchParams(body);
      const secret = form.get('secret');
      const token = form.get('response') ?? '';
      const answer = (success: boolean, ...codes: string[]) => {
        outgoing.setHeader('content-type', 'application/json');
        outgoing.end(JSON.stringify({ success, 'error-codes': codes }));
      };
      if (incoming.url !== '/turnstile/v0/siteverify') {
        outgoing.statusCode = 404;
        return outgoing.end();
      }
      if (secret === turnstileSecrets.down) {
        outgoing.statusCode = 500;
        return outgoing.end();
      }
      if (secret !== turnstileSecrets.good) return answer(false, 'invalid-input-secret');
      if (!token.startsWith(goodToken)) return answer(false, 'invalid-input-response');
      if (used.has(token)) return answer(false, 'timeout-or-duplicate');
      used.add(token);
      answer(true);
    });
  });

  const tunnels = new Set<Socket>();
  const proxy = createServer((_, outgoing) => {
    outgoing.statusCode = 403;
    outgoing.end();
  });
  proxy.on('connect', (request, socket: Socket) => {
    tunnels.add(socket);
    socket.on('close', () => tunnels.delete(socket));
    socket.on('error', () => socket.destroy());
    if (request.url !== `${host}:443`) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    answers.emit('connection', socket);
  });
  await new Promise<void>((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, address, resolve);
  });

  return {
    port: (proxy.address() as AddressInfo).port,
    /** The file of the authority, which auth-engine is to trust. */
    authority,
    async stop() {
      for (const socket of tunnels) socket.destroy();
      await new Promise<void>((resolve) => proxy.close(() => resolve()));
      await remove();
    },
  };
}
