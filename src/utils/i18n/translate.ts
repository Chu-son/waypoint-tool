/**
 * Interface text lookup. This module does not import the store (slices call `t`), so the current language is held
 * here and kept in step with the store's `language` setting by `appStore`.
 *
 * - Components: `const t = useT()` (hooks/useT), which re-renders when the language changes.
 * - Text made once when something happens (notifications, dialogs, errors): `t(key)`.
 */
import { en } from './messages/en';
import { ja, type MessageKey } from './messages/ja';
import { resolveLanguage, systemLocale, type Language } from './language';

export type { MessageKey };
export type MessageParams = Record<string, string | number>;
/** `t` itself, or `useT()`'s: for helpers that build text for a component. */
export type Translate = (key: MessageKey, params?: MessageParams) => string;

const MESSAGES: Record<Language, Record<MessageKey, string>> = { ja, en };

let currentLanguage: Language = resolveLanguage('system', systemLocale());

export function getCurrentLanguage(): Language {
  return currentLanguage;
}

/** Sets the language `t` uses, and the document's `lang` (it decides which fonts the WebView uses for CJK). */
export function setCurrentLanguage(language: Language): void {
  currentLanguage = language;
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

/** Whether `key` is a message key: for keys built from data (`mode.annotationTool.${tool}`). */
export function isMessageKey(key: string): key is MessageKey {
  return Object.prototype.hasOwnProperty.call(ja, key);
}

/** The text for `key` in `language`, with each `{name}` replaced by `params.name` (left as is when not given). */
export function translate(language: Language, key: MessageKey, params?: MessageParams): string {
  const text = MESSAGES[language][key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** The text for `key` in the current language. */
export function t(key: MessageKey, params?: MessageParams): string {
  return translate(currentLanguage, key, params);
}
