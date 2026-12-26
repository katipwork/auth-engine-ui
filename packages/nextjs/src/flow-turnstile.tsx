'use client';

// Cloudflare Turnstile on the forms of a flow that the Tenant guards. Its script is added to the
// page only when such a form is drawn, and the widget adds the input of the token itself. A form
// is not posted without a token, so that no answer of auth-engine is used up for nothing.
import {
  browserFlowMessages,
  flowCaptchaMessages,
  type Language,
} from '@katipwork/auth-engine-core';
import { themeAttribute } from '@katipwork/auth-engine-tokens';
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import './flow-turnstile.css';

/** What is used of `window.turnstile`, as Cloudflare documents explicit rendering. */
interface Api {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: Api;
    aeTurnstileLoaded?: (() => void) | undefined;
  }
}

const source = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
/** How long the script is waited for before the person is told that it did not load. */
const patience = 15_000;
/** Under this width the widget at its full size does not fit, which is 300px at the least. */
const narrowest = 300;

let loading: Promise<Api> | undefined;

/** Adds the script once for however many forms, and again after it failed. */
function load(): Promise<Api> {
  return (loading ??= new Promise<Api>((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      delete window.aeTurnstileLoaded;
      loading = undefined;
      reject(new Error('Turnstile did not load.'));
    };
    const timer = setTimeout(fail, patience);
    window.aeTurnstileLoaded = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    script.src = `${source}?render=explicit&onload=aeTurnstileLoaded`;
    script.async = true;
    // A Content-Security-Policy with a nonce has it on the scripts of the page already.
    const { nonce } = document.querySelector<HTMLScriptElement>('script[nonce]') ?? {};
    if (nonce) script.nonce = nonce;
    script.onerror = fail;
    document.head.append(script);
  }));
}

export interface TurnstileSettings {
  siteKey: string;
  language: Language;
  /** The ways of the flow that are guarded. */
  guarded: string[];
}

const Settings = createContext<TurnstileSettings | undefined>(undefined);

/** Around a step, so that a form of a way that is guarded knows that it is. */
export function TurnstileForms({
  children,
  ...settings
}: TurnstileSettings & { children: ReactNode }) {
  return <Settings value={settings}>{children}</Settings>;
}

const never = () => () => {};
const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/**
 * What a guarded form knows of its token, and the press that waits for one. Nothing for a form of
 * a way that is not guarded.
 */
export function useTurnstileGate(method: string, form: RefObject<HTMLFormElement | null>) {
  const settings = useContext(Settings);
  const ready = useReady();
  const token = useRef<string>(undefined);
  // The button of the press that waits. `null` for a press that no button was told of.
  const pressed = useRef<HTMLElement | null>(undefined);
  const [waiting, setWaiting] = useState(false);
  const [broken, setBroken] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const drop = () => {
    pressed.current = undefined;
    setWaiting(false);
  };

  // A press is let go of where the person turns to something else: a link or the button of
  // another form, as "Cancel" is, takes them elsewhere, and a field that they change is not yet
  // as they want it sent. Nothing is to be sent then.
  useEffect(() => {
    if (!waiting) return;
    const own = form.current;
    const leave = (event: Event) => {
      const other = (event.target as Element).closest('a, button');
      if (other && !own?.contains(other)) drop();
    };
    // On the whole page, where the application may have links of its own around the card.
    document.addEventListener('click', leave);
    own?.addEventListener('input', drop);
    return () => {
      document.removeEventListener('click', leave);
      own?.removeEventListener('input', drop);
    };
  }, [waiting, form]);

  if (!settings?.guarded.includes(method)) return undefined;
  return {
    method,
    siteKey: settings.siteKey,
    language: settings.language,
    ready,
    waiting,
    broken,
    attempt,
    /** Whether the form may be posted now. Else the press is kept until the token is there. */
    pass(button: HTMLElement | null) {
      if (token.current) return true;
      if (!broken) {
        pressed.current = button;
        setWaiting(true);
      }
      return false;
    },
    solved(value: string) {
      token.current = value;
      setBroken(false);
      const button = pressed.current;
      if (button === undefined) return;
      drop();
      form.current?.requestSubmit(button);
    },
    expired() {
      token.current = undefined;
    },
    failed() {
      token.current = undefined;
      setBroken(true);
      drop();
    },
    /** A new widget, as after a send that came to nothing, whose token may be spent. */
    renew() {
      token.current = undefined;
      drop();
      setBroken(false);
      setAttempt((made) => made + 1);
    },
  };
}

