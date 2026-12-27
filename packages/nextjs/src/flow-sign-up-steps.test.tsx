import type { BrowserFlow } from '@katipwork/auth-engine-core';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { drawSignUpStep } from './flow-sign-up-steps.js';

const flow: BrowserFlow = {
  kind: 'sign_up',
  step: 'sign_up',
  methods: [
    { method: 'password', fields: [], unavailable: { fields: ['traits.tags'] } },
    { method: 'provider', fields: [] },
  ],
  providers: [{ name: 'google', kind: 'google' }],
  action: 'https://app.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  language: 'en',
  expires_at: '2026-12-26T00:00:00Z',
  error: { code: 'provider_error' },
};

it('says on two lines what a provider answered and that no form can be used', () => {
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const page = drawSignUpStep(
    flow,
    { appName: 'App' },
    { id: 'flw_a', way: undefined },
    undefined,
    {},
    undefined,
  );
  expect(renderToStaticMarkup(page)).toContain(
    'That did not work. Try again, or choose another way<br/>Signing up is not available</div>',
  );
  warned.mockRestore();
  logged.mockRestore();
});
