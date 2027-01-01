const digit = /\p{Nd}/u;
const isDigit = (point: number) => digit.test(String.fromCodePoint(point));

/** The digits of other scripts, such as Thai ones, as 0 to 9. */
export const asciiDigits = (text: string) =>
  text.replace(/\p{Nd}/gu, (character) => {
    const point = character.codePointAt(0)!;
    // Unicode gives the digits of a script in a row from zero, and some rows stand side by side.
    let start = point;
    while (isDigit(start - 1)) start -= 1;
    return `${(point - start) % 10}`;
  });

/** A code of six digits from what was typed or pasted, spaces and hyphens and all. */
export function readCode(typed: string): string | undefined {
  const code = asciiDigits(typed).replace(/[\s\p{Pd}]/gu, '');
  return /^[0-9]{6}$/.test(code) ? code : undefined;
}

/**
 * A Recovery Code, `XXXXX-XXXXX-XXXXX` or an older one of ten characters, `XXXXX-XXXXX`, with or
 * without the hyphens and in either case.
 */
export function readRecoveryCode(typed: string): string | undefined {
  const code = asciiDigits(typed).replace(/[\s\p{Pd}]/gu, '');
  return /^(?:[A-Za-z0-9]{10}|[A-Za-z0-9]{15})$/.test(code) ? code : undefined;
}
