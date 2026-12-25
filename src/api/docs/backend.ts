import type { PluginInstance, PluginManifest } from '../../types/store';
import type { BlendPreviewLayerInput, BlendPreviewResult, MapLoadResult } from '../types';
import { MockBackendAPI } from '../backend/mock';
import { blendLayers, classifyPixels, type RgbaImage } from './blend';
import { decodePgm, parseRosMapYaml, type GrayImage } from './mapFiles';
import { buildOccupancyGrid, CELL_VALUES, type GridLayer } from './occupancyGrid';

/**
 * Where the files the app sees in the manual's screenshot mode come from: an app path under `path` is read
 * from the dev server at `url`. The app shows these paths (title bar, recent projects), so they look like
 * a user's files rather than the repository's.
 */
export const DOCS_MOUNTS: readonly { path: string; url: string }[] = [
  { path: '/home/user/maps/', url: '/docs/sample/' },
  { path: '/home/user/waypoint-projects/', url: '/scripts/docs/fixtures/' },
];

/** Where the app appears to be installed; the bundled plugins are in `python_sdk` below it. */
const DOCS_APP_DIR = '/opt/waypoint-tool';
export const DOCS_PLUGIN_DIR = `${DOCS_APP_DIR}/python_sdk`;

/** The sample Custom UI configuration, offered as the preset to switch to as the app does when it finds one. */
const CUSTOM_UI_SAMPLE = { url: '/custom-ui.sample.json', path: `${DOCS_APP_DIR}/custom-ui.sample.json` };

/**
 * A map source in a fixture project names its map file instead of carrying the image, which would make the
 * fixture tens of megabytes: `{ "fixture_map": "/home/user/maps/map1/map1.yaml", ... }`. Loading the project
 * fills in the image, its size and (unless given) the map info.
 */
export const FIXTURE_MAP_FIELD = 'fixture_map';

export type DocsBackendDeps = {
  fetch: (url: string) => Promise<Response>;
  /** A grayscale image as a `data:image/png;base64,...` URL. */
  encodeGrayPng: (image: GrayImage) => Promise<string>;
  /** The pixels of an image given as a data URL. */
  decodeImage: (dataUrl: string) => Promise<RgbaImage>;
  /** The bundled plugins' manifests, by folder name. */
  pluginManifests: Record<string, PluginManifest>;
  /**
   * Runs a bundled plugin (by folder name) on the context the app built and gives its output, as Tauri's
   * `run_plugin` does. Absent, plugins run as in the browser mock (no output).
   */
  runBundledPlugin?: (pluginId: string, context: unknown) => Promise<unknown>;
  /** The bundled Python SDK's version (python_sdk/wpt_plugin). */
  sdkVersion?: string;
  /** zlib-compresses bytes (the occupancy grid a plugin is given). */
  deflate?: (bytes: Uint8Array) => Promise<Uint8Array>;
};

/** Needs for which the backend gives a plugin the occupancy grid of the map layers. */
const GRID_NEEDS = ['occupancy_grid', 'occupancy_grid_in_region'];

/** A layer's map info as the backend reads it for the grid (`parse_layer_info`), with its defaults. */
function gridInfoOf(info: Record<string, unknown> | undefined) {
  if (!info) throw new Error('Map layer has no info');
  const origin = info.origin;
  if (!Array.isArray(origin)) throw new Error('Map info missing origin');
  const num = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback);
  return {
    resolution: num(info.resolution, 0.05),
    origin: [num(origin[0], 0), num(origin[1], 0), num(origin[2], 0)] as [number, number, number],
    negate: num(info.negate, 0) !== 0,
    occupiedThresh: num(info.occupied_thresh, 0.65),
    freeThresh: num(info.free_thresh, 0.196),
  };
}

function urlFor(path: string): string {
  const mount = DOCS_MOUNTS.find((m) => path.startsWith(m.path));
  if (!mount) throw new Error(`File read error: ${path} (outside the screenshot fixtures)`);
  return mount.url + path.slice(mount.path.length).split('/').map(encodeURIComponent).join('/');
}

function dirOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/') + 1);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

/**
 * The backend of the manual's screenshot mode (`vite --mode docs`): reads the fixture files through the dev
 * server so that the app opens real maps, projects and plugins without Tauri. Everything it does not cover
 * (writing files, exporting) behaves as the plain browser mock. Bundled plugins run when the capture script
 * can run them (`runBundledPlugin`).
 */
export class DocsBackendAPI extends MockBackendAPI {
  /** Classified layer images by their data URL: the preview is redrawn often, the images rarely change. */
  private classified = new Map<string, Promise<{ width: number; height: number; cells: Uint8Array }>>();

  constructor(private readonly deps: DocsBackendDeps) {
    super();
  }

  private classify(dataUrl: string) {
    let entry = this.classified.get(dataUrl);
    if (!entry) {
      entry = this.deps.decodeImage(dataUrl).then((image) => ({
        width: image.width,
        height: image.height,
        cells: classifyPixels(image),
      }));
      this.classified.set(dataUrl, entry);
    }
    return entry;
  }

  private async fetchFile(path: string): Promise<Response> {
    const response = await this.deps.fetch(urlFor(path));
    // The dev server answers an unknown path with the app's index.html rather than a 404.
    const isHtmlFallback =
      response.headers.get('content-type')?.includes('text/html') && !/\.html?$/i.test(path);
    if (!response.ok || isHtmlFallback) throw new Error(`File read error: ${path} (not found)`);
    return response;
  }

