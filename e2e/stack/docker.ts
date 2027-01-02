// The containers of the browser tests. Only what was started here is ever removed.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { startReceiver } from './receiver.js';
import { startSiteverify } from './siteverify.js';

const run = promisify(execFile);
const docker = async (...args: string[]) => (await run('docker', args)).stdout.trim();

// The release that the types of core come from is the one the tests run against, unless
// `E2E_AUTH_ENGINE_RELEASE` names another.
const vendored = new URL('../../packages/core/openapi/auth-engine.json', import.meta.url);
const release =
  process.env['E2E_AUTH_ENGINE_RELEASE'] ||
  (JSON.parse(readFileSync(vendored, 'utf8')) as { 'x-auth-engine-release': string })[
    'x-auth-engine-release'
  ];
const image = `ghcr.io/katipwork/auth-engine:${release}`;
const postgres = 'postgres:17-alpine';

/** Runs every one, and then fails when one of them did. */
export async function settle(tasks: (() => Promise<unknown>)[]) {
  const results = await Promise.allSettled(tasks.map((task) => task()));
  const failed = results.filter((result) => result.status === 'rejected');
  if (failed.length > 0) throw new AggregateError(failed.map((result) => result.reason));
}

const secret = () => randomBytes(32).toString('base64');

async function until(what: string, ready: () => Promise<unknown>) {
  let last: unknown;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      await ready();
      return;
    } catch (error) {
      last = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`${what} did not become ready.`, { cause: last });
}

export async function startAuthEngine() {
  const name = `ae-ui-e2e-${randomBytes(4).toString('hex')}`;
  const containers: string[] = [];
  let network: string | undefined;
  let receiver: Awaited<ReturnType<typeof startReceiver>> | undefined;
  let siteverify: Awaited<ReturnType<typeof startSiteverify>> | undefined;

  // Made first and started after, so that its id is known also when it does not start.
  const start = async (...args: string[]) => {
    const id = await docker('create', ...args);
    containers.push(id);
    await docker('start', id);
    return id;
  };
  const stop = async () => {
    // By the ids of what was made here, the newest first.
    try {
      await settle(containers.splice(0).map((id) => () => docker('rm', '-f', '-v', id)));
    } finally {
      await receiver?.stop();
      receiver = undefined;
      await siteverify?.stop();
      siteverify = undefined;
      if (network) await docker('network', 'rm', network);
      network = undefined;
    }
  };

  try {
    network = await docker('network', 'create', name);
    // Where a connection from this machine comes from, as a container sees it.
    const gateway = await docker(
      'network',
      'inspect',
      name,
      '-f',
      '{{range .IPAM.Config}}{{.Gateway}} {{end}}',
    );
    const gatewayAddress = gateway.trim().split(/\s+/)[0]!;
    receiver = await startReceiver(gatewayAddress);
    siteverify = await startSiteverify(gatewayAddress);
    const database = `${name}-db`;
    await start(
      ...['--name', database, '--network', name],
      ...['-e', 'POSTGRES_PASSWORD=postgres', postgres],
    );
    // Over TCP: the server that sets the database up listens on a socket only.
    await until('PostgreSQL', () =>
      docker('exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'),
    );

    const instanceCredential = randomBytes(32).toString('hex');
    const environment = [
      `AUTH_ENGINE_DATABASE_URL=postgres://postgres:postgres@${database}:5432/postgres?sslmode=disable`,
      `AUTH_ENGINE_INSTANCE_CREDENTIAL=${instanceCredential}`,
      `AUTH_ENGINE_MASTER_KEYS=${secret()}`,
    ].flatMap((value) => ['-e', value]);
    await docker('run', '--rm', '--network', name, ...environment, image, 'migrate');

    /** The container of each instance, by its address. */
    const instances = new Map<string, string>();
    const serve = async (trustedProxies: string, publicPort?: number) => {
      const published = publicPort ?? '';
      const id = await start(
        ...['--network', name, '-p', `127.0.0.1:${published}:8080`, ...environment],
        ...(publicPort ? ['-e', `AUTH_ENGINE_PUBLIC_URL=http://127.0.0.1:${publicPort}`] : []),
        ...['--add-host', `receiver.test:${gatewayAddress}`],
        ...['-e', `AUTH_ENGINE_PWNED_PASSWORDS_URL=http://receiver.test:${receiver!.port}`],
        // In the place of Cloudflare, so that no test goes out for it either.
        ...['-e', `HTTPS_PROXY=http://receiver.test:${siteverify!.port}`],
        ...['-e', 'SSL_CERT_FILE=/e2e-authority.pem'],
        ...['-v', `${siteverify!.authority}:/e2e-authority.pem:ro`],
        ...['-e', `AUTH_ENGINE_TRUSTED_PROXIES=${trustedProxies}`, image, 'serve'],
      );
      const port = (await docker('port', id, '8080/tcp')).split(':').at(-1);
      // 127.0.0.1, while the pages are on localhost: without X-Forwarded-Host from a trusted
      // proxy, auth-engine cannot take them for one host.
      const url = `http://127.0.0.1:${port}`;
      await until('auth-engine', async () => {
        const health = await fetch(`${url}/v1/health`);
        if (!health.ok) throw new Error(`Health answered ${health.status}.`);
      });
      instances.set(url, id);
      return url;
    };

    const trusted = gateway.trim().split(/\s+/).join(',');
    return {
      /** Trusts this machine as a proxy. */
      url: await serve(trusted),
      /** One more with a public URL, which the OAuth2 provider needs. It has the same database. */
      servePublic: (port: number) => serve(trusted, port),
      /** Trusts no proxy. It has the same database. */
      untrustingUrl: await serve(''),
      instanceCredential,
      /** Of the database of this run, for a test that has to make a sign-in old. */
      database,
      /** Where the containers reach this machine. */
      gatewayAddress,
      /**
       * Makes `127.0.0.1:<port>` inside the instance at `url` reach the same port of this
       * machine: auth-engine asks a provider over plain http there and nowhere else.
       */
      reachThisMachine: (url: string, port: number) =>
        start(
          ...['--network', `container:${instances.get(url)}`, '--entrypoint', 'nc', postgres],
          ...['-lk', '-s', '127.0.0.1', '-p', `${port}`, '-e', 'nc', gatewayAddress, `${port}`],
        ),
      /** The HTTP Sender, as auth-engine calls it and as the tests read it. */
      senderUrl: `http://receiver.test:${receiver.port}/`,
      messagesUrl: `http://${gatewayAddress}:${receiver.port}/`,
      stop,
    };
  } catch (error) {
    // What failed first is what has to be read.
    await stop().catch(console.error);
    throw error;
  }
}
