import { invoke } from '@tauri-apps/api/core';
import { PluginInstance, ImportFieldMapping, TemplateEngine } from '../../types/store';
import { IBackendAPI, MapLoadResult, BlendPreviewLayerInput, BlendPreviewResult } from '../types';
import { parseBlendPreview } from './blendPreviewCodec';

export class TauriBackendAPI implements IBackendAPI {
  async loadROSMap(yamlPath: string): Promise<MapLoadResult> {
    return invoke('load_ros_map', { yamlPath });
  }

  async saveProject(path: string, data: any): Promise<void> {
    return invoke('save_project', { path, data });
  }

  async loadProject(path: string): Promise<any> {
    return invoke('load_project', { path });
  }

  async loadOptionsSchema(yamlPath: string): Promise<unknown> {
    return invoke('load_options_schema', { yamlPath });
  }

  async exportWaypoints(
    path: string,
    waypoints: Record<string, any>[],
    template?: string,
    imageB64?: string,
  ): Promise<void> {
    return invoke('export_waypoints', { path, waypoints, template: template || null, imageDataB64: imageB64 || null });
  }

  async importWaypointsRaw(path: string): Promise<any> {
    return invoke('import_waypoints', { path });
  }

  async inferImportMapping(templateContent: string, engine?: TemplateEngine): Promise<ImportFieldMapping> {
    return invoke('infer_import_mapping', { template: templateContent, engine });
  }

  async fetchInstalledPlugins(): Promise<PluginInstance[]> {
    return invoke('fetch_installed_plugins');
  }

  async scanCustomPlugin(path: string): Promise<PluginInstance> {
    return invoke('scan_custom_plugin', { path });
  }

  async scanCustomPlugins(path: string): Promise<PluginInstance[]> {
    return invoke('scan_custom_plugins', { path });
  }

  async runPlugin(
    pluginInstance: PluginInstance,
    contextData: any,
    pythonPath?: string,
    mapLayers?: BlendPreviewLayerInput[],
    runId?: string,
  ): Promise<any> {
    return invoke('run_plugin', {
      pluginInstance,
      contextJson: JSON.stringify(contextData),
      pythonPath,
      mapLayers,
      runId,
    });
  }

  async cancelPluginRun(runId: string): Promise<void> {
    return invoke('cancel_plugin_run', { runId });
  }

  async getPythonEnvironments(): Promise<string[]> {
    return invoke('get_python_environments');
  }

  async scaffoldPlugin(pluginName: string, targetDir: string): Promise<PluginInstance> {
    return invoke('scaffold_plugin', { pluginName, targetDir });
  }

  async checkSdkVersion(): Promise<string> {
    return invoke('check_sdk_version');
  }

  async updatePluginSdk(pluginFolderPath: string): Promise<string> {
    return invoke('update_plugin_sdk', { pluginFolderPath });
  }

  async readImageBase64(path: string): Promise<string> {
    return invoke('read_image_base64', { path });
  }

  async readTextFile(path: string): Promise<string> {
    return invoke('read_text_file', { path });
  }

  async writeTextFile(path: string, content: string): Promise<void> {
    return invoke('write_text_file', { path, content });
  }

  async exportMaps(options: any): Promise<void> {
    return invoke('export_maps', { options });
  }

  async blendMapPreview(
    layers: BlendPreviewLayerInput[],
    requestId: number,
    useCache: boolean,
  ): Promise<BlendPreviewResult> {
    // The backend answers with raw bytes (header + RGBA pixels), which `invoke` hands back as an ArrayBuffer.
    return parseBlendPreview(await invoke<ArrayBuffer>('blend_map_preview', { layers, requestId, useCache }));
  }

  async clearBlendCache(): Promise<void> {
    return invoke('clear_blend_cache');
  }

  async fetchMapTile(url: string): Promise<string> {
    return invoke('fetch_map_tile', { url });
  }

  async loadCustomUiConfig(): Promise<any> {
    return invoke('load_custom_ui_config');
  }

  async loadCustomUiPreset(): Promise<any> {
    return invoke('load_custom_ui_preset');
  }

  async checkPythonPackages(pythonPath: string, packages: string[]): Promise<Record<string, boolean>> {
    return invoke('check_python_packages', { pythonPath, packages });
  }

  async createVirtualenv(targetDir: string, basePython?: string): Promise<string> {
    return invoke('create_virtualenv', { targetDir, basePython });
  }

  async installPipPackages(pythonPath: string, packages: string[], findLinks?: string): Promise<string> {
    return invoke('install_pip_packages', { pythonPath, packages, findLinks });
  }

  async defaultVenvDir(pluginId: string): Promise<string> {
    return invoke('default_venv_dir', { pluginId });
  }

  async checkExportConflicts(files: string[]): Promise<string[]> {
    return invoke('check_export_conflicts', { files });
  }

  async executeExportPackage(options: any): Promise<any> {
    return invoke('execute_export_package', { options });
  }
}
