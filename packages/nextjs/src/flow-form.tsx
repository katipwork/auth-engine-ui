'use client';

// The form of a flow, which every step shares: a plain form that the browser posts to
// auth-engine. Its script only holds back a second press, and, where the way is guarded, waits for
// the token of Turnstile.
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import {
  NeedsScript,
  TurnstileCheck,
  useTurnstileGate,
  type TurnstileGate,
} from './flow-turnstile.js';

/**
 * How long a second press is held back. A navigation can come to nothing and leave the page as it
 * was, as when the person stops it or the connection is given up, and nothing tells the page.
 */
const held = 10_000;
/**
 * That of a guarded form, whose token is taken once: a second send while the first is at work
 * would be answered `captcha_failed`. auth-engine reads for 30 seconds at most and answers within
 * 30, so after a minute no answer is coming.
 */
const heldGuarded = 60_000;

const Sent = createContext(false);
const Gate = createContext<TurnstileGate | undefined>(undefined);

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
  const form = useRef<HTMLFormElement>(null);
  const gate = useTurnstileGate(method, form);

  const release = () => {
    clearTimeout(sending.current);
    // The token of a guarded form went with what was sent.
    if (sending.current !== undefined) gate?.renew();
    sending.current = undefined;
    setSent(false);
  };
  const onPageShow = useEffectEvent((event: PageTransitionEvent) => {
    if (!gate) return release();
    // A first load tells of itself too, and may come after a press on a guarded form.
    if (!event.persisted) return;
    release();
    // A page that is brought back has a press that waits no more, and a token that may have run
    // out while it was away.
    gate.renew();
  });
  // A page that the browser brings back keeps its state, and its button has to work at once.
  useEffect(() => {
    const listener = (event: PageTransitionEvent) => onPageShow(event);
    window.addEventListener('pageshow', listener);
    return () => {
      window.removeEventListener('pageshow', listener);
      clearTimeout(sending.current);
    };
  }, []);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    if (sending.current !== undefined) return event.preventDefault();
    onSubmit?.(event);
    if (event.defaultPrevented) return;
    if (gate && !gate.pass(event.nativeEvent.submitter)) return event.preventDefault();
    sending.current = setTimeout(release, gate ? heldGuarded : held);
    setSent(true);
  };

  return (
    <form
      ref={form}
      className="ae-form"
      method="post"
      action={action}
      noValidate={noValidate}
      onSubmit={submit}
    >
      <input type="hidden" name="csrf_token" value={csrfToken} />
      <input type="hidden" name="method" value={method} />
      <Sent value={sent}>
        <Gate value={gate}>{children}</Gate>
      </Sent>
    </form>
  );
}

/** The button that sends a `FlowForm`. */
export function FlowSubmit({
  children,
  className = 'ae-submit',
  name,
  value,
  labelledBy,
  describedBy,
}: {
  children: ReactNode;
  /** `ae-link` where it is not the main thing to do on the screen. */
  className?:
    | 'ae-submit'
    | 'ae-link'
    | 'ae-second ae-provider'
    | 'ae-submit ae-choice'
    | 'ae-submit ae-choice ae-plain';
  /** Sent with the form where this button is the one pressed. */
  name?: string;
  value?: string;
  /** For a button with more in it than its name: the ids of the name and of what describes it. */
  labelledBy?: string;
  describedBy?: string;
}) {
  const sent = useContext(Sent);
  const gate = useContext(Gate);
  // Not disabled while it sends, which would take the focus away from it.
  const button = (
    <button
      type="submit"
      name={name}
      value={value}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={gate ? `${className} ae-turnstile-submit` : className}
      // A guarded form cannot be posted before the script has taken over.
      disabled={gate && !gate.ready}
      aria-disabled={sent || gate?.waiting || undefined}
    >
      {children}
    </button>
  );
  if (!gate) return button;
  return (
    <>
      <TurnstileCheck gate={gate} />
      {button}
      <NeedsScript gate={gate} />
    </>
  );
}
