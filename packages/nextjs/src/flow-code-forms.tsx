'use client';

// The forms that ask for a code and take it, and the links between the ways. All of them work
// without their script, which checks what was typed, writes it as auth-engine takes it, counts
// down to the next code and keeps what was typed from one way to another.
import {
  loadNumbering,
  messages,
  readCode,
  type Language,
  type PhoneCountry,
} from '@katipwork/auth-engine-core';
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { FlowForm, FlowSubmit } from './flow-form.js';
import { TraitFields, useTraitChecks, type TraitsProps } from './flow-trait-fields.js';
import { PhoneField, phoneNumberIn } from './phone-field.js';

const never = () => () => {};
/** Whether React has taken over the page. */
export const useReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/** What a form of a flow is posted with, and what was wrong the last time. */
interface Posted {
  language: Language;
  /** The `action` of the flow, and nothing else. */
  action: string;
  csrfToken: string;
}

/** Puts `value` in place of what the field holds in what is posted, and not on the screen. */
export const postAs = (form: HTMLFormElement, name: string, value: string) =>
  form.addEventListener('formdata', (event) => event.formData.set(name, value), { once: true });

const Hidden = ({ fields = {} }: { fields: Record<string, string> | undefined }) =>
  Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));

export function EmailCodeForm({
  language,
  action,
  csrfToken,
  email,
  error,
  focused,
  describedBy,
  method = 'email_code',
  autoComplete = 'username',
  traits = {},
  hidden,
  label,
}: Posted & {
  /** What is posted beside the fields. */
  hidden?: Record<string, string>;
  /** The label of the field, where it says more than "Email". */
  label?: string;
  /** The fields of the Tenant's Traits, under that of the address. */
  traits?: TraitsProps;
  method?: string;
  autoComplete?: 'username' | 'email';
  email: string;
  /** What is wrong with the address. */
  error?: string | undefined;
  /** Whether the field has the focus when the page has loaded. */
  focused: boolean;
  /** The id of what was said above the form. */
  describedBy: string | undefined;
}) {
  const ready = useReady();
  const [invalid, setInvalid] = useState<boolean>();
  const checks = useTraitChecks(traits);
  const id = useId();
  const words = messages[language];
  const said = invalid ? words.enterEmail : invalid === undefined ? error : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const input = event.currentTarget.elements.namedItem('email') as HTMLInputElement;
    const wrongEmail = !input.validity.valid;
    const wrongTrait = checks.check(event.currentTarget);
    if (!wrongEmail && !wrongTrait) return;
    event.preventDefault();
    if (wrongEmail) setInvalid(true);
    (wrongEmail ? input : wrongTrait!).focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method={method}
      noValidate={ready}
      onSubmit={submit}
    >
      <Hidden fields={hidden} />
      <div className="ae-field">
        <label htmlFor={`${id}email`}>{label ?? words.email}</label>
        <input
          id={`${id}email`}
          name="email"
          type="email"
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={email}
          autoFocus={focused}
          aria-invalid={said ? true : undefined}
          aria-describedby={said ? `${id}error` : describedBy}
          onChange={() => setInvalid(false)}
        />
        {said ? (
          <span className="ae-field-error" id={`${id}error`}>
            {said}
          </span>
        ) : null}
      </div>
      <TraitFields checks={checks} />
      <FlowSubmit>{words.sendCode}</FlowSubmit>
    </FlowForm>
  );
}

// Of the number as it was posted and as it was typed, so that the field can show the second.
const sentAs = (flowId: string) => `ae-phone:${flowId}`;
// The id of a flow is the last part of the path of its `action`.
const flowIdOf = (action: string) => action.slice(action.lastIndexOf('/') + 1);

/**
 * Drops what the tab keeps of this flow and of those that were left for another, as for a new
 * password. The number as it was typed stays for the form that is now being posted.
 */
export function dropKept(flowId: string) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (/^ae-(typed|phone):/.test(key) && key !== sentAs(flowId)) sessionStorage.removeItem(key);
    }
  } catch {
    // Nothing was kept.
  }
}

/** What the tab keeps of a flow. A browser may refuse, and then nothing is kept. */
function kept(key: string): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
function keep(key: string, values: Record<string, string>) {
  try {
    if (Object.keys(values).length === 0) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(values));
  } catch {
    // What was typed is typed again.
  }
}

