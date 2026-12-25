import { PluginInstance, MapLayerClip, ImportFieldMapping, TemplateEngine } from '../types/store';
import type { ExportGeoOrigin } from '../utils/exportWaypointUtils';

export type MapLoadResult = {
  info: {
    image: string;
    resolution: number;
    origin: [number, number, number];
    negate: number;
    occupied_thresh: number;
    free_thresh: number;
  };
  image_data_b64: string;
  width: number;
  height: number;
};

export type ExportMapsOptions = {
  saveDir: string;
  format: 'ros_standard' | 'png_only';
  mapListFilename: string | null;
  regions: {
    name: string;
    rect: { x: number; y: number; width: number; height: number };
    layerVisibility: Record<string, boolean>;
  }[];
  layers: {
    id: string;
    name: string;
    image_base64?: string;
    info?: any;
    opacity: number;
    blend_mode: string;
    z_index: number;
    clip?: MapLayerClip | null;
  }[];
};

export type BlendPreviewLayerInput = {
  id: string;
  image_base64?: string;
  info?: any;
  blend_mode: string;
  z_index: number;
  visible: boolean;
  clip?: MapLayerClip | null;
};

export type BlendPreviewResult = {
  width: number;
  height: number;
  origin: [number, number, number];
  resolution: number;
  /** `width × height` セル、上の行から、1 セル 1 バイト（0 = Unknown, 1 = Free, 2 = Obstacle）。色は `cellsToRgba` で付ける。 */
  cells: Uint8Array;
};

/** プラグインの実行が中止されたときのエラー（バックエンドの `runner::CANCELLED_ERROR` と同じ文字）。 */
export const PLUGIN_RUN_CANCELLED = 'Plugin run was cancelled.';

export interface IBackendAPI {
  loadROSMap(yamlPath: string): Promise<MapLoadResult>;
  saveProject(path: string, data: any): Promise<void>;
  loadProject(path: string): Promise<any>;
  /** 構造検証済みだが未正規化の生 JSON を返す。呼び出し側で `normalizeOptionsSchema` を通すこと。 */
  loadOptionsSchema(yamlPath: string): Promise<unknown>;
  exportWaypoints(path: string, waypoints: Record<string, any>[], template?: string, imageB64?: string): Promise<void>;
  importWaypointsRaw(path: string): Promise<any>;
  inferImportMapping(templateContent: string, engine?: TemplateEngine): Promise<ImportFieldMapping>;
  fetchInstalledPlugins(): Promise<PluginInstance[]>;
  scanCustomPlugin(path: string): Promise<PluginInstance>;
  scanCustomPlugins(path: string): Promise<PluginInstance[]>;
  /**
   * `pythonPath` が空・未指定ならバックエンドが OS ごとの既定の Python を使う。
   * `runId` を渡すと `cancelPluginRun(runId)` で中止でき、中止されると `PLUGIN_RUN_CANCELLED` で失敗する。
   */
  runPlugin(
    pluginInstance: PluginInstance,
    contextData: any,
    pythonPath?: string,
    mapLayers?: BlendPreviewLayerInput[],
    runId?: string,
  ): Promise<any>;
  /** `runPlugin` に渡した `runId` の実行を中止する。もう終わっていれば何もしない。 */
  cancelPluginRun(runId: string): Promise<void>;
  /** 検出された Python（同梱の Python は含まない。それは未指定のときに自動で使われる）。 */
  getPythonEnvironments(): Promise<string[]>;
  scaffoldPlugin(pluginName: string, targetDir: string): Promise<PluginInstance>;
  checkSdkVersion(): Promise<string>;
  updatePluginSdk(pluginFolderPath: string): Promise<string>;
  readImageBase64(path: string): Promise<string>;
  readTextFile(path: string): Promise<string>;
  writeTextFile(path: string, content: string): Promise<void>;
  exportMaps(options: ExportMapsOptions): Promise<void>;
  /**
   * `requestId` は呼び出しのたびに増やす。より新しい要求が届くと、古い要求は計算を途中で打ち切って
   * `BLEND_PREVIEW_CANCELLED` で失敗する（結果が捨てられる要求が CPU を使い続けないため）。
   */
  blendMapPreview(layers: BlendPreviewLayerInput[], requestId: number, useCache: boolean): Promise<BlendPreviewResult>;
  /**
   * `blendMapPreview` に `useCache: true` を渡すと、バックエンドはデコード済みのレイヤーをメモリに残す。
   * プレビューを止めたとき・キャッシュの設定を切ったときに、それを手放す。
   */
  clearBlendCache(): Promise<void>;
  loadCustomUiConfig(): Promise<any>;
  loadCustomUiPreset(): Promise<{ type: 'dev' | 'sample'; path: string; config: any } | null>;
  checkPythonPackages(pythonPath: string, packages: string[]): Promise<Record<string, boolean>>;
  createVirtualenv(targetDir: string, basePython?: string): Promise<string>;
  /** `findLinks`（wheel ファイルのフォルダ）を渡すと、ネットワークを使わずそのフォルダだけから入れる。 */
  installPipPackages(pythonPath: string, packages: string[], findLinks?: string): Promise<string>;
  /** プラグインの venv の既定の作成先（アプリのローカルデータのフォルダの下）。 */
  defaultVenvDir(pluginId: string): Promise<string>;
  checkExportConflicts(files: string[]): Promise<string[]>;
  executeExportPackage(options: ExecuteExportPackageOptions): Promise<ExportResultSummary>;
  /** 背景地図タイルを取得（ディスクキャッシュ優先）し、`data:` URL で返す。 */
  fetchMapTile(url: string): Promise<string>;
}

