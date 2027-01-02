// The proof that a settings flow asks for before a change, server side: `reauthentication` and
// `reauthentication_code`.
import {
  accountErrorOf,
  accountMessages,
  flowProviderMessages,
  messages,
  orderProviders,
  providerLabel,
  secondStepMessages,
  type BrowserFlow,
  type ProviderLooks,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { ProofPasswordForm } from './flow-account-forms.js';
import { CancelWay } from './flow-cancel.js';
import { CodeFlowForm, NewCodeForm } from './flow-code-forms.js';
import { reportFlowError } from './flow-code-steps.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { drawnWays } from './flow-page.js';
import { RecoveryFlowForm } from './flow-second-step-forms.js';
import './flow-providers.css';
import './flow-codes.css';
import './second-step.css';
import './flow-second-step.css';
import './flow-settings.css';

/** What was wrong, under the field of this name or else over the forms. */
function wrong(flow: BrowserFlow, fields: string[]) {
  const said = accountErrorOf(flow);
  if (said) reportFlowError(flow);
  const under = said?.field && fields.includes(said.field) ? said : undefined;
  return { under, over: under ? undefined : said?.message };
}

function Screen({
  flow,
  look,
  lead,
  said,
  children,
}: {
  flow: BrowserFlow;
  look: Look;
  lead: string;
  said: ReturnType<typeof wrong>;
  children?: ReactNode;
}) {
  const { language } = flow;
  return (
    <Card
      language={language}
      heading={accountMessages[language].confirmHeading}
      lead={lead}
      // A field with something wrong takes the focus, and else the heading.
      {...(said.under ? {} : { focusOn: said.over ? 'flow-message' : '' })}
      {...look}
    >
      <div className="ae-alert" role="alert" id="flow-message">
        {said.over}
      </div>
      {children}
      <CancelWay flow={flow} />
    </Card>
  );
}

/** A proof that is one button. */
interface Button {
  key: string;
  method: string;
  name: string;
  /** Under the name: where a code would go. */
  line: string | undefined;
  fields: Record<string, string>;
}

const proofs = ['totp', 'recovery_code', 'password', 'email_code', 'phone_code', 'provider'];

export function Reauthentication({
  flow,
  look,
  query,
  providers: looks,
}: {
  flow: BrowserFlow;
  look: Look;
  query: { id: string; way: string | string[] | undefined };
  providers: ProviderLooks;
}) {
  const { language, action, csrf_token: csrfToken } = flow;
  const own = accountMessages[language];
  const second = secondStepMessages[language];
  const ways = drawnWays(flow, [...proofs, 'cancel']);

  // With an app, its code or a Recovery Code, as at a sign-in.
  if (ways.has('totp') || ways.has('recovery_code')) {
    const asked = [query.way, flow.tried].find((way) => way === 'totp' || way === 'recovery_code');
    const way = asked && ways.has(asked) ? asked : ways.has('totp') ? 'totp' : 'recovery_code';
    const app = way === 'totp';
    const other = app ? 'recovery_code' : 'totp';
    // A form that was chosen since the answer is shown as new.
    const said =
      query.way === way
        ? { under: undefined, over: undefined }
        : wrong(flow, [app ? 'code' : 'recovery_code']);
    const form = {
      language,
      action,
      csrfToken,
      error: said.under?.message,
      describedBy: said.over ? 'flow-message' : undefined,
    };
    return (
      <Screen
        flow={flow}
        look={look}
        lead={app ? own.confirmByApp : own.confirmByRecoveryCode}
        said={said}
      >
        {app ? (
          <CodeFlowForm
            key={`${action} totp`}
            {...form}
            method="totp"
            incomplete={second.enterCode}
          />
        ) : (
          <RecoveryFlowForm key={`${action} recovery`} {...form} />
        )}
        {ways.has(other) ? (
          <div className="ae-links">
            <a className="ae-link" href={`?flow=${query.id}&way=${other}`}>
              {app ? second.useRecoveryCode : second.useApp}
            </a>
          </div>
        ) : null}
      </Screen>
    );
  }

  const password = ways.has('password');
  const said = wrong(flow, password ? ['password'] : []);
  const providers = ways.has('provider') ? orderProviders(flow.providers ?? [], looks) : [];
  const buttons = flow.methods.flatMap(({ method, sends_to: to }): Button[] => {
    if (method === 'email_code' || method === 'phone_code') {
      const name = method === 'email_code' ? own.codeByEmail : own.codeByPhone;
      return [{ key: method, method, name, line: to, fields: {} }];
    }
    if (method !== 'provider') return [];
    return providers.map((one) => ({
      key: `provider ${one.name}`,
      method,
      name: own.confirmWith(providerLabel(one, looks)),
      line: undefined,
      fields: { provider: one.name },
    }));
  });
  // A person who has no proof to give can only leave.
  const none = !password && buttons.length === 0;

  return (
    <Screen
      flow={flow}
      look={look}
      lead={
        none
          ? own.cannotConfirm
          : password
            ? buttons.length > 0
              ? own.confirmByPassword
              : own.confirmByPasswordOnly
            : own.confirmByOther
      }
      said={said}
    >
      {password ? (
        <ProofPasswordForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          error={said.under?.message}
          describedBy={said.over ? 'flow-message' : undefined}
        />
      ) : null}
      {password && buttons.length > 0 ? (
        <p className="ae-or">{flowProviderMessages[language].or}</p>
      ) : null}
      {buttons.length > 0 ? (
        <div className="ae-choices">
          {buttons.map(({ key, method, name, line, fields }) => (
            <FlowForm key={key} action={action} csrfToken={csrfToken} method={method}>
              {Object.entries(fields).map(([field, value]) => (
                <input key={field} type="hidden" name={field} value={value} />
              ))}
              {/* The line is a part of the button's name, as all of what it shows has to be. */}
              <FlowSubmit className="ae-submit ae-choice ae-plain">
                <span>{name}</span> {line ? <small>{line}</small> : null}
              </FlowSubmit>
            </FlowForm>
          ))}
        </div>
      ) : null}
    </Screen>
  );
}

export function ReauthenticationCode({ flow, look }: { flow: BrowserFlow; look: Look }) {
  const { language, action, csrf_token: csrfToken, sent_to: to = '' } = flow;
  const ways = drawnWays(flow, ['code', 'new_code', 'cancel']);
  const said = wrong(flow, ['code']);
  return (
    <Screen flow={flow} look={look} lead={accountMessages[language].codeSent(to)} said={said}>
      {ways.has('code') ? (
        <CodeFlowForm
          key={action}
          language={language}
          action={action}
          csrfToken={csrfToken}
          error={said.under?.message}
          describedBy={said.over ? 'flow-message' : undefined}
          incomplete={messages[language].enterCode}
        />
      ) : null}
      {ways.has('new_code') ? (
        <div className="ae-who">
          <NewCodeForm
            language={language}
            action={action}
            csrfToken={csrfToken}
            seconds={flow.resend_after_seconds ?? 0}
          />
        </div>
      ) : null}
    </Screen>
  );
}
