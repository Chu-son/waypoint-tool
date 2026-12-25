/**
 * Whether the app runs on Windows, from the WebView's user agent (WebView2 says `Windows NT`).
 * `userAgent` is a parameter so tests can name the platform.
 */
export function isWindowsHost(
  userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): boolean {
  return /Windows/i.test(userAgent);
}
