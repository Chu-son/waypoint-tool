import type { PluginInstance, PluginSetting } from '../types/store';

/**
 * The Python interpreter to run `plugin` with: its per-plugin override (Python plugins and
 * shared Python libraries only), otherwise the global interpreter, otherwise `''` — automatic: the
 * backend picks the interpreter for the OS (on Windows the bundled Python, then `python` / the py launcher;
 * elsewhere `python3`), see `src-tauri/src/plugins/python_env.rs`.
 */
export function resolvePythonPath(
  plugin: Pick<PluginInstance, 'id' | 'manifest'>,
  pluginSettings: PluginSetting[],
  globalPythonPath: string | null | undefined,
): string {
  const usesPython = plugin.manifest.type === 'python' || plugin.manifest.type === 'python_library';
  const override = usesPython ? pluginSettings.find((s) => s.id === plugin.id)?.pythonOverridePath?.trim() : undefined;
  return override || globalPythonPath?.trim() || '';
}

/**
 * Whether `path` is a Microsoft Store "app execution alias" (`...\Microsoft\WindowsApps\python.exe`).
 * Without the Store's Python it only opens the Store; with it, the Store's sandbox redirects what Python
 * writes to the temp folder, so plugins may not work. The settings show a warning for such a path.
 */
export function isStorePythonAlias(path: string | null | undefined): boolean {
  return (path ?? '').replace(/\//g, '\\').toLowerCase().includes('\\windowsapps\\');
}
