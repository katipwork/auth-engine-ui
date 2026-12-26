// The first step of a sign-up in a Browser Flow, and what was wrong at any step of one.
import type { BrowserFlow, BrowserFlowError } from './browser-flow.js';
import { codeFlowError, flowWays, type FlowWay } from './flow-codes.js';
import { messages } from './messages.js';
import { signUpMessages } from './sign-up-messages.js';

// The form of an earlier step was posted, as by a second press without a script or from a second
// tab. The step that is drawn is the truth then, and there is nothing to try again.
const errorOf = ({ error }: BrowserFlow) =>
  error?.code === 'invalid_request' && error.field === 'method' ? undefined : error;

/**
 * The form to draw at `sign_up`, and what was wrong. `asked` is the way that the person chose
 * since the answer, whose form is shown as new. Every way registers, and the flow does not say
 * which was taken: an address that is given back goes to the form with the password.
 */
export function signUpWayOf(
  flow: BrowserFlow,
  asked: unknown,
): { way: FlowWay | undefined; error: BrowserFlowError | undefined } {
  const ways = flowWays(flow);
  const chosen = ways.find((way) => way === asked);
  if (chosen) return { way: chosen, error: undefined };
  const error = errorOf(flow);
  const byPhone =
    flow.values['phone'] !== undefined ||
    error?.field === 'phone' ||
    error?.code === 'sms_limit_reached';
  const tried = byPhone ? ways.find((way) => way === 'phone_code') : undefined;
  return { way: tried ?? ways[0], error };
}

export interface SignUpErrorWords {
  /** Without it, the words stand over the form. */
  field?: 'email' | 'phone' | 'password' | 'code';
  message: string;
}

/** What was wrong at a step of a sign-up, and where it is said. */
export function signUpFlowError(
  flow: BrowserFlow,
  /** The `min_password_length` of the Tenant. */
  minLength: number,
): SignUpErrorWords | undefined {
  const error = errorOf(flow);
  if (!error) return undefined;
  const { step, language } = flow;
  const words = messages[language];
  const own = signUpMessages[language];
  const under = (message: string) => ({ field: 'password' as const, message });
  switch (error.code) {
    case 'password_too_short':
      return under(words.passwordTooShort(minLength));
    case 'password_too_long':
      return under(words.passwordTooLong);
    case 'password_breached':
      return under(words.passwordBreached);
    case 'password_required':
      return under(words.enterPassword);
    case 'identifier_taken':
      return error.field === 'phone'
        ? { field: 'phone', message: own.phoneTaken }
        : { field: 'email', message: own.emailTaken };
    case 'registration_closed':
      return { message: own.closedHeading };
    case 'invalid_code':
      if (step === 'link') return { message: own.brokenLink };
      break;
    // These pages collect no Traits, which the person can do nothing about.
    case 'invalid_traits':
    case 'trait_not_user_managed':
    case 'traits_too_large':
    case 'traits_schema_not_set':
      return { message: own.notAvailable };
  }
  const said = codeFlowError(error, step, language);
  return said.message === words.notAvailable ? { ...said, message: own.notAvailable } : said;
}
