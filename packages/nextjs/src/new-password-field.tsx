'use client';

import './code-sign-in.css';
import type { Messages, PasswordRefusal } from '@katipwork/auth-engine-core';
import { useId, useState, type Ref } from 'react';
import { FieldError } from './field-error.js';

const refusalOf = (words: Messages, minLength: number, refusal: PasswordRefusal) => {
  switch (refusal) {
    case 'password_too_short':
      return words.passwordTooShort(minLength);
    case 'password_too_long':
      return words.passwordTooLong;
    case 'password_breached':
      return words.passwordBreached;
  }
};

/**
 * A field for a password that is being chosen, named `password` in its form. `checkNewPassword`
 * tells what is wrong with it before it is sent.
 */
export function NewPasswordField({
  words,
  label,
  minLength,
  refusal,
  inputRef,
  onChange,
  canShow = true,
  autoFocus,
  describedBy,
}: {
  words: Messages;
  label: string;
  /** The `min_password_length` of the Tenant. */
  minLength: number;
  /** Why the password cannot be used, or nothing. */
  refusal?: PasswordRefusal | undefined;
  inputRef?: Ref<HTMLInputElement>;
  onChange?: () => void;
  /** `false` before there is a script, where "Show" could do nothing. */
  canShow?: boolean;
  autoFocus?: boolean;
  /** The id of what else was wrong, to be read with the field. */
  describedBy?: string | undefined;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  const error = refusal && refusalOf(words, minLength, refusal);
  return (
    <div className="ae-field">
      <label htmlFor={id}>{label}</label>
      <span className="ae-hint" id={`${id}hint`}>
        {words.passwordHint(minLength)}
      </span>
      <div className="ae-password">
        {/* No minLength or maxLength: they count otherwise than auth-engine, and the second
              would cut a pasted password short. */}
        <input
          ref={inputRef}
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}hint`, error && `${id}error`, describedBy]
            .filter(Boolean)
            .join(' ')}
          onChange={onChange}
        />
        {canShow ? (
          <button
            type="button"
            className="ae-show"
            aria-label={shown ? words.hidePassword : words.showPassword}
            aria-controls={id}
            onClick={() => setShown(!shown)}
          >
            {shown ? words.hide : words.show}
          </button>
        ) : null}
      </div>
      <FieldError id={`${id}error`}>{error}</FieldError>
    </div>
  );
}