export function PhoneCodeForm({
  language,
  action,
  csrfToken,
  flowId,
  phone,
  error,
  message,
  focused,
  defaultCountry,
  method = 'phone_code',
  traits = {},
  hidden,
  label,
}: Posted & {
  /** What is posted beside the fields. */
  hidden?: Record<string, string>;
  /** The label of the field, where it says more than "Phone number". */
  label?: string;
  /** The fields of the Tenant's Traits, under that of the number. */
  traits?: TraitsProps;
  method?: string;
  flowId: string;
  phone: string;
  /** What is wrong with the number. */
  error?: string | undefined;
  /** What concerns the whole form, for the box above it. */
  message?: string | undefined;
  focused: boolean;
  defaultCountry?: PhoneCountry | undefined;
}) {
  const ready = useReady();
  // Without a script nothing reads a number as it is written in a country.
  const country = ready ? defaultCountry : undefined;
  const [invalid, setInvalid] = useState<boolean>();
  // The numbering rules could not be fetched, which says nothing about the number.
  const [unloaded, setUnloaded] = useState(false);
  const checks = useTraitChecks(traits);
  const field = useRef<HTMLInputElement>(null);
  const converting = useRef(false);
  // The number to post in place of what the field holds, for the one submit that follows.
  const converted = useRef<string>(undefined);
  const words = messages[language];
  const said = invalid ? words.invalidPhone : invalid === undefined ? error : undefined;

  useEffect(() => {
    // The number is given back as it was posted: the person sees it as they typed it.
    const { sent, typed } = kept(sentAs(flowId));
    keep(sentAs(flowId), {});
    if (typed && field.current && field.current.value === sent) field.current.value = typed;
    if (defaultCountry) void loadNumbering().catch(() => {});
  }, [flowId, defaultCountry]);

  // `held` is a field of a Trait that keeps the form from being sent, once the number has been read.
  const convert = async (
    form: HTMLFormElement,
    input: HTMLInputElement,
    held: HTMLElement | undefined,
  ) => {
    converting.current = true;
    setUnloaded(false);
    const typed = input.value;
    // A link or the button of another form that is pressed meanwhile, as "Cancel" is, takes the
    // person elsewhere, and no SMS is to be sent.
    let left = false;
    const card = form.closest('.ae-card');
    const leave = (event: Event) => {
      const pressed = (event.target as Element).closest('a, button[type="submit"]');
      if (pressed && !form.contains(pressed)) left = true;
    };
    card?.addEventListener('click', leave);
    const number = await phoneNumberIn(input, defaultCountry);
    // A task of its own: rules that were loaded already answer while the browser is still
    // telling of the first submit, and then it takes no second one.
    await new Promise((resolve) => setTimeout(resolve));
    converting.current = false;
    card?.removeEventListener('click', leave);
    if (left || !input.isConnected) return;
    if (number === null) return setUnloaded(true);
    setInvalid(!number);
    if (!number) return input.focus();
    if (held) return held.focus();
    if (number !== typed) keep(sentAs(flowId), { sent: number, typed });
    converted.current = number;
    // Submits at once, so that the number is used here and by no later press.
    form.requestSubmit();
    converted.current = undefined;
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const form = event.currentTarget;
    if (converted.current) return postAs(form, 'phone', converted.current);
    event.preventDefault();
    // A second press while the rules are on their way.
    if (converting.current) return;
    void convert(form, field.current!, checks.check(form));
  };

  return (
    <>
      <div className="ae-alert" role="alert" id="flow-message">
        {unloaded ? words.unreachable : message}
      </div>
      <FlowForm
        action={action}
        csrfToken={csrfToken}
        method={method}
        noValidate={ready}
        onSubmit={submit}
      >
        <Hidden fields={hidden} />
        <PhoneField
          words={label ? { ...words, phone: label } : words}
          defaultCountry={country}
          error={said}
          defaultValue={phone}
          inputRef={field}
          autoFocus={focused}
          describedBy={message ? 'flow-message' : undefined}
          onChange={() => setInvalid(false)}
        />
        <TraitFields checks={checks} />
        <FlowSubmit>{words.sendCode}</FlowSubmit>
      </FlowForm>
    </>
  );
}

