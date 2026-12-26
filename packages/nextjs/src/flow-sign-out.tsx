import {
  AuthEngineError,
  isLogoutChallenge,
  languageOfUiLocales,
  messages,
  signOutMessages,
  signOutModeOf,
  type Language,
  type LogoutRequest,
  type SignOutSetting,
} from '@katipwork/auth-engine-core';
import { headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import { connection } from 'next/server.js';
import { Card, type Look } from './card.js';
import { connectionOf, tenantIdOf, type Connection } from './config.js';
import { FlowNotice, queryOf, tryAgain } from './flow-page.js';
import type { FlowPageProps } from './flow-sign-in.js';
import { answerSignOut, type Answered } from './flow-sign-out-answer.js';
import { SignOutForm } from './flow-sign-out-form.js';
import { internals } from './internals.js';
import { warnUndecided } from './route.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';
import { report, serverClient } from './upstream.js';

/**
 * The page that `oauth2_logout_url` names, where another application sends a person who signs out
 * there. It asks, and only a press of a button answers: nothing happens because it was opened.
 */
export async function SignOut({ auth, searchParams, layout = 'page' }: FlowPageProps) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options } = auth[internals];
  tenantIdOf(options);
  const query = await queryOf('SignOut', searchParams);
  const { language, brand } = await tenantPage(auth);
  const look: Look = { layout, ...brand };

  const { logout_challenge: challenge, logged_out: loggedOut } = query;
  if (challenge !== undefined) return requestPage(auth, challenge, look, language);

  // Where a person is after signing out, and after staying where the application that asked named
  // no address to return to. Anybody can write either into the address bar.
  const words = signOutMessages[language];
  const session = await sessionHere(auth);
  if (session === 'unknown') {
    return (
      <FlowNotice
        {...look}
        language={language}
        heading={words.signOut}
        lead={words.cannotCheck}
        message={messages[language].unreachable}
        link={tryAgain(language)}
      />
    );
  }
  const signedOut = session === 'none' && loggedOut === 'true';
  const [heading, lead, way] =
    session === 'here'
      ? [
          words.stillSignedInHeading,
          words.stillSignedIn(look.appName),
          words.continueTo(look.appName),
        ]
      : signedOut
        ? [words.signedOut, words.closePage, words.signInAgain]
        : [words.signOut, words.nothingToDo, words.continueTo(look.appName)];
  return (
    <Card {...look} language={language} heading={heading} lead={lead} focusOn="">
      {/* A plain link: one that is fetched ahead would begin flows. */}
      <p className="ae-links ae-text">
        <a className="ae-link" href={auth.signInUrl({ language })}>
          {way}
        </a>
      </p>
    </Card>
  );
}

/** Whether this browser has a Session here. */
async function sessionHere(auth: AuthEngine) {
  try {
    return (await auth.getSession()) ? 'here' : 'none';
  } catch (error) {
    report(`Could not tell whether somebody is signed in: ${String(error)}`);
    return 'unknown';
  }
}

async function requestPage(
  auth: AuthEngine,
  challenge: string | string[],
  look: Look,
  fallback: Language,
) {
  const { options, client } = auth[internals];
  const over = (language: Language) => (
    <FlowNotice
      {...look}
      language={language}
      heading={signOutMessages[language].signOut}
      lead={signOutMessages[language].overLead}
      message={signOutMessages[language].over}
      link={{
        href: auth.signInUrl({ language }),
        text: signOutMessages[language].continueTo(look.appName),
      }}
    />
  );
  if (!isLogoutChallenge(challenge)) return over(fallback);

  let request: LogoutRequest;
  try {
    request = await client().getLogoutRequest(challenge);
  } catch (error) {
    const code = error instanceof AuthEngineError ? error.code : undefined;
    if (code === 'logout_request_not_found') return over(fallback);
    report(`Could not read the logout request: ${String(error)}`);
    const words = signOutMessages[fallback];
    return (
      <FlowNotice
        {...look}
        language={fallback}
        heading={words.signOut}
        lead={words.unchanged}
        message={code === 'unreachable' ? messages[fallback].unreachable : words.notAvailable}
        link={tryAgain(fallback)}
      />
    );
  }

  const language = languageOfUiLocales(request.ui_locales) ?? fallback;
  const words = signOutMessages[language];
  const name = request.client?.client_name;
  const mode = signOutModeOf(options.signOut, request.client?.client_id);
  const action = answering(connectionOf(options), {
    setting: options.signOut,
    challenge,
    trustForwardedFor: options.trustForwardedFor,
  });
  // A browser hides the `Origin` of a form under `no-referrer`, and Next.js refuses a Server
  // Action whose `Origin` is not of the host. This page says otherwise for itself.
  const referrer = <meta name="referrer" content="same-origin" />;

  if (mode === 'application') {
    const session = await sessionHere(auth);
    return (
      <>
        {referrer}
        <Card
          {...look}
          language={language}
          heading={words.applicationHeading(name)}
          // Only what is known to be so.
          lead={session === 'here' ? words.stillSignedIn(look.appName) : words.goBackNow}
        >
          <SignOutForm
            key={challenge}
            action={action}
            language={language}
            buttons={[{ answer: 'reject', text: words.backTo(name) }]}
          />
        </Card>
      </>
    );
  }
  return (
    <>
      {referrer}
      <Card
        {...look}
        language={language}
        heading={words.everythingHeading}
        lead={words.asked(name)}
      >
        <p className="ae-text">{words.everything(look.appName)}</p>
        <SignOutForm
          key={challenge}
          action={action}
          language={language}
          buttons={[
            { answer: 'accept', text: words.accept },
            { answer: 'reject', text: words.stay },
          ]}
        />
      </Card>
    </>
  );
}

/**
 * The Server Action of one page. What it closes over goes into the page encrypted by Next.js, so
 * that the form cannot change it, and the application has no route to add.
 */
function answering(
  engine: Connection,
  {
    setting,
    challenge,
    trustForwardedFor,
  }: {
    setting: SignOutSetting | undefined;
    challenge: string;
    trustForwardedFor: boolean | undefined;
  },
) {
  return async function answerLogoutRequest(_: Answered, form: FormData): Promise<Answered> {
    'use server';
    const incoming = await headers();
    // auth-engine counts answers by the person's address.
    warnUndecided({ trustForwardedFor });
    const forwardedFor = trustForwardedFor ? incoming.get('x-forwarded-for') : null;
    const answered = await answerSignOut({
      api: serverClient(engine, forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      setting,
      challenge,
      answer: form.get('answer'),
      headers: incoming,
    });
    // A post of the browser itself, with no script: it is redirected. A script is given the
    // address, since Next.js would follow a redirect to this host from its own server.
    if (answered.redirectTo && !incoming.has('next-action')) redirect(answered.redirectTo);
    return answered;
  };
}
