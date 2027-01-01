'use client';

// The parts of the second step of a flow that run in the browser too. Neither the secret of an
// Enrolment nor a Recovery Code is handed to any of them: "Copy" reads what is on the page.
import {
  readRecoveryCode,
  secondStepMessages,
  messages,
  type Language,
} from '@katipwork/auth-engine-core';
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';
import { dropKept, postAs, useReady } from './flow-code-forms.js';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { TraitFields, useTraitChecks, type TraitsProps } from './flow-trait-fields.js';

/** What a form of a flow is posted with. */
interface Posted {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
}

export function RecoveryFlowForm({
  language,
  action,
  csrfToken,
  error,
  describedBy,
}: Posted & {
  /** What is wrong with the code. */
  error?: string | undefined;
  /** The id of what was said above the form. */
  describedBy: string | undefined;
}) {
  const ready = useReady();
  // `true` for a code that is not all there, `false` once the refused one is typed over.
  const [incomplete, setIncomplete] = useState<boolean>();
  const id = useId();
  const words = messages[language];
  const own = secondStepMessages[language];
  const said = incomplete ? own.enterRecoveryCode : incomplete === undefined ? error : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const input = event.currentTarget.elements.namedItem('recovery_code') as HTMLInputElement;
    const code = readRecoveryCode(input.value);
    setIncomplete(code ? undefined : true);
    if (code) return postAs(event.currentTarget, 'recovery_code', code);
    event.preventDefault();
    input.focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="recovery_code"
      noValidate={ready}
      onSubmit={submit}
    >
      <div className="ae-field">
        <label htmlFor={id}>{own.recoveryCode}</label>
        <input
          id={id}
          className="ae-code ae-recovery"
          name="recovery_code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          pattern="\s*[A-Za-z0-9]{5}[\s\-]?[A-Za-z0-9]{5}([\s\-]?[A-Za-z0-9]{5})?\s*"
          title={own.enterRecoveryCode}
          autoFocus={error !== undefined || describedBy !== undefined}
          aria-invalid={said ? true : undefined}
          aria-describedby={said ? `${id}error` : describedBy}
          onChange={() => setIncomplete(false)}
        />
        {said ? (
          <span className="ae-field-error" id={`${id}error`}>
            {said}
          </span>
        ) : null}
      </div>
      <FlowSubmit>{words.confirmCode}</FlowSubmit>
    </FlowForm>
  );
}

/**
 * The form of the way `traits`: the required Traits that are missing, or with `submit` those of
 * the setting-flow. With none left to ask, the button alone.
 */
export function TraitsForm({
  language,
  action,
  csrfToken,
  traits,
  submit: label,
}: Posted & { traits: TraitsProps; submit?: string }) {
  const ready = useReady();
  const checks = useTraitChecks(traits);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const wrong = checks.check(event.currentTarget);
    if (!wrong) return;
    event.preventDefault();
    wrong.focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="traits"
      noValidate={ready}
      onSubmit={submit}
    >
      <TraitFields checks={checks} />
      <FlowSubmit>{label ?? secondStepMessages[language].goOn}</FlowSubmit>
    </FlowForm>
  );
}

/**
 * Back to the first step. A phone number that was typed for this sign-in has served once it is
 * left, and the tab keeps it no longer.
 */
export function StartOverForm({
  action,
  csrfToken,
  className,
  children,
}: Omit<Posted, 'language'> & { className: 'ae-submit' | 'ae-link'; children: ReactNode }) {
  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method="start_over"
      onSubmit={() => dropKept('')}
    >
      <FlowSubmit className={className}>{children}</FlowSubmit>
    </FlowForm>
  );
}

/**
 * Loads the page again where the browser brings it back as it was, with the Back button, so that
 * a secret or a Recovery Code that has served is not shown again.
 */
export function NotBroughtBack() {
  useEffect(() => {
    const again = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);
  return null;
}

/** Copying, and whether it worked: `undefined` until it was tried. */
function useCopy(read: () => string) {
  const [copied, setCopied] = useState<boolean>();
  const copy = async () => {
    setCopied(undefined);
    try {
      // Missing outside a secure context, which fails here like a refusal.
      await navigator.clipboard.writeText(read());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return [copied, () => void copy()] as const;
}

/** The key as the page shows it, without the spaces between its groups. */
export function CopyKey({ language, from }: { language: Language; from: string }) {
  const ready = useReady();
  const [copied, copy] = useCopy(() => document.getElementById(from)!.textContent);
  const own = secondStepMessages[language];
  if (!ready) return null;
  return (
    <>
      <button type="button" className="ae-plain" onClick={copy}>
        {own.copyKey}
      </button>
      <div className="ae-notice" role="status">
        {copied === undefined ? null : copied ? own.copied : own.keyCopyFailed}
      </div>
    </>
  );
}

/** The name of the file that "Download" makes. */
const fileName = 'recovery-codes.txt';

/** The codes of the list, one to a line. */
const codesIn = (id: string) =>
  [...document.getElementById(id)!.children].map((item) => `${item.textContent}\n`).join('');

/**
 * What stands under the Recovery Codes: keeping them, which needs a script, and going on, which
 * does not.
 */
export function RecoveryCodesForm({
  language,
  action,
  csrfToken,
  from,
  one,
}: Posted & {
  from: string;
  /** Whether there is a single code, which the words are then of. */
  one: boolean;
}) {
  const ready = useReady();
  const [unsaved, setUnsaved] = useState(false);
  const [copied, copy] = useCopy(() => codesIn(from));
  const id = useId();
  const own = secondStepMessages[language];
  const failed = one ? own.newCodeCopyFailed : own.copyFailed;

  // A file made in the browser, with no request.
  const download = () => {
    const url = URL.createObjectURL(new Blob([codesIn(from)], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Not at once: a browser may not have read it yet.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const box = event.currentTarget.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    setUnsaved(!box.checked);
    if (box.checked) return;
    event.preventDefault();
    box.focus();
  };

  return (
    <>
      {ready ? (
        <>
          <div className="ae-two">
            <button type="button" onClick={copy}>
              {own.copy}
            </button>
            <button type="button" onClick={download}>
              {own.download}
            </button>
          </div>
          <div className="ae-notice" role="status">
            {copied === undefined ? null : copied ? own.copied : failed}
          </div>
        </>
      ) : null}
      <FlowForm
        action={action}
        csrfToken={csrfToken}
        method="continue"
        noValidate={ready}
        onSubmit={submit}
      >
        <div className="ae-field">
          {/* With no name, so that nothing of it is posted. */}
          <label className="ae-check">
            <input
              type="checkbox"
              required
              aria-invalid={unsaved || undefined}
              aria-describedby={unsaved ? `${id}error` : undefined}
              onChange={() => setUnsaved(false)}
            />
            <span>{one ? own.newCodeSaved : own.saved}</span>
          </label>
          {unsaved ? (
            <span className="ae-field-error" id={`${id}error`}>
              {one ? own.newCodeTickSaved : own.tickSaved}
            </span>
          ) : null}
        </div>
        <FlowSubmit>{own.goOn}</FlowSubmit>
      </FlowForm>
    </>
  );
}
