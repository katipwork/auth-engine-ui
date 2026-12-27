import { browserFlowMessages, signUpMessages, type Language } from '@katipwork/auth-engine-core';
import { FlowNotice } from './flow-page.js';
import { beginAt, flowPage, type Entry, type FlowPageProps } from './flow-sign-in.js';
import { streamed } from './streamed.js';

/**
 * The page that `browser_sign_up_url` names. Without `?flow=` it sends the browser to auth-engine
 * to begin, and with a flow that has `signed_in_url` to that address.
 */
export function SignUp(props: FlowPageProps) {
  return streamed(SignUpFlow, props);
}

function SignUpFlow(props: FlowPageProps) {
  return flowPage(signUpPage, props);
}

const signUpPage: Entry = {
  component: 'SignUp',
  begin: (auth, look) =>
    beginAt(auth, look, signUpPage, () => auth.signUpUrl(), 'browser_sign_up_url'),
  words: (language: Language) => ({
    heading: signUpMessages[language].heading,
    lead: '',
  }),
  notAvailable: (language) => signUpMessages[language].notAvailable,
  over: (auth, look, language) => (
    <FlowNotice
      {...look}
      {...signUpPage.words(language)}
      language={language}
      message={browserFlowMessages[language].over}
      link={{ href: auth.signUpUrl({ language }), text: browserFlowMessages[language].startAgain }}
    />
  ),
};