  private async fetchBytes(path: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.fetchFile(path)).arrayBuffer());
  }

  async readTextFile(path: string): Promise<string> {
    if (!DOCS_MOUNTS.some((m) => path.startsWith(m.path))) return super.readTextFile(path);
    return (await this.fetchFile(path)).text();
  }

  async readImageBase64(path: string): Promise<string> {
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    const type = IMAGE_TYPES[ext];
    if (!type) throw new Error(`Unsupported image type: ${path}`);
    return `data:${type};base64,${bytesToBase64(await this.fetchBytes(path))}`;
  }

  async loadROSMap(yamlPath: string): Promise<MapLoadResult> {
    const info = parseRosMapYaml(await this.readTextFile(yamlPath));
    const imagePath = info.image.startsWith('/') ? info.image : dirOf(yamlPath) + info.image;
    if (!/\.pgm$/i.test(imagePath)) throw new Error(`Screenshot mode reads PGM maps only: ${imagePath}`);
    const image = decodePgm(await this.fetchBytes(imagePath));
    return {
      info,
      image_data_b64: await this.deps.encodeGrayPng(image),
      width: image.width,
      height: image.height,
    };
  }

  async loadProject(path: string): Promise<{ map_sources?: unknown[]; [key: string]: unknown }> {
    const project = JSON.parse(await this.readTextFile(path));
    if (Array.isArray(project.map_sources)) {
      project.map_sources = await Promise.all(
        project.map_sources.map(async (source: Record<string, unknown>) => {
          const mapPath = source[FIXTURE_MAP_FIELD];
          if (typeof mapPath !== 'string') return source;
          const { [FIXTURE_MAP_FIELD]: _omit, ...rest } = source;
          const map = await this.loadROSMap(mapPath);
          return {
            ...rest,
            info: rest.info ?? map.info,
            image_base64: map.image_data_b64,
            width: map.width,
            height: map.height,
          };
        }),
      );
    }
    return project;
  }

  async blendMapPreview(
    layers: BlendPreviewLayerInput[],
    _requestId: number,
    _useCache: boolean,
  ): Promise<BlendPreviewResult> {
    const visible = layers.filter((l) => l.visible && l.image_base64);
    const inputs = await Promise.all(
      visible.map(async (layer) => {
        const image = await this.classify(layer.image_base64!);
        const origin = layer.info?.origin ?? [0, 0, 0];
        return {
          ...image,
          resolution: Number(layer.info?.resolution) || 0.05,
          origin: [Number(origin[0]) || 0, Number(origin[1]) || 0, Number(origin[2]) || 0] as [number, number, number],
          blend_mode: layer.blend_mode,
          z_index: layer.z_index,
          clip: layer.clip,
        };
      }),
    );
    return blendLayers(inputs);
  }

  async clearBlendCache(): Promise<void> {
    this.classified.clear();
  }

  /** Only JSON schemas: JSON is YAML, and the fixtures need nothing else. */
  async loadOptionsSchema(path: string): Promise<unknown> {
    const schema = JSON.parse(await this.readTextFile(path));
    if (!schema || !Array.isArray(schema.options)) throw new Error('Options schema must have an `options` array');
    return schema;
  }

  async fetchInstalledPlugins(): Promise<PluginInstance[]> {
    return Object.entries(this.deps.pluginManifests)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, manifest]) => ({
        id,
        manifest,
        folder_path: `${DOCS_PLUGIN_DIR}/${id}`,
        is_builtin: true,
      }));
  }

  async loadCustomUiPreset(): Promise<{ type: 'dev' | 'sample'; path: string; config: unknown } | null> {
    const response = await this.deps.fetch(CUSTOM_UI_SAMPLE.url);
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return null;
    return { type: 'sample', path: CUSTOM_UI_SAMPLE.path, config: await response.json() };
  }

  async checkSdkVersion(): Promise<string> {
    return this.deps.sdkVersion ?? super.checkSdkVersion();
  }

  async runPlugin(
    pluginInstance: PluginInstance,
    contextData: unknown,
    pythonPath?: string,
    mapLayers?: BlendPreviewLayerInput[],
    runId?: string,
  ): Promise<unknown> {
    const prefix = `${DOCS_PLUGIN_DIR}/`;
    const run = this.deps.runBundledPlugin;
    if (!run || !pluginInstance.folder_path.startsWith(prefix)) {
      return super.runPlugin(pluginInstance, contextData, pythonPath, mapLayers, runId);
    }
    let context = contextData;
    if ((pluginInstance.manifest.needs ?? []).some((need) => GRID_NEEDS.includes(need))) {
      const grid = await this.occupancyGridOf(mapLayers ?? []);
      if (grid) context = { ...(contextData as Record<string, unknown>), occupancy_grid: grid };
    }
    return run(pluginInstance.folder_path.slice(prefix.length), context);
  }

  /** The grid Tauri's `run_plugin` adds to the context, or none when no layer is visible. */
  private async occupancyGridOf(mapLayers: BlendPreviewLayerInput[]) {
    const visible = mapLayers.filter((l) => l.visible && l.image_base64?.trim());
    if (visible.length === 0) return null;
    const deflate = this.deps.deflate;
    if (!deflate) throw new Error('Screenshot mode cannot compress the occupancy grid');
    const layers: GridLayer[] = await Promise.all(
      visible.map(async (layer) => ({
        ...gridInfoOf(layer.info),
        image: await this.deps.decodeImage(layer.image_base64!),
        blend_mode: layer.blend_mode,
        z_index: layer.z_index,
        clip: layer.clip,
      })),
    );
    const grid = buildOccupancyGrid(layers);
    const compressed = await deflate(new Uint8Array(grid.values.buffer));
    return {
      width: grid.width,
      height: grid.height,
      resolution: grid.resolution,
      origin: grid.origin,
      data: bytesToBase64(compressed),
      encoding: 'int8_zlib_base64',
      cell_values: CELL_VALUES,
    };
  }
}
