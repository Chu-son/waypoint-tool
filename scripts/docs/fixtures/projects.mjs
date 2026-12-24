// The projects the manual's screenshots are taken in. `capture.mjs` writes them to fixtures/projects/*.wptroj
// before each run, so they always follow this file. Map sources name their map file (`fixture_map`) instead
// of carrying the image; screenshot mode fills it in (src/api/docs/backend.ts).
//
// Coordinates are in meters on docs/sample/map1 (a loop of corridors, origin [-130, -99]).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

/** App paths of the fixture files: see DOCS_MOUNTS in src/api/docs/backend.ts. */
export const MAPS_DIR = '/home/user/maps';
export const PROJECTS_DIR = '/home/user/waypoint-projects/projects';

const yawQuaternion = (yaw) => ({ qx: 0, qy: 0, qz: Math.sin(yaw / 2), qw: Math.cos(yaw / 2) });
const round = (v) => Math.round(v * 1e6) / 1e6;

/** Waypoints along `points`, each facing the next (the last keeps the previous heading). */
function route(prefix, points, startIndex = 1) {
  return points.map(([x, y], i) => {
    const [nx, ny] = points[i + 1] ?? [x + (x - points[i - 1][0]), y + (y - points[i - 1][1])];
    const q = yawQuaternion(Math.atan2(ny - y, nx - x));
    const number = String(startIndex + i).padStart(2, '0');
    return {
      id: `${prefix}-${number}`,
      type: 'manual',
      name: `WP-${number}`,
      transform: { x, y, z: 0, qx: q.qx, qy: round(q.qy), qz: round(q.qz), qw: round(q.qw) },
      options: {},
    };
  });
}

function mapSource(id, name, file) {
  return { id, name, fixture_map: `${MAPS_DIR}/${file}` };
}

function mapLayer(id, sourceId, name, overrides = {}) {
  return {
    id,
    sourceId,
    name,
    visible: true,
    opacity: 1,
    blend_mode: 'overwrite',
    clip: null,
    origin_override: null,
    ...overrides,
  };
}

/** The loop route on map1: the project most screenshots start from. */
function basic() {
  const loop = route('wp', [
    [-85, -50],
    [-60, -50],
    [-35, -50],
    [-14, -50],
    [-14, -25],
    [-14, 0],
    [-14, 28],
    [-14, 60],
    [-40, 60],
    [-63, 60],
    [-85, 60],
    [-85, 0],
  ]);
  const charger = { ...route('wp', [[-85, -25], [-85, -50]], 13)[0], id: 'charger', name: '充電ステーション' };
  const group = { id: 'loop', type: 'manual_group', name: '外周ルート', children_ids: loop.map((n) => n.id) };

  return {
    version: 1,
    root_node_ids: [group.id, charger.id],
    nodes: Object.fromEntries([group, ...loop, charger].map((n) => [n.id, n])),
    map_sources: [mapSource('map1-src', 'map1', 'map1/map1.yaml')],
    map_layers: [mapLayer('map1', 'map1-src', 'map1')],
    layer_root_ids: ['map1'],
    layer_groups: {},
  };
}

/** The loop route with its waypoints at the top of the tree, where plugins' waypoint inputs can pick them. */
function flat() {
  const project = basic();
  const { loop: group, ...nodes } = project.nodes;
  return { ...project, root_node_ids: [...group.children_ids, 'charger'], nodes };
}

/** The loop route over two maps: map1, and map2 placed east of it in a layer group. */
function layers() {
  const project = basic();
  return {
    ...project,
    map_sources: [...project.map_sources, mapSource('map2-src', 'map2', 'map2/map2.yaml')],
    map_layers: [
      ...project.map_layers,
      // map2's own origin overlaps map1; this instance stands east of it instead.
      mapLayer('map2', 'map2-src', 'map2', { origin_override: [90, -99, 0] }),
    ],
    layer_root_ids: ['annex', 'map1'],
    layer_groups: { annex: { id: 'annex', name: '別棟', visible: true, children_ids: ['map2'] } },
  };
}

