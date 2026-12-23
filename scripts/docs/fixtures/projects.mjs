// The projects the manual's screenshots are taken in. `capture.mjs` writes them to fixtures/projects/*.wptroj
// before each run, so they always follow this file. Map sources name their map file (`fixture_map`) instead
// of carrying the image; screenshot mode fills it in (src/api/docs/backend.ts).
//
// Coordinates are in meters on docs/sample/map1 (a loop of corridors, origin [-130, -99]).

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

function mapLayer(id, sourceId, name) {
  return { id, sourceId, name, visible: true, opacity: 1, blend_mode: 'overwrite', clip: null, origin_override: null };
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

export function fixtureProjects() {
  return { basic: basic() };
}
