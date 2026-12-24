import type { PluginInstance, PluginSetting } from '../types/store';

/** Keep the first plugin for each id. */
export function dedupePluginsById(plugins: PluginInstance[]): PluginInstance[] {
  const seen = new Set<string>();
  return plugins.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

/**
 * Whether a plugin starts enabled when first registered. A preinstalled (bundled) plugin follows its
 * manifest's `default_enabled` and is disabled when that is unset, so the user opts in to it;
 * a plugin the user added always starts enabled.
 */
export function initialEnabled(plugin: PluginInstance): boolean {
  return plugin.is_builtin ? plugin.manifest.default_enabled === true : true;
}

/**
 * Add settings for scanned plugins that have none yet, after the existing ones, enabled as
 * `initialEnabled` says. Existing settings are kept as they are. Returns the same array when nothing was added.
 */
export function addSettingsForScannedPlugins(settings: PluginSetting[], scanned: PluginInstance[]): PluginSetting[] {
  const next = [...settings];
  for (const plugin of scanned) {
    if (next.some((s) => s.id === plugin.id)) continue;
    next.push({
      id: plugin.id,
      enabled: initialEnabled(plugin),
      order: next.length,
      isBuiltin: plugin.is_builtin,
      path: plugin.is_builtin ? undefined : plugin.folder_path,
    });
  }
  return next.length === settings.length ? settings : next;
}

/** Enable or disable the plugins with the given ids. Returns the same array when nothing changes. */
export function setPluginsEnabled(
  settings: PluginSetting[],
  ids: readonly string[],
  enabled: boolean,
): PluginSetting[] {
  const targets = new Set(ids);
  if (!settings.some((s) => targets.has(s.id) && s.enabled !== enabled)) return settings;
  return settings.map((s) => (targets.has(s.id) && s.enabled !== enabled ? { ...s, enabled } : s));
}

/**
 * Put every preinstalled plugin back to the enabled state its manifest declares (`initialEnabled`).
 * Settings of plugins that are not found, and of user plugins, are left alone.
 */
export function resetPreinstalledEnabled(
  settings: PluginSetting[],
  plugins: Record<string, PluginInstance>,
): PluginSetting[] {
  let changed = false;
  const next = settings.map((s) => {
    const plugin = plugins[s.id];
    if (!s.isBuiltin || !plugin) return s;
    const enabled = initialEnabled(plugin);
    if (s.enabled === enabled) return s;
    changed = true;
    return { ...s, enabled };
  });
  return changed ? next : settings;
}

/**
 * Swap a plugin with its neighbour (in `order`) among the plugins of the same kind (preinstalled or
 * added by the user), so moving never mixes the two lists. Returns the same array at either end.
 */
export function movePluginSetting(settings: PluginSetting[], id: string, direction: -1 | 1): PluginSetting[] {
  const self = settings.find((s) => s.id === id);
  if (!self) return settings;
  const peers = settings.filter((s) => s.isBuiltin === self.isBuiltin).sort((a, b) => a.order - b.order);
  const neighbour = peers[peers.indexOf(self) + direction];
  if (!neighbour) return settings;
  return settings
    .map((s) => {
      if (s === self) return { ...s, order: neighbour.order };
      if (s === neighbour) return { ...s, order: self.order };
      return s;
    })
    .sort((a, b) => a.order - b.order);
}

/**
 * Register custom (user folder) plugins: add or replace them in the plugin map and point their
 * settings at the folder. New plugins are appended enabled, after the existing ones.
 */
export function mergeCustomPlugins(
  plugins: Record<string, PluginInstance>,
  settings: PluginSetting[],
  added: PluginInstance[],
): { plugins: Record<string, PluginInstance>; settings: PluginSetting[] } {
  const nextPlugins = { ...plugins };
  const nextSettings = [...settings];
  for (const plugin of added) {
    nextPlugins[plugin.id] = plugin;
    const index = nextSettings.findIndex((s) => s.id === plugin.id);
    if (index >= 0) {
      nextSettings[index] = { ...nextSettings[index], path: plugin.folder_path };
    } else {
      nextSettings.push({
        id: plugin.id,
        path: plugin.folder_path,
        enabled: true,
        order: nextSettings.length,
        isBuiltin: false,
      });
    }
  }
  return { plugins: nextPlugins, settings: nextSettings };
}

/** Normalise a file-dialog result (path, list of paths, or `{ path }` objects) to a list of paths. */
export function toPathList(selected: unknown): string[] {
  const items = Array.isArray(selected) ? selected : [selected];
  return items
    .map((item) => (typeof item === 'string' ? item : (item as { path?: string } | null)?.path))
    .filter((p): p is string => !!p);
}
