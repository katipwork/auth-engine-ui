import { readFileSync } from 'node:fs';
import openapiTS, { astToString } from 'openapi-typescript';
import { expect, test } from 'vitest';

const source = new URL('../openapi/auth-engine.json', import.meta.url);

test('the committed types are what the vendored document gives', async () => {
  // Fails when either side was changed alone. Running the test with -u writes the file.
  const header =
    '// Written from openapi/auth-engine.json: do not edit. `pnpm nx test @katipwork/auth-engine-core -u` writes it.\n';
  const types = header + astToString(await openapiTS(readFileSync(source, 'utf8')));

  await expect(types).toMatchFileSnapshot('./api.ts');
});

test('the vendored document holds the operations of the library, and no prose', () => {
  const text = readFileSync(source, 'utf8');
  const document = JSON.parse(text) as { paths: Record<string, object> };

  expect(
    Object.entries(document.paths).flatMap(([path, item]) =>
      Object.keys(item).map((method) => `${method} ${path}`),
    ),
  ).toEqual([
    'post /sessions',
    'get /session',
    'delete /session',
    'get /sign-in-options',
    'post /sign-in-codes',
    'post /user/second-factor',
    'post /user/second-factor/confirmation',
    'post /user/identifiers',
    'post /user/identifiers/{identifier_id}/verification',
    'post /users',
    'post /email-verifications',
    'post /email-verification-codes',
    'post /phone-verifications',
    'post /phone-verification-codes',
    'post /password-reset-requests',
    'post /password-resets',
    'get /tenants/{tenant_id}/browser/flows/{flow}',
    'get /oauth2/logout-requests/{challenge}',
    'post /oauth2/logout-requests/{challenge}/accept',
    'post /oauth2/logout-requests/{challenge}/reject',
    'get /oauth2/consent-requests/{challenge}',
    'post /oauth2/consent-requests/{challenge}/accept',
    'post /oauth2/consent-requests/{challenge}/reject',
    'get /user',
  ]);
  expect(text).not.toMatch(/"description": "[^"]|"summary"|"x-(?!auth-engine-release)/);
});
