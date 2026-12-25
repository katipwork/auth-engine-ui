/** What the link in a sign-in message carries, in the query of the Tenant's page. */
export interface SignInLink {
  challengeId: string;
  code: string;
}

const names = ['challenge_id', 'code'];
/** Far more than auth-engine writes. */
const longest = 256;

/** The link in a query: exactly one of each value. Anything else is not a link. */
export function signInLinkOf(query: { getAll(name: string): string[] }): SignInLink | undefined {
  const [challengeId, code] = names.map((name) => {
    const values = query.getAll(name);
    const [value] = values;
    return values.length === 1 && value && value.length <= longest ? value : undefined;
  });
  return challengeId && code ? { challengeId, code } : undefined;
}

// The name of one piece of a query as a browser reads it, so that an escaped one is found too.
const nameOf = (piece: string) => {
  const name = piece.split('=', 1)[0]!.replaceAll('+', ' ');
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** A query without the two values, everything else written as it was. */
export function withoutSignInLink(search: string): string {
  const left = search
    .replace(/^\?/, '')
    .split('&')
    .filter((piece) => !names.includes(nameOf(piece)))
    .join('&');
  return left ? `?${left}` : '';
}
