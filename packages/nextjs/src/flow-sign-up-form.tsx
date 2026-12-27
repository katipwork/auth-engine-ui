'use client';

// The email address and the password of a new account. It works before and without its script,
// which only shows the password, says what is missing and holds back a second press.
import {
  checkNewPassword,
  messages,
  signUpMessages,
  type Language,
  type PasswordRefusal,
} from '@katipwork/auth-engine-core';
import { useId, useState, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { useReady } from './flow-code-forms.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { TraitFields, useTraitChecks, type TraitsProps } from './flow-trait-fields.js';
import { NewPasswordField } from './new-password-field.js';

export function SignUpFlowForm({
  language,
  action,
  csrfToken,
  email,
  emailError,
  minLength,
  refusal,
  focused,
  describedBy,
  traits = {},
}: {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  email: string;
  /** What auth-engine said of the address the last time. */
  emailError: string | undefined;
  /** The `min_password_length` of the Tenant. */
  minLength: number;
  /** Why auth-engine refused the password. */
  refusal: PasswordRefusal | undefined;
  /** The field that has the focus when the page has loaded. */
  focused: 'email' | 'password' | undefined;
  /** The id of what was said above the form. */
  describedBy: string | undefined;
  /** The fields of the Tenant's Traits, under those of this way. */
  traits?: TraitsProps;
}) {
  const ready = useReady();
  const [invalid, setInvalid] = useState<boolean>();
  const [unsent, setUnsent] = useState<PasswordRefusal>();
  const [edited, setEdited] = useState(false);
  const checks = useTraitChecks(traits);
  const id = useId();
  const words = messages[language];
  const said = invalid ? words.enterEmail : invalid === undefined ? emailError : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = (name: string) =>
      event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const wrongEmail = !field('email').validity.valid;
    const wrong = checkNewPassword(field('password').value, minLength);
    setInvalid(wrongEmail ? true : undefined);
    setUnsent(wrong);
    const wrongTrait = checks.check(event.currentTarget);
    if (wrongEmail || wrong || wrongTrait) {
      event.preventDefault();
      (wrongEmail ? field('email') : wrong ? field('password') : wrongTrait!).focus();
    }
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="password"
      noValidate={ready}
      onSubmit={submit}
    >
      <div className="ae-field">
        <label htmlFor={`${id}email`}>{words.email}</label>
        <input
          id={`${id}email`}
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={email}
          autoFocus={focused === 'email'}
          aria-invalid={said ? true : undefined}
          aria-describedby={said ? `${id}error` : focused === 'email' ? describedBy : undefined}
          onChange={() => setInvalid(false)}
        />
        <FieldError id={`${id}error`}>{said}</FieldError>
      </div>
      <NewPasswordField
        words={words}
        label={words.password}
        minLength={minLength}
        refusal={unsent ?? (edited ? undefined : refusal)}
        canShow={ready}
        autoFocus={focused === 'password'}
        describedBy={focused === 'password' ? describedBy : undefined}
        onChange={() => {
          setUnsent(undefined);
          setEdited(true);
        }}
      />
      <TraitFields checks={checks} />
      <FlowSubmit>{signUpMessages[language].createAccount}</FlowSubmit>
    </FlowForm>
  );
}
