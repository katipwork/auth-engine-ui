// The fields of a Tenant's Traits in a Browser Flow. The schema is each Tenant's own: no field is
// known by its name here, and each is drawn by its `type`, `format` and `enum`. auth-engine judges
// what is posted, so the browser is told to refuse only what auth-engine would refuse too.
import type { BrowserFlow } from './browser-flow.js';
import { messages, type Language } from './messages.js';
import { settingsMessages } from './settings-messages.js';
import { traitMessages } from './trait-messages.js';

type Method = BrowserFlow['methods'][number];
type Field = Method['fields'][number];
type Trait = NonNullable<Field['trait']>;

/** Words of an application: one for both languages, or one for each that it has. */
export type TraitText = string | Partial<Record<Language, string>>;

/** How an application names the fields of Traits, by the name of the Trait. */
export type TraitWords = Record<
  string,
  {
    label?: TraitText | undefined;
    /** The line under the field, for that of the schema, or where the schema has none. */
    description?: TraitText | undefined;
    /** The values of an `enum`, as auth-engine tells them. */
    choices?: Record<string, TraitText> | undefined;
  }
>;

export type TraitControl =
  | {
      kind: 'input';
      type: 'text' | 'email' | 'url' | 'number' | 'date';
      min?: string;
      max?: string;
      step?: string;
      minLength?: number;
      pattern?: string;
      /**
       * Counted by a script, as JSON Schema counts them. No `maxLength`: an input counts an emoji
       * twice, and would cut short what auth-engine takes.
       */
      maxCharacters?: number;
    }
  | { kind: 'select'; options: { value: string; label: string }[] }
  | { kind: 'checkbox' };

/** What a page needs to draw one Trait, in the language of the flow. */
export interface TraitField {
  /** `traits.<name>`, as the form posts it. */
  name: string;
  label: string;
  required: boolean;
  /** The line under the field: that of the application, or of the schema. */
  description?: string;
  /** What this library says under a field of its own. */
  hint?: string;
  control: TraitControl;
  /** The first value. A ticked box has `on`. */
  value: string;
  /**
   * What is said where nothing was typed, and where what was typed is not accepted. Where `wrong`
   * is about the length, `other` is said of a value whose length is not at fault.
   */
  invalid: { empty: string; wrong: string; other?: string };
  /** The word of the button that empties a date, where the page of settings offers one. */
  clearLabel?: string;
}

const prefix = 'traits.';

// The name made readable: `first_name` and `firstName` as "First name".
function readable(name: string) {
  const words = name
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .split(/[\s_-]+/)
    .filter(Boolean)
    // An abbreviation stays as it is written.
    .map((word) => (/^\p{Lu}{2,}$/u.test(word) ? word : word.toLowerCase()))
    .join(' ');
  return words ? words[0]!.toUpperCase() + words.slice(1) : name;
}

const textIn = (text: TraitText | undefined, language: Language) =>
  typeof text === 'string' ? text : text?.[language];

const own = <Value>(of: Record<string, Value> | undefined, key: string) =>
  of && Object.hasOwn(of, key) ? of[key] : undefined;

/**
 * Whether a pattern may be given to an input, whose `pattern` has to match the whole value, where
 * that of JSON Schema matches a part.
 */
function wholeValue(pattern: string) {
  // Classes such as `[[:alpha:]]` are read by a browser as something else.
  if (!pattern.startsWith('^') || !pattern.endsWith('$') || pattern.includes('[:')) return false;
  let depth = 0;
  let inClass = false;
  let at = 0;
  for (; at < pattern.length - 1; at += 1) {
    const sign = pattern[at];
    if (sign === '\\') {
      at += 1;
      // A browser counts more signs as space than auth-engine does.
      if (pattern[at] === 's' || pattern[at] === 'S') return false;
    } else if (inClass) inClass = sign !== ']';
    else if (sign === '[') inClass = true;
    else if (sign === '(') depth += 1;
    else if (sign === ')') depth -= 1;
    // `^a|b$` anchors each branch at one end only.
    else if (sign === '|' && depth === 0) return false;
  }
  // Past the last sign: it was escaped.
  if (at !== pattern.length - 1) return false;
  try {
    // As a browser reads the attribute.
    new RegExp(`^(?:${pattern})$`, 'v');
    return true;
  } catch {
    return false;
  }
}

const nearly = (value: number) => Math.abs(value - Math.round(value)) < 1e-9;
const isMultiple = (value: number, of: number) => nearly(value / of);
// Without what a binary fraction adds, as in 0.1 * 3.
const written = (value: number) => String(Number(value.toPrecision(12)));