/** A suppression set's flags: every node in `nodes`, suppressed when listed. */
function suppressedOf(nodes, ids) {
  return Object.fromEntries(Object.keys(nodes).map((id) => [id, ids.includes(id)]));
}

/** The loop route with a detour left out (suppressed), a hidden point and two saved suppression sets. */
function waypoints() {
  const project = basic();
  const nodes = structuredClone(project.nodes);
  nodes['wp-06'].suppressed = true;
  nodes['wp-07'].suppressed = true;
  nodes['wp-10'].hidden = true;
  return {
    ...project,
    nodes,
    // A set decides for every node it lists; listing them all keeps it from asking to be updated.
    waypoint_suppression_sets: [
      { id: 'all', name: '全経路', suppressed: suppressedOf(nodes, []) },
      { id: 'short', name: '東側を通らない', suppressed: suppressedOf(nodes, ['wp-06', 'wp-07']) },
    ],
    active_waypoint_suppression_set_id: 'short',
  };
}

/** The loop route with the sample robot schema (docs/sample/option_schemas/mg_robot_v2) and attribute cards. */
function attributes() {
  const project = basic();
  const nodes = structuredClone(project.nodes);
  nodes['wp-01'].options = { on_reached_actions: [{ type: 'amcl_reset' }] };
  nodes['wp-04'].options = { through_tolerance: 1.5 };
  nodes['wp-08'].options = {
    is_through_point: false,
    on_reached_actions: [
      {
        type: 'service',
        service: '/front_lidar/enable',
        srv_module: 'std_srvs.srv',
        srv_class: 'SetBool',
        request: { data: true },
      },
    ],
  };
  nodes.charger.options = { is_through_point: false };
  return {
    ...project,
    nodes,
    options_schema: readJson('docs/sample/option_schemas/mg_robot_v2.schema.json'),
    visible_attributes: ['index', 'options.is_through_point', 'options.on_reached_actions'],
  };
}

/** The loop route with one annotation of each shape (two of them in a group) and a hand-drawn layer on map1. */
function annotations() {
  const project = basic();
  const shape = (id, name, type, color, fields, groupId) => ({
    id,
    name,
    type,
    visible: true,
    labelVisible: true,
    color,
    ...(groupId ? { group_id: groupId } : {}),
    options: {},
    ...fields,
  });
  const annotationObjects = [
    shape('keep-out', '進入禁止エリア', 'rect', '#EF4444', { cx: -15, cy: 110, width: 20, height: 25, angle: 0.2 }, 'safety'),
    shape('wall', '仮想壁', 'line', '#F59E0B', { x1: -93, y1: 20, x2: -77, y2: 20, showLength: true }, 'safety'),
    shape('charge-area', '充電エリア', 'circle', '#22C55E', { cx: -85, cy: -25, radius: 5 }),
    shape('dock', '荷受け地点', 'oriented_point', '#3B82F6', { x: -40, y: 60, yaw: -Math.PI / 2 }),
    shape('extinguisher', '消火器', 'point', '#A855F7', { x: -60, y: -44 }),
  ];
  const closure = {
    id: 'closure',
    name: '一時通行止め',
    type: 'manual',
    visible: true,
    opacity: 1,
    blend_mode: 'overwrite',
    editObjects: [
      { id: 'closure-rect', type: 'rect', fillValue: 0, cx: -14, cy: 40, width: 12, height: 1.5, angle: 0 },
      { id: 'closure-circle', type: 'circle', fillValue: 0, cx: -63, cy: -50, radius: 1.5 },
      {
        id: 'closure-line',
        type: 'polyline',
        fillValue: 0,
        lineWidth: 0.5,
        points: [
          { x: -91, y: 40 },
          { x: -85, y: 44 },
          { x: -79, y: 40 },
        ],
      },
    ],
  };
  return {
    ...project,
    annotation_objects: annotationObjects,
    annotation_groups: {
      safety: {
        id: 'safety',
        name: '安全設備',
        type: 'manual_group',
        visible: true,
        children_ids: ['keep-out', 'wall'],
      },
    },
    root_annotation_ids: ['safety', 'charge-area', 'dock', 'extinguisher'],
    custom_layers: [closure],
    layer_root_ids: ['closure', 'map1'],
  };
}

