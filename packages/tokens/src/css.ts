import { rootClass, roles, themeAttribute } from './source.js';

// Black or white by the relative luminance `y` of WCAG: from 0.179 up black has the higher
// contrast on a colour, and one of the two always reaches 4.5:1.
const blackOrWhite = (from: string, step: string) =>
  `color(from ${from} xyz-d65 calc(${step} * 0.9505) ${step} calc(${step} * 1.089))`;
/**
 * What reads on the colour: white on a dark one, black on a light one. Asked about a label, it
 * is the direction away from that label.
 */
const readableOn = (colour: string) => blackOrWhite(colour, 'clamp(0, (0.179 - y) * 100000, 1)');

const role = (name: string) => `var(--ae-role-${name})`;

// A property without "-dark" holds for both themes, and the one with it wins in the dark.
const inLight = (property: string, otherwise: string) => `var(${property}, ${otherwise})`;
const inDark = (property: string, darkProperty: string, otherwise: string) =>
  `var(${darkProperty}, ${inLight(property, otherwise)})`;

const pair = (
  { name, property, darkProperty }: { name: string; property: string; darkProperty: string },
  light: string,
  dark: string,
) =>
  `--ae-role-${name}: light-dark(${inLight(property, light)}, ` +
  `${inDark(property, darkProperty, dark)});`;

const primary = roles.colorPrimary;
const onPrimary = roles.colorOnPrimary;

// Declared only to be read by the role of the label. Each is invalid while the application has
// not set the primary colour, and the var() that reads it then takes the default.
const derived = [
  `--ae-derived-on-primary: ${readableOn(`var(${primary.property})`)};`,
  `--ae-derived-on-primary-dark: ${readableOn(`var(${primary.darkProperty}, var(${primary.property}))`)};`,
];

// The label as it is in each theme, however it came about.
const labelInLight = `var(--ae-derived-on-primary, ${onPrimary.light})`;
const labelInDark = `var(--ae-derived-on-primary-dark, ${onPrimary.dark})`;

const declaration = (entry: (typeof roles)[keyof typeof roles]): string => {
  if (entry === onPrimary) return pair(entry, labelInLight, labelInDark);
  if (entry === roles.colorPrimaryHover) {
    const hover = roles.colorPrimaryHover;
    const towards =
      `light-dark(${readableOn(inLight(onPrimary.property, labelInLight))}, ` +
      `${readableOn(inDark(onPrimary.property, onPrimary.darkProperty, labelInDark))})`;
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
const schemes = { light: 'light', dark: 'dark', system: 'light dark' };
type Theme = keyof typeof schemes;
const themes = Object.keys(schemes) as Theme[];
const theme = (selector: string, value: Theme) => [
  `  ${selector} {`,
  `    color-scheme: ${schemes[value]};`,
  '  }',
];
const around = (value: Theme) => `:where([${themeAttribute}='${value}']) ${root}`;
const on = (value: Theme) => `${root}:where([${themeAttribute}='${value}'])`;

export function renderCss(): string {
  return [
    '/* Written from src/source.ts: do not edit. `pnpm nx test @katipwork/auth-engine-tokens -u` writes it. */',
    '@layer ae-tokens {',
    `  ${root} {`,
    // Light unless asked: a dark component on a page that is only light looks broken.
    '    color-scheme: light;',
    ...derived.map((line) => `    ${line}`),
    ...Object.values(roles).map((entry) => `    ${declaration(entry)}`),
    '  }',
    '',
    // Around the root first and on it last, so that the element itself wins.
    ...themes.flatMap((value) => theme(around(value), value)),
    ...themes.flatMap((value) => theme(on(value), value)),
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
