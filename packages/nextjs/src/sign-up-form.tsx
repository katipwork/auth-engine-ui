'use client';

import './code-sign-in.css';
import {
  checkNewPassword,
  createClient,
  createSignUpFlow,
  isPasswordRefusal,
  messages,
  secondStepMessages,
  signUpMessages,
  type Destination,
  type Language,
  type PasswordRefusal,
  type PhoneCountry,
  type SignUpError,
  type SignUpWays,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { Card, type Look } from './card.js';
import { CodeForm } from './code-form.js';
import { FieldError } from './field-error.js';
import { NewPasswordField } from './new-password-field.js';
import { PageLink } from './page-link.js';
import { PhoneField, phoneNumberIn } from './phone-field.js';
import { SecondStep } from './second-step.js';
import { useLink } from './use-link.js';

/** Where the route of the library is mounted in an application. */
const route = '/auth-engine/v1';

type Screen = 'password' | 'passwordless' | 'phone' | 'link';

/** What was found wrong with a field before anything was sent. */
type Wrong =
  { field: 'email' } | { field: 'phone' } | { field: 'password'; refusal: PasswordRefusal };

/** The field that a refusal of auth-engine stands under. */
const isAbout = (kind: SignUpError['kind'], field: Wrong['field']) => {
  switch (field) {
    case 'email':
      return kind === 'invalid_email' || kind === 'identifier_taken';
    case 'phone':
      return (
        kind === 'invalid_phone' || kind === 'phone_not_allowed' || kind === 'identifier_taken'
      );
    case 'password':
      return isPasswordRefusal(kind);
  }
};

const never = () => () => {};

export function SignUpForm({
  language,
  afterSignIn,
  initialError,
  ways,
  signIn,
  defaultCountry,
  ...brand
}: Look & {
  language: Language;
  afterSignIn: string;
  initialError?: SignUpError;
  /** Missing where the settings of the Tenant could not be read. */
  ways?: SignUpWays;
  /** The page for signing in, where the application names it. */
  signIn?: string;
  defaultCountry?: PhoneCountry;
}) {
  const [client] = useState(() =>
    createClient({
      baseUrl: route,
      headers: {},
      fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }),
    }),
  );
  const [flow] = useState(() => createSignUpFlow(client, initialError));
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  // Before React has taken over, a submit would be the browser's own.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const link = useLink();
  const [chosen, setScreen] = useState<Screen>();
  const screen = chosen ?? (link ? 'link' : ways && !ways.email ? 'phone' : 'password');
  const [typed, setTyped] = useState({ email: '', phone: '' });
  const [wrong, setWrong] = useState<Wrong>();
  // What auth-engine said of a field that has been changed since.
  const [changed, setChanged] = useState<SignUpError>();
  // Whether the numbering rules could not be fetched, which says nothing about the number.
  const [unloaded, setUnloaded] = useState(false);
  // Set when the second step ended before it was done.
  const [unfinished, setUnfinished] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const words = messages[language];
  const own = signUpMessages[language];

  const sent = 'sent' in state ? state.sent : undefined;
  const error = state.status === 'ready' ? state.error : undefined;
  const busy = state.status === 'submitting' || state.status === 'signed_in';
  const broken = screen === 'link' && error?.kind === 'broken_link';
  const closed = state.status === 'closed' || ways?.open === false;
  // What the card shows.
  const shown = unfinished
    ? 'unfinished'
    : closed
      ? 'closed'
      : sent
        ? 'code'
        : broken
          ? 'broken'
          : screen;

  useEffect(() => {
    // A whole navigation, so that nothing drawn for a signed-out person is shown again.
    if (state.status === 'signed_in') window.location.assign(afterSignIn);
  }, [state.status, afterSignIn]);

  const before = useRef(shown);
  useEffect(() => {
    // Not on the first render: a page that has just arrived keeps the focus it has.
    if (before.current === shown) return;
    before.current = shown;
    headingRef.current?.focus();
  }, [shown]);

  // A field that auth-engine refused is given the focus, so that what is said of it is read.
  useEffect(() => {
    if (!error) return;
    if (error.kind === 'identifier_taken') {
      (emailInput.current ?? phoneInput.current)?.focus();
    } else if (error.kind === 'invalid_email') emailInput.current?.focus();
    else if (error.kind === 'invalid_phone' || error.kind === 'phone_not_allowed') {
      phoneInput.current?.focus();
    } else if (isPasswordRefusal(error.kind)) passwordInput.current?.focus();
  }, [error]);

  if (state.status === 'pending' && !unfinished) {
    return (
      <SecondStep
        client={client}
        pending={state.pending}
        language={language}
        afterSignIn={afterSignIn}
        brand={brand}
        defaultCountry={defaultCountry}
        // The account is made by now, so the way out is to sign in and not to register again.
        canLeave={signIn !== undefined}
        onLeave={(ended) => {
          if (ended) setUnfinished(true);
          else if (signIn !== undefined) window.location.assign(signIn);
        }}
      />
    );
  }

  const toSignIn = (
    <PageLink href={signIn} className="ae-submit">
      {words.signIn}
    </PageLink>
  );
  const card = (
    heading: string,
    lead: string,
    alert: string | undefined,
    body: React.ReactNode,
  ) => (
    <Card language={language} heading={heading} headingRef={headingRef} lead={lead} {...brand}>
      {/* There from the start, so that what appears in it is announced. */}
      <div className="ae-alert" role="alert">
        {/* Put in by the browser, also when the server knew it: what is in the page from the
              start is not announced. */}
        {ready ? alert : null}
      </div>
      {body}
    </Card>
  );
  if (unfinished) {
    return card(own.finishHeading, own.finishLead, secondStepMessages[language].ended, toSignIn);
  }
  if (closed) {
    return card(own.closedHeading, own.closedLead(brand.appName), undefined, toSignIn);
  }

  const said = (): string | undefined => {
    if (unloaded) return words.unreachable;
    switch (error?.kind) {
      case 'wait':
        return words.wait(error.seconds);
      case 'unreachable':
        return words.unreachable;
      case 'not_available':
        return own.notAvailable;
      case 'sms_limit':
        return words.smsLimit(error.seconds);
      case 'broken_link':
        return own.brokenLink;
      // These stand under their field.
      default:
        return undefined;
    }
  };

  /** What is said under a field: of what was typed, or else of what auth-engine refused. */
  const refused = error === changed ? undefined : error?.kind;
  const emailError =
    wrong?.field === 'email' || refused === 'invalid_email'
      ? words.enterEmail
      : refused === 'identifier_taken'
        ? own.emailTaken
        : undefined;
  const phoneError =
    wrong?.field === 'phone' || refused === 'invalid_phone'
      ? words.invalidPhone
      : refused === 'phone_not_allowed'
        ? words.phoneNotAllowed
        : refused === 'identifier_taken'
          ? own.phoneTaken
          : undefined;
  const passwordRefusal =
    wrong?.field === 'password'
      ? wrong.refusal
      : refused && isPasswordRefusal(refused)
        ? refused
        : undefined;
  const edited = (field: Wrong['field']) => () => {
    if (wrong?.field === field) setWrong(undefined);
    if (error && isAbout(error.kind, field)) setChanged(error);
  };

  const go = (next: Screen) => {
    if (busy) return;
    // What was typed goes with the person to the next screen. A password does not.
    setTyped((now) => ({
      email: emailInput.current?.value ?? now.email,
      phone: phoneInput.current?.value ?? now.phone,
    }));
    setWrong(undefined);
    setUnloaded(false);
    flow.reset();
    setScreen(next);
  };
  const way = (to: Screen, label: string) => (
    <button key={label} type="button" className="ae-link" disabled={!ready} onClick={() => go(to)}>
      {label}
    </button>
  );
  const haveAccount =
    signIn === undefined ? null : (
      <p className="ae-ask" key="sign-in">
        {own.haveAccount} <PageLink href={signIn}>{words.signIn}</PageLink>
      </p>
    );
  const submitButton = (label: string) => (
    // Not disabled while it sends, which would take the focus away from it.
    <button type="submit" className="ae-submit" disabled={!ready} aria-disabled={busy || undefined}>
      {label}
    </button>
  );
  const register = (to: Destination, password?: string) => {
    setChanged(undefined);
    void flow.register(to, password, language);
  };

  const submitEmail = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !ways) return;
    const email = emailInput.current!;
    if (!email.validity.valid) {
      setWrong({ field: 'email' });
      return email.focus();
    }
    const password = passwordInput.current;
    const refusal = password && checkNewPassword(password.value, ways.minPasswordLength);
    if (password && refusal) {
      setWrong({ field: 'password', refusal });
      return password.focus();
    }
    setWrong(undefined);
    setTyped((now) => ({ ...now, email: email.value }));
    register({ email: email.value }, password?.value);
  };
  const submitPhone = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const input = phoneInput.current!;
    setUnloaded(false);
    const number = await phoneNumberIn(input, defaultCountry);
    // The person may have gone to another screen meanwhile.
    if (!input.isConnected) return;
    if (number === null) return setUnloaded(true);
    setWrong(number ? undefined : { field: 'phone' });
    if (!number) return input.focus();
    setTyped((now) => ({ ...now, phone: input.value }));
    register({ phone: number });
  };

  if (sent) {
    const { to } = sent;
    const byEmail = 'email' in to;
    return card(
      words.codeHeading,
      byEmail ? own.codeSentEmail(to.email) : own.codeSentPhone(to.phone),
      said(),
      <>
        <div className="ae-form" key="code">
          <CodeForm
            words={words}
            busy={busy}
            refused={error?.kind === 'wrong_code' ? error : undefined}
            confirm={own.confirmAndGoOn}
            again={{ at: sent.again, onAgain: () => void flow.requestNewCode() }}
            other={
              <button
                type="button"
                className="ae-link"
                aria-disabled={busy || undefined}
                onClick={() => go(screen)}
              >
                {byEmail ? words.otherEmail : words.otherPhone}
              </button>
            }
            onSubmit={(code) => void flow.submitCode(code)}
          />
        </div>
        {haveAccount ? <div className="ae-links">{haveAccount}</div> : null}
      </>,
    );
  }

  if (screen === 'link') {
    const again = (
      <button
        type="button"
        // The main thing to do where the link is of no use and there is no way to sign in.
        className={broken && signIn === undefined ? 'ae-submit' : 'ae-link'}
        onClick={() => go(ways && !ways.email ? 'phone' : 'password')}
      >
        {own.signUpAgain}
      </button>
    );
    return card(
      own.linkHeading,
      broken ? '' : own.linkLead,
      said(),
      broken ? (
        <div className="ae-form" key="broken">
          {toSignIn}
          {signIn === undefined ? again : <div className="ae-links">{again}</div>}
        </div>
      ) : (
        <form
          className="ae-form"
          key="link"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            if (link) void flow.verifyLink(link);
          }}
        >
          {submitButton(own.confirmAndGoOn)}
          {/* Whatever kept the link from working, there is another way from here. */}
          {error ? (
            <div className="ae-links">
              <PageLink href={signIn}>{words.signIn}</PageLink>
              {again}
            </div>
          ) : null}
        </form>
      ),
    );
  }

  // Without the settings of the Tenant there is no telling what to ask for.
  if (!ways) {
    return card(
      own.heading,
      '',
      // Also after another screen dropped the error that said so.
      said() ?? (initialError?.kind === 'unreachable' ? words.unreachable : own.notAvailable),
      haveAccount ? <div className="ae-links">{haveAccount}</div> : null,
    );
  }

  if (screen === 'phone') {
    return card(
      own.heading,
      own.phoneLead,
      said(),
      <form
        className="ae-form"
        key="phone"
        method="post"
        noValidate
        onSubmit={(event) => void submitPhone(event)}
      >
        <PhoneField
          words={words}
          defaultCountry={defaultCountry}
          error={phoneError}
          defaultValue={typed.phone}
          inputRef={phoneInput}
          onChange={edited('phone')}
        />
        {submitButton(words.sendCode)}
        <div className="ae-links">
          {ways.email ? way('password', words.useEmail) : null}
          {haveAccount}
        </div>
      </form>,
    );
  }

  const withPassword = screen === 'password';
  return card(
    own.heading,
    withPassword ? own.lead : own.passwordlessLead,
    said(),
    <form className="ae-form" key={screen} method="post" noValidate onSubmit={submitEmail}>
      <div className="ae-field">
        <label htmlFor={`${id}email`}>{words.email}</label>
        <input
          ref={emailInput}
          id={`${id}email`}
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={typed.email}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? `${id}email-error` : undefined}
          onChange={edited('email')}
        />
        <FieldError id={`${id}email-error`}>{emailError}</FieldError>
      </div>
      {withPassword ? (
        <NewPasswordField
          words={words}
          label={words.password}
          minLength={ways.minPasswordLength}
          refusal={passwordRefusal}
          inputRef={passwordInput}
          onChange={edited('password')}
        />
      ) : null}
      {submitButton(withPassword ? own.createAccount : words.sendCode)}
      <div className="ae-links">
        {withPassword
          ? ways.passwordless && way('passwordless', own.withoutPassword)
          : way('password', own.withPassword)}
        {ways.phone ? way('phone', words.usePhone) : null}
        {haveAccount}
      </div>
    </form>,
  );
}
