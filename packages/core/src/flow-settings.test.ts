import { describe, expect, it } from 'vitest';
import type { BrowserFlow } from './browser-flow.js';
import { settingsErrorOf, settingsFieldsOf, settingsMessages } from './flow-settings.js';
import type { TraitField } from './flow-traits.js';

type Field = BrowserFlow['methods'][number]['fields'][number];
type Trait = NonNullable<Field['trait']>;

const trait = (name: string, more: Partial<Trait> = {}, required = false): Field => ({
  name: `traits.${name}`,
  required,
  trait: { type: 'string', ...more },
});

const flow = (fields: Field[], more: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'settings',
  step: 'settings',
  methods: [{ method: 'traits', fields }],
  action: 'https://app.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  language: 'en',
  expires_at: '2026-12-29T00:00:00Z',
  ...more,
});

const one = (field: Field, value?: string, more: Partial<BrowserFlow> = {}): TraitField =>
  settingsFieldsOf(
    flow([field], {
      values: value === undefined ? {} : { [field.name]: value },
      ...more,
    }),
  )[0]!;

const options = (field: TraitField) => {
  if (field.control.kind !== 'select') throw new Error(`A ${field.control.kind}.`);
  return field.control.options.map(({ value, label }) => [value, label]);
};

it('draws no field where there is nothing to change', () => {
  expect(settingsFieldsOf(flow([], { methods: [] }))).toEqual([]);
  expect(settingsFieldsOf(flow([]))).toEqual([]);
});

it('shows what the person has, and no `default` of the schema', () => {
  const fields = settingsFieldsOf(
    flow([
      trait('size', { enum: ['S', 'M'], default: 'M' }),
      trait('news', { type: 'boolean', default: true }),
      trait('nick', { default: 'Addie' }),
      trait('age', { type: 'integer', default: 30 }),
    ]),
  );
  expect(fields.map(({ value }) => value)).toEqual(['', '', '', '']);
  expect(one(trait('age', { type: 'integer' }), '36').value).toBe('36');
});

describe('a boolean', () => {
  it('is a choice of yes and no, required or not', () => {
    for (const required of [false, true]) {
      const field = one(trait('news', { type: 'boolean' }, required), 'false');
      expect(options(field)).toEqual([
        ['true', 'Yes'],
        ['false', 'No'],
      ]);
      expect(field.value).toBe('false');
    }
  });

  it('offers what the schema takes, and keeps what is stored beside it', () => {
    const terms: Partial<Trait> = { type: 'boolean', enum: [true] };
    expect(options(one(trait('terms', terms)))).toEqual([['true', 'Yes']]);
    expect(options(one(trait('terms', terms), 'false'))).toEqual([
      ['true', 'Yes'],
      ['false', 'No'],
    ]);
  });
});

describe('a choice', () => {
  const size = trait('size', { enum: ['S', 'M'] });

  it('keeps a stored value that is no longer among the choices', () => {
    const field = one(size, 'XL');
    expect(options(field)).toEqual([
      ['S', 'S'],
      ['M', 'M'],
      ['XL', 'XL'],
    ]);
    expect(field.value).toBe('XL');
  });

  it('adds nothing where the value is among them, or there is none', () => {
    for (const value of ['S', '', undefined]) {
      expect(options(one(size, value))).toHaveLength(2);
    }
  });

  it('names a stored value with the words of the application', () => {
    const field = settingsFieldsOf(flow([size], { values: { 'traits.size': 'XL' } }), {
      size: { choices: { XL: 'Extra large' } },
    })[0]!;
    expect(options(field).at(-1)).toEqual(['XL', 'Extra large']);
  });
});

it('gives a date that may be emptied words for emptying it', () => {
  const date: Partial<Trait> = { format: 'date' };
  expect(one(trait('born', date)).clearLabel).toBe('Clear');
  expect(one(trait('born', date, true)).clearLabel).toBeUndefined();
  expect(one(trait('nick')).clearLabel).toBeUndefined();
});

describe('a refusal', () => {
  const fields = [trait('nick', { maxLength: 5 }), trait('born', { format: 'date' }, true)];
  const refusal = (
    error: BrowserFlow['error'],
    values: Record<string, string> = {},
    language: 'en' | 'th' = 'en',
  ) => {
    const refused = flow(fields, { values, language, ...(error ? { error } : {}) });
    return settingsErrorOf(refused, settingsFieldsOf(refused));
  };

  it('is nothing where there is none', () => {
    expect(refusal(undefined)).toEqual({});
  });

  it('is said under the field that it names', () => {
    expect(
      refusal({ code: 'invalid_traits', field: 'traits.nick' }, { 'traits.nick': 'Augusta' }),
    ).toEqual({ refused: { name: 'traits.nick', message: 'Use at most 5 characters' } });
    expect(
      refusal({ code: 'invalid_traits', field: 'traits.born' }, { 'traits.born': '' }),
    ).toEqual({ refused: { name: 'traits.born', message: 'Enter a full date' } });
  });

  it('is said above the form where no field of the page is named', () => {
    const said = settingsMessages.en.notSaved;
    expect(refusal({ code: 'invalid_traits' })).toEqual({ message: said });
    expect(refusal({ code: 'invalid_traits', field: 'traits.gone' })).toEqual({ message: said });
    expect(refusal({ code: 'something_new', field: 'traits.nick' })).toEqual({ message: said });
    expect(refusal({ code: 'invalid_traits' }, {}, 'th')).toEqual({
      message: settingsMessages.th.notSaved,
    });
  });

  it('says how long to wait', () => {
    expect(refusal({ code: 'rate_limited', retry_after_seconds: 30 }).message).toMatch(/30/);
  });
});

it('has words for every state in both languages', () => {
  const { en, th } = settingsMessages;
  expect(Object.keys(th)).toEqual(Object.keys(en));
  for (const words of Object.values(th)) expect(words).toMatch(/\p{Script=Thai}/u);
});
