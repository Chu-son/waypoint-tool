/** The parts of a key event `isBrowserCommandKey` looks at. */
export type KeyLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** Keys the WebView (WebView2 on Windows, WebKitGTK elsewhere) would act on itself, with Ctrl. */
const CTRL_BROWSER_KEYS = new Set(['r', 'p', 'f', 'u', 'j']);

/**
 * Whether the WebView itself would act on this key: reload (F5, Ctrl+R — losing unsaved work), print (Ctrl+P),
 * find in page (Ctrl+F, F3), view source (Ctrl+U), downloads (Ctrl+J), caret browsing (F7) and back / forward
 * (Alt+←/→, the browser keys). The app takes these keys so the page never does any of that.
 * Keys the app uses itself (Ctrl+Z, Ctrl+C, ...) and the UI size keys (Ctrl + = / - / 0) are not listed.
 */
export function isBrowserCommandKey(e: KeyLike): boolean {
  if (['F3', 'F5', 'F7', 'BrowserBack', 'BrowserForward', 'BrowserRefresh'].includes(e.key)) return true;
  if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return true;
  return (e.ctrlKey || e.metaKey) && !e.altKey && CTRL_BROWSER_KEYS.has(e.key.toLowerCase());
}
