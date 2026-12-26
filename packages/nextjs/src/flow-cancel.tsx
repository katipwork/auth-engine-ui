// The way out of a sign-in that is for another application, on every step that lists it.
import { clientFlowMessages, type BrowserFlow } from '@katipwork/auth-engine-core';
import { CancelForm } from './flow-cancel-form.js';
import './flow-cancel.css';

/** "Cancel", under everything else. Nothing where the flow does not offer it. */
export function CancelWay({ flow }: { flow: BrowserFlow }) {
  if (!flow.methods.some(({ method }) => method === 'cancel')) return null;
  return (
    <div className="ae-links ae-cancel">
      <CancelForm action={flow.action} csrfToken={flow.csrf_token}>
        {clientFlowMessages[flow.language].cancel}
      </CancelForm>
    </div>
  );
}
