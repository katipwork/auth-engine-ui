// The way out of a sign-in that is for another application, on every step that lists it.
import { clientFlowMessages, type BrowserFlow } from '@katipwork/auth-engine-core';
import { FlowForm, FlowSubmit } from './flow-form.js';
import './flow-cancel.css';

/** "Cancel", under everything else. Nothing where the flow does not offer it. */
export function CancelWay({ flow }: { flow: BrowserFlow }) {
  if (!flow.methods.some(({ method }) => method === 'cancel')) return null;
  return (
    <div className="ae-links ae-cancel">
      <FlowForm action={flow.action} csrfToken={flow.csrf_token} method="cancel">
        <FlowSubmit className="ae-link">{clientFlowMessages[flow.language].cancel}</FlowSubmit>
      </FlowForm>
    </div>
  );
}
