'use client';

// The fields of a forgotten password and of an invitation. They work before and without their
// script, which only shows the password, says what is missing and holds back a second press.
import {
  checkNewPassword,
  messages,
  passwordResetMessages,
  type Language,
  type PasswordRefusal,
} from '@katipwork/auth-engine-core';
import { useId, useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { FieldError } from './field-error.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { NewPasswordField } from './new-password-field.js';

const never = () => () => {};
const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

interface Common {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  /** What auth-engine said of the field the last time. */
  fieldError: string | undefined;
  /** The id of what was wrong the last time, where it is not of the field. */
  describedBy: string | undefined;
}

export function ForgotPasswordFlowForm({
  language,
  action,
  csrfToken,
  email,
  fieldError,
  describedBy,
}: Common & { email: string }) {
  const ready = useReady();
  const [missing, setMissing] = useState(false);
  const [edited, setEdited] = useState(false);
  const id = useId();
  const words = messages[language];
  const error = missing ? words.enterEmail : edited ? undefined : fieldError;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = event.currentTarget.elements.namedItem('email') as HTMLInputElement;
    setMissing(!field.validity.valid);
    if (!field.validity.valid) {
      event.preventDefault();
      field.focus();
    }
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="email"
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
          autoFocus={fieldError !== undefined || describedBy !== undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}error` : describedBy}
          onChange={() => {
            setMissing(false);
            setEdited(true);
          }}
        />
        <FieldError id={`${id}error`}>{error}</FieldError>
      </div>
      <FlowSubmit>{passwordResetMessages[language].sendLink}</FlowSubmit>
    </FlowForm>
  );
}

export function NewPasswordFlowForm({
  language,
  action,
  csrfToken,
  invited,
  minLength,
  refusal,
  fieldError,
  describedBy,
}: Common & {
  invited: boolean;
  minLength: number;
  /** The `code` of what was said under the field. */
  refusal: string | undefined;
}) {
  const ready = useReady();
  const [unsent, setUnsent] = useState<PasswordRefusal>();
  const [edited, setEdited] = useState(false);
  const words = messages[language];
  const own = passwordResetMessages[language];
  // A field that was sent empty is as short as one can be.
  const refused =
    refusal === 'password_too_long' || refusal === 'password_breached'
      ? refusal
      : refusal
        ? 'password_too_short'
        : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const field = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
    const wrong = checkNewPassword(field.value, minLength);
    setUnsent(wrong);
    if (wrong) {
      event.preventDefault();
      field.focus();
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
      <NewPasswordField
        words={words}
        label={invited ? words.password : own.newPassword}
        minLength={minLength}
        refusal={unsent ?? (edited ? undefined : refused)}
        canShow={ready}
        autoFocus={fieldError !== undefined || describedBy !== undefined}
        describedBy={describedBy}
        onChange={() => {
          setUnsent(undefined);
          setEdited(true);
        }}
      />
      <FlowSubmit>{invited ? own.setPassword : own.savePassword}</FlowSubmit>
    </FlowForm>
  );
}
