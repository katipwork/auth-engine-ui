# @katipwork/auth-engine-tokens

While the version begins with 0, a minor version may change names.
`@katipwork/auth-engine-nextjs` brings this package.

Design tokens of the auth-engine sign-in pages: one source for colour, type, spacing, radius,
border, shadow, focus and motion, as CSS custom properties and as typed constants. It depends on
no framework.

## Use

```ts
import '@katipwork/auth-engine-tokens/tokens.css';
```

The components of [`auth-engine-nextjs`](https://github.com/katipwork/auth-engine-ui/tree/main/packages/nextjs) use the tokens in this way.

The roles exist inside an element that has the class `ae-root`, which the components put on their
outermost element. The stylesheet sets nothing on `html`, `body` or any other element, and does
not change the colour scheme of your page. Its rules are in the cascade layer `ae-tokens`.

## Change the look

Set properties in your own CSS, on `:root` or on any element around the component. No rebuild of
the library is needed.

```css
:root {
  --ae-color-primary: #2b3a8f;
  --ae-color-primary-dark: #aebcff;
  --ae-radius: 2px;
}
```

`--ae-color-primary` alone is enough for the button: its fill, its label and its hover colour. Links
and the focus outline need `--ae-color-primary-dark` too, as explained below.

**Colours.** `--ae-color-…` holds in light and in dark. `--ae-color-…-dark` replaces it in the
dark. That goes for every colour: a colour set without `-dark` is used in the dark as well, so
set both when you change a surface or a text colour.

**The primary colour.** `--ae-color-primary` alone gives a readable button in light and in dark:
its label turns black or white, whichever reads better (at least 4.5:1), and so does the hover
colour. Use an opaque colour.

The primary colour is also the colour of links and of the focus outline, on the surface. One
colour rarely reads well on both a white and a dark surface, so give both, as in the example above.

The library does not check the contrast of colours that you set, apart from the label on the
primary colour as described above. If you set `--ae-color-on-primary`, set
`--ae-color-on-primary-dark` too when your dark primary colour needs another label.

A pure black or white primary colour has a hover colour equal to itself; set
`--ae-color-primary-hover` there.

**Font.** The components have a font of their own, whatever the font of your page is:
`"Noto Sans Thai", "Noto Sans", system-ui, sans-serif`. `--ae-font-family` changes it. No font is
downloaded by these packages, so a machine without Noto Sans shows the font of its system.
Codes and the key of an authenticator app are in a monospaced font.

## Light and dark

The components are light, whatever the system of the visitor says. That is the default because
they sit in your page: on a page that has no dark mode, a dark card would look broken.

If your application has a dark mode, turn it on with `data-ae-theme`, on the element with `ae-root`
or on an element around it, such as `html`. To follow the system:

```html
<html data-ae-theme="system"></html>
```

| Value    | The components are              |
| -------- | ------------------------------- |
| none     | light                           |
| `light`  | light                           |
| `dark`   | dark                            |
| `system` | light or dark, as the system is |

The element itself wins over what is around it. Do not nest one choice inside another around the
component. An application with its own dark mode switch sets `light` or `dark` when it switches.

## Properties

| Set this                    | Light     | Dark      |
| --------------------------- | --------- | --------- |
| `--ae-color-page`           | `#eef1f0` | `#0f1413` |
| `--ae-color-surface`        | `#ffffff` | `#181e1d` |
| `--ae-color-sunken`         | `#e6ebe9` | `#232b29` |
| `--ae-color-text`           | `#17201e` | `#e8eeec` |
| `--ae-color-text-muted`     | `#55625e` | `#a3b0ac` |
| `--ae-color-line`           | `#cdd6d3` | `#36413e` |
| `--ae-color-control-border` | `#7b8985` | `#75847f` |
| `--ae-color-primary`        | `#0f5c4c` | `#7fd1b9` |
| `--ae-color-on-primary`     | `#ffffff` | `#06281f` |
| `--ae-color-primary-hover`  | mixed     | mixed     |
| `--ae-color-focus`          | primary   | primary   |
| `--ae-color-danger`         | `#a8261c` | `#ffaba1` |
| `--ae-color-danger-surface` | `#fcebe9` | `#3a1b18` |
| `--ae-color-info`           | `#1d4b73` | `#a9d0f0` |
| `--ae-color-info-surface`   | `#e8f0f7` | `#1b2a36` |

Each colour also has its `-dark` property.

| Set this                                              | Default                       |
| ----------------------------------------------------- | ----------------------------- |
| `--ae-font-family`                                    | Noto Sans, see above          |
| `--ae-font-size-text`, `-small`, `-heading`           | `1rem`, `0.9375rem`, `1.5rem` |
| `--ae-font-weight-text`, `-strong`                    | `400`, `600`                  |
| `--ae-line-height-text`, `-heading`                   | `1.6`, `1.35`                 |
| `--ae-space-label`, `-stack`, `-field`                | `6px`, `10px`, `16px`         |
| `--ae-space-section`, `-card`, `-card-narrow`         | `22px`, `32px`, `20px`        |
| `--ae-size-control` (lowest height), `-card` (widest) | `48px`, `420px`               |
| `--ae-size-logo` (height)                             | `44px`                        |
| `--ae-radius`                                         | `8px`                         |
| `--ae-radius-card`                                    | 1.75 × the radius             |
| `--ae-border-width`, `-invalid`                       | `1px`, `2px`                  |
| `--ae-shadow-card`                                    | `none`                        |
| `--ae-focus-width`, `-offset`                         | `3px`, `2px`                  |
| `--ae-motion-duration`, `-easing`                     | `120ms`, `ease`               |

Somebody who asked their system for less motion gets a duration of `0ms`, whatever is set.

Font sizes are in `rem`, so they follow the text size a user chose, and also a page that changes
the font size of `html`.

## For components

A component reads `--ae-role-…`, never the property that an application sets: `--ae-color-primary`
is set by the application, `--ae-role-color-primary` is what to paint with. The lint of this
repository refuses a literal colour, a set property and, from this package, anything but `vars`, `rootClass` and `themeAttribute` in a
component package.

The constants name the same things:

| Export           | Holds                                                                              |
| ---------------- | ---------------------------------------------------------------------------------- |
| `vars`           | what to write for each role: `vars.colorPrimary` is `var(--ae-role-color-primary)` |
| `roles`          | each role: the property to set, and its default where it is a value of its own     |
| `base`           | the values that the defaults are made of                                           |
| `rootClass`      | `ae-root`                                                                          |
| `themeAttribute` | `data-ae-theme`                                                                    |

`base` exists only in the constants. It is not a set of CSS properties.

## Browsers

Chrome and Edge 125, Firefox 128, Safari 18, or newer: the stylesheet uses `light-dark()` and
relative colours.

## Changing the tokens

`src/source.ts` is the one source. `tokens.css` is written from it and committed, and a test fails
when they differ. After a change, run `pnpm nx test @katipwork/auth-engine-tokens -u`.

Licence: Apache-2.0. See [the repository](https://github.com/katipwork/auth-engine-ui).
