import { describe, expect, it } from 'vitest';
import {
  isLogoutChallenge,
  isSignOutSetting,
  languageOfUiLocales,
  signOutModeOf,
} from './sign-out.js';

describe('the setting of what signing out of another application does', () => {
  it('is everything when left out', () => {
    expect(signOutModeOf(undefined, 'oac_1')).toBe('everything');
    expect(signOutModeOf({ clients: {} }, 'oac_1')).toBe('everything');
  });

  it('is one for all, or one for some applications by their client id', () => {
    expect(signOutModeOf('application', 'oac_1')).toBe('application');
    const setting = { default: 'everything', clients: { oac_2: 'application' } } as const;
    expect(signOutModeOf(setting, 'oac_2')).toBe('application');
    expect(signOutModeOf(setting, 'oac_1')).toBe('everything');
    // A request that names no Client has the setting of the rest.
    expect(signOutModeOf({ default: 'application', clients: {} }, undefined)).toBe('application');
  });

  it('takes nothing that a property of every object answers to', () => {
    expect(signOutModeOf({ clients: {} }, 'constructor')).toBe('everything');
  });

  it.each([
    'everything',
    'application',
    { clients: {} },
    { default: 'application', clients: { oac_01m: 'everything' } },
  ])('takes %j', (setting) => {
    expect(isSignOutSetting(setting)).toBe(true);
  });

  it.each([
    'all',
    '',
    null,
    ['everything'],
    {},
    { default: 'everything' },
    { default: 'all', clients: {} },
    { clients: { oac_1: 'all' } },
    { clients: { forum: 'application' } },
    { clients: { oac_: 'application' } },
    { clients: { 'oac_a/b': 'application' } },
    { clients: [] },
    { clients: {}, defualt: 'application' },
  ])('refuses %j', (setting) => {
    expect(isSignOutSetting(setting)).toBe(false);
  });
});

it('takes only what can be a challenge, since it goes into a path', () => {
  expect(isLogoutChallenge('ogc_0nQIGDcK-75X5_afB')).toBe(true);
  for (const value of ['ogc_', 'ogc_a/..', '..', 'flw_1', undefined, ['ogc_a', 'ogc_b']]) {
    expect(isLogoutChallenge(value)).toBe(false);
  }
});

it('takes the first language of `ui_locales` that the pages have', () => {
  expect(languageOfUiLocales('th-TH en')).toBe('th');
  expect(languageOfUiLocales('fr-CA EN-gb th')).toBe('en');
  expect(languageOfUiLocales('fr de')).toBeUndefined();
  expect(languageOfUiLocales('thai')).toBeUndefined();
  expect(languageOfUiLocales(undefined)).toBeUndefined();
});
