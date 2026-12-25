'use client';

import './code-sign-in.css';
import {
  checkNewPassword,
  createNewPasswordFlow,
  messages,
  passwordResetMessages,
  resetTokenOf,
  withoutResetToken,
  type Language,
  type NewPasswordError,
  type PasswordRefusal,
} from '@katipwork/auth-engine-core';
import { useRouter, useSearchParams } from 'next/navigation.js';
import { useEffect, useRef, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { Card, type Look } from './card.js';
import { NewPasswordField } from './new-password-field.js';
import { pageClient } from './page-client.js';
import { PageLink } from './page-link.js';
import { leaveNotice, type PasswordSetBy } from './password-set-notice.js';
import { useLeaveAddress } from './use-leave-address.js';

const never = () => () => {};

export function NewPasswordForm({
  by,
  language,
  minLength,
  signIn,
  forgotPassword,
  ...look
}: Look & {
  by: PasswordSetBy;
  language: Language;
  minLength: number;
  signIn?: string;
  forgotPassword?: string;
}) {
  const query = useSearchParams();
  const router = useRouter();
  // Read once: the token leaves the address, and is held in the flow and nowhere else.
  const [{ flow, carried }] = useState(() => ({
    flow: createNewPasswordFlow(pageClient(), resetTokenOf(query)),
    carried: query.has('token'),
  }));
  // Also one that is no link, such as two of them.
  useLeaveAddress(carried, withoutResetToken);
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState);
  // Before React has taken over, a submit would be the browser's own.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [unsent, setUnsent] = useState<PasswordRefusal>();
  // The password was changed, so that what was said of the one before is of no use.
  const [edited, setEdited] = useState<object>();
  // Whether the page has to say itself that the password is set.
  const [saidHere, setSaidHere] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const words = messages[language];
  const own = passwordResetMessages[language];
  const invited = by === 'invitation';
  const error = state.status === 'ready' ? state.error : undefined;
  const refused = error?.kind === 'password' && error !== edited ? error.code : undefined;
  const busy = state.status === 'submitting' || state.status === 'done';

  useEffect(() => {
    if (state.status !== 'done') return;
    // A whole navigation, as the one after signing in.
    if (signIn && leaveNotice(by)) window.location.assign(signIn);
    else setSaidHere(true);
  }, [state.status, signIn, by]);
  useEffect(() => {
    if (error?.kind !== 'password') return;
    input.current?.focus();
    // The minimum that the page knows is not the Tenant's: it was changed, or could not be read.
    // Drawn again, the page reads it, and the flow keeps the token.
    if (error.code === 'password_too_short') router.refresh();
  }, [error, router]);

  const screen =
    state.status === 'expired' || state.status === 'no_link'
      ? state.status
      : saidHere
        ? 'done'
        : 'form';
  const before = useRef(screen);
  useEffect(() => {
    // Not on the first render: a page that has just arrived keeps the focus it has.
    if (before.current === screen) return;
    before.current = screen;
    heading.current?.focus();
  }, [screen]);

  const described = (failed: NewPasswordError) => {
    switch (failed.kind) {
      case 'wait':
        return words.wait(failed.seconds);
      case 'unreachable':
        return words.unreachable;
      case 'not_available':
        return own.cannotSave;
      // Stands under its field.
      case 'password':
        return null;
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = input.current!;
    const wrong = checkNewPassword(field.value, minLength);
    setUnsent(wrong);
    if (wrong) return field.focus();
    setEdited(undefined);
    void flow.submit(field.value);
  };

  const texts = {
    form: invited
      ? { heading: own.welcomeHeading, lead: own.welcomeLead }
      : { heading: own.resetHeading, lead: own.resetLead },
    expired: {
      heading: own.expiredHeading,
      lead: forgotPassword ? own.expiredLead : own.expiredLeadAlone,
    },
    no_link: {
      heading: own.noLinkHeading,
      lead: forgotPassword ? own.noLinkLead : own.noLinkLeadAlone,
    },
    done: { heading: own.doneHeading, lead: invited ? own.invitationDone : own.resetDone },
  }[screen];

  return (
    <Card
      language={language}
      heading={texts.heading}
      headingRef={heading}
      lead={texts.lead}
      {...look}
    >
      {screen === 'form' ? (
        <>
          <div className="ae-alert" role="alert">
            {error ? described(error) : null}
          </div>
          <form className="ae-form" method="post" noValidate onSubmit={submit}>
            <NewPasswordField
              words={words}
              label={invited ? words.password : own.newPassword}
              minLength={minLength}
              refusal={unsent ?? refused}
              inputRef={input}
              onChange={() => {
                setUnsent(undefined);
                setEdited(error);
              }}
            />
            {/* Not disabled while it sends, which would take the focus away from it. */}
            <button
              type="submit"
              className="ae-submit"
              disabled={!ready}
              aria-disabled={busy || undefined}
            >
              {invited ? own.setPassword : own.savePassword}
            </button>
          </form>
        </>
      ) : screen === 'done' ? (
        signIn ? (
          <div className="ae-form">
            <PageLink href={signIn} className="ae-submit">
              {words.signIn}
            </PageLink>
          </div>
        ) : null
      ) : (
        <div className="ae-form">
          <PageLink href={forgotPassword} className="ae-submit">
            {own.askNewLink}
          </PageLink>
          {signIn ? (
            <div className="ae-links">
              <PageLink href={signIn}>{words.backToSignIn}</PageLink>
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
