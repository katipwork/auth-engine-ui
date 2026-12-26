// The ways of a flow that the Tenant guards with Turnstile, as a page draws them. Server only.
import { isGuarded, withoutGuarded, type BrowserFlow } from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { reportOnce } from './flow-page.js';
import { TurnstileForms } from './flow-turnstile.js';
import { report } from './upstream.js';

/**
 * Draws a step with the widget on its guarded ways. Without a site key those ways cannot be
 * posted: they are taken out of the flow that is drawn, and the developer is told what to add.
 */
export function drawGuarded(
  flow: BrowserFlow,
  siteKey: string | undefined,
  draw: (flow: BrowserFlow) => ReactNode,
): ReactNode {
  const guarded = flow.methods.filter(isGuarded).map(({ method }) => method);
  reportCaptcha(flow);
  if (guarded.length === 0) return draw(flow);
  if (!siteKey) {
    for (const method of guarded) {
      reportOnce(
        `The way "${method}" of a flow is guarded with Turnstile and is left out. Set ` +
          '`turnstileSiteKey` in `createAuthEngine` to the site key of the Turnstile widget ' +
          'whose secret the Tenant holds.',
      );
    }
    return draw(withoutGuarded(flow));
  }
  return (
    <TurnstileForms siteKey={siteKey} language={flow.language} guarded={guarded}>
      {draw(flow)}
    </TurnstileForms>
  );
}

function reportCaptcha({ error }: BrowserFlow) {
  if (error?.code === 'captcha_secret_rejected') {
    report(
      'Cloudflare does not know the Turnstile secret of the Tenant. Set `captcha.secret_key` to ' +
        'the secret of the widget whose site key is `turnstileSiteKey`.',
    );
  }
  if (error?.code === 'captcha_failed') {
    reportOnce(
      'A form was answered with "captcha_failed". If every one is, check that `turnstileSiteKey` ' +
        'and the `captcha.secret_key` of the Tenant are of one Turnstile widget.',
    );
  }
}
