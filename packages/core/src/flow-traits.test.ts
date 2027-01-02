import { describe, expect, it } from 'vitest';
import type { BrowserFlow } from './browser-flow.js';
import {
  traitErrorOf,
  traitFieldsOf,
  unavailableWaysOf,
  type TraitField,
  type TraitWords,
} from './flow-traits.js';

type Field = BrowserFlow['methods'][number]['fields'][number];
type Trait = NonNullable<Field['trait']>;

const trait = (name: string, more: Partial<Trait> = {}, required = false): Field => ({
  name: `traits.${name}`,
  required,
  trait: { type: 'string', ...more },
});

const flow = (fields: Field[], more: Partial<BrowserFlow> = {}): BrowserFlow => ({
  kind: 'sign_up',
  step: 'sign_up',
  methods: [{ method: 'password', fields: [{ name: 'email', required: true }, ...fields] }],
  action: 'https://app.example/v1/tenants/tnt_a/browser/flows/flw_a',
  csrf_token: 'token',
  values: {},
  language: 'en',
  expires_at: '2026-12-26T00:00:00Z',
  ...more,
});

const one = (field: Field, more: Partial<BrowserFlow> = {}, words: TraitWords = {}): TraitField =>
  traitFieldsOf(flow([field], more), 'password', words)[0]!;

/** The attributes of an input. */
const input = (field: TraitField) => {
  if (field.control.kind !== 'input') throw new Error(`A ${field.control.kind}.`);
  return field.control;
};

it('draws nothing for a flow that lists no Traits', () => {
  expect(traitFieldsOf(flow([]), 'password')).toEqual([]);
  expect(traitFieldsOf(flow([trait('a')]), 'phone_code')).toEqual([]);
});

it('keeps the order of the flow, and says what is required', () => {
  const fields = traitFieldsOf(flow([trait('b', {}, true), trait('a')]), 'password');
  expect(fields.map(({ name, required }) => [name, required])).toEqual([
    ['traits.b', true],
    ['traits.a', false],
  ]);
});

describe('the label', () => {
  it('is the title of the schema, or the name made readable', () => {
    expect(one(trait('first_name', { title: 'Given name' })).label).toBe('Given name');
    expect(one(trait('first_name')).label).toBe('First name');
    expect(one(trait('shirtSize')).label).toBe('Shirt size');
    expect(one(trait('VAT-ID')).label).toBe('VAT ID');
    expect(one(trait('constructor')).label).toBe('Constructor');
  });

  it('is that of the application before them, by the language of the flow', () => {
    const words: TraitWords = { first_name: { label: { en: 'First', th: 'ชื่อ' } } };
    const field = trait('first_name', { title: 'Given name' });
    expect(one(field, {}, words).label).toBe('First');
    expect(one(field, { language: 'th' }, words).label).toBe('ชื่อ');
    expect(one(field, { language: 'th' }, { first_name: { label: 'Both' } }).label).toBe('Both');
    // Words for one language only leave the other to the schema.
    expect(one(field, { language: 'th' }, { first_name: { label: { en: 'x' } } }).label).toBe(
      'Given name',
    );
  });
});

describe('the line under a field', () => {
  const field = trait('size', { description: 'For the gift' });
  const th: TraitWords = { size: { description: { th: 'สำหรับของขวัญ' } } };

  it('is that of the application, by the language of the flow', () => {
    expect(one(field, { language: 'th' }, th).description).toBe('สำหรับของขวัญ');
    expect(one(field, {}, { size: { description: 'Both' } }).description).toBe('Both');
  });

  it('is else the description of the schema, or none', () => {
    expect(one(field, {}, th).description).toBe('For the gift');
    expect(one(trait('size'), {}, th).description).toBeUndefined();
  });

  it('is there where the schema has none', () => {
    expect(one(trait('size'), { language: 'th' }, th).description).toBe('สำหรับของขวัญ');
  });
});