function numberControl({ type, minimum, maximum, multipleOf }: Trait, value: string): TraitControl {
  const step = multipleOf && multipleOf > 0 ? multipleOf : type === 'integer' ? 1 : undefined;
  // A browser counts its steps from `min`, and without one from the value that the field came
  // with. Every value that the schema takes has to be a whole number of steps from there.
  let min = minimum;
  if (step && min !== undefined && !isMultiple(min, step)) {
    min = Number(written(Math.ceil(min / step) * step));
  }
  const moved =
    step !== undefined && min === undefined && value !== '' && !isMultiple(Number(value), step);
  return {
    kind: 'input',
    type: 'number',
    step: step === undefined || moved ? 'any' : String(step),
    ...(min === undefined ? {} : { min: String(min) }),
    ...(maximum === undefined ? {} : { max: String(maximum) }),
  };
}

function stringControl({ format, minLength, maxLength, pattern }: Trait): TraitControl {
  // With the four digits of a year, where a browser would take six.
  if (format === 'date') return { kind: 'input', type: 'date', max: '9999-12-31' };
  return {
    kind: 'input',
    type: format === 'email' ? 'email' : format === 'uri' ? 'url' : 'text',
    ...(minLength ? { minLength } : {}),
    ...(maxLength === undefined ? {} : { maxCharacters: maxLength }),
    ...(pattern && wholeValue(pattern) ? { pattern } : {}),
  };
}

const allows = (trait: Trait, value: unknown) => !trait.enum || trait.enum.includes(value);

function controlOf(
  trait: Trait,
  required: boolean,
  value: string,
  language: Language,
  choices: Record<string, TraitText> | undefined,
  /**
   * The page shows what the person has: a box that is not ticked is not sent, and so changes
   * nothing, and a value that the schema no longer takes is still theirs.
   */
  stored: boolean,
): TraitControl {
  const words = traitMessages[language];
  const choice = (values: string[], unnamed: (one: string) => string): TraitControl => ({
    kind: 'select',
    options: (stored && value !== '' && !values.includes(value) ? [...values, value] : values).map(
      (one) => ({ value: one, label: textIn(own(choices, one), language) ?? unnamed(one) }),
    ),
  });
  if (trait.type === 'boolean') {
    // Terms to agree to, which have no "no".
    const onlyYes = allows(trait, true) && !allows(trait, false);
    if (!stored && (!required || onlyYes)) return { kind: 'checkbox' };
    return choice([true, false].filter((one) => allows(trait, one)).map(String), (one) =>
      one === 'true' ? words.yes : one === 'false' ? words.no : one,
    );
  }
  if (trait.enum) {
    // A field that is left empty gives nothing, so no value of its own may be empty.
    const values = trait.enum.map((one) => String(one)).filter((one) => one !== '');
    return choice(values, (one) => one);
  }
  return trait.type === 'string' ? stringControl(trait) : numberControl(trait, value);
}

function wrongOf(trait: Trait, control: TraitControl, language: Language) {
  const words = traitMessages[language];
  if (control.kind === 'select') return words.choose;
  if (control.kind === 'checkbox') return words.tick;
  if (control.type === 'date') return words.date;
  if (control.type === 'email') return messages[language].enterEmail;
  if (control.type === 'url') return words.url;
  if (trait.format === 'date-time') return words.dateTimeHint;
  const { minimum: least, maximum: most, multipleOf, minLength, maxLength } = trait;
  if (control.type === 'number') {
    const what = trait.type === 'integer' ? words.wholeNumber : words.number;
    const range =
      least !== undefined && most !== undefined
        ? words.between(String(least), String(most))
        : least !== undefined
          ? words.atLeast(String(least))
          : most !== undefined
            ? words.atMost(String(most))
            : '';
    return `${what}${range}${multipleOf ? words.steps(String(multipleOf)) : ''}`;
  }
  return minLength || maxLength !== undefined
    ? words.length(minLength || undefined, maxLength)
    : words.refused;
}

/**
 * Whether the form of this step has been posted, after which the `default`s of the schema are
 * not put back: a box that was left unticked sends nothing. A button that sends no field, such as
 * that of a provider, leaves nothing to keep.
 */
