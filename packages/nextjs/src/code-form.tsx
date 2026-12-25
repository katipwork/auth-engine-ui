'use client';

import { readCode, readRecoveryCode, type Messages } from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { SendAgain } from './send-again.js';

/**
 * The one field for a code: of a message, of an authenticator app, or a Recovery Code. Nothing
 * is sent by itself.
 */
export function CodeForm({
  words,
  busy,
  refused,
  refusal = words.wrongCode,
  label = words.code,
  incomplete = words.enterCode,
  confirm = words.confirmCode,
  recovery = false,
  again,
  other,
  onSubmit,
}: {
  words: Messages;
  busy: boolean;
  /** Set when auth-engine refused the code. A new object for every refusal. */
  refused?: object | undefined;
  /** What is said of a refused code. */
  refusal?: string | undefined;
  label?: string;
  /** What is said of a code that is not all there. */
  incomplete?: string;
  /** What the button says. */
  confirm?: string;
  /** For a Recovery Code, which has letters and is not one that a phone can fill in. */
  recovery?: boolean;
  /** For a code that was sent, which can be asked for again from `at`, in ms since the epoch. */
  again?: { at: number; onAgain: () => void } | undefined;
  /** What stands on the line of "Send again", such as the way to another address. */
  other?: ReactNode;
  onSubmit: (code: string) => void;
}) {
  const [unread, setUnread] = useState(false);
  const [changed, setChanged] = useState<object>();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const error = unread ? incomplete : refused && refused !== changed ? refusal : undefined;

  useEffect(() => {
    // Selected, so that what is typed next takes its place.
    if (!refused) return;
    input.current?.focus();
    input.current?.select();
  }, [refused]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = (recovery ? readRecoveryCode : readCode)(input.current!.value);
    setUnread(!code);
    if (!code) return input.current!.focus();
    setChanged(undefined);
    onSubmit(code);
  };

  return (
    <>
      <form className="ae-form" method="post" noValidate onSubmit={submit}>
        <div className="ae-field">
          <label htmlFor={id}>{label}</label>
          {/* No maxLength: it would cut a pasted "123 456" short. */}
          <input
            ref={input}
            id={id}
            className={recovery ? 'ae-code ae-recovery' : 'ae-code'}
            name="code"
            type="text"
            inputMode={recovery ? 'text' : 'numeric'}
            autoComplete={recovery ? 'off' : 'one-time-code'}
            autoCapitalize={recovery ? 'characters' : 'none'}
            spellCheck={false}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}error` : undefined}
            onChange={() => {
              setUnread(false);
              setChanged(refused);
            }}
          />
          <FieldError id={`${id}error`}>{error}</FieldError>
        </div>
        <button type="submit" className="ae-submit" aria-disabled={busy || undefined}>
          {confirm}
        </button>
      </form>
      {again ? (
        <div className="ae-who">
          <SendAgain
            // Counts anew from each time it is given.
            key={again.at}
            at={again.at}
            words={words}
            busy={busy}
            onAgain={() => {
              if (busy) return;
              // To the field that the new code goes into; the button gives way to the countdown.
              input.current!.value = '';
              input.current!.focus();
              setUnread(false);
              again.onAgain();
            }}
          />
          {other}
        </div>
      ) : null}
    </>
  );
}
