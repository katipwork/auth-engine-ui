import { withoutParameters } from './query.js';

const name = 'token';
/** Far more than auth-engine writes. */
const longest = 256;

/** The token in the query of a link: exactly one. Anything else is not a link. */
export function resetTokenOf(query: { getAll(name: string): string[] }): string | undefined {
  const values = query.getAll(name);
  const [value] = values;
  return values.length === 1 && value && value.length <= longest ? value : undefined;
}

/** A query without any token, everything else written as it was. */
export function withoutResetToken(search: string): string {
  return withoutParameters(search, [name]);
}