function posted({ step, error, values }: BrowserFlow) {
  if (Object.keys(values).some((name) => name.startsWith(prefix))) return true;
  if (!error) return false;
  // Only the first step of a sign-up has buttons beside the form that holds the fields.
  if (step !== 'sign_up') return true;
  const { field = '' } = error;
  return (
    ['email', 'password', 'phone'].includes(field) ||
    field.startsWith(prefix) ||
    Boolean(values['email'] || values['phone'])
  );
}

function firstValue(flow: BrowserFlow, { name, trait }: Field & { trait: Trait }) {
  const typed = own(flow.values, name);
  // In the setting-flow a `default` would look saved, and is not.
  const none = flow.kind === 'settings' || posted(flow) || trait.default === undefined;
  return typed ?? (none ? '' : String(trait.default));
}

function fieldOf(
  flow: BrowserFlow,
  field: Field & { trait: Trait },
  words: TraitWords,
): TraitField {
  const { language } = flow;
  const { name, required, trait } = field;
  const trimmed = name.slice(prefix.length);
  const named = own(words, trimmed);
  const given = firstValue(flow, field);
  const stored = flow.kind === 'settings';
  const control = controlOf(trait, required, given, language, named?.choices, stored);
  const clearable = stored && !required && control.kind === 'input' && control.type === 'date';
  // As a box or a choice sends it.
  const ticked = given === 'on' || given === 'true';
  const value = control.kind === 'checkbox' ? (ticked ? 'on' : '') : given;
  const messagesHere = traitMessages[language];
  const hint =
    control.kind === 'input' && trait.format === 'date-time' ? messagesHere.dateTimeHint : '';
  const description = textIn(named?.description, language) ?? trait.description;
  const wrong = wrongOf(trait, control, language);
  const empty =
    control.kind === 'select' || control.kind === 'checkbox' || control.type === 'date'
      ? wrong
      : messagesHere.missing;
  // The other controls have words of their own, which are not about a length.
  const byLength =
    control.kind === 'input' &&
    control.type === 'text' &&
    wrong !== messagesHere.dateTimeHint &&
    Boolean(control.minLength || control.maxCharacters !== undefined);
  return {
    name,
    label: textIn(named?.label, language) ?? (trait.title?.trim() || readable(trimmed)),
    required,
    ...(description ? { description } : {}),
    ...(hint ? { hint } : {}),
    control,
    value,
    invalid: { empty, wrong, ...(byLength ? { other: messagesHere.refused } : {}) },
    ...(clearable ? { clearLabel: settingsMessages[language].clear } : {}),
  };
}

const isTrait = (field: Field): field is Field & { trait: Trait } =>
  field.trait !== undefined && field.name.startsWith(prefix);

/**
 * The fields of Traits of one way of a flow, in the order of the flow. None where auth-engine
 * lists none, as before 0.6.0.
 */
export function traitFieldsOf(
  flow: BrowserFlow,
  way: Method['method'],
  words: TraitWords = {},
): TraitField[] {
  const method = flow.methods.find((one) => one.method === way);
  return (method?.fields ?? []).filter(isTrait).map((field) => fieldOf(flow, field, words));
}

/**
 * What was wrong with one of these fields. auth-engine says that a value is wrong and not why,
 * so what is said is taken from what is known of the field.
 */
export function traitErrorOf(
  { error, values }: BrowserFlow,
  fields: TraitField[],
): { name: string; message: string } | undefined {
  // `invalid_request` where a required box was posted unticked, and so not at all.
  if (error?.code !== 'invalid_traits' && error?.code !== 'invalid_request') return undefined;
  const field = fields.find(({ name }) => name === error.field);
  if (!field) return undefined;
  const { name, control, invalid } = field;
  const value = own(values, name);
  if (!value) return { name, message: invalid.empty };
  // As JSON Schema counts them.
  const length = [...value].length;
  const fits =
    control.kind === 'input' &&
    length >= (control.minLength ?? 0) &&
    length <= (control.maxCharacters ?? Infinity);
  return { name, message: (fits && invalid.other) || invalid.wrong };
}

/**
 * The flow without the ways that cannot register anybody under the Tenant's Traits Schema, and
 * the fields that no form can carry, where any way said that it is one of those.
 */
export function unavailableWaysOf(flow: BrowserFlow): {
  flow: BrowserFlow;
  fields: string[] | undefined;
} {
  const out = flow.methods.filter((method) => method.unavailable);
  if (out.length === 0) return { flow, fields: undefined };
  return {
    flow: { ...flow, methods: flow.methods.filter((method) => !method.unavailable) },
    fields: [...new Set(out.flatMap((method) => method.unavailable!.fields))],
  };
}
