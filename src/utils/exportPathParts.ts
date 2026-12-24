import type { DefaultExportFormat, ExportTargetItem, ExportTemplate } from '../types/export';

/**
 * The output path of an export item as the dialog edits it: folder, file name and extension.
 *
 * An item stores the folder and the file name together in `relativePathPattern`, and the extension
 * separately (`extensionMode` / `customExtension`), so nothing is guessed from the text: the folder is
 * everything before the last separator (a file name cannot contain one), and the extension is never read
 * from the path. Items saved before the split (no `extensionMode`) still carry their extension in the path;
 * `pathPartsOf` takes it off by the same rules the export uses for them, so converting such an item does
 * not change the files it writes.
 */
export interface ExportPathParts {
  /** May be empty (the output root) and may contain variables. */
  directory: string;
  /** Without the extension; may contain variables. */
  fileName: string;
  extensionMode: 'format' | 'custom';
  /** Used when `extensionMode` is `custom`; without the dot. */
  customExtension: string;
}

const lastSeparator = (path: string) => Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));

/** Splits a path pattern at its last separator (`/` or `\`). */
export function splitPathPattern(pattern: string): { directory: string; fileName: string } {
  const index = lastSeparator(pattern);
  return index < 0
    ? { directory: '', fileName: pattern }
    : { directory: pattern.substring(0, index), fileName: pattern.substring(index + 1) };
}

/** The inverse of `splitPathPattern` for a file name without separators. */
export function composePathPattern(directory: string, fileName: string): string {
  return directory ? `${directory}/${fileName}` : fileName;
}

/** Characters a file name part cannot hold; typed separators are dropped instead of making a folder. */
export const stripSeparators = (value: string) => value.replace(/[\\/]/g, '');

/** An extension as typed: without leading dots or separators. */
export const normalizeExtension = (value: string) => stripSeparators(value).replace(/^\.+/, '');

const isMapItem = (item: Pick<ExportTargetItem, 'type'>) => item.type.startsWith('map');

/** The extension an item's format writes (for maps, the main file's). */
export function formatExtensionOf(
  item: Pick<ExportTargetItem, 'type' | 'sourceId' | 'mapFormat'>,
  templates: readonly Pick<ExportTemplate, 'id' | 'extension'>[],
  defaultFormats: readonly Pick<DefaultExportFormat, 'id' | 'extension'>[],
): string {
  if (isMapItem(item)) return item.mapFormat === 'png_only' ? 'png' : 'pgm';
  const source =
    item.type === 'waypoint_template'
      ? templates.find((t) => t.id === item.sourceId)
      : defaultFormats.find((f) => f.id === item.sourceId);
  return source?.extension ?? 'yaml';
}

/** The parts of an item's path; `formatExtension` is the extension of its format (`formatExtensionOf`). */
export function pathPartsOf(
  item: Pick<ExportTargetItem, 'type' | 'relativePathPattern' | 'extensionMode' | 'customExtension'>,
  formatExtension: string,
): ExportPathParts {
  const { directory, fileName } = splitPathPattern(item.relativePathPattern);
  if (item.extensionMode) {
    return { directory, fileName, extensionMode: item.extensionMode, customExtension: item.customExtension ?? '' };
  }

  // Saved before the split: the same rules as the export's for such items.
  if (isMapItem(item)) {
    return {
      directory,
      fileName: fileName.replace(/\.(pgm|png|yaml)$/i, ''),
      extensionMode: 'format',
      customExtension: '',
    };
  }
  const written = fileName.match(/\.([a-zA-Z0-9]+)$/);
  if (!written) return { directory, fileName, extensionMode: 'format', customExtension: '' };
  const base = fileName.substring(0, written.index);
  return written[1] === formatExtension
    ? { directory, fileName: base, extensionMode: 'format', customExtension: '' }
    : { directory, fileName: base, extensionMode: 'custom', customExtension: written[1] };
}

/** The item fields that store `parts`. */
export function itemPathFields(
  parts: ExportPathParts,
): Pick<ExportTargetItem, 'relativePathPattern' | 'extensionMode' | 'customExtension'> {
  return {
    relativePathPattern: composePathPattern(parts.directory, stripSeparators(parts.fileName)),
    extensionMode: parts.extensionMode,
    customExtension: parts.extensionMode === 'custom' ? normalizeExtension(parts.customExtension) : undefined,
  };
}
