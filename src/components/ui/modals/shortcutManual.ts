import { SHORTCUTS, SHORTCUT_KEY_WORDS } from './shortcutList';
import { ja } from '../../../utils/i18n/messages/ja';

/**
 * マニュアルの 18 章（docs/manual/18-shortcuts/README.md）に埋め込むショートカットの表を、アプリの一覧から作る。
 * `npm run docs:gen` が書き込み、src/docsManual.test.ts が最新かを確かめる。マニュアルは日本語だけなので ja の文言を使う。
 */
export const SHORTCUTS_BLOCK = 'shortcuts';

/** キー 1 つを Markdown にする。区切りの語（または・+）は地の文、それ以外はコード表記。 */
function renderKey(key: string): string {
  if (key === '+') return '+';
  const word = SHORTCUT_KEY_WORDS[key];
  if (key === 'or') return ja[word];
  return `\`${word ? ja[word] : key}\``;
}

const MODIFIERS = new Set(['Ctrl', 'Shift', 'Alt']);

/** キーの並び。修飾キーのすぐ後ろにキーが続くときは、本文と同じく ` + ` でつなぐ（`Ctrl` + `S`）。 */
function renderKeys(keys: readonly string[]): string {
  return keys
    .map((key, i) => {
      const next = keys[i + 1];
      const joined = MODIFIERS.has(key) && next !== undefined && next !== 'or' && next !== '+';
      return joined ? `${renderKey(key)} +` : renderKey(key);
    })
    .join(' ');
}

export function renderShortcutTable(): string {
  const rows = SHORTCUTS.map(({ action, keys }) => `| ${ja[`shortcuts.action.${action}`]} | ${renderKeys(keys)} |`);
  return ['| 操作 | キー |', '| --- | --- |', ...rows].join('\n');
}

const markers = (name: string) => [`<!-- ${name}:start -->`, `<!-- ${name}:end -->`] as const;

/** `<!-- name:start -->` と `<!-- name:end -->` のあいだを取り出す。印がなければ null。 */
export function readGeneratedBlock(markdown: string, name: string): string | null {
  const [start, end] = markers(name);
  const from = markdown.indexOf(start);
  const to = markdown.indexOf(end);
  if (from < 0 || to < from) return null;
  return markdown.slice(from + start.length, to).trim();
}

/** 印のあいだを body に置き換えた Markdown を返す。印がなければ例外。 */
export function replaceGeneratedBlock(markdown: string, name: string, body: string): string {
  const [start, end] = markers(name);
  const from = markdown.indexOf(start);
  const to = markdown.indexOf(end);
  if (from < 0 || to < from) throw new Error(`markers for "${name}" not found`);
  return `${markdown.slice(0, from + start.length)}\n${body}\n${markdown.slice(to)}`;
}
