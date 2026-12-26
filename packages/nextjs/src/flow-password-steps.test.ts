import type { BrowserFlow } from '@katipwork/auth-engine-core';
import { expect, test, vi } from 'vitest';
import { drawPasswordStep } from './flow-password-steps.js';

const look = {} as Parameters<typeof drawPasswordStep>[1];

const flow = (step: string, ...methods: string[]) =>
  ({
    kind: 'password_reset',
    step,
    methods: methods.map((method) => ({ method, fields: [] })),
  }) as unknown as BrowserFlow;

test('a way that a step does not draw is named in the log once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  drawPasswordStep(flow('link_sent', 'start_over', 'cancel'), look);
  drawPasswordStep(flow('new_password', 'password', 'provider'), look);

  expect(warn.mock.calls).toEqual([
    ['[auth-engine] The way "provider" of a flow is not drawn yet.'],
  ]);
  warn.mockRestore();
});
