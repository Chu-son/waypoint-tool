import type { OptionsSchema } from './options';
import type { AttributeCardOffset, WaypointNode, WaypointSuppressionSet } from './waypoint';
import type { AnnotationGroup, AnnotationObject } from './annotation';
import type {
  CustomLayer,
  ExportRegion,
  LayerGroup,
  LayerVisibilitySet,
  MapEditPalette,
  MapSource,
  OccupancySettings,
  ProjectMapLayer,
} from './layer';
import type { DefaultExportFormat, ExportProfile, ExportTemplate } from './export';
import type { RobotFootprint } from './footprint';
import type { ConditionalStyleRule } from './style';
import type { GeoMapSettings } from './geo';
import type { PluginParamPreset } from './plugin';

export interface RecentProjectItem {
  path: string;
  name: string;
  lastOpened: number;
}

/**
 * プロジェクトファイル（.wptroj）から読み込んだ未正規化データ。
 * 旧バージョン形式を含むため、`projectMigration.ts` で `StrictProjectData` に正規化してから使う。
 */
export interface ProjectData {
  version?: number;
  root_node_ids?: string[];
  nodes?: Record<string, WaypointNode>;
  /** Loaded maps. Absent in files saved before a map could have several instances. */
  map_sources?: MapSource[];
  /** Map instances; in files without `map_sources` these are whole maps carrying their own image and info. */
  map_layers?: any[];
  layer_order?: string[];
  /** The layer tree. Absent in files saved before layer groups; `layer_order` is then the top level. */
  layer_root_ids?: unknown;
  layer_groups?: unknown;
  custom_layers?: CustomLayer[];
  annotation_objects?: AnnotationObject[];
  annotation_groups?: Record<string, AnnotationGroup>;
  root_annotation_ids?: string[];
  edit_layers?: any[]; // Legacy
  generated_layers?: any[]; // Legacy
  options_schema?: any;
  export_templates?: any;
  /** Files saved before template snapshots existed have none. */
  export_template_snapshots?: unknown;
  default_export_formats?: DefaultExportFormat[] | string[];
  export_regions?: any[];
  /** Files saved before layer visibility sets existed have neither field. */
  layer_visibility_sets?: unknown;
  active_layer_visibility_set_id?: unknown;
  /** Files saved before waypoint suppression sets existed have neither field. */
  waypoint_suppression_sets?: unknown;
  /** Files saved before the hand-drawn layer palette existed lack it. */
  map_edit_palette?: unknown;
  active_waypoint_suppression_set_id?: unknown;
  /** Files saved before attribute cards could be dragged lack it. */
  attribute_card_offsets?: unknown;
  /** Files saved before the picked attributes were saved lack it. */
  visible_attributes?: unknown;
  robot_footprint?: RobotFootprint;
  occupancy_settings?: OccupancySettings;
  default_map_opacity?: number;
  active_path_calculator_plugin_id?: string | null;
  path_calculator_params?: Record<string, any>;
  /** Inspector values remembered per plugin id (see `PluginParamPreset`). */
  plugin_param_presets?: Record<string, PluginParamPreset>;
  auto_recalculate_path?: boolean;
  path_color?: string;
  path_width?: number;
  path_opacity?: number;
  sync_path_width_with_footprint?: boolean;
  index_start_index?: 0 | 1;
  export_integers_as_float?: boolean;
  decimal_precision?: number;
  workflow_state?: any; // Legacy
  custom_ui_data?: any;
  conditional_styles?: ConditionalStyleRule[];
  conditional_styles_enabled?: boolean;
  /** 背景地図（OSM/衛星画像）の設定。形式は `geoMapNormalization.ts` で検証・補完する。 */
  geo_map?: unknown;
}

/**
 * アプリケーション内部標準・保存用の厳格型。
 * レガシー互換フィールドを除き、すべてのプロパティを具象型で必須定義。
 */
export interface StrictProjectData {
  version: number;
  root_node_ids: string[];
  nodes: Record<string, WaypointNode>;
  map_sources: MapSource[];
  map_layers: ProjectMapLayer[];
  /**
   * Ids of every map instance and custom layer, top of the stack first: the layer tree flattened. Read
   * only from files without `layer_root_ids`; written for versions that do not know layer groups.
   */
  layer_order: string[];
  /** Top level of the layer tree (layer and group ids, top first). */
  layer_root_ids: string[];
  layer_groups: Record<string, LayerGroup>;
  custom_layers: CustomLayer[];
  /** Two user-defined fill values for drawing on hand-drawn layers (`null` = empty slot). */
  map_edit_palette: MapEditPalette;
  annotation_objects: AnnotationObject[];
  annotation_groups: Record<string, AnnotationGroup>;
  root_annotation_ids: string[];
  export_regions: ExportRegion[];
  layer_visibility_sets: LayerVisibilitySet[];
  active_layer_visibility_set_id: string | null;
  waypoint_suppression_sets: WaypointSuppressionSet[];
  active_waypoint_suppression_set_id: string | null;
  /** Where the user dragged attribute cards to, by waypoint id. */
  attribute_card_offsets: Record<string, AttributeCardOffset>;
  /** Attributes the cards show, in order: `index`, `transform`, `options.<name>`. */
  visible_attributes: string[];
  options_schema: OptionsSchema | null;
  /** The project's own templates (`local`). */
  export_templates: ExportTemplate[];
  /**
   * Copies of the other templates the export profiles use (global templates of the PC it was saved on), so
   * that another PC exports the same format. See `ExportTemplate.scope`.
   */
  export_template_snapshots: ExportTemplate[];
  default_export_formats: DefaultExportFormat[];
  robot_footprint: RobotFootprint;
  occupancy_settings: OccupancySettings;
  default_map_opacity: number;
  active_path_calculator_plugin_id: string | null;
  path_calculator_params: Record<string, any>;
  plugin_param_presets: Record<string, PluginParamPreset>;
  auto_recalculate_path: boolean;
  path_color: string;
  path_width: number;
  path_opacity: number;
  sync_path_width_with_footprint: boolean;
  index_start_index: 0 | 1;
  export_integers_as_float: boolean;
  decimal_precision: number;
  conditional_styles: ConditionalStyleRule[];
  conditional_styles_enabled: boolean;
  export_profiles: ExportProfile[];
  active_export_profile_id: string | null;
  geo_map: GeoMapSettings;
  custom_ui_data: {
    workflow_state?: {
      current_step_index: number;
      max_reached_step_index: number;
      workflow_variables: Record<string, any>;
      step_execution_ids: Record<string, string>;
    };
    [key: string]: any;
  };
}
