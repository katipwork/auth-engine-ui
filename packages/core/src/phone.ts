import { asciiDigits } from './one-time-code.js';
import { phoneCountries, type PhoneCountry } from './phone-countries.js';

export type { PhoneCountry };

export const isPhoneCountry = (value: string): value is PhoneCountry =>
  (phoneCountries as readonly string[]).includes(value);

/** The numbering rules, which are loaded only where a number in a local form can be typed. */
export const loadNumbering = () => import('libphonenumber-js/min');

/** `+` and the digits as they are written: what needs no rules. auth-engine judges the number. */
function asWritten(written: string) {
  // "(0)" is how the digit for calls within a country is often written beside its code.
  const digits = written.replace('(0)', '').replace(/[^\d]/g, '');
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined;
}

/** A number as the rules read it, or `undefined` where they find none that could be one. */
async function byTheRules(written: string, defaultCountry: PhoneCountry) {
  const { parsePhoneNumberFromString } = await loadNumbering();
  const number = parsePhoneNumberFromString(written, { defaultCountry, extract: false });
  return number?.isPossible() ? number.number : undefined;
}

/**
 * A number as auth-engine takes it, `+` and digits, or `undefined` for what is none.
 *
 * With `defaultCountry`, the numbering rules read it: a number without `+` as one of that
 * country, and one with `+` by the rules of its own, which say whether a `0` after the country
 * code belongs to the number. A number with `+` is never refused for the rules' sake: where they
 * cannot be fetched or cannot read it, it is sent as written. Without `defaultCountry` nothing is
 * guessed and nothing is loaded.
 */
export async function toPhoneNumber(
  typed: string,
  defaultCountry?: PhoneCountry,
): Promise<string | undefined> {
  // NFKC makes a plus and brackets of full width the usual ones.
  const written = asciiDigits(typed.normalize('NFKC')).trim();
  // Only what numbers are written with, so that no number is picked out of other words.
  if (!/^\+?[\d\s\p{Pd}./()]+$/u.test(written)) return undefined;
  if (written.startsWith('+')) {
    const plain = asWritten(written);
    if (!defaultCountry) return plain;
    const read = await byTheRules(written, defaultCountry).catch(() => undefined);
    return read ?? plain;
  }
  return defaultCountry ? byTheRules(written, defaultCountry) : undefined;
}
