// The step of the setting-flow, server side: what the person has, to change and save.
import {
  addressesOf,
  messages,
  settingsErrorOf,
  settingsFieldsOf,
  settingsMessages,
  type BrowserFlow,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import { Card, type Look } from './card.js';
import { sessionToken } from './flow-answer-action.js';
import { drawnWays } from './flow-page.js';
import { FlowNews } from './flow-providers.js';
import { TraitsForm } from './flow-second-step-forms.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { report } from './upstream.js';
import './flow-codes.css';
import './flow-settings.css';

/** The screen of the setting-flow, or nothing where the flow is of another kind. */
export function drawSettingsStep(auth: AuthEngine, flow: BrowserFlow, look: Look): ReactNode {
  if (flow.kind !== 'settings' || flow.step !== 'settings') return undefined;
  return <SettingsStep auth={auth} flow={flow} look={look} />;
}

/** The verified address and number of the account, as they are shown: nothing else of it. */
async function addresses(auth: AuthEngine) {
  const token = await sessionToken();
  if (!token) return {};
  try {
    return addressesOf((await auth[internals].client().getOwnUser(token)).identifiers);
  } catch (error) {
    // The fields can be changed without them.
    report(`Could not read the addresses of the account: ${String(error)}`);
    return {};
  }
}

async function SettingsStep({
  auth,
  flow,
  look,
}: {
  auth: AuthEngine;
  flow: BrowserFlow;
  look: Look;
}) {
  const { language } = flow;
  const words = settingsMessages[language];
  drawnWays(flow, ['traits']);
  const fields = settingsFieldsOf(flow, auth[internals].options.traits);
  const { refused, message } = settingsErrorOf(flow, fields);
  // The code alone, and never what was typed.
  if (message) {
    report(`A settings flow was answered with "${flow.error!.code.replace(/[^\w]/g, '')}".`);
  }
  const saved = flow.notice === 'saved';
  const { email, phone } = await addresses(auth);
  const nothing = fields.length === 0;
  // Read with the heading where no field takes the focus to say it.
  const focusOn = message ? 'flow-message' : saved || nothing ? 'flow-notice' : undefined;

  return (
    <Card
      language={language}
      heading={words.heading}
      lead=""
      {...(focusOn ? { focusOn } : {})}
      {...look}
    >
      <FlowNews>{saved ? words.saved : nothing ? words.nothingToChange : null}</FlowNews>
      <div className="ae-alert" role="alert" id="flow-message">
        {message}
      </div>
      {email || phone ? (
        <dl className="ae-account">
          {email ? (
            <div>
              <dt>{messages[language].email}</dt>
              <dd>{email}</dd>
            </div>
          ) : null}
          {phone ? (
            <div>
              <dt>{words.phone}</dt>
              <dd>{phone}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {nothing ? null : (
        // Drawn anew for each save, so that the fields are never those of another `csrf_token`.
        <TraitsForm
          key={flow.csrf_token}
          language={language}
          action={flow.action}
          csrfToken={flow.csrf_token}
          traits={{ fields, refused }}
          submit={words.save}
        />
      )}
    </Card>
  );
}
