'use client';

import { loadNumbering, type Messages, type PhoneCountry } from '@katipwork/auth-engine-core';
import { useEffect, useId, type Ref } from 'react';
import { FieldError } from './field-error.js';

/** A field for a phone number. `toPhoneNumber` of core makes of it what auth-engine takes. */
export function PhoneField({
  words,
  defaultCountry,
  error,
  defaultValue,
  inputRef,
  describedBy,
  onChange,
}: {
  words: Messages;
  defaultCountry?: PhoneCountry | undefined;
  /** What is wrong with the number, or nothing. */
  error?: string | undefined;
  defaultValue?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** An explanation elsewhere that is to be read with the field. */
  describedBy?: string | undefined;
  onChange?: () => void;
}) {
  const id = useId();
  // Fetched once the field is shown, so that sending does not wait for it.
  useEffect(() => {
    if (defaultCountry) void loadNumbering().catch(() => {});
  }, [defaultCountry]);

  return (
    <div className="ae-field">
      <label htmlFor={id}>{words.phone}</label>
      <span className="ae-hint" id={`${id}hint`}>
        {defaultCountry ? words.phoneHintCountry : words.phoneHint}
      </span>
      <input
        ref={inputRef}
        id={id}
        name="phone"
        type="tel"
        autoComplete="tel"
        required
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={[describedBy, `${id}hint`, error && `${id}error`]
          .filter(Boolean)
          .join(' ')}
        onChange={onChange}
      />
      <FieldError id={`${id}error`}>{error}</FieldError>
    </div>
  );
}
