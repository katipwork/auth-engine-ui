'use client';

import './code-sign-in.css';
import {
  createResetRequestFlow,
  messages,
  passwordResetMessages,
  type Language,
  type ResetRequestError,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { Card, type Look } from './card.js';
import { FieldError } from './field-error.js';
import { pageClient } from './page-client.js';
import { PageLink } from './page-link.js';
import { SendAgain } from './send-again.js';

const never = () => () => {};

export function ForgotPasswordForm({
  language,
  byEmail,
  signIn,
  ...look
}: Look & { language: Language; byEmail: boolean; signIn?: string }) {
  const [flow] = useState(() => createResetRequestFlow(pageClient()));
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  // Before React has taken over, a submit would be the browser's own.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const words = messages[language];
  const own = passwordResetMessages[language];
  const busy = state.status === 'submitting';
  const error = state.status === 'ready' ? state.error : undefined;
  const sent = state.sent;
  const unknown = error?.kind === 'unknown_address';

  const screen = sent ? `sent ${sent.again}` : 'form';
  const before = useRef(screen);
  useEffect(() => {
    // Not on the first render: a page that has just arrived keeps the focus it has.
    if (before.current === screen) return;
    before.current = screen;
    heading.current?.focus();
  }, [screen]);
  useEffect(() => {
    if (unknown) input.current?.focus();
  }, [unknown]);

  const described = (refused: ResetRequestError) => {
    switch (refused.kind) {
      case 'wait':
        return words.wait(refused.seconds);
      case 'unreachable':
        return words.unreachable;
      case 'not_available':
        return own.cannotSend;
      // Stands under its field.
      case 'unknown_address':
        return null;
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = input.current!;
    setInvalid(!field.validity.valid);
    if (!field.validity.valid) return field.focus();
    setEmail(field.value);
    void flow.request(field.value, language);
  };

  const back = signIn ? (
    <div className="ae-links">
      <PageLink href={signIn}>{words.backToSignIn}</PageLink>
    </div>
  ) : null;
  const fieldError = invalid ? words.enterEmail : unknown ? own.unknownAddress : undefined;

  return (
    <Card
      language={language}
      heading={sent ? own.sentHeading : own.forgotHeading}
      headingRef={heading}
      lead={!byEmail ? own.noEmail : sent ? own.sentLead(sent.email) : own.forgotLead}
      {...look}
    >
      {byEmail ? (
        <>
          <div className="ae-alert" role="alert">
            {error ? described(error) : null}
          </div>
          {sent ? (
            <div className="ae-form" key="sent">
              <div className="ae-who">
                <SendAgain
                  // Counts anew from each time it is given.
                  key={sent.again}
                  at={sent.again}
                  words={{ ...words, sendAgain: own.sendLinkAgain, sendAgainIn: own.askAgainIn }}
                  busy={busy}
                  onAgain={() => void flow.request(sent.email, language)}
                />
                <button type="button" className="ae-link" onClick={() => flow.reset()}>
                  {words.otherEmail}
                </button>
              </div>
              {back}
            </div>
          ) : (
            <form className="ae-form" key="form" method="post" noValidate onSubmit={submit}>
              <div className="ae-field">
                <label htmlFor={`${id}email`}>{words.email}</label>
                <input
                  ref={input}
                  id={`${id}email`}
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  defaultValue={email}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? `${id}error` : undefined}
                  onChange={() => {
                    setInvalid(false);
                    if (unknown) flow.reset();
                  }}
                />
                <FieldError id={`${id}error`}>{fieldError}</FieldError>
              </div>
              <button
                type="submit"
                className="ae-submit"
                disabled={!ready}
                aria-disabled={busy || undefined}
              >
                {own.sendLink}
              </button>
              {back}
            </form>
          )}
        </>
      ) : (
        back
      )}
    </Card>
  );
}
