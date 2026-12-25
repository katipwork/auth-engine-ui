import { roles } from './source.js';

export { base, rootClass, roles, themeAttribute } from './source.js';

type Role = keyof typeof roles;

/** What a component writes for each role. */
export const vars = Object.fromEntries(
  Object.entries(roles).map(([key, { name }]) => [key, `var(--ae-role-${name})`]),
) as { readonly [Key in Role]: `var(--ae-role-${(typeof roles)[Key]['name']})` };
