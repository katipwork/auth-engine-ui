import {
  accountMessages,
  browserFlowMessages,
  type Language,
  type SignInOptions,
} from '@katipwork/auth-engine-core';
import type { Look } from './card.js';
import { FlowNotice } from './flow-page.js';
import { beginAt, flowPage, type Entry, type FlowPageProps } from './flow-sign-in.js';
import type { AuthEngine } from './server.js';
import { streamed } from './streamed.js';
import { tenantPage } from './tenant-page.js';
import { report } from './upstream.js';

/**
 * The page that `browser_settings_url` names, the account page: a signed-in person changes there
 * their Traits, Identifiers, password, Second Factor and linked accounts, and ends their Sessions
 * and Consents. A menu leads to a section of each, by `?section=` of the page. Without `?flow=` it sends the browser to auth-engine to begin, which has somebody who is
 * not signed in do that first.
 */
export function Settings(props: FlowPageProps) {
  return streamed(SettingsFlow, props);
}

function SettingsFlow(props: FlowPageProps) {
  return flowPage(settingsPage, props);
}

const words = (language: Language) => ({ heading: accountMessages[language].heading, lead: '' });

const notAvailable = (look: Look, language: Language) => (
  <FlowNotice
    {...look}
    {...words(language)}
    language={language}
    message={accountMessages[language].notAvailable}
  />
);

// What keeps the setting-flow from being begun, of what the Tenant says.
function unset({ browser_settings: setting }: SignInOptions) {
  if (setting === 'enabled') return undefined;
  return (
    'The Tenant has not set up the setting-flow. Set its `browser_settings_url` to the ' +
    'address of the page with `<Settings />`, with `browser_flows` `enabled`.'
  );
}

const settingsPage: Entry = {
  component: 'Settings',
  begin: (auth, look) =>
    beginAt(auth, look, settingsPage, () => auth.settingsUrl(), 'browser_settings_url'),
  words,
  notAvailable: (language) => accountMessages[language].notAvailable,
  // Asked of the Tenant, so that nobody is sent to an auth-engine that would answer in words that
  // are not for a visitor.
  unset,
  over: (auth, look, language) => <Over auth={auth} look={look} language={language} />,
};

async function Over({
  auth,
  look,
  language,
}: {
  auth: AuthEngine;
  look: Look;
  language: Language;
}) {
  const { tenant } = await tenantPage(auth);
  const why = tenant && unset(tenant);
  if (why) {
    report(why);
    return notAvailable(look, language);
  }
  return (
    <FlowNotice
      {...look}
      {...words(language)}
      language={language}
      message={browserFlowMessages[language].over}
      // This page without its `?flow=`, which asks again before it sends the browser anywhere.
      link={{ href: '?', text: browserFlowMessages[language].startAgain }}
    />
  );
}
