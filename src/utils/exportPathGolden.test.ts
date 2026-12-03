import { describe, it, expect } from 'vitest';
import { resolveExportFiles } from './exportTemplateEngine';
import { formatExtensionOf, itemPathFields, pathPartsOf } from './exportPathParts';
import type { ExportTargetItem } from '../types/store';

/**
 * The output paths of items saved before the path was split into folder / file name / extension (items
 * without `extensionMode`). They must stay exactly as they were: a project opened in this version writes
 * the same files as before until the user edits the item's path.
 */
const context = {
  now: new Date(2026, 11, 3, 9, 5, 7),
  projectName: 'Proj',
  rootDir: '/out',
  availableRegions: [
    { id: 'r1', name: 'area_1' },
    { id: 'r2', name: 'area_2' },
  ],
  templates: [{ id: 'json', name: 'Robot', extension: 'json' }],
  defaultFormats: [{ id: '__default_yaml__', name: 'YAML Document', extension: 'yaml' }],
};

const waypoint = (pattern: string, overrides: Partial<ExportTargetItem> = {}): ExportTargetItem => ({
  id: 'w',
  type: 'waypoint_default',
  sourceId: '__default_yaml__',
  relativePathPattern: pattern,
  enabled: true,
  ...overrides,
});

const allRegions = (pattern: string, overrides: Partial<ExportTargetItem> = {}): ExportTargetItem => ({
  id: 'm',
  type: 'map_all_regions',
  sourceId: 'all',
  relativePathPattern: pattern,
  mapFormat: 'ros_standard',
  enabled: true,
  ...overrides,
});

const pathsOf = (item: ExportTargetItem) => resolveExportFiles([item], context).map((f) => f.fullPath);

const legacyCases = [
  [
    'extension of the format',
    waypoint('waypoints/{{yyyymmdd}}_waypoints.yaml'),
    ['/out/waypoints/20261203_waypoints.yaml'],
  ],
  ['no extension: the format’s is added', waypoint('waypoints/route'), ['/out/waypoints/route.yaml']],
  ['upper-case extension is kept', waypoint('waypoints/route.YAML'), ['/out/waypoints/route.YAML']],
  ['another extension is kept', waypoint('waypoints/route.txt'), ['/out/waypoints/route.txt']],
  ['a dot in the name counts as an extension', waypoint('waypoints/route.v2'), ['/out/waypoints/route.v2']],
  [
    'a template keeps the extension written in the path',
    waypoint('wp/route.yaml', { type: 'waypoint_template', sourceId: 'json' }),
    ['/out/wp/route.yaml'],
  ],
  [
    'a template’s extension is added when the path has none',
    waypoint('wp/route', { type: 'waypoint_template', sourceId: 'json' }),
    ['/out/wp/route.json'],
  ],
  ['no folder', waypoint('route.yaml'), ['/out/route.yaml']],
  ['leading ./ and /', waypoint('./wp//route.yaml'), ['/out/wp/route.yaml']],
  ['backslashes', waypoint('wp\\sub\\route.yaml'), ['/out/wp/sub/route.yaml']],
  [
    'map shot next to the waypoints',
    waypoint('wp/route.yaml', { includeMapImage: true }),
    ['/out/wp/route.yaml', '/out/wp/route.png'],
  ],
  [
    'ROS map: pgm and yaml, {{name}} added to the file name',
    allRegions('Map/map.pgm'),
    ['/out/Map/area_1_map.pgm', '/out/Map/area_1_map.yaml', '/out/Map/area_2_map.pgm', '/out/Map/area_2_map.yaml'],
  ],
  [
    '{{name}} in the folder is not added again',
    allRegions('Map/{{name}}/map.pgm'),
    ['/out/Map/area_1/map.pgm', '/out/Map/area_1/map.yaml', '/out/Map/area_2/map.pgm', '/out/Map/area_2/map.yaml'],
  ],
  [
    '{{NAME}} is found regardless of case',
    allRegions('Map/{{NAME}}.pgm'),
    ['/out/Map/area_1.pgm', '/out/Map/area_1.yaml', '/out/Map/area_2.pgm', '/out/Map/area_2.yaml'],
  ],
  [
    'only .pgm/.png/.yaml are taken off a map name',
    allRegions('Map/{{name}}.v2', { mapFormat: 'png_only' }),
    ['/out/Map/area_1.v2.png', '/out/Map/area_2.v2.png'],
  ],
  [
    'a map extension is taken off regardless of case',
    allRegions('Map/{{name}}.PNG', { mapFormat: 'png_only' }),
    ['/out/Map/area_1.png', '/out/Map/area_2.png'],
  ],
  [
    'backslash before the map file name',
    allRegions('Map\\map.pgm', { mapFormat: 'png_only' }),
    ['/out/Map/area_1_map.png', '/out/Map/area_2_map.png'],
  ],
  [
    'single region',
    { ...allRegions('Map/{{name}}_{{set}}.pgm'), type: 'map_region' as const, sourceId: 'r2' },
    ['/out/Map/area_2_current.pgm', '/out/Map/area_2_current.yaml'],
  ],
] as [string, ExportTargetItem, string[]][];

describe('output paths of items saved before the path split', () => {
  it.each(legacyCases)('%s', (_label, item, expected) => {
    expect(pathsOf(item)).toEqual(expected);
  });

  it.each(legacyCases)(
    '%s: unchanged once the item is stored as folder / file name / extension',
    (_l, item, expected) => {
      const parts = pathPartsOf(item, formatExtensionOf(item, context.templates, context.defaultFormats));
      const converted = { ...item, ...itemPathFields(parts) };

      expect(converted.extensionMode).toBeDefined();
      expect(pathsOf(converted)).toEqual(expected);
    },
  );
});
