'use client';

import {
  loadNumbering,
  toPhoneNumber,
  type Messages,
  type PhoneCountry,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, type Ref } from 'react';
import { FieldError } from './field-error.js';

/**
 * The number in the field as auth-engine takes it, `undefined` where it is none, and `null` where
 * the numbering rules could not be fetched, which says nothing about the number.
 */
export const phoneNumberIn = (
  input: HTMLInputElement,
  defaultCountry: PhoneCountry | undefined,
): Promise<string | undefined | null> =>
  toPhoneNumber(input.value, defaultCountry).catch(() => null);

/** A field for a phone number. `phoneNumberIn` reads it. */
export function PhoneField({
  words,
  defaultCountry,
  error,
  defaultValue,
  inputRef,
  describedBy,
  autoFocus,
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
  /** For a page that has loaded with something wrong in this field. */
  autoFocus?: boolean;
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
        autoFocus={autoFocus}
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
