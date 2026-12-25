'use client';

import { readCode, type Messages } from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { SendAgain } from './send-again.js';

/** The code of a message: one field, a button, and "Send again". Nothing is sent by itself. */
export function CodeForm({
  words,
  busy,
  refused,
  againAt,
  onSubmit,
  onAgain,
}: {
  words: Messages;
  busy: boolean;
  /** Set when auth-engine refused the code. A new object for every refusal. */
  refused?: object | undefined;
  /** When another code may be asked for, in milliseconds since the epoch. */
  againAt: number;
  onSubmit: (code: string) => void;
  onAgain: () => void;
}) {
  const [unread, setUnread] = useState(false);
  const [changed, setChanged] = useState<object>();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const error = unread
    ? words.enterCode
    : refused && refused !== changed
      ? words.wrongCode
      : undefined;

  useEffect(() => {
    // Selected, so that what is typed next takes its place.
    if (!refused) return;
    input.current?.focus();
    input.current?.select();
  }, [refused]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = readCode(input.current!.value);
    setUnread(!code);
    if (!code) return input.current!.focus();
    setChanged(undefined);
    onSubmit(code);
  };

  return (
    <>
      <form className="ae-form" method="post" noValidate onSubmit={submit}>
        <div className="ae-field">
          <label htmlFor={id}>{words.code}</label>
          {/* No maxLength: it would cut a pasted "123 456" short. */}
          <input
            ref={input}
            id={id}
            className="ae-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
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
          {words.confirmCode}
        </button>
      </form>
      <SendAgain
        // Counts anew from each time it is given.
        key={againAt}
        at={againAt}
        words={words}
        busy={busy}
        onAgain={() => {
          if (busy) return;
          // To the field that the new code goes into; the button gives way to the countdown.
          input.current!.value = '';
          input.current!.focus();
          setUnread(false);
          onAgain();
        }}
      />
    </>
  );
}
