// The example application and the proxy in front of it.
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

const example = fileURLToPath(new URL('../../apps/example/', import.meta.url));
const next = createRequire(`${example}package.json`).resolve('next/dist/bin/next');

const listen = (server: Server) =>
  new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });

/** A port that nothing listens on, for now. */
export async function freePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** `log` is a file that also gets what the server writes, for a test to read. */
export async function startExample(
  environment: Record<string, string>,
  log?: string,
  command: 'start' | 'dev' = 'start',
) {
  const port = await freePort();
  const child = spawn(process.execPath, [next, command, '-p', `${port}`, '-H', '127.0.0.1'], {
    cwd: example,
    env: {
      ...process.env,
      ...environment,
      NODE_ENV: command === 'dev' ? 'development' : 'production',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const write = (chunk: Buffer) => {
    output += chunk.toString();
    if (log) appendFileSync(log, chunk);
  };
  child.stdout.on('data', write);
  child.stderr.on('data', write);
  const stop = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      // A server that hangs must not keep the containers from being removed.
      const insist = setTimeout(() => child.kill('SIGKILL'), 5_000);
      child.once('exit', () => {
        clearTimeout(insist);
        resolve();
      });
      child.kill();
    });

  for (let attempt = 0; ; attempt += 1) {
    try {
      await fetch(`http://127.0.0.1:${port}/`);
      break;
    } catch (error) {
      if (attempt > 120 || child.exitCode !== null) {
        await stop();
        throw new Error(`The example did not start.\n${output}`, { cause: error });
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  return { port, stop, output: () => output };
}

/**
 * A proxy of the documented setup, as nginx does it with `$proxy_add_x_forwarded_for`: it keeps
 * Host, sets X-Forwarded-Host, and appends the address it sees to X-Forwarded-For. With
 * `authEngine` it divides the host as Browser Flows need it: `/v1/` to auth-engine, the rest to
 * the application.
 */
export async function startProxy(target: number, authEngine?: number) {
  const server = createServer((incoming, outgoing) => {
    const before = incoming.headers['x-forwarded-for'];
    const address = incoming.socket.remoteAddress!;
    const forwarded = request(
      {
        host: '127.0.0.1',
        port: authEngine !== undefined && incoming.url!.startsWith('/v1/') ? authEngine : target,
        method: incoming.method,
        path: incoming.url,
        headers: {
          ...incoming.headers,
          'x-forwarded-host': incoming.headers.host,
          'x-forwarded-for': before ? `${String(before)}, ${address}` : address,
        },
      },
      (response) => {
        outgoing.writeHead(response.statusCode!, response.rawHeaders);
        response.pipe(outgoing);
      },
    );
    forwarded.on('error', () => outgoing.destroy());
    incoming.pipe(forwarded);
  });
  const bound = await listen(server);
  return {
    port: bound,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

/**
 * Between the server of an application and auth-engine, so that a test can make auth-engine
 * unreachable for one flow and for no other test. `POST /__gate?deny=flw_…` closes it for the
 * requests that name the flow, and `?allow=flw_…` opens it again.
 */
export async function startGate(authEngine: number) {
  const denied = new Set<string>();
  const server = createServer((incoming, outgoing) => {
    const { pathname, searchParams } = new URL(incoming.url!, 'http://gate.invalid');
    if (pathname === '/__gate') {
      const deny = searchParams.get('deny');
      if (deny) denied.add(deny);
      denied.delete(searchParams.get('allow') ?? '');
      return outgoing.end();
    }
    if (denied.has(pathname.split('/').at(-1)!)) return incoming.socket.destroy();
    const forwarded = request(
      {
        host: '127.0.0.1',
        port: authEngine,
        method: incoming.method,
        path: incoming.url,
        headers: incoming.headers,
      },
      (response) => {
        outgoing.writeHead(response.statusCode!, response.rawHeaders);
        response.pipe(outgoing);
      },
    );
    forwarded.on('error', () => outgoing.destroy());
    incoming.pipe(forwarded);
  });
  const bound = await listen(server);
  return {
    port: bound,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
