import { expect, test } from 'vitest';
import { renderCss } from './css.js';
import { base, rootClass, roles, themeAttribute, vars } from './index.js';

const css = renderCss();
const names = Object.keys(roles) as (keyof typeof roles)[];

test('the committed stylesheet is what the source renders', async () => {
  // Fails when either side was changed alone. Running the test with -u writes the file.
  await expect(css).toMatchFileSnapshot('../tokens.css');
});

test('the stylesheet declares exactly the roles that the constants name', () => {
  const declared = [...css.matchAll(/^\s*(--ae-role-[a-z-]+):/gm)].map((match) => match[1]);
  const named = names.map((name) => vars[name].slice('var('.length, -1));

  expect([...new Set(declared)].sort()).toEqual(named.sort());
});

test('each role reads the property an application sets, and holds the default of the constants', () => {
  for (const name of names) {
    const role = roles[name];
    const line = css.split('\n').find((text) => text.includes(`--ae-role-${role.name}:`));

    expect(line).toContain(`var(${role.property}`);
    if ('darkProperty' in role) expect(line).toContain(`var(${role.darkProperty}`);
    const defaults =
      'light' in role ? [role.light, role.dark] : 'value' in role ? [role.value] : [];
    for (const value of defaults) {
      if (value !== undefined) expect(line).toContain(value);
    }
  }
});

test('every property has the one prefix', () => {
  for (const [property] of css.matchAll(/--[a-z][a-z-]*(?=\s*[:,)])/g)) {
    expect(property).toMatch(/^--ae-/);
  }
});

test('nothing is set outside the root of the library', () => {
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('{')
    .slice(0, -1)
    .map((chunk) => chunk.split(/[;}]/).pop()!.trim())
    .filter((selector) => !selector.startsWith('@'));

  expect(selectors.length).toBeGreaterThan(0);
  for (const selector of selectors.flatMap((list) => list.split(',\n'))) {
    expect(selector).toContain(`.${rootClass}`);
  }
  expect(css).toContain(`[${themeAttribute}='dark']`);
});

test('base values are part of the constants', () => {
  expect(base.color.teal800).toBe('#0f5c4c');
});
