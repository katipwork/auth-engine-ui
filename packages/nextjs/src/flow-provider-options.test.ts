import { describe, expect, it } from 'vitest';
import { createAuthEngine, type AuthEngineOptions } from './server.js';

const options: AuthEngineOptions = {
  url: 'http://auth-engine:8080',
  publishableKey: 'pk_1',
  tenantId: 'tnt_abc',
  afterSignIn: '/account',
};
const withProviders = (providers: unknown) => () =>
  createAuthEngine({ ...options, providers } as AuthEngineOptions);

describe('the `providers` option', () => {
  it('takes a label and an icon for a provider', () => {
    expect(
      withProviders({
        line: { label: 'LINE', icon: '/line.svg' },
        'staff-sso': { label: 'Staff', icon: 'https://cdn.example.com/staff.png' },
        google: { label: 'Workspace' },
        github: { label: 'GitHub Enterprise' },
      }),
    ).not.toThrow();
  });

  it('takes an entry with no label, which only says where its button stands', () => {
    expect(withProviders({ google: {}, line: { icon: '/line.svg' } })).not.toThrow();
  });

  it.each([
    ['is not an object', 'line', '`providers`'],
    ['is a list', [{ label: 'LINE' }], '`providers`'],
    ['names what no provider can be', { LINE: { label: 'LINE' } }, '`providers.LINE`'],
    ['gives an entry that is not an object', { line: null }, '`providers.line`'],
    ['gives a label that is no string', { line: { label: 1 } }, '`providers.line.label`'],
    ['gives a blank label', { line: { label: ' ' } }, '`providers.line.label`'],
    ['gives a label alone', { line: 'LINE' }, '`providers.line`'],
    ['gives an icon that is no address', { line: { label: 'LINE', icon: 'line.svg' } }, 'icon'],
    ['gives an icon of another scheme', { line: { label: 'LINE', icon: 'data:,x' } }, 'icon'],
    [
      'gives an icon for Google',
      { google: { label: 'G', icon: '/g.svg' } },
      '`providers.google.icon`',
    ],
    [
      'gives an icon for GitHub',
      { github: { label: 'G', icon: '/g.svg' } },
      '`providers.github.icon`',
    ],
  ])('is refused when it %s', (_, providers, named) => {
    expect(withProviders(providers)).toThrow(named);
  });
});
