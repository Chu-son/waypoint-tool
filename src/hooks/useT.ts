import { useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { resolveLanguage, systemLocale, type Language } from '../utils/i18n/language';
import { translate, type MessageKey, type MessageParams } from '../utils/i18n/translate';

/** The language the interface is shown in now. Re-renders the caller when it changes. */
export function useLanguage(): Language {
  return useAppStore((state) => resolveLanguage(state.language, systemLocale()));
}

/**
 * Interface text for components: `const t = useT(); t('settings.general.language')`. The component re-renders in
 * the new language when the setting changes. `t` changes identity with the language, so it is safe in deps lists.
 */
export function useT(): (key: MessageKey, params?: MessageParams) => string {
  const language = useLanguage();
  return useCallback((key: MessageKey, params?: MessageParams) => translate(language, key, params), [language]);
}
