import { describe, expect, it } from 'vitest';
import type { PluginManifest } from '../../types/store';
import { DocsBackendAPI } from './backend';

const MAP_YAML = 'image: map1.pgm\nresolution: 0.05\norigin: [-130, -99, 0]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.25\n';
const PGM = new Uint8Array([...'P5\n2 1\n255\n'].map((c) => c.charCodeAt(0)).concat([0, 255]));

/** A dev server holding `files` (by URL); anything else gets the app's index.html, as Vite answers. */
function serve(files: Record<string, string | Uint8Array>) {
  const requested: string[] = [];
  const fetch = async (url: string) => {
    requested.push(url);
    if (url in files) return new Response(files[url] as BodyInit, { status: 200 });
    return new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };
  return { fetch, requested };
}

/** Deps for tests that read no files. */
function backendDeps() {
  return {
    fetch: serve({}).fetch,
    encodeGrayPng: async () => '',
    decodeImage: async () => ({ width: 0, height: 0, data: new Uint8Array() }),
    pluginManifests: {},
  };
}

function backend(
  files: Record<string, string | Uint8Array>,
  pluginManifests: Record<string, PluginManifest> = {},
  runBundledPlugin?: (pluginId: string, context: unknown) => Promise<unknown>,
) {
  const server = serve(files);
  const api = new DocsBackendAPI({
    fetch: server.fetch,
    encodeGrayPng: async ({ width, height, pixels }) => `png:${width}x${height}:${[...pixels].join(',')}`,
    // Test images are `gray:<width>x<height>:<g,g,...>` (opaque gray pixels).
    decodeImage: async (url: string) => {
      const [, size, values] = url.split(':');
      const [width, height] = size.split('x').map(Number);
      const data = new Uint8Array(values.split(',').flatMap((g) => [Number(g), Number(g), Number(g), 255]));
      return { width, height, data };
    },
    pluginManifests,
    runBundledPlugin,
  });
  return { api, requested: server.requested };
}

