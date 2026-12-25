import { PluginInstance, TemplateEngine } from '../../types/store';
import { IBackendAPI, MapLoadResult, BlendPreviewLayerInput, BlendPreviewResult } from '../types';

export class MockBackendAPI implements IBackendAPI {
  async loadROSMap(yamlPath: string): Promise<MapLoadResult> {
    console.log('[Mock Backend] loadROSMap called with path:', yamlPath);
    return {
      info: {
        image: 'dummy_image.png',
        resolution: 0.05,
        origin: [0, 0, 0],
        negate: 0,
        occupied_thresh: 0.65,
        free_thresh: 0.196,
      },
      image_data_b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      width: 1,
      height: 1,
    };
  }

  async saveProject(_path: string, _data: any): Promise<void> {
    console.log('[Mock Backend] saveProject called with path:', _path);
  }

  async loadProject(path: string): Promise<any> {
    console.log('[Mock Backend] loadProject called with path:', path);
    return { version: 1, root_node_ids: [], nodes: {}, map_layers: [] };
  }

  async loadOptionsSchema(yamlPath: string): Promise<unknown> {
    console.log('[Mock Backend] loadOptionsSchema called with path:', yamlPath);
    return { options: [], globals: [] };
  }

  async exportWaypoints(
    _path: string,
    _waypoints: Record<string, any>[],
    _template?: string,
    _imageB64?: string,
  ): Promise<void> {
    console.log('[Mock Backend] exportWaypoints called to path:', _path, _waypoints.length, 'points');
  }

  async importWaypointsRaw(path: string): Promise<any> {
    console.log('[Mock Backend] importWaypointsRaw called with path:', path);
    return [];
  }

  async inferImportMapping(templateContent: string, _engine?: TemplateEngine): Promise<any> {
    console.log('[Mock Backend] inferImportMapping called, template length:', templateContent.length);
    return { itemsPath: '', x: 'x', y: 'y', z: 'z', yaw: 'yaw', optionsPath: 'options' };
  }

  async fetchInstalledPlugins(): Promise<PluginInstance[]> {
    console.log('[Mock Backend] fetchInstalledPlugins called');
    return [
      {
        id: 'mock-plugin',
        folder_path: '/mock/path',
        is_builtin: false,
        manifest: {
          name: 'Mock Plugin',
          description: 'A dummy plugin for testing',
          type: 'python',
          executable: 'main.py',
          inputs: [],
          properties: [],
        },
      },
    ];
  }

  async scanCustomPlugin(path: string): Promise<PluginInstance> {
    console.log('[Mock Backend] scanCustomPlugin called with path:', path);
    return {
      id: 'scanned-plugin',
      folder_path: path,
      is_builtin: false,
      manifest: {
        name: 'Scanned Plugin',
        description: 'Mock',
        type: 'python',
        executable: 'main.py',
        inputs: [],
        properties: [],
      },
    };
  }

  async scanCustomPlugins(path: string): Promise<PluginInstance[]> {
    console.log('[Mock Backend] scanCustomPlugins called with path:', path);
    return [
      {
        id: 'scanned-plugin-1',
        folder_path: `${path}/plugin-1`,
        is_builtin: false,
        manifest: {
          name: 'Scanned Plugin 1',
          description: 'Mock 1',
          type: 'python',
          executable: 'main.py',
          inputs: [],
          properties: [],
        },
      },
      {
        id: 'scanned-plugin-2',
        folder_path: `${path}/plugin-2`,
        is_builtin: false,
        manifest: {
          name: 'Scanned Plugin 2',
          description: 'Mock 2',
          type: 'python',
          executable: 'main.py',
          inputs: [],
          properties: [],
        },
      },
    ];
  }

  async runPlugin(
    pluginInstance: PluginInstance,
    _contextData: any,
    _pythonPath?: string,
    _mapLayers?: BlendPreviewLayerInput[],
    _runId?: string,
  ): Promise<any> {
    console.log('[Mock Backend] runPlugin called for:', pluginInstance.manifest.name);
    return [];
  }

  async cancelPluginRun(runId: string): Promise<void> {
    console.log('[Mock Backend] cancelPluginRun called for:', runId);
  }

  async getPythonEnvironments(): Promise<string[]> {
    console.log('[Mock Backend] getPythonEnvironments called');
    return ['/usr/bin/python3', '/mock/env/bin/python'];
  }

