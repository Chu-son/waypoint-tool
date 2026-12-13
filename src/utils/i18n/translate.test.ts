import { describe, expect, it } from 'vitest';
import { normalizeLanguageSetting, resolveLanguage } from './language';
import { translate } from './translate';

describe('resolveLanguage', () => {
  it.each([
    ['ja', 'en-US', 'ja'],
    ['en', 'ja-JP', 'en'],
    ['system', 'ja-JP', 'ja'],
    ['system', 'ja', 'ja'],
    ['system', 'JA-jp', 'ja'],
    ['system', 'en-US', 'en'],
    ['system', 'de-DE', 'en'],
    ['system', undefined, 'en'],
  ] as const)('%s with system locale %s shows %s', (setting, locale, expected) => {
    expect(resolveLanguage(setting, locale)).toBe(expected);
  });
});

describe('normalizeLanguageSetting', () => {
  it.each([
    ['ja', 'ja'],
    ['en', 'en'],
    ['system', 'system'],
    ['fr', 'system'],
    [undefined, 'system'],
    [42, 'system'],
  ])('%s → %s', (value, expected) => {
    expect(normalizeLanguageSetting(value)).toBe(expected);
  });
});

describe('translate', () => {
  it('gives the text of each language', () => {
    expect(translate('ja', 'settings.general.language')).toBe('表示言語');
    expect(translate('en', 'settings.general.language')).toBe('Language');
  });

  it('fills in parameters', () => {
    expect(translate('en', 'settings.general.languageSystem', { language: 'English' })).toBe('Follow system (English)');
    expect(translate('ja', 'settings.general.languageSystem', { language: '日本語' })).toBe(
      'システムに合わせる（日本語）',
    );
  });

  it('leaves a placeholder whose parameter is missing', () => {
    expect(translate('en', 'settings.general.languageSystem', {})).toBe('Follow system ({language})');
  });
});
