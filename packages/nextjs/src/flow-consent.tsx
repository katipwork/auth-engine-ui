import {
  addressesOf,
  AuthEngineError,
  consentMessages,
  isConsentChallenge,
  messages,
  signOutMessages,
  type ConsentRequest,
  type Language,
  type OwnUser,
} from '@katipwork/auth-engine-core';
import { headers } from 'next/headers.js';
import { redirect } from 'next/navigation.js';
import { connection } from 'next/server.js';
import { Card, type Look } from './card.js';
import { connectionOf, tenantIdOf, type Connection } from './config.js';
import { answerHere, forwardedFrom, sessionToken } from './flow-answer-action.js';
import { AnswerFields, AnswerForm } from './flow-answer-form.js';
import type { Answered } from './flow-answer.js';
import { answerConsent, grant } from './flow-consent-answer.js';
import { FlowNotice, queryOf, tryAgain } from './flow-page.js';
import type { FlowPageProps } from './flow-sign-in.js';
import { internals } from './internals.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';
import { streamed } from './streamed.js';
import { report, serverClient } from './upstream.js';
import './flow-consent.css';

/**
 * The page that `oauth2_consent_url` names, where a person is asked what another application may
 * have of their account. Only a press of a button grants anything, but for a request that the
 * person had remembered an answer for, which is accepted at once.
 */
export function Consent(props: FlowPageProps) {
  return streamed(ConsentPage, props);
}

