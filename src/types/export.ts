export type ImportFieldMapping = {
  itemsPath?: string;
  id?: string;
  x: string;
  y: string;
  z?: string;
  yaw?: string;
  qx?: string;
  qy?: string;
  qz?: string;
  qw?: string;
  optionsPath?: string;
};

/** エクスポートテンプレートのレンダリングエンジン。省略時（旧プロジェクトのテンプレート）は後方互換のため Handlebars。 */
export type TemplateEngine = 'handlebars' | 'jinja';

export type ExportTemplate = {
  id: string;
  name: string;
  extension: string;
  suffix: string;
  content: string;
  /**
   * Where the template is kept. `global` (also when absent): this PC's app settings. `local`: the project.
   * `snapshot`: a copy of another PC's global template that a project saved because its export profiles use
   * it, restored on a PC that does not have it. A snapshot is not stored in the settings, and the project
   * saves it again while a profile still uses it.
   */
  scope?: 'global' | 'local' | 'snapshot';
  importMapping?: ImportFieldMapping;
  /** 省略時は 'handlebars'（後方互換）。新規作成するテンプレートの既定は 'jinja'。 */
  engine?: TemplateEngine;
};

export type DefaultExportFormat = {
  id: string; // e.g. '__default_yaml__'
  name: string;
  extension: string;
  suffix: string;
  enabled: boolean;
};

export type ExportTargetType = 'waypoint_template' | 'waypoint_default' | 'map_region' | 'map_all_regions';

export type ConflictResolution = 'overwrite' | 'backup_file';

export interface ExportTargetItem {
  id: string;
  type: ExportTargetType;
  sourceId: string;
  /**
   * The output path below the root, with variables: folder and file name. With `extensionMode` it holds no
   * extension (see `utils/exportPathParts.ts`); without it (items saved before the split), an extension
   * written at its end is used as it is.
   */
  relativePathPattern: string;
  /**
   * How the file's extension is chosen. `format`: the extension of the item's format (for maps, the map
   * format's). `custom`: `customExtension`. Absent: the item predates this field (legacy rules).
   */
  extensionMode?: 'format' | 'custom';
  /** The extension without the dot, for `extensionMode: 'custom'`. Empty: no extension. */
  customExtension?: string;
  mapFormat?: 'ros_standard' | 'png_only';
  includeMapImage?: boolean;
  /** Map items only: the layer visibility set that decides which layers are drawn. Absent means the current display. */
  visibilitySetId?: string;
  /**
   * Waypoint items only: the waypoint suppression set that decides which waypoints the file contains.
   * Absent means the current suppression.
   */
  suppressionSetId?: string;
  /** Map items only: also list the output maps in a text file in the same directory. Absent means no list. */
  mapList?: ExportMapList;
  enabled: boolean;
}

/** How an existing list file is treated: `append` adds only the names it lacks, `conflict_setting` follows the profile. */
export type MapListExisting = 'append' | 'conflict_setting';

export interface ExportMapList {
  fileName: string;
  existing: MapListExisting;
}

export interface ExportProfile {
  id: string;
  name: string;
  description?: string;
  outputRootDir?: string;
  conflictResolution: ConflictResolution;
  items: ExportTargetItem[];
}
