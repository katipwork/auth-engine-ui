// The steps of a settings flow, server side: what the account page draws.
import type {
  BrowserFlow,
  PhoneCountry,
  ProviderLooks,
  TraitWords,
} from '@katipwork/auth-engine-core';
import type { ReactNode } from 'react';
import type { Look } from './card.js';
import { Account } from './flow-account.js';
import { Reauthentication, ReauthenticationCode } from './flow-account-proof.js';
import { drawSecondStep } from './flow-second-steps.js';

/** What the `?flow=` of the page and the rest of its address say. */
interface Query {
  id: string;
  way: string | string[] | undefined;
  section: string | string[] | undefined;
  form: string | string[] | undefined;
}

export interface SettingsOptions {
  providers: ProviderLooks;
  traits: TraitWords | undefined;
  defaultCountry: PhoneCountry | undefined;
  timeZone: string | undefined;
}

/** The screen of a step of a settings flow, or nothing where the page does not know the step. */
export function drawSettingsStep(
  flow: BrowserFlow,
  look: Look,
  query: Query,
  { providers, traits, defaultCountry, timeZone }: SettingsOptions,
): ReactNode {
  switch (flow.step) {
    case 'settings':
      return (
        <Account
          flow={flow}
          look={look}
          query={query}
          traitWords={traits}
          defaultCountry={defaultCountry}
          providers={providers}
          timeZone={timeZone}
        />
      );
    case 'reauthentication':
      return <Reauthentication flow={flow} look={look} query={query} providers={providers} />;
    case 'reauthentication_code':
      return <ReauthenticationCode flow={flow} look={look} />;
    // The screens of a sign-in, with "Cancel" in the place of the way back to it.
    case 'enrolment':
    case 'recovery_codes':
    case 'identifier_code':
      return drawSecondStep(flow, look, query, defaultCountry, traits);
    default:
      return null;
  }
}
