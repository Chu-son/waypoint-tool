/**
 * User flows for adding custom plugins from the file system (Settings > Plugins).
 */
import { BackendAPI, DialogAPI } from '../api';
import { useAppStore } from '../stores/appStore';
import type { PluginInstance } from '../types/store';
import { dedupePluginsById, mergeCustomPlugins, toPathList } from '../utils/pluginRegistry';
import { notify } from './notify';
import { t } from '../utils/i18n/translate';

function confirmUntrustedCode(): Promise<boolean> {
  return DialogAPI.ask(t('pluginImport.securityWarning'), { title: t('pluginImport.securityTitle'), kind: 'warning' });
}

function registerCustomPlugins(added: PluginInstance[]) {
  const { plugins, pluginSettings, setPlugins, setPluginSettings } = useAppStore.getState();
  const merged = mergeCustomPlugins(plugins, pluginSettings, added);
  setPlugins(merged.plugins);
  setPluginSettings(merged.settings);
}

/**
 * Ask for one or more folders and import every plugin found in them (a plugin folder itself, or a
 * parent folder containing several plugins).
 *
 * @returns whether any plugin was imported (false when cancelled, nothing was found or loading failed).
 */
export async function importPluginFolders(defaultPath?: string | null): Promise<boolean> {
  if (!(await confirmUntrustedCode())) return false;
  try {
    const targetPaths = toPathList(
      await DialogAPI.open({ multiple: true, directory: true, defaultPath: defaultPath || undefined }),
    );
    if (targetPaths.length === 0) return false;

    const scanned: PluginInstance[] = [];
    for (const path of targetPaths) {
      try {
        scanned.push(...(await BackendAPI.scanCustomPlugins(path)));
      } catch (scanErr) {
        console.warn(`Failed to scan plugins at ${path}:`, scanErr);
        if (targetPaths.length === 1) throw scanErr;
      }
    }

    const found = dedupePluginsById(scanned);
    if (found.length === 0) {
      void notify(t('pluginImport.notFound'));
      return false;
    }

    registerCustomPlugins(found);

    if (found.length === 1) {
      void notify(t('pluginImport.importedOne', { name: found[0].manifest?.name || found[0].id }));
    } else {
      const names = found.map((p) => p.manifest?.name || p.id).join(', ');
      void notify(t('pluginImport.importedMany', { count: found.length, names }));
    }
    return true;
  } catch (err) {
    console.error('Failed to load custom plugin:', err);
    void notify(t('common.errorDetail', { message: t('pluginImport.loadFailed'), error: String(err) }));
    return false;
  }
}

/** Ask for a folder and a name, then create a new plugin skeleton there and register it. */
export async function scaffoldNewPlugin(defaultPath?: string | null): Promise<void> {
  if (!(await confirmUntrustedCode())) return;
  try {
    const [targetDir] = toPathList(
      await DialogAPI.open({ multiple: false, directory: true, defaultPath: defaultPath || undefined }),
    );
    if (!targetDir) return;

    // eslint-disable-next-line no-alert -- no native text-input dialog is available yet
    const pluginName = window.prompt(t('pluginImport.namePrompt', { dir: targetDir }))?.trim();
    if (!pluginName) return;

    const newPlugin = await BackendAPI.scaffoldPlugin(pluginName, targetDir);
    registerCustomPlugins([newPlugin]);
    void notify(t('pluginImport.created', { name: pluginName, path: newPlugin.folder_path }));
  } catch (err) {
    console.error('Failed to scaffold plugin:', err);
    void notify(t('common.errorDetail', { message: t('pluginImport.createFailed'), error: String(err) }));
  }
}
