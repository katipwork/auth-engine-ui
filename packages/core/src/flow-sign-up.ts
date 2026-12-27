// The first step of a sign-up in a Browser Flow, and what was wrong at any step of one.
import type { BrowserFlow, BrowserFlowError } from './browser-flow.js';
import { codeFlowError, flowWays, type FlowErrorWords, type FlowWay } from './flow-codes.js';
import { messages } from './messages.js';
import { signUpMessages } from './sign-up-messages.js';
import { traitMessages } from './trait-messages.js';

/**
 * The `error` of a sign-up flow that is to be said. At a later step than `sign_up`, one about the
 * `method` says that the form of an earlier step was posted, as by a second press without a
 * script or from a second tab: the step that is drawn is the truth then. At `sign_up` it is a way
 * that the Tenant has turned off since the page was drawn.
 */
export function signUpErrorOf({ step, error }: BrowserFlow): BrowserFlowError | undefined {
  const stale = step !== 'sign_up' && error?.code === 'invalid_request' && error.field === 'method';
  return stale ? undefined : error;
}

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
  const error = signUpErrorOf(flow);
  const byPhone =
    flow.values['phone'] !== undefined ||
    error?.field === 'phone' ||
    error?.code === 'sms_limit_reached';
  const tried = byPhone ? ways.find((way) => way === 'phone_code') : undefined;
  return { way: tried ?? ways[0], error };
}

export interface SignUpErrorWords {
  /** Without it, the words stand over the form. */
  field?: FlowErrorWords['field'] | 'password';
  message: string;
}

/**
 * What was wrong at `sign_up` or `closed`, and where it is said. The steps `code` and `link` say
 * it as those of any flow do.
 */
export function signUpFlowError(
  flow: BrowserFlow,
  /** The `min_password_length` of the Tenant. */
  minLength: number,
): SignUpErrorWords | undefined {
  const error = signUpErrorOf(flow);
  if (!error) return undefined;
  const { step, language } = flow;
  const words = messages[language];
  const own = signUpMessages[language];
  const under = (message: string) => ({ field: 'password' as const, message });
  switch (error.code) {
    // A field that was not sent is as short as one can be.
    case 'password_required':
    case 'password_too_short':
      return under(words.passwordTooShort(minLength));
    case 'password_too_long':
      return under(words.passwordTooLong);
    case 'password_breached':
      return under(words.passwordBreached);
    case 'identifier_taken':
      return error.field === 'phone'
        ? { field: 'phone', message: own.phoneTaken }
        : { field: 'email', message: own.emailTaken };
    case 'registration_closed':
      return { message: own.closedHeading };
    // Where the form has fields of Traits, the person may change what they typed.
    case 'invalid_traits':
    case 'traits_too_large':
      return {
        message: flow.methods.some(({ fields }) => fields.some((field) => field.trait))
          ? traitMessages[language].refused
          : own.notAvailable,
      };
    // These the person can do nothing about.
    case 'trait_not_user_managed':
    case 'traits_schema_not_set':
      return { message: own.notAvailable };
  }
  const said = codeFlowError(error, step, language);
  return said.message === words.notAvailable ? { ...said, message: own.notAvailable } : said;
}
