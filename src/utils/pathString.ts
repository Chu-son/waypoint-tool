/**
 * Paths as strings, for the paths the OS dialogs and the backend hand to the frontend. Both separators are
 * accepted: Windows gives `C:\dir\file`, other systems `/dir/file`, and paths saved on one may be read on the other.
 */

const lastSeparator = (path: string) => Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));

/** The last part of `path` (the file name); the whole string when it has no separator. */
export function fileNameOf(path: string): string {
  return path.split(/[/\\]/).pop() || path;
}

/** Everything before the last separator; `path` itself when it has none. */
export function dirNameOf(path: string): string {
  const i = lastSeparator(path);
  return i > -1 ? path.substring(0, i) : path;
}

/** A Windows path: drive (`C:\`, `C:/`) or network share (`\\server\share`). */
export function isWindowsAbsolutePath(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path) || /^\\\\[^\\]/.test(path);
}

/** A POSIX absolute path (`/home/...`), which Windows would read as the root of the current drive. */
export function isPosixAbsolutePath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//');
}

/**
 * Whether `path` is an absolute path of the other kind of OS than the one running (`onWindows`): a project
 * saved on Linux and opened on Windows, or the other way round. Such a path cannot be used here — on Windows,
 * `/home/me/out` would silently become `C:\home\me\out`.
 */
export function isForeignAbsolutePath(path: string | null | undefined, onWindows: boolean): boolean {
  const p = (path ?? '').trim();
  if (!p) return false;
  return onWindows ? isPosixAbsolutePath(p) : isWindowsAbsolutePath(p);
}

/**
 * Whether two paths name the same file. Windows paths (by their form) compare without case and with either
 * separator, as Windows does; other paths compare exactly.
 */
export function isSamePath(a: string, b: string): boolean {
  if (isWindowsAbsolutePath(a) && isWindowsAbsolutePath(b)) {
    const norm = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
    return norm(a) === norm(b);
  }
  return a === b;
}

/** `path` written with the separator `like` uses (`\` for a Windows path), for showing to the user. */
export function toDisplayPath(path: string, like: string): string {
  return isWindowsAbsolutePath(like) ? path.replace(/\//g, '\\') : path;
}
