import { describe, it, expect } from 'vitest';
import { resolveExportFiles } from './exportTemplateEngine';
import {
  composePathPattern,
  itemPathFields,
  pathPartsOf,
  splitPathPattern,
  type ExportPathParts,
} from './exportPathParts';
import type { ExportTargetItem } from '../types/store';

const context = {
  now: new Date(2026, 11, 3),
  projectName: 'Proj',
  rootDir: '/out',
  availableRegions: [{ id: 'r1', name: 'area_1' }],
  templates: [{ id: 'json', name: 'Robot', extension: 'json' }],
  defaultFormats: [{ id: '__default_yaml__', name: 'YAML Document', extension: 'yaml' }],
};

const parts = (overrides: Partial<ExportPathParts> = {}): ExportPathParts => ({
  directory: 'wp',
  fileName: 'route',
  extensionMode: 'format',
  customExtension: '',
  ...overrides,
});

const waypointItem = (p: ExportPathParts, overrides: Partial<ExportTargetItem> = {}): ExportTargetItem => ({
  id: 'w',
  type: 'waypoint_default',
  sourceId: '__default_yaml__',
  enabled: true,
  ...itemPathFields(p),
  ...overrides,
});

const pathsOf = (item: ExportTargetItem) => resolveExportFiles([item], context).map((f) => f.fullPath);

describe('exportPathParts', () => {
  it.each([
    ['', 'route'],
    ['wp', 'route'],
    ['wp/{{YYYYMMDD}}', 'route_{{set}}'],
    ['wp/', 'route'], // a folder being typed, before its next segment
    ['wp//', ''],
    ['wp.v2', 'route.v2'],
  ])('reads back folder %j and file name %j as they were stored', (directory, fileName) => {
    expect(splitPathPattern(composePathPattern(directory, fileName))).toEqual({ directory, fileName });
  });

  it('reads back the extension as it was stored, even when the file name has dots', () => {
    const stored = itemPathFields(parts({ fileName: 'route.v2', extensionMode: 'custom', customExtension: 'tar.gz' }));

    expect(pathPartsOf({ type: 'waypoint_default', ...stored }, 'yaml')).toEqual(
      parts({ fileName: 'route.v2', extensionMode: 'custom', customExtension: 'tar.gz' }),
    );
  });

  it('keeps separators typed into the file name or extension out of the path', () => {
    const stored = itemPathFields(parts({ fileName: 'a/b\\c', extensionMode: 'custom', customExtension: '.x/y' }));

    expect(stored).toEqual({ relativePathPattern: 'wp/abc', extensionMode: 'custom', customExtension: 'xy' });
  });

  it('writes the extension of the format, and follows the format when it changes', () => {
    const item = waypointItem(parts({ fileName: 'route.v2' }));

    expect(pathsOf(item)).toEqual(['/out/wp/route.v2.yaml']);
    expect(pathsOf({ ...item, type: 'waypoint_template', sourceId: 'json' })).toEqual(['/out/wp/route.v2.json']);
  });

  it('writes a custom extension whatever the format, or none when it is empty', () => {
    const custom = waypointItem(parts({ extensionMode: 'custom', customExtension: 'txt' }));
    const none = waypointItem(parts({ extensionMode: 'custom', customExtension: '' }));

    expect(pathsOf({ ...custom, type: 'waypoint_template', sourceId: 'json' })).toEqual(['/out/wp/route.txt']);
    expect(pathsOf(none)).toEqual(['/out/wp/route']);
  });

  it('names the map shot after the file without its extension', () => {
    const none = waypointItem(parts({ extensionMode: 'custom', customExtension: '' }), { includeMapImage: true });

    expect(pathsOf(none)).toEqual(['/out/wp/route', '/out/wp/route.png']);
  });

  it('keeps a map file name that ends like a map extension', () => {
    const map: ExportTargetItem = {
      id: 'm',
      type: 'map_region',
      sourceId: 'r1',
      mapFormat: 'png_only',
      enabled: true,
      ...itemPathFields(parts({ directory: 'Map', fileName: '{{name}}.png' })),
    };

    expect(pathsOf(map)).toEqual(['/out/Map/area_1.png.png']);
  });

  it('records the folder of each file before its variables are expanded', () => {
    const item = waypointItem(parts({ directory: 'wp/{{YYYYMMDD}}' }), { includeMapImage: true });

    expect(resolveExportFiles([item], context).map((f) => f.directoryPattern)).toEqual([
      'wp/{{YYYYMMDD}}',
      'wp/{{YYYYMMDD}}',
    ]);
  });
});
