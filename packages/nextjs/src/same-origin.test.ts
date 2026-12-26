import { describe, expect, it } from 'vitest';
import { isFromThisOrigin } from './same-origin.js';

const from = (headers: Record<string, string>) => isFromThisOrigin(new Headers(headers));
const host = 'app.example.com';

describe('whether a form was posted from a page of the host it was posted to', () => {
  it('is what Sec-Fetch-Site says, where the browser sends it', () => {
    expect(from({ 'sec-fetch-site': 'same-origin', host })).toBe(true);
    // As a form is posted under `Referrer-Policy: no-referrer`.
    expect(from({ 'sec-fetch-site': 'same-origin', origin: 'null', host })).toBe(true);
    for (const site of ['cross-site', 'same-site', 'none', '']) {
      expect(from({ 'sec-fetch-site': site, origin: `https://${host}`, host })).toBe(false);
    }
  });

  it('is else that Origin is of the host of the page', () => {
    expect(from({ origin: `https://${host}`, host })).toBe(true);
    expect(from({ origin: 'http://localhost:3000', host: 'localhost:3000' })).toBe(true);
    // A proxy that writes the port of the scheme names the same host.
    expect(from({ origin: `https://${host}`, host: `${host}:443` })).toBe(true);
    expect(from({ origin: `https://other.example.com`, host })).toBe(false);
    expect(from({ origin: 'http://localhost:3001', host: 'localhost:3000' })).toBe(false);
  });

  it('takes the host that a proxy in front named last, where one rewrote Host', () => {
    const origin = `https://${host}`;
    expect(from({ origin, host: 'app:3000', 'x-forwarded-host': host })).toBe(true);
    expect(from({ origin, host: 'app:3000', 'x-forwarded-host': `first.example, ${host}` })).toBe(
      true,
    );
    expect(from({ origin, host, 'x-forwarded-host': 'other.example.com' })).toBe(false);
  });

  it('is not so where neither says it', () => {
    expect(from({ host })).toBe(false);
    expect(from({ origin: 'null', host })).toBe(false);
    expect(from({ origin: 'not an address', host })).toBe(false);
    expect(from({ origin: `https://${host}` })).toBe(false);
  });
});
