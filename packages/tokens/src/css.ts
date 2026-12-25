import { rootClass, roles, themeAttribute } from './source.js';

// The black or white that reads better on a colour. `y` is the relative luminance of WCAG, and
// from 0.179 up black has the higher contrast. One of the two always reaches 4.5:1. `toWhite`
// is that choice turned around.
const luminanceStep = 'clamp(0, (0.179 - y) * 100000, 1)';
const inverseStep = 'clamp(0, (y - 0.179) * 100000, 1)';
const blackOrWhite = (from: string, step: string) =>
  `color(from ${from} xyz-d65 calc(${step} * 0.9505) ${step} calc(${step} * 1.089))`;

const role = (name: string) => `var(--ae-role-${name})`;

// A property without "-dark" holds for both themes, and the one with it wins in the dark.
const pair = (
  { name, property, darkProperty }: { name: string; property: string; darkProperty: string },
  light: string,
  dark: string,
) =>
  `--ae-role-${name}: light-dark(var(${property}, ${light}), ` +
  `var(${darkProperty}, var(${property}, ${dark})));`;

const primary = roles.colorPrimary;
const primaryInLight = `var(${primary.property})`;
const primaryInDark = `var(${primary.darkProperty}, var(${primary.property}))`;

// Declared only to be read by the roles. Each is invalid while the application has not set the
// primary colour, and the var() that reads it then takes the default.
const derived = [
  `--ae-derived-on-primary: ${blackOrWhite(primaryInLight, luminanceStep)};`,
  `--ae-derived-on-primary-dark: ${blackOrWhite(primaryInDark, luminanceStep)};`,
  `--ae-derived-hover: ${blackOrWhite(primaryInLight, inverseStep)};`,
  `--ae-derived-hover-dark: ${blackOrWhite(primaryInDark, inverseStep)};`,
];

const declaration = (entry: (typeof roles)[keyof typeof roles]): string => {
  if (entry === roles.colorOnPrimary) {
    return pair(
      entry,
      `var(--ae-derived-on-primary, ${roles.colorOnPrimary.light})`,
      `var(--ae-derived-on-primary-dark, ${roles.colorOnPrimary.dark})`,
    );
  }
  if (entry === roles.colorPrimaryHover) {
    const hover = roles.colorPrimaryHover;
    const towards =
      `light-dark(var(--ae-derived-hover, ${role(roles.colorText.name)}), ` +
      `var(--ae-derived-hover-dark, ${role(roles.colorText.name)}))`;
    const mixed = `color-mix(in oklab, ${role(primary.name)} ${hover.share * 100}%, ${towards})`;
    return pair(hover, mixed, mixed);
  }
  if (entry === roles.colorFocus) {
    return pair(roles.colorFocus, role(primary.name), role(primary.name));
  }
  if ('light' in entry) return pair(entry, entry.light, entry.dark);
  if ('value' in entry) {
    const fallback = entry.value === undefined ? '' : `, ${entry.value}`;
    return `--ae-role-${entry.name}: var(${entry.property}${fallback});`;
  }
  throw new Error(`No declaration for the role ${entry.name}.`);
};

const root = `:where(.${rootClass})`;

// color-scheme is written out in each rule, never through a variable: a build that rewrites
// light-dark() for older browsers, as the one of Next.js does, reads only what is written.
const theme = (selector: string, value: 'light' | 'dark') => [
  `  ${selector} {`,
  `    color-scheme: ${value};`,
  '  }',
];
const around = (value: string) => `:where([${themeAttribute}='${value}']) ${root}`;
const on = (value: string) => `${root}:where([${themeAttribute}='${value}'])`;

export function renderCss(): string {
  return [
    '/* Written from src/source.ts: do not edit. `vitest run -u` in this package writes it. */',
    '@layer ae-tokens {',
    `  ${root} {`,
    '    color-scheme: light dark;',
    ...derived.map((line) => `    ${line}`),
    ...Object.values(roles).map((entry) => `    ${declaration(entry)}`),
    '  }',
    '',
    // Around the root first and on it last, so that the element itself wins.
    ...theme(around('light'), 'light'),
    ...theme(around('dark'), 'dark'),
    ...theme(on('light'), 'light'),
    ...theme(on('dark'), 'dark'),
    '',
    '  @media (prefers-reduced-motion: reduce) {',
    `    ${root} {`,
    `      --ae-role-${roles.motionDuration.name}: 0ms;`,
    '    }',
    '  }',
    '}',
    '',
  ].join('\n');
}
