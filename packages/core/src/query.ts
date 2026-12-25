// The name of one piece of a query as a browser reads it, so that an escaped one is found too.
const nameOf = (piece: string) => {
  const name = piece.split('=', 1)[0]!.replaceAll('+', ' ');
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** A query without the parameters of these names, everything else written as it was. */
export function withoutParameters(search: string, names: readonly string[]): string {
  const left = search
    .replace(/^\?/, '')
    .split('&')
    .filter((piece) => !names.includes(nameOf(piece)))
    .join('&');
  return left ? `?${left}` : '';
}
