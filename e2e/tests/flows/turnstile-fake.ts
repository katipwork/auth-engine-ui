// A stand-in for Turnstile's script, served to the browser in the place of Cloudflare's. It does
// what Cloudflare documents of explicit rendering, as far as the pages use it: `render` adds the
// input of the token to the container and calls back with it, and `remove` takes both away. Its
// tokens are those that the stand-in for the check takes, once each.
import type { Page } from '@playwright/test';
import { goodToken } from '../../stack/siteverify.js';

export interface Widget {
  /** `solve`: a token at once. `hold`: none until `solve`. `error`: the widget fails. */
  mode: 'solve' | 'hold' | 'error';
  /** What the next token begins with. One that the check does not take is `bad.`. */
  token: string;
}

interface Rendered {
  sitekey: string;
  theme: string;
  language: string;
  size: string;
}

declare global {
  interface Window {
    fakeTurnstile: Widget & { renders: Rendered[]; held: (() => void)[]; expire?: () => void };
  }
}

const script = `(() => {
  const state = window.fakeTurnstile;
  const widgets = new Map();
  let made = 0;
  window.turnstile = {
    render(element, options) {
      const id = 'widget-' + ++made;
      state.renders.push({
        sitekey: options.sitekey, theme: options.theme,
        language: options.language, size: options.size,
      });
      const box = document.createElement('div');
      box.textContent = 'Turnstile';
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = 'cf-turnstile-response';
      box.append(input);
      element.append(box);
      widgets.set(id, box);
      const solve = () => {
        if (!widgets.has(id)) return;
        input.value = state.token + crypto.randomUUID();
        options.callback(input.value);
      };
      // As a token that ran out: the input is emptied and the page is told.
      state.expire = () => {
        input.value = '';
        options['expired-callback']();
      };
      setTimeout(() => {
        if (state.mode === 'error') options['error-callback']('300000');
        else if (state.mode === 'hold') state.held.push(solve);
        else solve();
      }, 20);
      return id;
    },
    remove(id) {
      widgets.get(id)?.remove();
      widgets.delete(id);
    },
  };
  const loaded = new URL(document.currentScript.src).searchParams.get('onload');
  window[loaded]?.();
})();`;

/** Every request that the page makes to Cloudflare, from now on. */
export function requestsToCloudflare(page: Page) {
  const made: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('cloudflare.com')) made.push(request.url());
  });
  return made;
}

/** Serves the stand-in to the page. Nothing of Cloudflare is reached after this. */
export async function fakeTurnstile(page: Page, widget: Partial<Widget> = {}) {
  await page.addInitScript(
    (set) => {
      window.fakeTurnstile = { ...set, renders: [], held: [] };
    },
    { mode: 'solve' as const, token: goodToken, ...widget },
  );
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: script }),
  );
}

export const renders = (page: Page) => page.evaluate(() => window.fakeTurnstile.renders);

/** Gives the tokens that were held back. */
export const solve = (page: Page) =>
  page.evaluate(() => {
    window.fakeTurnstile.mode = 'solve';
    for (const held of window.fakeTurnstile.held.splice(0)) held();
  });
