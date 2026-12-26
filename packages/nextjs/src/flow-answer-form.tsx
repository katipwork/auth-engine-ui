'use client';

// The form of a page that is answered by the application's own server with a Server Action: that
// of sign-out, and that of consent. It is not a `FlowForm`: a flow has no part in it. Without a script the browser posts it
// and is redirected. With one, the address comes back here and the tab is sent there, so that
// what auth-engine is asked for is a navigation from this page.
import { browserFlowMessages, messages, type Language } from '@katipwork/auth-engine-core';
import {
  createContext,
  use,
  useActionState,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import type { Answered } from './flow-answer.js';

/** How long a second press is held back, as on the forms of a flow. */
const held = 10_000;

/** The page is loaded again, and says so itself. */
const toldByThePage = ({ failed }: Answered) => failed === 'over' || failed === 'session';

const said = (answered: Answered, language: Language, unavailable: string | undefined) => {
  const { failed, retryAfter } = answered;
  if (toldByThePage(answered)) return null;
  switch (failed) {
    case undefined:
      return null;
    case 'unavailable':
      return unavailable ?? browserFlowMessages[language].failed;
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

interface Answering {
  answered: Answered;
  sent: boolean;
  /** How the box "remember" was last left, once it was touched. */
  choice: boolean | undefined;
  choose: (choice: boolean) => void;
}

const Answering = createContext<Answering | null>(null);

/**
 * The form is around the whole card, with `AnswerFields` somewhere in it. React draws a form of a
 * Server Action only once it has encoded what the action closes over, and with Cache Components on
 * it sends what waited apart from the rest, in a hidden element of its own: a form inside the card
 * would be left out of it where there is no script.
 */
export function AnswerForm({
  action,
  children,
}: {
  action: (previous: Answered, form: FormData) => Promise<Answered>;
  children: ReactNode;
}) {
  const [answered, post] = useActionState(action, {});
  const [sent, setSent] = useState(false);
  // React clears a form that an action has answered, back to what it draws by default.
  const [choice, setChoice] = useState<boolean>();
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
    else if (toldByThePage(answered)) window.location.reload();
    else if (answered.failed) release();
  }, [answered]);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (sending.current !== undefined) return event.preventDefault();
    sending.current = setTimeout(release, held);
    setSent(true);
  };

  return (
    <form action={post} onSubmit={submit}>
      <Answering value={{ answered, sent, choice, choose: setChoice }}>{children}</Answering>
    </form>
  );
}

export function AnswerFields({
  language,
  buttons,
  rememberLabel,
  unavailable,
}: {
  language: Language;
  /** The first is the main thing to do. */
  buttons: { answer: 'accept' | 'reject'; text: string }[];
  /** The words of a box "remember", ticked to begin with. No box without them. */
  rememberLabel?: string;
  /** Said where the set-up does not allow the answer. */
  unavailable?: string;
}) {
  const { answered, sent, choice, choose } = use(Answering)!;

  return (
    <div className="ae-form">
      {/* There from the start, so that a screen reader watches it. */}
      <div className="ae-alert" role="alert">
        {said(answered, language, unavailable)}
      </div>
      {rememberLabel ? (
        <label className="ae-check">
          <input
            type="checkbox"
            name="remember"
            // Where there is no script, the answer to the post says how it was.
            defaultChecked={choice ?? answered.remember ?? true}
            onChange={(event) => choose(event.target.checked)}
          />
          {rememberLabel}
        </label>
      ) : null}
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
    </div>
  );
}
