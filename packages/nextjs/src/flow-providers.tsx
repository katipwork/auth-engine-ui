// The Sign-in Providers on the first step of a flow. Server only.
import {
  codeFlowError,
  flowProviderMessages,
  orderProviders,
  providerLabel,
  providersOf,
  type BrowserFlow,
  type ProviderLooks,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { CancelWay } from './flow-cancel.js';
import { ProviderFlowForm } from './flow-provider-form.js';
import './flow-providers.css';

/**
 * The buttons, one under the other, above the other ways, and the divider under them. Nothing
 * where the flow offers no provider.
 */
export function ProviderWays({
  flow,
  looks,
  alone,
}: {
  flow: BrowserFlow;
  looks: ProviderLooks;
  /** Nothing stands under them, and so no divider either. */
  alone?: boolean;
}) {
  const { language, action, csrf_token: csrfToken } = flow;
  const providers = orderProviders(providersOf(flow), looks);
  if (providers.length === 0) return null;
  const words = flowProviderMessages[language];
  // By the flow and not by the page, which draws a flow of either kind.
  const say = flow.kind === 'sign_up' ? words.signUpWith : words.signInWith;
  return (
    <>
      <ProviderFlowForm
        key={action}
        action={action}
        csrfToken={csrfToken}
        buttons={providers.map((provider) => ({
          name: provider.name,
          kind: provider.kind,
          text: say(providerLabel(provider, looks)),
          icon: Object.hasOwn(looks, provider.name) ? looks[provider.name]!.icon : undefined,
        }))}
      />
      {alone ? null : <p className="ae-or">{words.or}</p>}
    </>
  );
}

/**
 * The person changed their mind at the provider, which is not a failure: it is told as news and
 * not as what was wrong.
 */
export const cancelledWords = (flow: BrowserFlow, error: BrowserFlow['error']) =>
  error?.code === 'access_denied'
    ? codeFlowError(error, flow.step, flow.language).message
    : undefined;

/** What the person is told that is no failure. Nothing where there is nothing to tell. */
export function FlowNews({ children }: { children: ReactNode }) {
  return children ? (
    <div className="ae-notice" role="status" id="flow-notice">
      {children}
    </div>
  ) : null;
}

/** The first step of a Tenant that has providers and no other way. */
export function ProvidersOnly({
  flow,
  looks,
  look,
  heading,
  lead,
  news,
  message,
  children,
}: {
  flow: BrowserFlow;
  looks: ProviderLooks;
  look: Look;
  heading: string;
  lead: ReactNode;
  /** What `FlowNews` says. */
  news: ReactNode;
  /** What was wrong. */
  message: string | undefined;
  /** What stands under the buttons. */
  children?: ReactNode;
}) {
  return (
    <Card
      language={flow.language}
      heading={heading}
      lead={lead}
      {...(news || message ? { focusOn: 'flow-notice flow-message' } : {})}
      {...look}
    >
      <FlowNews>{news}</FlowNews>
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      <ProviderWays flow={flow} looks={looks} alone />
      {children}
      <CancelWay flow={flow} />
    </Card>
  );
}