describe('the control', () => {
  it('is an input by the format', () => {
    const typeOf = (more: Partial<Trait>) => input(one(trait('a', more))).type;
    expect(typeOf({})).toBe('text');
    expect(typeOf({ format: 'email' })).toBe('email');
    expect(typeOf({ format: 'uri' })).toBe('url');
    expect(typeOf({ format: 'uuid' })).toBe('text');
    expect(typeOf({ format: 'date' })).toBe('date');
    expect(typeOf({ format: 'date-time' })).toBe('text');
  });

  it('is a date with a year of four digits, and no line about it', () => {
    const field = trait('born', { format: 'date' });
    expect(input(one(field)).max).toBe('9999-12-31');
    expect(one(field, { language: 'th' }).hint).toBeUndefined();
  });

  it('says how a date and time is written', () => {
    const field = trait('at', { format: 'date-time' });
    expect(one(field).hint).toContain('YYYY-MM-DDTHH:MM:SS+07:00');
    expect(one(field, { language: 'th' }).hint).toContain('ค.ศ.');
  });

  it('is a choice of the values of an enum, named by the application', () => {
    const field = one(
      trait('size', { enum: ['S', 'M', ''] }),
      { language: 'th' },
      { size: { choices: { S: { th: 'เล็ก' }, XL: 'x' } } },
    );
    expect(field.control).toEqual({
      kind: 'select',
      options: [
        { value: 'S', label: 'เล็ก' },
        { value: 'M', label: 'M' },
      ],
    });
  });

  it('is a choice of numbers as they are written', () => {
    const field = one(trait('n', { type: 'number', enum: [1, 2.5] }));
    expect(field.control).toMatchObject({ options: [{ value: '1' }, { value: '2.5' }] });
  });

  it('is a tick box for a boolean, and yes or no where one is required', () => {
    expect(one(trait('news', { type: 'boolean' })).control.kind).toBe('checkbox');
    expect(one(trait('pet', { type: 'boolean' }, true)).control).toEqual({
      kind: 'select',
      options: [
        { value: 'true', label: 'Yes' },
        { value: 'false', label: 'No' },
      ],
    });
    expect(one(trait('terms', { type: 'boolean', enum: [true] }, true)).control.kind).toBe(
      'checkbox',
    );
  });
});

describe('a number', () => {
  const number = (more: Partial<Trait>, value?: string) =>
    input(
      one(trait('n', { type: 'number', ...more }), {
        values: value === undefined ? {} : { 'traits.n': value },
      }),
    );

  it('may be any, unless the schema says of which multiple', () => {
    expect(number({})).toMatchObject({ type: 'number', step: 'any' });
    expect(number({ minimum: 1.5, maximum: 9 })).toMatchObject({ min: '1.5', max: '9' });
    expect(number({ type: 'integer' }).step).toBe('1');
  });

  // The browser counts its steps from `min`, so that has to be a multiple itself.
  it('begins its steps at a multiple', () => {
    expect(number({ minimum: 3, multipleOf: 5 })).toMatchObject({ min: '5', step: '5' });
    expect(number({ minimum: 0.07, multipleOf: 0.01 })).toMatchObject({ min: '0.07' });
    expect(number({ minimum: 0.35, multipleOf: 0.1 }).min).toBe('0.4');
    expect(number({ type: 'integer', minimum: 1.5 }).min).toBe('2');
    expect(number({ minimum: -7, multipleOf: 5 }).min).toBe('-5');
  });

  // Without `min` the steps are counted from what the field holds.
  it('takes any where what is given back would move the steps', () => {
    expect(number({ type: 'integer' }, '2.5').step).toBe('any');
    expect(number({ multipleOf: 5 }, '7').step).toBe('any');
    expect(number({ multipleOf: 5 }, '10').step).toBe('5');
    expect(number({ type: 'integer', minimum: 0 }, '2.5').step).toBe('1');
  });
});

describe('a text', () => {
  const pattern = (value: string) => input(one(trait('a', { pattern: value }))).pattern;

  it('has its shortest length in the browser and counts the longest itself', () => {
    const control = input(one(trait('a', { minLength: 2, maxLength: 4 })));
    expect(control).toMatchObject({ minLength: 2, maxCharacters: 4 });
    expect(control).not.toHaveProperty('maxLength');
  });

  it('has a pattern that the browser reads as the schema does', () => {
    expect(pattern('^[A-Z]{3}$')).toBe('^[A-Z]{3}$');
    expect(pattern('^(a|b)$')).toBe('^(a|b)$');
    expect(pattern('^[\\|]$')).toBe('^[\\|]$');
  });

  it('has none where the browser would refuse more than auth-engine does', () => {
    // Not anchored at both ends.
    expect(pattern('[A-Z]')).toBeUndefined();
    expect(pattern('^a')).toBeUndefined();
    expect(pattern('^a\\$')).toBeUndefined();
    // Anchored for one branch only.
    expect(pattern('^a|b$')).toBeUndefined();
    // Read otherwise by the browser.
    expect(pattern('^[[:alpha:]]+$')).toBeUndefined();
    // `\s` is more signs in the browser.
    expect(pattern('^\\S+$')).toBeUndefined();
    expect(pattern('^[\\s-]+$')).toBeUndefined();
    // Not read by it at all.
    expect(pattern('^(?P<x>a)$')).toBeUndefined();
    expect(pattern('^[a-z-_]+$')).toBeUndefined();
  });
});

