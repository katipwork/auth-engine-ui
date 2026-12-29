// The page of the setting-flow, in which a signed-in person changes their own Traits. Its fields
// are those of the sign-up, drawn with what the person has.
import { browserFlowErrorMessage, type BrowserFlow } from './browser-flow.js';
import { traitErrorOf, traitFieldsOf, type TraitField, type TraitWords } from './flow-traits.js';
import { settingsMessages } from './settings-messages.js';

export { settingsMessages, type SettingsMessages } from './settings-messages.js';

/** None where there is nothing that the person can change. */
export const settingsFieldsOf = (flow: BrowserFlow, words?: TraitWords): TraitField[] =>
  traitFieldsOf(flow, 'traits', words);

/**
 * What was wrong the last time: `refused` under one of the fields, or else `message` above the
 * form.
 */
export function settingsErrorOf(
  flow: BrowserFlow,
  fields: TraitField[],
): { refused?: { name: string; message: string }; message?: string } {
  const { error, language } = flow;
  if (!error) return {};
  const refused = traitErrorOf(flow, fields);
  if (refused) return { refused };
  return {
    message:
      error.code === 'rate_limited'
        ? browserFlowErrorMessage(error, language)
        : settingsMessages[language].notSaved,
  };
}
