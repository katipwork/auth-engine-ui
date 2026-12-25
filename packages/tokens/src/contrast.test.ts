import { describe, expect, test } from 'vitest';
import { roles } from './index.js';

type Rgb = [number, number, number];
type Scheme = 'light' | 'dark';
type ColourRole = {
  [Name in keyof typeof roles]: Name extends `color${string}` ? Name : never;
}[keyof typeof roles];

const linear = (hex: string): Rgb => {
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
};

const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

const ratio = (a: Rgb, b: Rgb) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

// color-mix() in oklab of two opaque colours, as linear sRGB.
const toOklab = ([r, g, b]: Rgb): Rgb => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const fromOklab = ([L, a, b]: Rgb): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};
const mix = (a: Rgb, share: number, b: Rgb): Rgb => {
  const other = toOklab(b);
  return fromOklab(toOklab(a).map((v, i) => v * share + other[i]! * (1 - share)) as Rgb);
};

const colour = (name: ColourRole, scheme: Scheme): Rgb => {
  if (name === 'colorPrimaryHover') {
    // Away from the label: black for a light label, white for a dark one.
    const away = linear(
      luminance(colour('colorOnPrimary', scheme)) > 0.179 ? '#000000' : '#ffffff',
    );
    return mix(colour('colorPrimary', scheme), roles.colorPrimaryHover.share, away);
  }
  if (name === 'colorFocus') return colour('colorPrimary', scheme);
  return linear(roles[name][scheme]);
};

// WCAG 2.2: 4.5:1 for text (1.4.3), 3:1 for what shows a control or its state (1.4.11, 2.4.13).
const text: [ColourRole, ColourRole][] = [
  ['colorText', 'colorPage'],
  ['colorText', 'colorSurface'],
  ['colorText', 'colorSunken'],
  ['colorTextMuted', 'colorPage'],
  ['colorTextMuted', 'colorSurface'],
  ['colorTextMuted', 'colorSunken'],
  ['colorPrimary', 'colorSurface'],
  ['colorOnPrimary', 'colorPrimary'],
  ['colorOnPrimary', 'colorPrimaryHover'],
  ['colorDanger', 'colorDangerSurface'],
  ['colorDanger', 'colorSurface'],
  ['colorInfo', 'colorInfoSurface'],
];
const graphics: [ColourRole, ColourRole][] = [
  ['colorControlBorder', 'colorSurface'],
  ['colorDanger', 'colorSurface'],
  ['colorFocus', 'colorSurface'],
  ['colorFocus', 'colorPage'],
];

describe.each(['light', 'dark'] as const)('in %s', (scheme) => {
  test.each(text)('%s on %s reaches 4.5:1', (front, back) => {
    expect(ratio(colour(front, scheme), colour(back, scheme))).toBeGreaterThanOrEqual(4.5);
  });

  test.each(graphics)('%s on %s reaches 3:1', (front, back) => {
    expect(ratio(colour(front, scheme), colour(back, scheme))).toBeGreaterThanOrEqual(3);
  });
});
