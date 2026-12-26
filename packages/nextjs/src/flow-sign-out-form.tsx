'use client';

// The form of the sign-out page, which is answered by the application's own server with a Server
// Action. It is not a `FlowForm`: a flow has no part in it. Without a script the browser posts it
// and is redirected. With one, the address comes back here and the tab is sent there, so that
// what auth-engine is asked for is a navigation from this page.
import { browserFlowMessages, messages, type Language } from '@katipwork/auth-engine-core';
import { useActionState, useEffect, useRef, useState, type SubmitEvent } from 'react';
import type { Answered } from './flow-sign-out-answer.js';

/** How long a second press is held back, as on the forms of a flow. */
const held = 10_000;

const said = ({ failed, retryAfter }: Answered, language: Language) => {
  switch (failed) {
    // Nothing yet, or a request that is over: the page is loaded again, and says so.
    case undefined:
    case 'over':
      return null;
    case 'unreachable':
      return messages[language].unreachable;
    case 'rate_limited':
      return retryAfter === undefined
        ? browserFlowMessages[language].waitAWhile
        : messages[language].wait(retryAfter);
    default:
      return browserFlowMessages[language].failed;
  }
};

export function SignOutForm({
  action,
  language,
  buttons,
}: {
  action: (previous: Answered, form: FormData) => Promise<Answered>;
  language: Language;
  /** The first is the main thing to do. */
  buttons: { answer: 'accept' | 'reject'; text: string }[];
}) {
  const [answered, post] = useActionState(action, {});
  const [sent, setSent] = useState(false);
  // Set at once, where the state is that of the next drawing.
  const sending = useRef<ReturnType<typeof setTimeout>>(undefined);

  const release = () => {
    clearTimeout(sending.current);
    sending.current = undefined;
    setSent(false);
  };
  // A page that the browser brings back keeps its state, and its buttons have to work at once.
  useEffect(() => {
    window.addEventListener('pageshow', release);
    return () => {
      window.removeEventListener('pageshow', release);
      clearTimeout(sending.current);
    };
  }, []);

  useEffect(() => {
    // Exactly as it is given.
    if (answered.redirectTo) window.location.assign(answered.redirectTo);
    else if (answered.failed === 'over') window.location.reload();
    else if (answered.failed) release();
  }, [answered]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (sending.current !== undefined) return event.preventDefault();
    sending.current = setTimeout(release, held);
    setSent(true);
  };

  return (
    <form className="ae-form" action={post} onSubmit={submit}>
      {/* There from the start, so that a screen reader watches it. */}
      <div className="ae-alert" role="alert">
        {said(answered, language)}
      </div>
      <div className="ae-choices">
        {buttons.map(({ answer, text }, at) => (
          <button
            key={answer}
            type="submit"
            name="answer"
            value={answer}
            className={at === 0 ? 'ae-submit' : 'ae-second'}
            // Not disabled while it sends, which would take the focus away from it.
            aria-disabled={sent || undefined}
          >
            {text}
          </button>
        ))}
      </div>
    </form>
  );
}
