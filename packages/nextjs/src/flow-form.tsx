'use client';

// The form of a flow, which every step shares: a plain form that the browser posts to
// auth-engine. Its script only holds back a second press.
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';

/**
 * How long a second press is held back. A navigation can come to nothing and leave the page as it
 * was, as when the person stops it or the connection is given up, and nothing tells the page.
 */
const held = 10_000;

const Sent = createContext(false);

export function FlowForm({
  action,
  csrfToken,
  method,
  noValidate,
  onSubmit,
  children,
}: {
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
  /** The way of the flow that the form is. */
  method: string;
  noValidate?: boolean;
  /** Keeps the form from being posted by calling `preventDefault`. */
  onSubmit?: (event: SubmitEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const [sent, setSent] = useState(false);
  // Set at once, where the state is that of the next drawing.
  const sending = useRef<ReturnType<typeof setTimeout>>(undefined);

  const release = () => {
    clearTimeout(sending.current);
    sending.current = undefined;
    setSent(false);
  };
  // A page that the browser brings back keeps its state, and its button has to work at once.
  useEffect(() => {
    window.addEventListener('pageshow', release);
    return () => {
      window.removeEventListener('pageshow', release);
      clearTimeout(sending.current);
    };
  }, []);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (sending.current !== undefined) return event.preventDefault();
    onSubmit?.(event);
    if (event.defaultPrevented) return;
    sending.current = setTimeout(release, held);
    setSent(true);
  };

  return (
    <form
      className="ae-form"
      method="post"
      action={action}
      noValidate={noValidate}
      onSubmit={submit}
    >
      <input type="hidden" name="csrf_token" value={csrfToken} />
      <input type="hidden" name="method" value={method} />
      <Sent value={sent}>{children}</Sent>
    </form>
  );
}

/** The button that sends a `FlowForm`. */
export function FlowSubmit({
  children,
  className = 'ae-submit',
}: {
  children: ReactNode;
  /** `ae-link` where it is not the main thing to do on the screen. */
  className?: 'ae-submit' | 'ae-link';
}) {
  // Not disabled while it sends, which would take the focus away from it.
  return (
    <button type="submit" className={className} aria-disabled={useContext(Sent) || undefined}>
      {children}
    </button>
  );
}
