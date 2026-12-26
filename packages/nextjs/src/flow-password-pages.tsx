import { browserFlowMessages, messages, passwordResetMessages } from '@katipwork/auth-engine-core';
import { Card } from './card.js';
import { beginAt, flowPage, type Entry, type FlowPageProps } from './flow-sign-in.js';
import { tenantPage } from './tenant-page.js';

/**
 * The page that `browser_password_reset_url` names: asking for the link and, once it is opened,
 * choosing the password. Without `?flow=` it sends the browser to auth-engine to begin.
 */
export function ForgotPassword(props: FlowPageProps) {
  return flowPage(forgotPasswordPage, props);
}

const forgotPasswordPage: Entry = {
  component: 'ForgotPassword',
  begin: (auth, look) =>
    beginAt(
      auth,
      look,
      forgotPasswordPage,
      () => auth.passwordResetUrl(),
      'browser_password_reset_url',
    ),
  words: (language) => ({
    heading: passwordResetMessages[language].forgotHeading,
    lead: passwordResetMessages[language].forgotLead,
  }),
  over: (auth, language) => ({
    message: browserFlowMessages[language].over,
    link: {
      href: auth.passwordResetUrl({ language }),
      text: browserFlowMessages[language].startAgain,
    },
  }),
};

/**
 * The page that `browser_invitation_url` names, which the link of an invitation leads to. There
 * is nothing that it could begin.
 */
export function AcceptInvitation(props: FlowPageProps) {
  return flowPage(invitationPage, props);
}

const invitationPage: Entry = {
  component: 'AcceptInvitation',
  begin: async (auth, look) => {
    const { language } = await tenantPage(auth);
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
  },
  words: (language) => ({
    heading: passwordResetMessages[language].noLinkHeading,
    lead: passwordResetMessages[language].noLinkLeadAlone,
  }),
  // A flow that is over is as no link: the email is where to go from.
  over: (auth, language) => ({
    message: passwordResetMessages[language].noLinkLeadAlone,
    link: { href: auth.signInUrl({ language }), text: messages[language].backToSignIn },
  }),
};