  async scaffoldPlugin(pluginName: string, targetDir: string): Promise<PluginInstance> {
    console.log('[Mock Backend] scaffoldPlugin called with name:', pluginName, 'dir:', targetDir);
    return {
      id: pluginName,
      folder_path: targetDir,
      is_builtin: false,
      manifest: { name: pluginName, type: 'python', executable: 'main.py', inputs: [], properties: [] },
    };
  }

  async checkSdkVersion(): Promise<string> {
    console.log('[Mock Backend] checkSdkVersion called');
    return '0.1.0-mock';
  }

  async updatePluginSdk(pluginFolderPath: string): Promise<string> {
    console.log('[Mock Backend] updatePluginSdk called for:', pluginFolderPath);
    return 'Mock SDK Updated successfully';
  }

  private mockFiles: Record<string, string> = {};

  async readImageBase64(path: string): Promise<string> {
    console.log('[Mock Backend] readImageBase64 called for:', path);
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  }

  async readTextFile(path: string): Promise<string> {
    console.log('[Mock Backend] readTextFile called for:', path);
    if (path in this.mockFiles) {
      return this.mockFiles[path];
    }
    return '';
  }

  async writeTextFile(path: string, content: string): Promise<void> {
    console.log('[Mock Backend] writeTextFile called for:', path);
    this.mockFiles[path] = content;
  }

  async exportMaps(options: any): Promise<void> {
    console.log('[Mock Backend] exportMaps called with options:', options);
  }

  async fetchMapTile(url: string): Promise<string> {
    console.log('[Mock Backend] fetchMapTile called for:', url);
    return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  }

  async clearBlendCache(): Promise<void> {
    console.log('[Mock Backend] clearBlendCache called');
  }

  async blendMapPreview(
    _layers: BlendPreviewLayerInput[],
    requestId: number,
    _useCache: boolean,
  ): Promise<BlendPreviewResult> {
    console.log('[Mock Backend] blendMapPreview called, request', requestId);
    return {
      width: 1,
      height: 1,
      origin: [0, 0, 0],
      resolution: 0.05,
      cells: new Uint8Array([1]),
    };
  }

  private mockCustomUiConfig: any = null;
  private mockCustomUiPreset: any = null;

  setMockCustomUiConfig(config: any) {
    this.mockCustomUiConfig = config;
  }

  setMockCustomUiPreset(preset: any) {
    this.mockCustomUiPreset = preset;
  }

  async loadCustomUiConfig(): Promise<any> {
    console.log('[Mock Backend] loadCustomUiConfig called');
    return this.mockCustomUiConfig;
  }

  async loadCustomUiPreset(): Promise<any> {
    console.log('[Mock Backend] loadCustomUiPreset called');
    return this.mockCustomUiPreset;
  }

  async checkPythonPackages(pythonPath: string, packages: string[]): Promise<Record<string, boolean>> {
    console.log('[Mock Backend] checkPythonPackages called for:', pythonPath, packages);
    const result: Record<string, boolean> = {};
    for (const pkg of packages) {
      result[pkg] = true;
    }
    return result;
  }

  async createVirtualenv(targetDir: string, basePython?: string): Promise<string> {
    console.log('[Mock Backend] createVirtualenv called at:', targetDir, 'with base:', basePython);
    return `${targetDir}/bin/python`;
  }

  async installPipPackages(pythonPath: string, packages: string[], findLinks?: string): Promise<string> {
    console.log('[Mock Backend] installPipPackages called for:', pythonPath, packages, findLinks);
    return `Successfully installed ${packages.join(', ')}`;
  }

  async defaultVenvDir(pluginId: string): Promise<string> {
    return `/mock/local-data/venvs/${pluginId}`;
  }

  async checkExportConflicts(files: string[]): Promise<string[]> {
    console.log('[Mock Backend] checkExportConflicts called for:', files);
    return files.filter((f) => f in this.mockFiles);
  }

  async executeExportPackage(options: any): Promise<any> {
    console.log('[Mock Backend] executeExportPackage called with:', options);
    return {
      exported_files_count:
        (options.waypoint_items?.length || 0) + (options.map_items?.length || 0) + (options.map_lists?.length || 0),
      backed_up_files: [],
    };
  }
}
