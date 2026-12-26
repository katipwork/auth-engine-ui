'use client';

// The form of "Cancel". It is handed what it posts with and no more: the secret of an Enrolment
// is not given to a part that runs in the browser.
import type { ReactNode } from 'react';
import { dropKept } from './flow-code-forms.js';
import { FlowForm, FlowSubmit } from './flow-form.js';

export function CancelForm({
  action,
  csrfToken,
  children,
}: {
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  children: ReactNode;
}) {
  return (
    // The sign-in is over, so the tab keeps nothing that was typed for it.
    <FlowForm action={action} csrfToken={csrfToken} method="cancel" onSubmit={() => dropKept('')}>
      <FlowSubmit className="ae-link">{children}</FlowSubmit>
    </FlowForm>
  );
}
