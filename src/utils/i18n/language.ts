/** The languages the interface is translated into. */
export const LANGUAGES = ['ja', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** The user's choice: a language, or follow the operating system. */
export type LanguageSetting = 'system' | Language;

export const DEFAULT_LANGUAGE_SETTING: LanguageSetting = 'system';

/** Each language's name in itself, so it can be found whatever the current language is. */
export const LANGUAGE_NATIVE_NAMES: Record<Language, string> = {
  ja: '日本語',
  en: 'English',
};

/** A known setting for `value`; anything else follows the system. */
export function normalizeLanguageSetting(value: unknown): LanguageSetting {
  return value === 'ja' || value === 'en' ? value : 'system';
}

/** The language a setting shows: `'system'` follows the OS locale (Japanese for `ja*`, English otherwise). */
export function resolveLanguage(setting: LanguageSetting, systemLocale: string | undefined): Language {
  if (setting !== 'system') return setting;
  return systemLocale?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

/** The OS locale as the WebView reports it. */
export function systemLocale(): string | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator.language;
}
