import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { forwardedFrom } from './flow-answer-action.js';

const incoming = new Headers({ 'x-forwarded-for': 'forged, 203.0.113.9' });
const warned = () => vi.mocked(console.warn).mock.calls;

beforeEach(() => {
  // Kept for the whole process, which each of these tests takes to be a new one.
  Reflect.deleteProperty(globalThis, Symbol.for('@katipwork/auth-engine-nextjs:warned'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('NODE_ENV', 'production');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the address of the visitor', () => {
  test.each([undefined, false])('is not passed on when trustForwardedFor is %s', (trust) => {
    expect(forwardedFrom(incoming, trust)).toEqual({});
  });

  test('is passed on as it is behind a proxy', () => {
    expect(forwardedFrom(incoming, true)).toEqual({ 'X-Forwarded-For': 'forged, 203.0.113.9' });
  });

  test('is none where the request names none', () => {
    expect(forwardedFrom(new Headers(), true)).toEqual({});
  });
});

describe('the warning about trustForwardedFor', () => {
  test('is written once, when nothing was decided, and repeats nothing of the request', () => {
    forwardedFrom(incoming, undefined);
    forwardedFrom(incoming, undefined);

    expect(warned()).toHaveLength(1);
    const [text] = warned()[0]!;
    expect(text).toMatch(
      /counts it all as one address.*`trustForwardedFor: true`.*`trustForwardedFor: false`.*README/s,
    );
    expect(text).not.toMatch(/203\.0\.113/);
  });

  test.each([true, false])('is not written when it is %s', (trust) => {
    forwardedFrom(incoming, trust);

    expect(warned()).toEqual([]);
  });

  test('is not written outside production', () => {
    vi.stubEnv('NODE_ENV', 'development');

    forwardedFrom(incoming, undefined);

    expect(warned()).toEqual([]);
  });
});