/** The loop route with a box-shaped robot whose width the path follows. */
function routing() {
  return {
    ...basic(),
    robot_footprint: { type: 'rectangular', length: 1.2, width: 0.8, offset_x: 0, offset_y: 0 },
    sync_path_width_with_footprint: true,
  };
}

const rule = (id, property, operator, value) => ({ id, type: 'rule', property, operator, value });
const all = (id, children) => ({ id, type: 'group', logicalOperator: 'and', children });

/** The attributes project with conditional styles keyed on its options. */
function styles() {
  return {
    ...attributes(),
    conditional_styles_enabled: true,
    conditional_styles: [
      {
        id: 'stop-points',
        name: '停止する点',
        targetElement: 'waypoint',
        enabled: true,
        stopIfMatched: false,
        condition: all('stop-cond', [rule('stop-rule', 'options.is_through_point', 'equals', false)]),
        style: { waypoint: { color: '#EF4444', fillColor: '#EF4444', shape: 'square', scale: 1.6 } },
      },
      {
        id: 'relocalize',
        name: '自己位置を合わせ直す点',
        targetElement: 'waypoint',
        enabled: true,
        stopIfMatched: false,
        condition: all('reloc-cond', [
          {
            id: 'reloc-actions',
            type: 'collection',
            property: 'options.on_reached_actions',
            quantifier: 'any',
            condition: all('reloc-item', [rule('reloc-type', 'type', 'equals', 'amcl_reset')]),
          },
        ]),
        style: { waypoint: { color: '#22C55E', fillColor: '#22C55E', shape: 'star', scale: 1.8 } },
      },
      {
        id: 'loose',
        name: '通過判定を小さくした区間',
        targetElement: 'path',
        enabled: true,
        stopIfMatched: false,
        condition: all('loose-cond', [rule('loose-rule', 'options.through_tolerance', 'less_than', 2)]),
        style: { path: { color: '#F59E0B', dashPattern: 'dashed', direction: 'outgoing' } },
      },
    ],
  };
}

/** The attributes project with an export region, the sample robot template and a profile that uses both. */
function exporting() {
  const template = {
    id: 'mg-robot',
    name: 'mg_robot v2',
    extension: 'yaml',
    suffix: '',
    engine: 'jinja',
    scope: 'local',
    content: fs.readFileSync(path.join(ROOT, 'docs/sample/option_schemas/mg_robot_v2.yaml.j2'), 'utf8'),
  };
  return {
    ...attributes(),
    export_regions: [{ id: 'main', name: '本館', rect: { x: -100, y: -65, width: 100, height: 140 }, visible: true }],
    export_templates: [template],
    export_profiles: [
      {
        id: 'robot',
        name: 'ロボットへの配布',
        outputRootDir: '/home/user/waypoint-projects/out',
        conflictResolution: 'backup_file',
        items: [
          {
            id: 'route',
            type: 'waypoint_template',
            sourceId: template.id,
            relativePathPattern: '{{YYYYMMDD}}/waypoints',
            extensionMode: 'format',
            enabled: true,
          },
          {
            id: 'map',
            type: 'map_region',
            sourceId: 'main',
            relativePathPattern: '{{YYYYMMDD}}/{{name}}',
            extensionMode: 'format',
            mapFormat: 'ros_standard',
            enabled: true,
          },
        ],
      },
    ],
    active_export_profile_id: 'robot',
  };
}

export function fixtureProjects() {
  return {
    basic: basic(),
    flat: flat(),
    layers: layers(),
    waypoints: waypoints(),
    attributes: attributes(),
    annotations: annotations(),
    routing: routing(),
    styles: styles(),
    exporting: exporting(),
  };
}
