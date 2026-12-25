// The rule of the repository that refuses a literal colour in a component package, run
// through the real configuration.
import { ESLint } from 'eslint';
import { describe, expect, test } from 'vitest';

const eslint = new ESLint();

const refusals = async (file: string, code: string) => {
  const [result] = await eslint.lintText(code, { filePath: `../nextjs/src/${file}` });
  return result!.messages.filter((message) => message.ruleId?.startsWith('tokens/'));
};

describe('a component package', () => {
  test.each([
    ['a hex colour', 'a { color: #0f5c4c; }'],
    ['a short hex colour', 'a { border: 1px solid #FFF; }'],
    ['a named colour', 'a { background: white; }'],
    ['a colour function', 'a { color: rgb(0 0 0 / 50%); }'],
    ['a colour inside light-dark', 'a { color: light-dark(black, var(--x)); }'],
    ['a fallback', 'a { color: var(--ae-role-color-text, #000); }'],
    ['a fallback by name', 'a { color: var(--ae-role-color-text, red); }'],
    ['a value of its own property', ':root { --mine: oklch(50% 0.1 200); }'],
    ['the property an application sets', 'a { color: var(--ae-color-primary); }'],
  ])('refuses %s in CSS', async (_, code) => {
    expect(await refusals('a.css', code)).not.toEqual([]);
  });

  test('accepts roles, keywords and system colours in CSS', async () => {
    const code = `
      #add { color: var(--ae-role-color-text); background: transparent; }
      a { border-color: currentColor; outline-color: Highlight; white-space: nowrap; }
      b { background: color-mix(in oklab, var(--ae-role-color-primary) 88%, transparent); }
      c { font-family: Tan; animation-name: gold; }
    `;

    expect(await refusals('a.css', code)).toEqual([]);
  });

  test.each([
    ['a hex colour', "export const a = '#0f5c4c';"],
    ['a colour function', "export const a = 'hsl(0 0% 0%)';"],
    ['a named colour in a style', "export const a = { color: 'red' };"],
    ['a named colour in a JSX attribute', 'export const a = <path fill="white" />;'],
    ['a colour in a template', 'export const a = (w: number) => `${w}px solid #000000`;'],
    [
      'a named colour in a choice',
      "export const a = (b: boolean) => ({ color: b ? 'red' : vars.x });",
    ],
    ['a named colour in braces', "export const a = <path fill={'white'} />;"],
    [
      'a named colour that is assigned',
      "export const a = (e: HTMLElement) => (e.style.color = 'red');",
    ],
    ['a named colour with a type', "export const a = { color: 'red' as const };"],
    ['the roles themselves', "import { roles } from '@katipwork/auth-engine-tokens';"],
    ['everything of the tokens', "export * from '@katipwork/auth-engine-tokens';"],
    ['the tokens loaded later', "export const a = () => import('@katipwork/auth-engine-tokens');"],
    ['the base values', "export { base } from '@katipwork/auth-engine-tokens';"],
    ['an import of the base values', "import { base } from '@katipwork/auth-engine-tokens';"],
  ])('refuses %s in TypeScript', async (_, code) => {
    expect(await refusals('a.tsx', code)).not.toEqual([]);
  });

  test('accepts roles, anchors and words in TypeScript', async () => {
    const code = `
      import { vars } from '@katipwork/auth-engine-tokens';
      export const a = { color: vars.colorText, whiteSpace: 'nowrap' };
      export const b = <a href="#add">Read the red notice</a>;
      export const c = <a href={'#add'}>Add</a>;
      export const d = <path fill="url(#fade)" />;
    `;

    expect(await refusals('a.tsx', code)).toEqual([]);
  });
});