export type TurnstileGate = NonNullable<ReturnType<typeof useTurnstileGate>>;

// The widget is light or dark as the card is, which the page or the system decides.
function themeOf(element: Element) {
  const scheme = getComputedStyle(element).colorScheme;
  if (scheme.includes('light') && scheme.includes('dark')) return 'auto';
  return scheme === 'dark' ? 'dark' : 'light';
}

function Widget({ gate }: { gate: TurnstileGate }) {
  const box = useRef<HTMLDivElement>(null);
  const { ready, siteKey, language, attempt } = gate;
  const solved = useEffectEvent((token: string) => gate.solved(token));
  const expired = useEffectEvent(() => gate.expired());
  const failed = useEffectEvent((why: string) => {
    console.warn(
      `[auth-engine] ${why} Check \`turnstileSiteKey\`, the hostnames of the widget, and that ` +
        'the Content-Security-Policy allows https://challenges.cloudflare.com.',
    );
    gate.failed();
  });

  useEffect(() => {
    const element = box.current;
    // Not before the script has taken over: a form that a countdown replaces at once, as that of
    // a new code, is to ask nothing of Cloudflare.
    if (!ready || !element) return;
    let gone = false;
    let api: Api | undefined;
    let widget: string | undefined;
    let theme: string;
    const draw = () => {
      theme = themeOf(element);
      try {
        widget = api!.render(element, {
          sitekey: siteKey,
          theme,
          language,
          size: element.clientWidth < narrowest ? 'compact' : 'flexible',
          // Tried again when the person asks, who has been told.
          retry: 'never',
          callback: (token: string) => solved(token),
          'expired-callback': () => expired(),
          'timeout-callback': () => expired(),
          'unsupported-callback': () => failed('Turnstile does not support this browser.'),
          'error-callback': (code: string) => {
            failed(`Turnstile answered with the error ${code}.`);
            return true;
          },
        });
      } catch (error) {
        failed(`Turnstile could not be drawn: ${String(error)}.`);
      }
    };
    const remove = () => {
      if (widget !== undefined) api?.remove(widget);
      widget = undefined;
    };
    load().then(
      (loaded) => {
        if (gone) return;
        api = loaded;
        draw();
      },
      () => {
        if (!gone) failed(`Turnstile's script did not load from ${source}.`);
      },
    );
    const changed = new MutationObserver(() => {
      if (widget === undefined || themeOf(element) === theme) return;
      remove();
      expired();
      draw();
    });
    changed.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: [themeAttribute],
    });
    return () => {
      gone = true;
      changed.disconnect();
      remove();
    };
  }, [ready, siteKey, language, attempt]);

  // Where it failed, the room that is kept for it would stand empty.
  return <div className="ae-turnstile" ref={box} hidden={gate.broken} />;
}

/** The widget, over the button of a guarded form, and what is said of it. */
export function TurnstileCheck({ gate }: { gate: TurnstileGate }) {
  const words = flowCaptchaMessages[gate.language];
  return (
    <>
      <Widget gate={gate} />
      {/* Both are there from the start, so that what comes into them is read out. */}
      <div className="ae-alert" role="alert">
        {gate.broken ? (
          <>
            {words.broken}{' '}
            <button type="button" className="ae-link" onClick={gate.renew}>
              {browserFlowMessages[gate.language].tryAgain}
            </button>
          </>
        ) : null}
      </div>
      <div className="ae-notice" role="status">
        {gate.waiting ? words.waiting : null}
      </div>
    </>
  );
}

/** In place of the button, where there is no script to show the widget with. */
export function NeedsScript({ gate }: { gate: TurnstileGate }) {
  const words = flowCaptchaMessages[gate.language];
  return (
    <noscript>
      <p className="ae-hint ae-needs-script">
        {gate.method === 'new_code' ? words.newCodeNeedsScript : words.needsScript}
      </p>
    </noscript>
  );
}
