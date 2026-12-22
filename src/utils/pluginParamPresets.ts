import type { OptionDef, OptionValue } from '../types/options';
import type { PluginManifest, PluginParamPreset } from '../types/plugin';

type ManifestParams = Pick<PluginManifest, 'inputs' | 'properties'>;

/** The values the inspector starts with when nothing was remembered: the manifest's `default`s. */
export function defaultPluginParams(manifest: ManifestParams): Record<string, any> {
  const params: Record<string, any> = {};
  (manifest.inputs || []).forEach((inp) => {
    const key = inp.name || inp.id;
    if (key) params[key] = inp.default ?? '';
  });
  (manifest.properties || []).forEach((prop) => {
    if (prop.name) params[prop.name] = prop.default ?? '';
  });
  return params;
}

/** The choices of a property shown as a dropdown (`options` or `enum_values`), as plain values. */
function choicesOf(prop: OptionDef): string[] | null {
  const raw = (prop as { options?: unknown }).options ?? prop.enum_values;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  return raw.map((opt) => (typeof opt === 'string' ? opt : (opt as { value: string }).value));
}

/** Whether a remembered value can still be used for the property as the manifest now defines it. */
function fitsProperty(prop: OptionDef, value: unknown): boolean {
  if (value === undefined || value === '') return false;
  const choices = choicesOf(prop);
  if (choices) return typeof value === 'string' && choices.includes(value);
  switch (prop.type as string) {
    case 'integer':
      return Number.isInteger(value);
    case 'float':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'string':
    case 'color':
      return typeof value === 'string';
    default:
      return true;
  }
}

/**
 * The values the inspector starts with: the manifest's defaults, with the remembered properties on top.
 * A remembered value is dropped when the plugin no longer has that property, or when it no longer fits the
 * property (another type, a choice that was removed), so an updated plugin never starts with a value it rejects.
 */
export function resolvePluginParams(
  manifest: ManifestParams,
  preset: PluginParamPreset | undefined,
): Record<string, any> {
  const params = defaultPluginParams(manifest);
  if (!preset) return params;
  (manifest.properties || []).forEach((prop) => {
    if (prop.name && fitsProperty(prop, preset.properties[prop.name])) {
      params[prop.name] = preset.properties[prop.name];
    }
  });
  return params;
}

/** What is remembered of the inspector's values: the manifest's properties only, not the canvas inputs. */
export function presetFromParams(manifest: ManifestParams, params: Record<string, any>): PluginParamPreset {
  const properties: Record<string, OptionValue> = {};
  (manifest.properties || []).forEach((prop) => {
    if (prop.name && params[prop.name] !== undefined) properties[prop.name] = params[prop.name];
  });
  return { properties };
}

/** Reads `plugin_param_presets` of a project file; anything malformed is left out. */
export function normalizePluginParamPresets(raw: unknown): Record<string, PluginParamPreset> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, PluginParamPreset> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([pluginId, preset]) => {
    const properties = (preset as { properties?: unknown } | null)?.properties;
    if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
      out[pluginId] = { properties: properties as Record<string, OptionValue> };
    }
  });
  return out;
}