describe('the first value', () => {
  const posted = { tried: 'password' as const, error: { code: 'password_too_short' } };

  it('is the default before anything was posted, and then what was typed', () => {
    const field = trait('a', { default: 'x' });
    expect(one(field).value).toBe('x');
    expect(one(field, { values: { email: 'a@b.example' } }).value).toBe('x');
    expect(one(field, { values: { 'traits.a': 'y' } }).value).toBe('y');
    expect(one(field, posted).value).toBe('');
    expect(one(field, { values: { 'traits.other': '1' } }).value).toBe('');
    // A button of a provider posts no field.
    expect(one(field, { tried: 'provider', error: { code: 'access_denied' } }).value).toBe('x');
    // A form that was refused, or left for a code, and left the field empty.
    expect(one(field, { tried: 'password', error: { code: 'rate_limited' } }).value).toBe('');
    expect(one(field, { tried: 'email_code' }).value).toBe('');
    expect(one(trait('n', { type: 'number', default: 0 })).value).toBe('0');
  });

  it('is not put back at the step `traits`, whose one form was posted', () => {
    const field = trait('news', { type: 'boolean', default: true });
    expect(one(field, { step: 'traits' }).value).toBe('on');
    expect(one(field, { step: 'traits', tried: 'traits', error: { code: 'rate_limited' } }).value).toBe(
      '',
    );
  });

  it('ticks a box by what a box or a choice sends', () => {
    const field = trait('news', { type: 'boolean', default: true });
    expect(one(field).value).toBe('on');
    expect(one(field, posted).value).toBe('');
    expect(one(field, { values: { 'traits.news': 'true' } }).value).toBe('on');
    expect(one(trait('pet', { type: 'boolean', default: false }, true)).value).toBe('false');
  });
});

describe('what was wrong with a field', () => {
  const said = (field: Field, value: string | undefined, more: Partial<BrowserFlow> = {}) => {
    const answered = flow([field], {
      values: value === undefined ? {} : { [field.name]: value },
      error: { code: 'invalid_traits', field: field.name },
      ...more,
    });
    return traitErrorOf(answered, traitFieldsOf(answered, 'password'))?.message;
  };

  it('says something helpful from what is known of the field', () => {
    const age = trait('age', { type: 'integer', minimum: 13, maximum: 120 });
    expect(said(age, '2')).toBe('Enter a whole number from 13 to 120');
    expect(said(trait('n', { type: 'number', minimum: 1 }), '0')).toBe('Enter a number, 1 or more');
    expect(said(trait('n', { type: 'number', multipleOf: 5 }), '7')).toBe(
      'Enter a number in steps of 5',
    );
    expect(said(trait('born', { format: 'date' }), '2000-01-01')).toBe('Enter a full date');
    expect(said(trait('born', { format: 'date' }), '2000-01-01', { language: 'th' })).toBe(
      'ใส่วันที่ให้ครบ',
    );
    expect(said(trait('size', { enum: ['S'] }), 'L')).toBe('Choose one from the list');
    expect(said(trait('a', { minLength: 2, maxLength: 4 }), 'abcde')).toBe('Use 2 to 4 characters');
    expect(said(trait('a', { pattern: 'x' }), 'y')).toBe(
      'This was not accepted. Check it and try again',
    );
  });

  it('does not speak of the length where that is not at fault', () => {
    const code = trait('code', { minLength: 2, maxLength: 4, pattern: '^[a-z]+$' });
    expect(said(code, '12')).toBe('This was not accepted. Check it and try again');
    // An emoji is one character.
    expect(said(code, '😀😀😀')).toBe('This was not accepted. Check it and try again');
    expect(said(code, 'a')).toBe('Use 2 to 4 characters');
  });

  it('says that it is missing where nothing was typed', () => {
    expect(said(trait('a', {}, true), undefined)).toBe('Fill in this field');
    expect(said(trait('born', { format: 'date' }, true), undefined)).toBe('Enter a full date');
    expect(said(trait('size', { enum: ['S'] }, true), undefined)).toBe('Choose one from the list');
    const terms = trait('terms', { type: 'boolean', enum: [true] }, true);
    // auth-engine answers so where a required box sent nothing.
    expect(said(terms, undefined, { error: { code: 'invalid_request', field: terms.name } })).toBe(
      'Tick this box to go on',
    );
  });

  it('says nothing of another field or another error', () => {
    const field = trait('a');
    expect(said(field, 'x', { error: { code: 'invalid_traits' } })).toBeUndefined();
    expect(said(field, 'x', { error: { code: 'invalid_traits', field: 'traits.b' } })).toBe(
      undefined,
    );
    expect(said(field, 'x', { error: { code: 'rate_limited', field: field.name } })).toBe(
      undefined,
    );
  });
});

describe('a way that cannot register anybody', () => {
  it('is taken out, and what has no field is named', () => {
    const answered = flow([], {
      methods: [
        { method: 'password', fields: [], unavailable: { fields: ['traits.tags'] } },
        { method: 'email_code', fields: [], unavailable: { fields: ['traits.tags'] } },
        { method: 'provider', fields: [] },
      ],
    });
    const { flow: left, fields } = unavailableWaysOf(answered);
    expect(left.methods.map(({ method }) => method)).toEqual(['provider']);
    expect(fields).toEqual(['traits.tags']);
  });

  it('is none where no way says so', () => {
    const answered = flow([]);
    expect(unavailableWaysOf(answered)).toEqual({ flow: answered, fields: undefined });
  });
});
