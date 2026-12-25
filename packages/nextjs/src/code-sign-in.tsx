'use client';

import './code-sign-in.css';
import {
  messages,
  signInLinkOf,
  toPhoneNumber,
  withoutSignInLink,
  type Language,
  type PhoneCountry,
  type SignInFlow,
  type SignInState,
  type SignInWays,
} from '@katipwork/auth-engine-core';
import { useRouter, useSearchParams } from 'next/navigation.js';
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { CodeForm } from './code-form.js';
import { FieldError } from './field-error.js';
import { PhoneField } from './phone-field.js';

type Screen = 'password' | 'email' | 'phone' | 'link';

/** What stands in the card instead of the password form. */
interface CodeScreen {
  heading: string;
  lead: string;
  body: ReactNode;
}

/**
 * The ways in that are not a password: a code by email or SMS, and the link of a message. It
 * says which screen the card shows, and gives the links that lead to them.
 */
export function useCodeSignIn({
  flow,
  state,
  ready,
  language,
  ways,
  defaultCountry,
  describedBy,
  onLeave,
}: {
  flow: SignInFlow;
  state: SignInState;
  /** Whether React has taken over the page. */
  ready: boolean;
  language: Language;
  ways: SignInWays;
  defaultCountry?: PhoneCountry | undefined;
  /** For the phone field: what was said above the form that is to be read with it. */
  describedBy?: string | undefined;
  onLeave: () => void;
}) {
  const words = messages[language];
  const query = useSearchParams();
  const router = useRouter();
  // Read once: the values leave the address, and the screen for them stays.
  const [link] = useState(() => signInLinkOf(query));
  const home: Screen = ways.email ? 'password' : 'phone';
  const [screen, setScreen] = useState<Screen>(link ? 'link' : home);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [invalid, setInvalid] = useState<string>();
  // What the box above the form says, beside what auth-engine refused.
  const [unloaded, setUnloaded] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  // Once a way in has ended in a Pending Sign-in, its screen is used up. The second step stands
  // where these screens were, so whoever leaves it comes to the first one.
  if (state.status === 'pending' && (screen !== home || invalid || unloaded)) {
    setScreen(home);
    setInvalid(undefined);
    setUnloaded(false);
  }

  const sent = state.status === 'pending' ? undefined : state.sent;
  const error = state.status === 'ready' ? state.error : undefined;
  const busy = state.status === 'submitting' || state.status === 'signed_in';
  const broken = screen === 'link' && error?.kind === 'broken_link';
  // What the card shows. A link that failed is a screen of its own: its button is gone.
  const shown = sent ? 'code' : broken ? 'broken' : screen;

  useEffect(() => {
    if (!link) return;
    // After the effects of this first render: Next.js watches the history only from its own, and
    // would otherwise go on holding the address with the values in it.
    const timer = setTimeout(() => {
      const { pathname, search, hash } = window.location;
      window.history.replaceState(null, '', `${pathname}${withoutSignInLink(search)}${hash}`);
      // The router also keeps the query it drew the page from, and writes it into the history
      // state. Drawing the page again, from the address as it is now, takes it out there too.
      router.refresh();
    });
    return () => clearTimeout(timer);
  }, [link, router]);

  const before = useRef(shown);
  useEffect(() => {
    // Not on the first render: a page that has just arrived keeps the focus it has.
    if (before.current === shown) return;
    before.current = shown;
    headingRef.current?.focus();
  }, [shown]);

  const phoneRefused =
    error?.kind === 'invalid_phone'
      ? words.invalidPhone
      : error?.kind === 'phone_not_allowed'
        ? words.phoneNotAllowed
        : undefined;
  useEffect(() => {
    if (phoneRefused) field.current?.focus();
  }, [phoneRefused]);

  const go = (next: Screen) => {
    if (busy) return;
    // What was typed goes with the person to the next screen.
    const card = headingRef.current?.closest('.ae-card');
    const typed = (type: string) => card?.querySelector<HTMLInputElement>(`input[type=${type}]`);
    setEmail(typed('email')?.value ?? email);
    setPhone(typed('tel')?.value ?? phone);
    setInvalid(undefined);
    setUnloaded(false);
    onLeave();
    flow.reset();
    setScreen(next);
  };
  const way = (to: Screen, label: string) => (
    <button key={label} type="button" className="ae-link" disabled={!ready} onClick={() => go(to)}>
      {label}
    </button>
  );
  const links = (...entries: (ReactNode | false)[]) => <div className="ae-links">{entries}</div>;
  const submitButton = (label: string) => (
    <button type="submit" className="ae-submit" disabled={!ready} aria-disabled={busy || undefined}>
      {label}
    </button>
  );

  const askByEmail = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = field.current!;
    setInvalid(input.validity.valid ? undefined : words.enterEmail);
    if (!input.validity.valid) return input.focus();
    setEmail(input.value);
    void flow.requestCode({ email: input.value }, language);
  };
  const askBySms = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = field.current!;
    setUnloaded(false);
    let number: string | undefined;
    try {
      number = await toPhoneNumber(input.value, defaultCountry);
    } catch {
      // The numbering rules could not be fetched, which says nothing about the number.
      if (input.isConnected) setUnloaded(true);
      return;
    }
    // The person may have gone to another screen meanwhile.
    if (!input.isConnected) return;
    setInvalid(number ? undefined : words.invalidPhone);
    if (!number) return input.focus();
    setPhone(input.value);
    void flow.requestCode({ phone: number }, language);
  };

  const view = (): CodeScreen | undefined => {
    if (state.status === 'pending') return undefined;
    if (sent) {
      const { to } = sent;
      const byEmail = 'email' in to;
      return {
        heading: words.codeHeading,
        lead: byEmail ? words.codeSentEmail(to.email) : words.codeSentPhone(to.phone),
        body: (
          <div className="ae-form" key="code">
            <CodeForm
              words={words}
              busy={busy}
              refused={error?.kind === 'wrong_code' ? error : undefined}
              again={{ at: sent.again, onAgain: () => void flow.requestCode(to, language) }}
              onSubmit={(code) => void flow.submitCode(code)}
            />
            {links(way(byEmail ? 'email' : 'phone', byEmail ? words.otherEmail : words.otherPhone))}
          </div>
        ),
      };
    }
    switch (screen) {
      case 'password':
        return undefined;
      case 'email':
        return {
          heading: words.askCodeHeading,
          lead: words.askCodeLead,
          body: (
            <form className="ae-form" key="email" method="post" noValidate onSubmit={askByEmail}>
              <div className="ae-field">
                <label htmlFor={`${id}email`}>{words.email}</label>
                <input
                  ref={field}
                  id={`${id}email`}
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  defaultValue={email}
                  aria-invalid={invalid ? true : undefined}
                  aria-describedby={invalid ? `${id}email-error` : undefined}
                  onChange={() => setInvalid(undefined)}
                />
                <FieldError id={`${id}email-error`}>{invalid}</FieldError>
              </div>
              {submitButton(words.sendCode)}
              {links(
                way('password', words.usePassword),
                ways.phone && way('phone', words.usePhone),
              )}
            </form>
          ),
        };
      case 'phone':
        return {
          heading: words.phoneHeading,
          lead: words.phoneLead,
          body: (
            <form
              className="ae-form"
              key="phone"
              method="post"
              noValidate
              onSubmit={(event) => void askBySms(event)}
            >
              <PhoneField
                words={words}
                defaultCountry={defaultCountry}
                error={invalid ?? phoneRefused}
                defaultValue={phone}
                inputRef={field}
                describedBy={describedBy}
                onChange={() => {
                  setInvalid(undefined);
                  if (phoneRefused) flow.reset();
                }}
              />
              {submitButton(words.sendCode)}
              {ways.email ? links(way('password', words.useEmail)) : null}
            </form>
          ),
        };
      case 'link':
        return {
          heading: words.linkHeading,
          lead: broken ? '' : words.linkLead,
          body: broken ? (
            <div className="ae-form" key="broken">
              <button
                type="button"
                className="ae-submit"
                onClick={() => go(ways.emailCode ? 'email' : home)}
              >
                {ways.emailCode ? words.askAgain : words.backToSignIn}
              </button>
            </div>
          ) : (
            <form
              className="ae-form"
              key="link"
              method="post"
              onSubmit={(event) => {
                event.preventDefault();
                if (link) void flow.submitLink(link);
              }}
            >
              {submitButton(words.signIn)}
              {/* Whatever kept the link from working, there is another way from here. */}
              {error
                ? links(
                    ways.emailCode ? way('email', words.askAgain) : way(home, words.backToSignIn),
                  )
                : null}
            </form>
          ),
        };
    }
  };

  return {
    screen: view(),
    headingRef,
    /** The field of the screen, where it has one. */
    field,
    alert: unloaded ? words.unreachable : broken && !ways.emailCode ? words.deadLink : undefined,
    /** The email address typed on any screen, for the password form. */
    email,
    /** What stands under the button of the password form. */
    links:
      ways.emailCode || ways.phone
        ? links(
            ways.emailCode && way('email', words.useCode),
            ways.phone && way('phone', words.usePhone),
          )
        : null,
  };
}
