'use client';

// One form for the buttons of all the providers: the button that is pressed says which.
import type { FlowProvider } from '@katipwork/auth-engine-core';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { githubMark, googleMark } from './flow-provider-marks.js';

export interface ProviderButton {
  name: string;
  kind: FlowProvider['kind'];
  text: string;
  /** The `icon` of the configuration. */
  icon?: string | undefined;
}

const marks = { google: googleMark, github: githubMark, oidc: null };

export function ProviderFlowForm({
  action,
  csrfToken,
  buttons,
}: {
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  buttons: ProviderButton[];
}) {
  return (
    <FlowForm action={action} csrfToken={csrfToken} method="provider">
      <div className="ae-providers">
        {buttons.map(({ name, kind, text, icon }) => (
          <FlowSubmit key={name} name="provider" value={name} className="ae-second ae-provider">
            {/* A plain img, as for the logo. */}
            {icon ? <img className="ae-mark" src={icon} alt="" /> : marks[kind]}
            <span>{text}</span>
          </FlowSubmit>
        ))}
      </div>
    </FlowForm>
  );
}