/** Writes the package's `waypoints` to one file. */
export type PackageExportWaypointItem = {
  path: string;
  template?: string;
  /** 省略時はバックエンド側で 'handlebars' として扱われる。 */
  engine?: TemplateEngine;
  /** true: also write the package's `map_image_b64` next to the file (same name, `.png`). */
  include_map_image: boolean;
  /** Index into the package's `waypoint_variants`; absent writes the package's `waypoints`. */
  waypoint_variant?: number;
};

export type PackageExportLayer = {
  id: string;
  name: string;
  image_base64?: string;
  info?: any;
  opacity: number;
  blend_mode: string;
  z_index: number;
  clip?: MapLayerClip | null;
};

/** Blends the package's `layers` that `region.layerVisibility` shows into one map file. */
export type PackageExportMapItem = {
  save_path: string;
  format: 'ros_standard' | 'png_only';
  region: {
    name: string;
    rect: { x: number; y: number; width: number; height: number };
    layerVisibility: Record<string, boolean>;
  };
};

export type PackageExportMapListItem = {
  /** Absolute path of the list file. */
  path: string;
  /** One map name per line, in output order. */
  entries: string[];
  /** true: keep the existing lines and add only the names it lacks. false: replace per the conflict resolution. */
  append: boolean;
};

export type ExecuteExportPackageOptions = {
  root_dir: string;
  conflict_resolution: 'overwrite' | 'backup_file';
  session_timestamp: string;
  /** Project-wide values exposed to waypoint templates as `globals`. */
  globals: Record<string, any>;
  /** Aligned map origin (lat/lon, UTM, heading) exposed to waypoint templates as `geo`. */
  geo: ExportGeoOrigin;
  /** true の場合、整数値も float 形式（0 → 0.0）で出力する（`index` と `integer_keys` を除く）。 */
  float_numbers: boolean;
  /** float 化から除外する、スキーマ上 integer 型のオプション名。 */
  integer_keys: string[];
  // Large data is sent once and shared by the items: an item repeating it would multiply the request
  // (every layer image per map region) that the IPC has to serialize and the backend to decode.
  /** Waypoints a waypoint item writes unless it names a variant. */
  waypoints: Record<string, any>[];
  /** Waypoints with a suppression set applied, one list per set that items name (shared by those items). */
  waypoint_variants?: ExecuteExportPackageOptions['waypoints'][];
  /** Canvas screenshot (base64 PNG) for waypoint items with `include_map_image`. */
  map_image_b64?: string;
  /** Every layer a map item might draw, hidden ones included; each item picks its own with its visibility. */
  layers: PackageExportLayer[];
  waypoint_items: PackageExportWaypointItem[];
  map_items: PackageExportMapItem[];
  map_lists: PackageExportMapListItem[];
};

export type ExportResultSummary = {
  exported_files_count: number;
  backed_up_files: string[];
};

export interface OpenDialogOptions {
  multiple?: boolean;
  directory?: boolean;
  defaultPath?: string;
  filters?: {
    name: string;
    extensions: string[];
  }[];
}

export interface SaveDialogOptions {
  defaultPath?: string;
  filters?: {
    name: string;
    extensions: string[];
  }[];
}

export interface IDialogAPI {
  open(options?: OpenDialogOptions): Promise<string | string[] | null>;
  save(options?: SaveDialogOptions): Promise<string | null>;
  ask(message: string, options?: any): Promise<boolean>;
  /** Show an informational message box and wait until the user dismisses it. */
  message(message: string, options?: MessageDialogOptions): Promise<void>;
  /** Ask with Yes / No / Cancel buttons (labels are customizable). Resolves to the pressed button. */
  choose(message: string, options?: ChooseDialogOptions): Promise<ChooseResult>;
}

export type ChooseResult = 'yes' | 'no' | 'cancel';

export type ChooseDialogOptions = MessageDialogOptions & {
  /** Button labels; omitted ones use the system defaults. */
  labels?: { yes?: string; no?: string; cancel?: string };
};

export type MessageDialogOptions = {
  title?: string;
  kind?: 'info' | 'warning' | 'error';
};

/** Application process and main-window control. */
export interface IAppAPI {
  getVersion(): Promise<string>;
  /** Quit immediately, bypassing the close-requested handler. */
  forceExit(): Promise<void>;
  openDevtools(): Promise<void>;
  setWindowTitle(title: string): Promise<void>;
  minimizeWindow(): Promise<void>;
  toggleMaximizeWindow(): Promise<void>;
  /** Persist window size/position so it is restored on next launch. */
  saveWindowState(): Promise<void>;
  /**
   * The persisted global settings (zustand persist payload as a JSON string), or `null` if none
   * were saved yet. Stored in the app config directory so every way of launching the app shares it.
   */
  loadUserSettings(): Promise<string | null>;
  saveUserSettings(contents: string): Promise<void>;
  /**
   * Intercept the window close button. The default close is always prevented; the handler
   * decides whether to quit (e.g. by calling `forceExit`). Resolves to an unsubscribe function.
   */
  onCloseRequested(handler: () => void | Promise<void>): Promise<() => void>;
}