async function ConsentPage({ auth, searchParams, layout = 'page' }: FlowPageProps) {
  // Before anything that could be caught: it keeps the page from being built ahead of a request.
  await connection();
  const { options, client } = auth[internals];
  tenantIdOf(options);
  const { consent_challenge: challenge } = await queryOf('Consent', searchParams);
  // A consent request says no language of its own.
  const { language, brand, tooOld } = await tenantPage(auth);
  const look: Look = { layout, ...brand };
  if (tooOld) {
    const words = consentMessages[language];
    return (
      <FlowNotice
        {...look}
        language={language}
        heading={words.noRequest}
        lead={words.unread}
        message={words.notAvailable}
        link={tryAgain(language)}
      />
    );
  }

  if (!isConsentChallenge(challenge)) return over(auth, look, language);
  let request: ConsentRequest;
  try {
    request = await client().getConsentRequest(challenge);
  } catch (error) {
    const code = error instanceof AuthEngineError ? error.code : undefined;
    if (code === 'consent_request_not_found') return over(auth, look, language);
    report(`Could not read the consent request: ${String(error)}`);
    const words = consentMessages[language];
    return (
      <FlowNotice
        {...look}
        language={language}
        heading={words.noRequest}
        lead={words.unread}
        message={code === 'unreachable' ? messages[language].unreachable : words.notAvailable}
        link={tryAgain(language)}
      />
    );
  }

  const token = await sessionToken();
  if (!token) return notSignedIn(auth, look, language, request);
  let user: OwnUser;
  try {
    user = await client().getOwnUser(token);
  } catch (error) {
    if (error instanceof AuthEngineError && error.code === 'invalid_session') {
      return notSignedIn(auth, look, language, request);
    }
    report(`Could not read who is signed in: ${String(error)}`);
    const code = error instanceof AuthEngineError ? error.code : undefined;
    const lead = consentMessages[language].cannotCheck;
    return unanswered(look, language, request, lead, code === 'unreachable');
  }
  // Nothing of one person's account is shown for the request of another.
  if (user.id !== request.subject) return otherAccount(auth, look, language, request);

  if (request.skip) {
    // Nothing is remembered anew: from here that would drop what claims the application added.
    const forwarded = forwardedFrom(await headers(), options.trustForwardedFor);
    const api = serverClient(connectionOf(options), forwarded);
    const granted = await grant({ api, challenge, token, remember: false });
    if (granted.redirectTo) redirect(granted.redirectTo);
    if (granted.failed === 'over') return over(auth, look, language);
    // Ended or replaced between the two calls.
    if (granted.failed === 'session') return notSignedIn(auth, look, language, request);
    const lead = consentMessages[language].notGranted;
    return unanswered(look, language, request, lead, granted.failed === 'unreachable');
  }

  const words = consentMessages[language];
  const addresses = addressesOf(user.identifiers);
  const name = addresses.email ?? addresses.phone;
  const details: Partial<Record<string, string>> = {
    openid: words.accountId(look.appName),
    ...addresses,
  };
  const known: Partial<Record<string, string>> = words.scopes;
  return (
    <>
      {/* A browser hides the `Origin` of a form under `no-referrer`, and Next.js refuses a
          Server Action whose `Origin` is not of the host. This page says otherwise for itself. */}
      <meta name="referrer" content="same-origin" />
      <AnswerForm
        key={challenge}
        action={answering(connectionOf(options), {
          challenge,
          trustForwardedFor: options.trustForwardedFor,
        })}
      >
        <Card
          {...look}
          language={language}
          heading={words.heading(request.client.client_name)}
          lead={name ? words.signedInAs(name) : words.signedIn}
        >
          {request.requested_scope.length > 0 ? (
            <ul className="ae-wants">
              {request.requested_scope.map((scope) => (
                <li key={scope}>
                  {/* A scope is a word of the application's: only those that are ours to tell of
                      have words and a line under them. */}
                  <b>{Object.hasOwn(known, scope) ? known[scope] : scope}</b>
                  {Object.hasOwn(details, scope) ? <small>{details[scope]}</small> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <AnswerFields
            language={language}
            rememberLabel={words.remember}
            unavailable={words.notAvailable}
            buttons={[
              { answer: 'accept', text: words.allow },
              { answer: 'reject', text: words.deny },
            ]}
          />
        </Card>
      </AnswerForm>
    </>
  );
}

/**
 * The Server Action of one page. What it closes over goes into the page encrypted by Next.js, so
 * that the form cannot change it. The Session is not among it: it is read at the press.
 */
function answering(
  engine: Connection,
  { challenge, trustForwardedFor }: { challenge: string; trustForwardedFor: boolean | undefined },
) {
  return async function answerConsentRequest(_: Answered, form: FormData): Promise<Answered> {
    'use server';
    return answerHere(engine, { trustForwardedFor, origin: true }, async (api, incoming) =>
      answerConsent({
        api,
        challenge,
        answer: form.get('answer'),
        remember: form.has('remember'),
        token: await sessionToken(),
        headers: incoming,
      }),
    );
  };
}

// The application is where a request is begun again. It gives no address to go back to.
const onward = (auth: AuthEngine, look: Look, language: Language) => ({
  href: auth.signInUrl({ language }),
  text: signOutMessages[language].continueTo(look.appName),
});

function over(auth: AuthEngine, look: Look, language: Language) {
  const words = consentMessages[language];
  return (
    <FlowNotice
      {...look}
      language={language}
      heading={words.noRequest}
      lead={words.overLead}
      message={words.over}
      link={onward(auth, look, language)}
    />
  );
}

// No form: it is also what a frame of another site shows, which the Session cookie does not go to.
function notSignedIn(auth: AuthEngine, look: Look, language: Language, { client }: ConsentRequest) {
  const words = consentMessages[language];
  return (
    <FlowNotice
      {...look}
      language={language}
      heading={words.heading(client.client_name)}
      lead={words.notSignedIn}
      message={words.signInFirst(client.client_name)}
      link={{ href: auth.signInUrl({ language }), text: messages[language].signIn }}
    />
  );
}

function otherAccount(
  auth: AuthEngine,
  look: Look,
  language: Language,
  { client }: ConsentRequest,
) {
  const words = consentMessages[language];
  return (
    <FlowNotice
      {...look}
      language={language}
      heading={words.heading(client.client_name)}
      lead={words.otherAccount}
      message={words.otherAccountAgain(client.client_name)}
      link={onward(auth, look, language)}
    />
  );
}

/** Where nothing could be shown or granted, and loading the page again may help. */
function unanswered(
  look: Look,
  language: Language,
  { client }: ConsentRequest,
  lead: string,
  unreachable: boolean,
) {
  const words = consentMessages[language];
  return (
    <FlowNotice
      {...look}
      language={language}
      heading={words.heading(client.client_name)}
      lead={lead}
      message={unreachable ? messages[language].unreachable : words.notAvailable}
      link={tryAgain(language)}
    />
  );
}
