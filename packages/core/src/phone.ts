import { asciiDigits } from './one-time-code.js';
import { phoneCountries, type PhoneCountry } from './phone-countries.js';

export type { PhoneCountry };

export const isPhoneCountry = (value: string): value is PhoneCountry =>
  (phoneCountries as readonly string[]).includes(value);

/** The numbering rules, which are loaded only where a number in a local form can be typed. */
export const loadNumbering = () => import('libphonenumber-js/min');

/**
 * A number as auth-engine takes it, `+` and digits, or `undefined` for what is none. A number
 * that starts with `+` needs no rules; one without it is read as a number of `defaultCountry`,
 * and nothing is guessed when there is none.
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
    // "(0)" is how the digit for calls within a country is often written beside its code.
    const digits = written.replace('(0)', '').replace(/[^\d]/g, '');
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : undefined;
  }
  if (!defaultCountry) return undefined;
  const { parsePhoneNumberFromString } = await loadNumbering();
  const number = parsePhoneNumberFromString(written, { defaultCountry, extract: false });
  return number?.isPossible() ? number.number : undefined;
}
