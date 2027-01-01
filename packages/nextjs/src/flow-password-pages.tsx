import {
  browserFlowMessages,
  messages,
  passwordResetMessages,
  type Language,
} from '@katipwork/auth-engine-core';
import { Card, type Look } from './card.js';
import { FlowNotice } from './flow-page.js';
import { beginAt, flowPage, type Entry, type FlowPageProps } from './flow-sign-in.js';
import type { AuthEngine } from './server.js';
import { streamed } from './streamed.js';
import { tenantPage } from './tenant-page.js';

/**
 * The page that `browser_recovery_url` names: asking for the link and, once it is opened,
 * choosing the password. Without `?flow=` it sends the browser to auth-engine to begin.
 */
export function Recovery(props: FlowPageProps) {
  return streamed(RecoveryFlow, props);
}

function RecoveryFlow(props: FlowPageProps) {
  return flowPage(recoveryPage, props);
}

const recoveryPage: Entry = {
  component: 'Recovery',
  begin: (auth, look) =>
    beginAt(auth, look, recoveryPage, () => auth.recoveryUrl(), 'browser_recovery_url'),
  words: (language) => ({
    heading: passwordResetMessages[language].forgotHeading,
    lead: passwordResetMessages[language].forgotLead,
  }),
  over: (auth, look, language) => (
    <FlowNotice
      {...look}
      {...recoveryPage.words(language)}
      language={language}
      message={browserFlowMessages[language].over}
      link={{
        href: auth.recoveryUrl({ language }),
        text: browserFlowMessages[language].startAgain,
      }}
    />
  ),
};

/**
 * The page that `browser_invitation_url` names, which the link of an invitation leads to. There
 * is nothing that it could begin.
 */
export function AcceptInvitation(props: FlowPageProps) {
  return streamed(InvitationFlow, props);
}

function InvitationFlow(props: FlowPageProps) {
  return flowPage(invitationPage, props);
}

const invitationPage: Entry = {
  component: 'AcceptInvitation',
  begin: async (auth, look) => noLink(auth, look, (await tenantPage(auth)).language),
  // Also for a flow that could not be read, which says nothing against the link.
  words: (language) => ({
    heading: passwordResetMessages[language].welcomeHeading,
    lead: passwordResetMessages[language].welcomeLead,
  }),
  // A flow that is over is as no link: the email is where to go from.
  over: noLink,
};

/** Without a flow of an invitation: the link of the email is what leads to one. */
function noLink(auth: AuthEngine, look: Look, language: Language) {
  const words = passwordResetMessages[language];
  return (
    <Card
      {...look}
      language={language}
      heading={words.noLinkHeading}
      lead={words.noLinkLeadAlone}
      focusOn=""
    >
      <div className="ae-links">
        <a className="ae-link" href={auth.signInUrl({ language })}>
          {messages[language].backToSignIn}
        </a>
      </div>
    </Card>
  );
}