describe('DocsBackendAPI', () => {
  it('loads a map from the sample folder, image next to its YAML', async () => {
    const { api, requested } = backend({ '/docs/sample/map1/map1.yaml': MAP_YAML, '/docs/sample/map1/map1.pgm': PGM });

    const map = await api.loadROSMap('/home/user/maps/map1/map1.yaml');

    expect(map).toMatchObject({ width: 2, height: 1, image_data_b64: 'png:2x1:0,255' });
    expect(map.info).toMatchObject({ image: 'map1.pgm', resolution: 0.05, origin: [-130, -99, 0] });
    expect(requested).toEqual(['/docs/sample/map1/map1.yaml', '/docs/sample/map1/map1.pgm']);
  });

  it('fails like the backend for a file that is not there', async () => {
    const { api } = backend({});

    await expect(api.loadROSMap('/home/user/maps/none.yaml')).rejects.toThrow(/not found/);
    await expect(api.readTextFile('/home/user/waypoint-projects/x.json')).rejects.toThrow(/not found/);
  });

  it('opens a fixture project with its maps filled in from the map files', async () => {
    const project = {
      version: 1,
      map_sources: [
        { id: 's1', name: 'map1', fixture_map: '/home/user/maps/map1/map1.yaml' },
        { id: 's2', name: 'kept', info: { resolution: 1 }, image_base64: 'data:x', width: 3, height: 3 },
      ],
    };
    const { api } = backend({
      '/scripts/docs/fixtures/projects/basic.wptroj': JSON.stringify(project),
      '/docs/sample/map1/map1.yaml': MAP_YAML,
      '/docs/sample/map1/map1.pgm': PGM,
    });

    const loaded = await api.loadProject('/home/user/waypoint-projects/projects/basic.wptroj');

    expect(loaded.map_sources?.[0]).toEqual({
      id: 's1',
      name: 'map1',
      info: expect.objectContaining({ resolution: 0.05, origin: [-130, -99, 0] }),
      image_base64: 'png:2x1:0,255',
      width: 2,
      height: 1,
    });
    expect(loaded.map_sources?.[1]).toEqual(project.map_sources[1]);
  });

  it('reads an options schema written as JSON', async () => {
    const { api } = backend({ '/docs/sample/s.schema.json': '{"options":[{"name":"speed","type":"float"}]}' });

    await expect(api.loadOptionsSchema('/home/user/maps/s.schema.json')).resolves.toEqual({
      options: [{ name: 'speed', type: 'float' }],
    });
  });

  it('rejects a schema without options', async () => {
    const { api } = backend({ '/docs/sample/s.json': '{"globals":[]}' });

    await expect(api.loadOptionsSchema('/home/user/maps/s.json')).rejects.toThrow(/options/);
  });

  it('reads images as data URLs', async () => {
    const { api } = backend({ '/docs/sample/a.png': new Uint8Array([1, 2, 3]) });

    await expect(api.readImageBase64('/home/user/maps/a.png')).resolves.toBe('data:image/png;base64,AQID');
  });

  it('keeps written files readable outside the fixture folders', async () => {
    const { api } = backend({});

    await api.writeTextFile('/tmp/out.yaml', 'a: 1');

    await expect(api.readTextFile('/tmp/out.yaml')).resolves.toBe('a: 1');
  });

  it('blends the visible layers into the occupancy preview', async () => {
    const { api } = backend({});
    const layer = (id: string, image: string, z: number, visible = true) => ({
      id,
      image_base64: image,
      info: { resolution: 1, origin: [0, 0, 0] },
      blend_mode: 'overwrite',
      z_index: z,
      visible,
    });

    const preview = await api.blendMapPreview(
      [layer('a', 'gray:2x1:0,255', 0), layer('b', 'gray:2x1:255,0', 1, false)],
      1,
      false,
    );

    expect(preview).toMatchObject({ width: 2, height: 1, resolution: 1, origin: [0, 0, 0] });
    expect([...preview.cells]).toEqual([2, 1]);
  });

  it('lists the bundled plugins by folder name, in name order', async () => {
    const manifest = (name: string): PluginManifest => ({ name, type: 'python', executable: 'main.py', inputs: [], properties: [] });
    const { api } = backend({}, { zigzag: manifest('Zigzag'), interpolation: manifest('Interpolation') });

    const plugins = await api.fetchInstalledPlugins();

    expect(plugins.map((p) => [p.id, p.manifest.name, p.is_builtin])).toEqual([
      ['interpolation', 'Interpolation', true],
      ['zigzag', 'Zigzag', true],
    ]);
  });

  it('offers the sample Custom UI configuration as the preset to switch to', async () => {
    const { api } = backend({ '/custom-ui.sample.json': '{"brand":{"appName":"Sample"}}' });

    expect(await api.loadCustomUiPreset()).toEqual({
      type: 'sample',
      path: '/opt/waypoint-tool/custom-ui.sample.json',
      config: { brand: { appName: 'Sample' } },
    });
    expect(await backend({}).api.loadCustomUiPreset()).toBeNull();
  });

  it('reports the bundled SDK version, when known', async () => {
    const known = new DocsBackendAPI({ ...backendDeps(), sdkVersion: '0.2.0' });

    expect(await known.checkSdkVersion()).toBe('0.2.0');
  });

  describe('running a plugin', () => {
    const manifest = (needs: PluginManifest['needs'] = []): PluginManifest => ({
      name: 'Zigzag',
      type: 'python',
      executable: 'main.py',
      inputs: [],
      properties: [],
      needs,
    });
    const runs: [string, unknown][] = [];
    const runner = async (pluginId: string, context: unknown) => {
      runs.push([pluginId, context]);
      return [{ x: 1, y: 2 }];
    };

    it('runs a bundled plugin on the context and gives its output', async () => {
      runs.length = 0;
      const { api } = backend({}, { zigzag: manifest() }, runner);
      const [plugin] = await api.fetchInstalledPlugins();

      const output = await api.runPlugin(plugin, { properties: { num_lines: 3 } });

      expect(output).toEqual([{ x: 1, y: 2 }]);
      expect(runs).toEqual([['zigzag', { properties: { num_lines: 3 } }]]);
    });

    it('gives a plugin that needs the occupancy grid the grid of the visible layers, as Tauri does', async () => {
      runs.length = 0;
      const deflated: number[][] = [];
      const withDeflate = new DocsBackendAPI({
        ...backendDeps(),
        pluginManifests: { filter: manifest(['occupancy_grid']) },
        runBundledPlugin: runner,
        decodeImage: async () => ({ width: 2, height: 1, data: new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]) }),
        deflate: async (bytes) => {
          deflated.push([...new Int8Array(bytes.buffer)]);
          return new Uint8Array([1, 2, 3]);
        },
      });
      const [plugin] = await withDeflate.fetchInstalledPlugins();
      const map = { id: 'm', image_base64: 'data:map', info: { resolution: 0.5, origin: [1, 2, 0] }, blend_mode: 'overwrite', z_index: 0 };

      await withDeflate.runPlugin(plugin, { properties: {} }, undefined, [
        { ...map, visible: true },
        { ...map, id: 'hidden', visible: false },
      ]);

      expect(deflated).toEqual([[100, 0]]);
      expect(runs).toEqual([
        [
          'filter',
          {
            properties: {},
            occupancy_grid: {
              width: 2,
              height: 1,
              resolution: 0.5,
              origin: [1, 2, 0],
              data: 'AQID',
              encoding: 'int8_zlib_base64',
              cell_values: { free: 0, obstacle: 100, unknown: -1 },
            },
          },
        ],
      ]);
    });

    it('gives no output, as the browser mock, for a plugin installed elsewhere or with no runner', async () => {
      runs.length = 0;
      const elsewhere = backend({}, {}, runner).api;
      const custom = { id: 'mine', manifest: manifest(), folder_path: '/home/user/plugins/mine', is_builtin: false };
      const noRunner = backend({}, { zigzag: manifest() }).api;
      const [bundled] = await noRunner.fetchInstalledPlugins();

      expect(await elsewhere.runPlugin(custom, {})).toEqual([]);
      expect(await noRunner.runPlugin(bundled, {})).toEqual([]);
      expect(runs).toEqual([]);
    });
  });
});
