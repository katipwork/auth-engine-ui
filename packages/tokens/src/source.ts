// The one source of the tokens. tokens.css is written from it (css.ts) and the constants are
// read from it (index.ts).

/** Base values. Only roles refer to them; a component never does. */
export const base = {
  color: {
    white: '#ffffff',
    gray50: '#eef1f0',
    gray100: '#e8eeec',
    gray150: '#e6ebe9',
    gray200: '#cdd6d3',
    gray400: '#a3b0ac',
    gray500: '#7b8985',
    gray550: '#75847f',
    gray600: '#55625e',
    gray700: '#36413e',
    gray800: '#232b29',
    gray850: '#181e1d',
    gray900: '#17201e',
    gray950: '#0f1413',
    teal300: '#7fd1b9',
    teal800: '#0f5c4c',
    teal950: '#06281f',
    red50: '#fcebe9',
    red300: '#ffaba1',
    red700: '#a8261c',
    red950: '#3a1b18',
    blue50: '#e8f0f7',
    blue300: '#a9d0f0',
    blue800: '#1d4b73',
    blue950: '#1b2a36',
  },
  fontSize: { 100: '0.9375rem', 200: '1rem', 400: '1.5rem' },
  fontWeight: { regular: '400', semibold: '600' },
  lineHeight: { tight: '1.35', loose: '1.6' },
  space: { 150: '6px', 250: '10px', 400: '16px', 500: '20px', 550: '22px', 800: '32px' },
  fontFamily: { sans: '"Noto Sans Thai", "Noto Sans", system-ui, sans-serif' },
  size: { control: '48px', card: '420px', logo: '44px' },
  radius: { medium: '8px' },
  borderWidth: { thin: '1px', medium: '2px', thick: '3px' },
  shadow: { none: 'none' },
  duration: { fast: '120ms' },
  easing: { standard: 'ease' },
} as const;

const { color } = base;

/** A colour has a value for each of the two themes. */
const themed = <Name extends string>(name: Name, light: string, dark: string) => ({
  name,
  property: `--ae-${name}` as const,
  darkProperty: `--ae-${name}-dark` as const,
  light,
  dark,
});

/** A role with one value in both themes. */
const plain = <Name extends string, Value extends string>(name: Name, value: Value) => ({
  name,
  property: `--ae-${name}` as const,
  value,
});

/** Named roles, the only thing a component uses. */
export const roles = {
  colorPage: themed('color-page', color.gray50, color.gray950),
  colorSurface: themed('color-surface', color.white, color.gray850),
  colorSunken: themed('color-sunken', color.gray150, color.gray800),
  colorText: themed('color-text', color.gray900, color.gray100),
  colorTextMuted: themed('color-text-muted', color.gray600, color.gray400),
  colorLine: themed('color-line', color.gray200, color.gray700),
  colorControlBorder: themed('color-control-border', color.gray500, color.gray550),
  colorPrimary: themed('color-primary', color.teal800, color.teal300),
  colorOnPrimary: themed('color-on-primary', color.white, color.teal950),
  /** The primary colour with a little of the colour that moves it away from its label. */
  colorPrimaryHover: {
    name: 'color-primary-hover',
    property: '--ae-color-primary-hover',
    darkProperty: '--ae-color-primary-hover-dark',
    share: 0.88,
  } as const,
  /** The primary colour, unless it is set. */
  colorFocus: {
    name: 'color-focus',
    property: '--ae-color-focus',
    darkProperty: '--ae-color-focus-dark',
  } as const,
  colorDanger: themed('color-danger', color.red700, color.red300),
  colorDangerSurface: themed('color-danger-surface', color.red50, color.red950),
  colorInfo: themed('color-info', color.blue800, color.blue300),
  colorInfoSurface: themed('color-info-surface', color.blue50, color.blue950),

  fontFamily: plain('font-family', base.fontFamily.sans),
  fontSizeText: plain('font-size-text', base.fontSize[200]),
  fontSizeSmall: plain('font-size-small', base.fontSize[100]),
  fontSizeHeading: plain('font-size-heading', base.fontSize[400]),
  fontWeightText: plain('font-weight-text', base.fontWeight.regular),
  fontWeightStrong: plain('font-weight-strong', base.fontWeight.semibold),
  lineHeightText: plain('line-height-text', base.lineHeight.loose),
  lineHeightHeading: plain('line-height-heading', base.lineHeight.tight),

  spaceLabel: plain('space-label', base.space[150]),
  spaceStack: plain('space-stack', base.space[250]),
  spaceField: plain('space-field', base.space[400]),
  spaceSection: plain('space-section', base.space[550]),
  spaceCard: plain('space-card', base.space[800]),
  spaceCardNarrow: plain('space-card-narrow', base.space[500]),

  sizeControl: plain('size-control', base.size.control),
  sizeCard: plain('size-card', base.size.card),
  /** The height of the application's logo, whose proportions are its own. */
  sizeLogo: plain('size-logo', base.size.logo),

  radius: plain('radius', base.radius.medium),
  /** Follows the radius, so that one property changes both. */
  radiusCard: plain('radius-card', 'calc(var(--ae-role-radius) * 1.75)'),

  borderWidth: plain('border-width', base.borderWidth.thin),
  borderWidthInvalid: plain('border-width-invalid', base.borderWidth.medium),
  shadowCard: plain('shadow-card', base.shadow.none),
  focusWidth: plain('focus-width', base.borderWidth.thick),
  focusOffset: plain('focus-offset', base.borderWidth.medium),

  motionDuration: plain('motion-duration', base.duration.fast),
  motionEasing: plain('motion-easing', base.easing.standard),
};

/** The class that the outermost element of a component has. The roles exist inside it. */
export const rootClass = 'ae-root';

/** `light`, `dark` or `system` on that element or around it. Without it, the theme is light. */
export const themeAttribute = 'data-ae-theme';
