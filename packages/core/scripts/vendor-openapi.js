// Writes openapi/auth-engine.json: the operations of auth-engine's OpenAPI document that this
// library calls, with what they refer to and without descriptions.
//
//   node scripts/vendor-openapi.js <openapi.yaml> <release of auth-engine>
//
// The release is also the image that the browser tests run against.
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import { parse } from 'yaml';

/** What the library calls. A ticket that calls something else adds it here. */
const operations = [
  ['post', '/sessions'],
  ['get', '/session'],
  ['delete', '/session'],
  ['get', '/sign-in-options'],
  ['post', '/sign-in-codes'],
  ['post', '/user/second-factor'],
  ['post', '/user/second-factor/confirmation'],
  ['post', '/user/identifiers'],
  ['post', '/user/identifiers/{identifier_id}/verification'],
  ['post', '/users'],
  ['post', '/email-verifications'],
  ['post', '/email-verification-codes'],
  ['post', '/phone-verifications'],
  ['post', '/phone-verification-codes'],
  ['post', '/password-reset-requests'],
  ['post', '/password-resets'],
  ['get', '/tenants/{tenant_id}/browser/flows/{flow}'],
  ['get', '/oauth2/logout-requests/{challenge}'],
  ['post', '/oauth2/logout-requests/{challenge}/accept'],
  ['post', '/oauth2/logout-requests/{challenge}/reject'],
  ['get', '/oauth2/consent-requests/{challenge}'],
  ['post', '/oauth2/consent-requests/{challenge}/accept'],
  ['post', '/oauth2/consent-requests/{challenge}/reject'],
  ['get', '/user'],
];

const [source, release] = process.argv.slice(2);
if (!source || !/^\d+\.\d+\.\d+$/.test(release ?? '')) {
  console.error('Usage: node scripts/vendor-openapi.js <openapi.yaml> <release, such as 1.2.3>');
  process.exit(1);
}
const document = parse(readFileSync(source, 'utf8'));
const components = {};

// Prose, and the extensions, which say how auth-engine itself is built.
const dropped = (key) =>
  ['description', 'summary', 'example', 'examples', 'tags'].includes(key) || key.startsWith('x-');

const follow = (ref) => {
  const [, , group, name] = ref.split('/');
  components[group] ??= {};
  if (name in components[group]) return;
  components[group][name] = {};
  components[group][name] = copy(document.components[group][name]);
};

// The keys under "properties" are names of fields, and none of them is dropped.
const copy = (value, names = false) => {
  if (Array.isArray(value)) return value.map((entry) => copy(entry));
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.$ref === 'string') follow(value.$ref);
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => names || !dropped(key))
      .map(([key, entry]) => [key, copy(entry, !names && key === 'properties')]),
  );
};

// A response has to have a description, so it keeps an empty one.
const describe = (response) => (response.$ref ? response : { description: '', ...response });

const paths = {};
for (const [method, path] of operations) {
  const operation = document.paths[path]?.[method];
  if (!operation) throw new Error(`The document has no ${method.toUpperCase()} ${path}.`);
  const copied = copy(operation);
  copied.responses = Object.fromEntries(
    Object.entries(copied.responses).map(([status, response]) => [status, describe(response)]),
  );
  paths[path] ??= {};
  paths[path][method] = copied;
  for (const requirement of operation.security ?? []) {
    for (const scheme of Object.keys(requirement)) follow(`#/components/securitySchemes/${scheme}`);
  }
}
for (const [name, response] of Object.entries(components.responses ?? {})) {
  components.responses[name] = describe(response);
}

const vendored = {
  openapi: document.openapi,
  info: {
    title: document.info.title,
    version: document.info.version,
    license: document.info.license,
  },
  'x-auth-engine-release': release,
  servers: document.servers.map(({ url }) => ({ url })),
  paths,
  components,
};
const target = new URL('../openapi/auth-engine.json', import.meta.url);
writeFileSync(target, `${JSON.stringify(vendored, null, 2)}\n`);
