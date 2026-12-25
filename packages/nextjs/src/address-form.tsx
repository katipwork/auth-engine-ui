'use client';

import {
  messages,
  secondStepMessages,
  type IdentifierKind,
  type Language,
  type PhoneCountry,
  type SecondStepError,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { PhoneField, phoneNumberIn } from './phone-field.js';

/** Asks for the email address or the phone number that the account lacks. */
export function AddressForm({
  kind,
  language,
  defaultCountry,
  defaultValue,
  busy,
  refused,
  said: aboveTheForm,
  onAddress,
}: {
  kind: IdentifierKind;
  language: Language;
  defaultCountry?: PhoneCountry | undefined;
  /** What was typed before, for somebody who came back to change it. */
  defaultValue: string;
  busy: boolean;
  /** What auth-engine said of the address. A new object for every refusal. */
  refused?: SecondStepError | undefined;
  /** What concerns the whole form, for the one box that says it. */
  said?: string | null | undefined;
  /** With the address as auth-engine takes it, and as it was typed. */
  onAddress: (address: string, typed: string) => void;
}) {
  const [invalid, setInvalid] = useState<string>();
  // The refusal that the person has begun to type over.
  const [answered, setAnswered] = useState<SecondStepError>();
  // The numbering rules could not be fetched, which says nothing about the number.
  const [unloaded, setUnloaded] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const words = messages[language];
  const own = secondStepMessages[language];
  const said =
    refused && refused !== answered
      ? (
          {
            invalid_email: words.enterEmail,
            invalid_phone: words.invalidPhone,
            phone_not_allowed: words.phoneNotAllowed,
            identifier_held: kind === 'email' ? own.emailHeld : own.phoneHeld,
          } as Partial<Record<SecondStepError['kind'], string>>
        )[refused.kind]
      : undefined;
  const error = invalid ?? said;

  useEffect(() => {
    if (refused) field.current?.focus();
  }, [refused]);

  const change = () => {
    setInvalid(undefined);
    setAnswered(refused);
  };
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = field.current!;
    setUnloaded(false);
    setAnswered(undefined);
    // As it was when it was sent: it may be edited while the numbering rules are on their way.
    const typed = input.value;
    let address: string | undefined;
    if (kind === 'email') {
      address = input.validity.valid ? typed : undefined;
    } else {
      const number = await phoneNumberIn(input, defaultCountry);
      // The person may have gone to another screen meanwhile.
      if (!input.isConnected) return;
      if (number === null) return setUnloaded(true);
      address = number;
    }
    setInvalid(address ? undefined : kind === 'email' ? words.enterEmail : words.invalidPhone);
    if (!address) return input.focus();
    onAddress(address, typed);
  };

  return (
    <form className="ae-form" method="post" noValidate onSubmit={(event) => void submit(event)}>
      <div className="ae-alert" role="alert">
        {unloaded ? words.unreachable : aboveTheForm}
      </div>
      {kind === 'email' ? (
        <div className="ae-field">
          <label htmlFor={`${id}email`}>{words.email}</label>
          <input
            ref={field}
            id={`${id}email`}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={defaultValue}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}error` : undefined}
            onChange={change}
          />
          <FieldError id={`${id}error`}>{error}</FieldError>
        </div>
      ) : (
        <PhoneField
          words={words}
          defaultCountry={defaultCountry}
          error={error}
          defaultValue={defaultValue}
          inputRef={field}
          onChange={change}
        />
      )}
      <button type="submit" className="ae-submit" aria-disabled={busy || undefined}>
        {words.sendCode}
      </button>
    </form>
  );
}