/** The one field for the code that was sent. Nothing is sent by itself. */
export function CodeFlowForm({
  language,
  action,
  csrfToken,
  error,
  describedBy,
  method = 'code',
  incomplete: enterCode,
  confirm,
}: Posted & {
  /** The button, where it says more than "Confirm". */
  confirm?: string | undefined;
  method?: string;
  /** What is said of a code that is not all there. */
  incomplete?: string;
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
  const all = enterCode ?? words.enterCode;
  const said = incomplete ? all : incomplete === undefined ? error : undefined;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    const input = event.currentTarget.elements.namedItem('code') as HTMLInputElement;
    // auth-engine takes six digits and nothing between them.
    const code = readCode(input.value);
    setIncomplete(code ? undefined : true);
    if (code) {
      // The number that was typed has served.
      keep(sentAs(flowIdOf(action)), {});
      return postAs(event.currentTarget, 'code', code);
    }
    event.preventDefault();
    input.focus();
  };

  return (
    <FlowForm
      action={action}
      csrfToken={csrfToken}
      method={method}
      noValidate={ready}
      onSubmit={submit}
    >
      <div className="ae-field">
        <label htmlFor={id}>{words.code}</label>
        {/* No maxLength: it would cut a pasted "123 456" short. Without a script the pattern
            keeps such a code from using up a try. */}
        <input
          id={id}
          className="ae-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          required
          pattern="[0-9]{6}"
          title={all}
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
      <FlowSubmit>{confirm ?? words.confirmCode}</FlowSubmit>
    </FlowForm>
  );
}

/** "Send again". With a script it gives way to a countdown until a code can be asked for. */
export function NewCodeForm({
  language,
  action,
  csrfToken,
  seconds,
}: Posted & {
  /** How long auth-engine said the wait was when the page was read. */
  seconds: number;
}) {
  const ready = useReady();
  const words = messages[language];
  // A time and not a length, so that a page that the browser brings back counts on from where
  // the time is now.
  const [at] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= at) clearInterval(timer);
    };
    const timer = setInterval(tick, 500);
    tick();
    return () => clearInterval(timer);
  }, [at]);
  const left = ready ? Math.ceil((at - now) / 1000) : 0;

  // Not a live region: it would speak every second.
  return left > 0 ? (
    <p className="ae-countdown">{words.sendAgainIn(left)}</p>
  ) : (
    <FlowForm action={action} csrfToken={csrfToken} method="new_code">
      <FlowSubmit className="ae-link">{words.sendAgain}</FlowSubmit>
    </FlowForm>
  );
}

/**
 * The links to the other ways of the first step, each a load of the page. An address or a number
 * that was typed and not yet sent goes to the next form through the tab's own storage, never
 * through an address of a page. Without a script it is typed again.
 */
export function WayLinks({
  flowId,
  links,
  children,
}: {
  flowId: string;
  links: { href: string; text: string }[];
  /** Under the ways, what leads elsewhere. */
  children?: ReactNode;
}) {
  const own = useRef<HTMLDivElement>(null);
  const key = `ae-typed:${flowId}`;
  const field = (name: string) =>
    own.current?.closest('.ae-card')?.querySelector<HTMLInputElement>(`input[name=${name}]`);

  useEffect(() => {
    const values = kept(key);
    for (const name of ['email', 'phone']) {
      const input = field(name);
      const value = values[name];
      if (!input || value === undefined) continue;
      input.value = value;
      delete values[name];
    }
    keep(key, values);
  });

  useEffect(() => {
    // Once a form of this step is really posted, what was typed on another has served. The
    // window hears of a submit after the form has had its say, which may have been to hold it.
    const drop = (event: Event) => {
      if (!event.defaultPrevented) dropKept(flowId);
    };
    window.addEventListener('submit', drop);
    return () => window.removeEventListener('submit', drop);
  }, [flowId]);

  const take = () => {
    const values = kept(key);
    for (const name of ['email', 'phone']) {
      const input = field(name);
      if (!input) continue;
      if (input.value) values[name] = input.value;
      else delete values[name];
    }
    keep(key, values);
  };

  return (
    <div className="ae-links" ref={own}>
      {links.map(({ href, text }) => (
        <a key={href} className="ae-link" href={href} onClick={take}>
          {text}
        </a>
      ))}
      {children}
    </div>
  );
}
