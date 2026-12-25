import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

// The colour that the browser paints, as it would be written in hex.
const paint = (locator: Locator, property: 'color' | 'backgroundColor' | 'outlineColor') =>
  locator.evaluate((element, name) => {
    const context = document.createElement('canvas').getContext('2d')!;
    context.fillStyle = getComputedStyle(element)[name];
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return `#${[r!, g!, b!].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }, property);

const contrast = (a: string, b: string) => {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((at) => {
      const v = parseInt(hex.slice(at, at + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
};

const parts = (page: Page, name: string) => {
  const card = page.getByRole('region', { name });
  return { card, button: card.getByRole('button'), input: card.getByRole('textbox') };
};

const look = async (page: Page, name: string) => {
  const { card, button } = parts(page, name);
  return {
    surface: await paint(card, 'backgroundColor'),
    text: await paint(card, 'color'),
    primary: await paint(button, 'backgroundColor'),
    onPrimary: await paint(button, 'color'),
    radius: await button.evaluate((element) => getComputedStyle(element).borderRadius),
    cardRadius: await card.evaluate((element) => getComputedStyle(element).borderRadius),
  };
};

const light = { surface: '#ffffff', text: '#17201e', primary: '#0f5c4c', onPrimary: '#ffffff' };
const dark = { surface: '#181e1d', text: '#e8eeec', primary: '#7fd1b9', onPrimary: '#06281f' };
const radii = { radius: '8px', cardRadius: '14px' };

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/');
});

for (const [scheme, expected] of [
  ['light', light],
  ['dark', dark],
] as const) {
  test(`the default look follows a ${scheme} system`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });

    expect(await look(page, 'Default look')).toEqual({ ...expected, ...radii });
  });
}

test('a few lines of CSS change the primary colour and the radius', async ({ page }) => {
  const changed = { radius: '2px', cardRadius: '3.5px' };

  expect(await look(page, 'Changed by the application')).toEqual({
    ...light,
    ...changed,
    primary: '#2b3a8f',
    onPrimary: '#ffffff',
  });

  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await look(page, 'Changed by the application')).toEqual({
    ...dark,
    ...changed,
    primary: '#aebcff',
    onPrimary: '#000000',
  });
});

test('the application switches the theme, around the root or on it', async ({ page }) => {
  const theme = (selector: string, value: string | null) =>
    page
      .locator(selector)
      .first()
      .evaluate((element, next) => {
        if (next === null) element.removeAttribute('data-ae-theme');
        else element.setAttribute('data-ae-theme', next);
      }, value);
  const surface = () => paint(parts(page, 'Default look').card, 'backgroundColor');

  await theme('html', 'dark');
  expect(await surface()).toBe(dark.surface);

  // The element itself wins over what is around it.
  await theme('.ae-root', 'light');
  expect(await surface()).toBe(light.surface);

  await page.emulateMedia({ colorScheme: 'dark' });
  await theme('html', 'light');
  await theme('.ae-root', null);
  expect(await surface()).toBe(light.surface);

  await theme('.ae-root', 'dark');
  expect(await surface()).toBe(dark.surface);
});

// Pale, dark and saturated colours, and greys on both sides of where the label turns.
const primaries = ['#f5d90a', '#1c1c1c', '#e5484d', '#0090ff', '#757575', '#767676', '#30a46c'];

for (const scheme of ['light', 'dark'] as const) {
  test(`one primary colour gives a readable button in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const { button } = parts(page, 'Default look');

    for (const primary of primaries) {
      // On :root, which is where an application would write it.
      const style = await page.addStyleTag({ content: `:root { --ae-color-primary: ${primary} }` });
      await page.mouse.move(0, 0);
      const label = await paint(button, 'color');
      expect(await paint(button, 'backgroundColor')).toBe(primary);
      expect(contrast(label, primary), primary).toBeGreaterThanOrEqual(4.5);

      await button.hover();
      const hover = await paint(button, 'backgroundColor');
      expect(hover, primary).not.toBe(primary);
      expect(contrast(label, hover), `${primary} on hover`).toBeGreaterThanOrEqual(4.5);
      await style.evaluate((element) => (element as HTMLStyleElement).remove());
    }
  });
}

test('hovering moves away from a label colour that the application chose', async ({ page }) => {
  const { button } = parts(page, 'Default look');

  // A black label on a middle grey, where the library would have chosen white.
  await page.addStyleTag({
    content: ':root { --ae-color-primary: #757575; --ae-color-on-primary: #000000 }',
  });
  const before = contrast('#000000', await paint(button, 'backgroundColor'));
  await button.hover();

  expect(contrast('#000000', await paint(button, 'backgroundColor'))).toBeGreaterThan(before);
});

test('the focus outline is 3px of the primary colour, 2px away', async ({ page }) => {
  const { input } = parts(page, 'Default look');
  await input.focus();

  expect(await paint(input, 'outlineColor')).toBe(light.primary);
  await expect(input).toHaveCSS('outline-width', '3px');
  await expect(input).toHaveCSS('outline-offset', '2px');
});

test('nothing changes on the page of the application', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });

  await expect(page.locator('html')).toHaveCSS('color-scheme', 'normal');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('the font of the application is inherited until its property is set', async ({ page }) => {
  const { card, button } = parts(page, 'Default look');

  await page.addStyleTag({ content: 'body { font-family: cursive }' });
  await expect(card).toHaveCSS('font-family', 'cursive');
  await expect(button).toHaveCSS('font-family', 'cursive');

  await page.addStyleTag({ content: ':root { --ae-font-family: monospace }' });
  await expect(card).toHaveCSS('font-family', 'monospace');
  await expect(button).toHaveCSS('font-family', 'monospace');
});

test('motion stops for somebody who asked for less of it', async ({ page }) => {
  const { button } = parts(page, 'Default look');
  await expect(button).toHaveCSS('transition-duration', '0s');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(button).toHaveCSS('transition-duration', '0.12s');
});

// The build of the example rewrites light-dark(). This is the stylesheet as it is written,
// which an application with a newer browser target gets.
test('the stylesheet works as written, without a build', async ({ page }) => {
  const tokens = readFileSync(new URL('../../packages/tokens/tokens.css', import.meta.url), 'utf8');
  await page.setContent(`
    <style>${tokens}
      button { color: var(--ae-role-color-on-primary); background: var(--ae-role-color-primary) }
      .brand { --ae-color-primary: #f5d90a }
    </style>
    <div class="ae-root"><button>Default</button></div>
    <div class="ae-root brand"><button>Changed</button></div>
  `);
  const painted = async (name: string) => {
    const button = page.getByRole('button', { name });
    return [await paint(button, 'backgroundColor'), await paint(button, 'color')];
  };

  expect(await painted('Default')).toEqual([light.primary, light.onPrimary]);
  expect(await painted('Changed')).toEqual(['#f5d90a', '#000000']);

  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await painted('Default')).toEqual([dark.primary, dark.onPrimary]);
  expect(await painted('Changed')).toEqual(['#f5d90a', '#000000']);

  await page.locator('html').evaluate((html) => html.setAttribute('data-ae-theme', 'light'));
  expect(await painted('Default')).toEqual([light.primary, light.onPrimary]);
});
