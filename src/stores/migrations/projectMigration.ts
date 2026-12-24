import {
  AttributeCardOffset,
  StrictProjectData,
  CustomLayer,
  RobotFootprint,
  OccupancySettings,
  DefaultExportFormat,
  RectangularFootprint,
  CircularFootprint,
  ConditionalStyleRule,
  ExportMapList,
  ExportProfile,
  ExportTargetItem,
  ExportTemplate,
  LayerVisibilitySet,
  OptionsSchema,
  WaypointSuppressionSet,
} from '../../types/store';
import { DEFAULT_PATH_COLOR } from '../../utils/colorPresets';
import { normalizeGeoMap } from './geoMapNormalization';
import { normalizeMapStack } from './mapStackNormalization';
import { normalizeLayerTreeData } from './layerTreeNormalization';
import { normalizeBasePoses } from '../../utils/basePoseNormalization';
import { layerOrderOf } from '../../utils/layerTree';
import { suppressionSetTargetIds } from '../../utils/waypointSuppressionSets';
import { normalizeMapEditPalette } from '../../utils/mapEditTools';
import { normalizeOptionsSchema } from '../../utils/optionSchema';
import { v4 as uuidv4 } from 'uuid';
import { normalizePluginParamPresets } from '../../utils/pluginParamPresets';

export const DEFAULT_ROBOT_FOOTPRINT: CircularFootprint = {
  type: 'circular',
  radius: 0.3,
};

export const DEFAULT_OCCUPANCY_SETTINGS: OccupancySettings = {
  defaultOccupiedThresh: 0.65,
  defaultFreeThresh: 0.196,
  defaultNegate: 0,
};

export const DEFAULT_MAP_OPACITY = 0.5;

export const DEFAULT_CONDITIONAL_STYLES: ConditionalStyleRule[] = [];
export const DEFAULT_CONDITIONAL_STYLES_ENABLED = true;

export const DEFAULT_EXPORT_FORMATS: DefaultExportFormat[] = [
  { id: '__default_yaml__', name: 'YAML Document', extension: 'yaml', suffix: '_yaml', enabled: true },
  { id: '__default_json__', name: 'JSON Document', extension: 'json', suffix: '_json', enabled: true },
];

export const DEFAULT_EXPORT_PROFILES: ExportProfile[] = [
  {
    id: 'default_profile',
    name: '標準エクスポート',
    description: 'Waypoint YAML と Map PGM/YAML を一括出力する標準構成',
    conflictResolution: 'backup_file',
    items: [
      {
        id: 'item_default_wp',
        type: 'waypoint_default',
        sourceId: '__default_yaml__',
        relativePathPattern: 'waypoints/{{yyyymmdd}}_waypoints.yaml',
        enabled: true,
      },
      {
        id: 'item_default_map',
        type: 'map_all_regions',
        sourceId: 'all',
        relativePathPattern: 'Map/{{name}}.pgm',
        mapFormat: 'ros_standard',
        enabled: true,
      },
    ],
  },
];

export const DEFAULT_ACTIVE_EXPORT_PROFILE_ID = 'default_profile';

/**
 * ロボットフットプリントの型別厳格正規化。
 * rectangular / polygon 型に radius などの別形状プロパティが混入するのを防ぐ。
 */
export function normalizeRobotFootprint(rawFootprint: any): RobotFootprint {
  if (!rawFootprint || typeof rawFootprint !== 'object') {
    return { ...DEFAULT_ROBOT_FOOTPRINT };
  }

  if (rawFootprint.type === 'rectangular') {
    const length = typeof rawFootprint.length === 'number' ? rawFootprint.length : 0.6;
    const width = typeof rawFootprint.width === 'number' ? rawFootprint.width : 0.4;
    const res: RectangularFootprint = {
      type: 'rectangular',
      length,
      width,
    };
    if (typeof rawFootprint.offset_x === 'number') {
      res.offset_x = rawFootprint.offset_x;
    } else if (typeof rawFootprint.offsetX === 'number') {
      res.offset_x = rawFootprint.offsetX;
    }
    if (typeof rawFootprint.offset_y === 'number') {
      res.offset_y = rawFootprint.offset_y;
    } else if (typeof rawFootprint.offsetY === 'number') {
      res.offset_y = rawFootprint.offsetY;
    }
    return res;
  }

  if (rawFootprint.type === 'polygon') {
    const points = Array.isArray(rawFootprint.points)
      ? rawFootprint.points.map((pt: any) => [Number(pt[0]) || 0, Number(pt[1]) || 0] as [number, number])
      : [
          [0.3, 0.2],
          [-0.3, 0.2],
          [-0.3, -0.2],
          [0.3, -0.2],
        ];
    return {
      type: 'polygon',
      points,
    };
  }

  return {
    type: 'circular',
    radius: typeof rawFootprint.radius === 'number' ? rawFootprint.radius : DEFAULT_ROBOT_FOOTPRINT.radius,
  };
}

/**
 * 既知の旧プラグイン識別子・クラス名と正式プラグインIDのマッピング辞書
 */
export const LEGACY_PLUGIN_ID_MAP: Record<string, string> = {
  SweepOffsetLinesGenerator: 'sweep_offset_lines_generator',
  SweepGenerator: 'sweep_generator',
  PathInterpolationGenerator: 'path_interpolation_generator',
  LinePathGenerator: 'line_path_generator',
  RectSearchGenerator: 'rect_search_generator',
  RectSearchObstacleGenerator: 'rect_search_obstacle_generator',
  ZigzagPathGenerator: 'zigzag_path_generator',
  DijkstraPathCalculator: 'dijkstra_path_calculator',
  DrivableAreaLayerGenerator: 'drivable_area_layer_generator',
  DrivableAreaAnnotationGenerator: 'drivable_area_annotation_generator',
  NoiseFilterLayerGenerator: 'noise_filter_layer_generator',
};

/**
 * エクスポート項目の拡張子の決め方（`extensionMode` / `customExtension`）。無い項目（分割前に保存されたもの）は、
 * 無いまま残して従来の規則で出力させる。
 */
function normalizeExtensionChoice(raw: {
  extensionMode?: unknown;
  customExtension?: unknown;
}): Pick<ExportTargetItem, 'extensionMode' | 'customExtension'> | Record<string, never> {
  if (raw.extensionMode === 'format') return { extensionMode: 'format' };
  if (raw.extensionMode === 'custom') {
    return {
      extensionMode: 'custom',
      customExtension: typeof raw.customExtension === 'string' ? raw.customExtension : '',
    };
  }
  return {};
}

/** エクスポート項目のマップ一覧設定。ファイル名が空・不正なものは設定なしとして落とす。 */
function normalizeMapList(raw: any): { mapList: ExportMapList } | Record<string, never> {
  const fileName = raw?.fileName ?? raw?.file_name;
  if (typeof fileName !== 'string' || fileName.trim() === '') return {};
  const existing = raw.existing === 'conflict_setting' ? 'conflict_setting' : 'append';
  return { mapList: { fileName: fileName.trim(), existing } };
}

/**
 * 頭字語（例: RS, ROS等）に対応した CamelCase/PascalCase -> snake_case 変換関数
 */
export function toSnakeCase(str: string): string {
  if (!str) return '';
  return str
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z\d])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toLowerCase();
}

/**
 * プラグイン識別子を決定論的に正規化する。
 * 1. 既知の旧ID辞書（LEGACY_PLUGIN_ID_MAP）
 * 2. 頭字語対応 snake_case 変換
 */
export function normalizePluginId(id: string): string {
  if (!id) return id;
  if (LEGACY_PLUGIN_ID_MAP[id]) {
    return LEGACY_PLUGIN_ID_MAP[id];
  }
  return toSnakeCase(id);
}

/**
 * v1 データの正規化パイプライン。
 * 全27フィールドを厳格に検証・補完し、型安全な StrictProjectData を生成する。
 */
export function normalizeV1(raw: any): StrictProjectData {
  const data = raw && typeof raw === 'object' ? raw : {};

  // 1. ノード・ID
  const rawRootNodeIds = data.root_node_ids ?? data.rootNodeIds;
  const rootNodeIds: string[] = Array.isArray(rawRootNodeIds) ? rawRootNodeIds : [];
  const rawNodes = data.nodes && typeof data.nodes === 'object' && !Array.isArray(data.nodes) ? data.nodes : {};
  const nodes: Record<string, any> = { ...rawNodes };

  Object.keys(nodes).forEach((id) => {
    // 抑制・非表示は true のときだけ持つ（false や不正な値は「設定なし」に揃える）。
    const flagged = nodes[id];
    if (flagged && typeof flagged === 'object' && ('suppressed' in flagged || 'hidden' in flagged)) {
      const { suppressed, hidden, ...rest } = flagged;
      nodes[id] = { ...rest, ...(suppressed === true ? { suppressed } : {}), ...(hidden === true ? { hidden } : {}) };
    }
    const node = nodes[id];
    if (node && node.type === 'generator') {
      let pluginId = node.plugin_id;
      if (!pluginId && Array.isArray(node.children_ids)) {
        for (const childId of node.children_ids) {
          const child = nodes[childId];
          if (child?.options?.generated_by && typeof child.options.generated_by === 'string') {
            pluginId = child.options.generated_by;
            break;
          }
        }
      }
      if (pluginId) {
        nodes[id] = {
          ...node,
          plugin_id: normalizePluginId(pluginId),
        };
      }
    }
  });

  // 2. デフォルトマップ透過度
  const defaultMapOpacity =
    typeof data.default_map_opacity === 'number'
      ? data.default_map_opacity
      : typeof data.defaultMapOpacity === 'number'
        ? data.defaultMapOpacity
        : DEFAULT_MAP_OPACITY;

  // 3. カスタムレイヤー (edit_layers / generated_layers の吸収)
  // 旧形式は各レイヤーが z_index を持つ。積み順は layer_order に一本化したため、
  // ここでは z_index の昇順（= 配列の上から下）に並べてからフィールドを除去する。
  const legacyZIndex = new Map<string, number>();
  let customLayers: CustomLayer[] = [];
  const rawCustomLayers = data.custom_layers ?? data.customLayers;
  if (Array.isArray(rawCustomLayers)) {
    customLayers = rawCustomLayers.map((l: any, i: number) => {
      const id = l?.id || uuidv4();
      legacyZIndex.set(id, typeof l?.z_index === 'number' ? l.z_index : i);
      return {
        ...l,
        id,
        is_reference: l?.is_reference ?? false,
        editObjects:
          l?.type === 'manual'
            ? Array.isArray(l.editObjects ?? l.edit_objects)
              ? (l.editObjects ?? l.edit_objects).map((o: any) => ({ ...o, id: o?.id || uuidv4() }))
              : []
            : undefined,
      };
    });
  } else {
    const rawEdit = data.edit_layers ?? data.editLayers;
    if (Array.isArray(rawEdit)) {
      rawEdit.forEach((el: any) => {
        const id = el?.id || uuidv4();
        legacyZIndex.set(id, typeof el?.z_index === 'number' ? el.z_index : customLayers.length);
        customLayers.push({
          id,
          name: el?.name || 'Manual Layer',
          type: 'manual',
          visible: el?.visible ?? true,
          opacity: typeof el?.opacity === 'number' ? el.opacity : 1.0,
          blend_mode: el?.blend_mode || 'overwrite',
          is_reference: el?.is_reference ?? false,
          editObjects: Array.isArray(el?.editObjects ?? el?.edit_objects)
            ? (el.editObjects ?? el.edit_objects).map((obj: any) => ({ ...obj, id: obj?.id || uuidv4() }))
            : [],
        });
      });
    }
    const rawGen = data.generated_layers ?? data.generatedLayers;
    if (Array.isArray(rawGen)) {
      rawGen.forEach((gl: any) => {
        const id = gl?.id || uuidv4();
        legacyZIndex.set(id, typeof gl?.z_index === 'number' ? gl.z_index : customLayers.length);
        customLayers.push({
          id,
          name: gl?.name || 'Generated Layer',
          type: 'plugin',
          plugin_id: gl?.plugin_id || '',
          params: gl?.params || {},
          interaction_data: gl?.interaction_data || {},
          image_base64: gl?.image_base64 || '',
          info: gl?.info || {},
          visible: gl?.visible ?? true,
          opacity: typeof gl?.opacity === 'number' ? gl.opacity : 0.7,
          blend_mode: gl?.blend_mode || 'overwrite',
          is_reference: gl?.is_reference ?? false,
        });
      });
    }
  }
  customLayers = customLayers
    .map((layer): CustomLayer => {
      const { z_index: _legacyZIndex, ...rest } = layer as CustomLayer & { z_index?: number };
      return rest as CustomLayer;
    })
    .sort((a, b) => (legacyZIndex.get(a.id) ?? 0) - (legacyZIndex.get(b.id) ?? 0));

  // 4. マップレイヤー（ソース / インスタンス / 積み順）
  const { mapSources, mapLayers, layerOrder } = normalizeMapStack(data, customLayers, defaultMapOpacity);
  const layerTree = normalizeLayerTreeData(data, layerOrder);

  // 5. アノテーション
  const rawAnnotations = data.annotation_objects ?? data.annotationObjects;
  let rawAnnotationList: any[] = [];
  if (Array.isArray(rawAnnotations)) {
    rawAnnotationList = rawAnnotations;
  } else if (rawAnnotations && typeof rawAnnotations === 'object') {
    rawAnnotationList = Object.values(rawAnnotations);
  }
  const annotationObjects = rawAnnotationList.map((a: any) => ({
    ...a,
    id: a?.id || uuidv4(),
    options: a?.options && typeof a.options === 'object' && !Array.isArray(a.options) ? { ...a.options } : {},
  }));

  const rawAnnotationGroups = data.annotation_groups ?? data.annotationGroups;
  const annotationGroups =
    rawAnnotationGroups && typeof rawAnnotationGroups === 'object' && !Array.isArray(rawAnnotationGroups)
      ? rawAnnotationGroups
      : {};

  const rawRootAnnotationIds = data.root_annotation_ids ?? data.rootAnnotationIds;
  const rootAnnotationIds: string[] = Array.isArray(rawRootAnnotationIds)
    ? rawRootAnnotationIds
    : Object.keys(annotationGroups).length > 0
      ? [...Object.keys(annotationGroups), ...annotationObjects.filter((a: any) => !a.group_id).map((a: any) => a.id)]
      : annotationObjects.map((a: any) => a.id);

  // 6. エクスポート領域・テンプレート
  const rawExportRegions = data.export_regions ?? data.exportRegions;
  const exportRegions = Array.isArray(rawExportRegions) ? rawExportRegions : [];

  // スキーマ未定義（null）と、フィールド0件の空スキーマは意味が異なるため区別する。
  // 旧形式（list の item_type がフラットに置かれた形等）は normalizeOptionsSchema が吸収する。
  const rawOptionsSchema = data.options_schema ?? data.optionsSchema;
  const optionsSchema: OptionsSchema | null =
    rawOptionsSchema && typeof rawOptionsSchema === 'object' ? normalizeOptionsSchema(rawOptionsSchema) : null;

  const rawExportTemplates = data.export_templates ?? data.exportTemplates;
  const exportTemplates = Array.isArray(rawExportTemplates) ? rawExportTemplates : [];
  const exportTemplateSnapshots = Array.isArray(data.export_template_snapshots)
    ? (data.export_template_snapshots as ExportTemplate[])
    : [];

  // 7. エクスポートフォーマット
  let defaultExportFormats: DefaultExportFormat[] = DEFAULT_EXPORT_FORMATS;
  const rawFormats = data.default_export_formats ?? data.defaultExportFormats;
  if (Array.isArray(rawFormats) && rawFormats.length > 0) {
    defaultExportFormats = rawFormats.map((f: any) => {
      if (typeof f === 'string') {
        const ext = f.toLowerCase().replace(/^\./, '');
        return {
          id: `__default_${ext}__`,
          name: `${ext.toUpperCase()} Document`,
          extension: ext,
          suffix: `_${ext}`,
          enabled: true,
        };
      }
      return f;
    });
  }

  // 8. ロボットフットプリント & 占有グリッド設定
  const robotFootprint = normalizeRobotFootprint(data.robot_footprint ?? data.robotFootprint);

  const rawOcc = data.occupancy_settings ?? data.occupancySettings ?? {};
  const occupancySettings: OccupancySettings = {
    defaultOccupiedThresh:
      typeof rawOcc.defaultOccupiedThresh === 'number'
        ? rawOcc.defaultOccupiedThresh
        : DEFAULT_OCCUPANCY_SETTINGS.defaultOccupiedThresh,
    defaultFreeThresh:
      typeof rawOcc.defaultFreeThresh === 'number'
        ? rawOcc.defaultFreeThresh
        : DEFAULT_OCCUPANCY_SETTINGS.defaultFreeThresh,
    defaultNegate:
      rawOcc.defaultNegate === 1 || rawOcc.defaultNegate === 0
        ? rawOcc.defaultNegate
        : DEFAULT_OCCUPANCY_SETTINGS.defaultNegate,
  };

  // 9. 経路計算
  // (旧ファイルの left/right_panel_view_mode は読み捨てる。パネルのレイアウトはアプリ設定で、プロジェクトには持たない)
  const activePathCalculatorPluginId =
    typeof (data.active_path_calculator_plugin_id ?? data.activePathCalculatorPluginId) === 'string'
      ? (data.active_path_calculator_plugin_id ?? data.activePathCalculatorPluginId)
      : null;

  const rawPathCalcParams = data.path_calculator_params ?? data.pathCalculatorParams;
  const pathCalculatorParams =
    rawPathCalcParams && typeof rawPathCalcParams === 'object' && !Array.isArray(rawPathCalcParams)
      ? rawPathCalcParams
      : {};

  const autoRecalculatePath = data.auto_recalculate_path ?? data.autoRecalculatePath ?? true;
  const pathColor = data.path_color || data.pathColor || DEFAULT_PATH_COLOR;
  const pathWidth = typeof (data.path_width ?? data.pathWidth) === 'number' ? (data.path_width ?? data.pathWidth) : 0.1;
  const pathOpacity =
    typeof (data.path_opacity ?? data.pathOpacity) === 'number' ? (data.path_opacity ?? data.pathOpacity) : 0.7;
  const syncPathWidthWithFootprint = data.sync_path_width_with_footprint ?? data.syncPathWidthWithFootprint ?? false;

  const rawIndex = data.index_start_index ?? data.indexStartIndex;
  const indexStartIndex: 0 | 1 = Number(rawIndex) === 1 ? 1 : 0;

  const exportIntegersAsFloat = (data.export_integers_as_float ?? data.exportIntegersAsFloat) !== false;

  const decimalPrecision =
    typeof (data.decimal_precision ?? data.decimalPrecision) === 'number'
      ? (data.decimal_precision ?? data.decimalPrecision)
      : 6;

  // 10. 条件付き書式 (Conditional Styles)
  const rawConditionalStyles = data.conditional_styles ?? data.conditionalStyles;
  const conditionalStyles: ConditionalStyleRule[] = Array.isArray(rawConditionalStyles)
    ? rawConditionalStyles
    : DEFAULT_CONDITIONAL_STYLES;

  const conditionalStylesEnabled =
    typeof (data.conditional_styles_enabled ?? data.conditionalStylesEnabled) === 'boolean'
      ? (data.conditional_styles_enabled ?? data.conditionalStylesEnabled)
      : DEFAULT_CONDITIONAL_STYLES_ENABLED;

  // 11. カスタムUI & ワークフロー状態 (camelCase 解決とクリーンアップ)
  const rawCustomUi = data.custom_ui_data ?? data.customUiData ?? {};
  const customUiData: Record<string, any> =
    rawCustomUi && typeof rawCustomUi === 'object' && !Array.isArray(rawCustomUi) ? { ...rawCustomUi } : {};

  const legacyWorkflow = data.workflow_state ?? data.workflowState;
  const wsSource = customUiData.workflow_state ?? customUiData.workflowState ?? legacyWorkflow;

  delete customUiData.workflowState;
  delete customUiData.workflow_state;

  if (wsSource && typeof wsSource === 'object') {
    customUiData.workflow_state = {
      current_step_index:
        typeof (wsSource.current_step_index ?? wsSource.currentStepIndex) === 'number'
          ? (wsSource.current_step_index ?? wsSource.currentStepIndex)
          : 0,
      max_reached_step_index:
        typeof (wsSource.max_reached_step_index ?? wsSource.maxReachedStepIndex) === 'number'
          ? (wsSource.max_reached_step_index ?? wsSource.maxReachedStepIndex)
          : 0,
      workflow_variables:
        (wsSource.workflow_variables ?? wsSource.workflowVariables) &&
        typeof (wsSource.workflow_variables ?? wsSource.workflowVariables) === 'object'
          ? { ...(wsSource.workflow_variables ?? wsSource.workflowVariables) }
          : {},
      step_execution_ids:
        (wsSource.step_execution_ids ?? wsSource.stepExecutionIds) &&
        typeof (wsSource.step_execution_ids ?? wsSource.stepExecutionIds) === 'object'
          ? { ...(wsSource.step_execution_ids ?? wsSource.stepExecutionIds) }
          : {},
    };
  }

  // エクスポートプロファイル
  const rawExportProfiles = data.export_profiles ?? data.exportProfiles;
  const exportProfiles: ExportProfile[] =
    Array.isArray(rawExportProfiles) && rawExportProfiles.length > 0
      ? rawExportProfiles.map((p: any) => ({
          id: typeof p.id === 'string' ? p.id : uuidv4(),
          name: typeof p.name === 'string' ? p.name : 'Untitled Profile',
          description: typeof p.description === 'string' ? p.description : '',
          outputRootDir:
            typeof (p.outputRootDir ?? p.output_root_dir) === 'string'
              ? (p.outputRootDir ?? p.output_root_dir)
              : undefined,
          conflictResolution:
            p.conflictResolution === 'overwrite' || p.conflict_resolution === 'overwrite' ? 'overwrite' : 'backup_file',
          items: Array.isArray(p.items)
            ? p.items.map((item: any) => ({
                id: typeof item.id === 'string' ? item.id : uuidv4(),
                type: ['waypoint_template', 'waypoint_default', 'map_region', 'map_all_regions'].includes(item.type)
                  ? item.type
                  : 'waypoint_default',
                sourceId:
                  typeof (item.sourceId ?? item.source_id) === 'string'
                    ? (item.sourceId ?? item.source_id)
                    : '__default_yaml__',
                relativePathPattern:
                  typeof (item.relativePathPattern ?? item.relative_path_pattern) === 'string'
                    ? (item.relativePathPattern ?? item.relative_path_pattern)
                    : 'waypoints/{{yyyymmdd}}_waypoints.yaml',
                mapFormat:
                  item.mapFormat === 'png_only' || item.map_format === 'png_only' ? 'png_only' : 'ros_standard',
                includeMapImage: Boolean(item.includeMapImage ?? item.include_map_image),
                ...(typeof (item.visibilitySetId ?? item.visibility_set_id) === 'string'
                  ? { visibilitySetId: item.visibilitySetId ?? item.visibility_set_id }
                  : {}),
                ...(typeof (item.suppressionSetId ?? item.suppression_set_id) === 'string'
                  ? { suppressionSetId: item.suppressionSetId ?? item.suppression_set_id }
                  : {}),
                ...normalizeMapList(item.mapList ?? item.map_list),
                ...normalizeExtensionChoice(item),
                enabled: item.enabled !== false,
              }))
            : [],
        }))
      : [...DEFAULT_EXPORT_PROFILES];

  const rawActiveProfileId = data.active_export_profile_id ?? data.activeExportProfileId;
  const activeExportProfileId: string | null =
    typeof rawActiveProfileId === 'string' ? rawActiveProfileId : (exportProfiles[0]?.id ?? null);

  // レイヤー表示セット。存在しないレイヤー・グループのエントリは、ここで取り除く。
  const existingLayerIds = new Set([
    ...mapLayers.map((l) => l.id),
    ...customLayers.map((l) => l.id),
    ...Object.keys(layerTree.layerGroups),
  ]);
  const rawVisibilitySets = data.layer_visibility_sets ?? data.layerVisibilitySets;
  const layerVisibilitySets: LayerVisibilitySet[] = Array.isArray(rawVisibilitySets)
    ? rawVisibilitySets
        .filter((s: any) => s && typeof s === 'object')
        .map((s: any) => ({
          id: typeof s.id === 'string' ? s.id : uuidv4(),
          name: typeof s.name === 'string' && s.name.trim() ? s.name : 'Layer Set',
          visibility: Object.fromEntries(
            Object.entries(s.visibility && typeof s.visibility === 'object' ? s.visibility : {}).filter(
              ([layerId, visible]) => typeof visible === 'boolean' && existingLayerIds.has(layerId),
            ),
          ) as Record<string, boolean>,
        }))
    : [];

  const rawActiveVisibilitySetId = data.active_layer_visibility_set_id ?? data.activeLayerVisibilitySetId;
  const activeLayerVisibilitySetId: string | null = layerVisibilitySets.some((s) => s.id === rawActiveVisibilitySetId)
    ? rawActiveVisibilitySetId
    : null;

  // ウェイポイントの抑制セット。存在しないノードやジェネレーターの子のエントリは、ここで取り除く。
  const suppressionTargets = new Set(suppressionSetTargetIds({ rootNodeIds, nodes }));
  const rawSuppressionSets = data.waypoint_suppression_sets ?? data.waypointSuppressionSets;
  const waypointSuppressionSets: WaypointSuppressionSet[] = Array.isArray(rawSuppressionSets)
    ? rawSuppressionSets
        .filter((s: any) => s && typeof s === 'object')
        .map((s: any) => ({
          id: typeof s.id === 'string' ? s.id : uuidv4(),
          name: typeof s.name === 'string' && s.name.trim() ? s.name : 'Route Variant',
          suppressed: Object.fromEntries(
            Object.entries(s.suppressed && typeof s.suppressed === 'object' ? s.suppressed : {}).filter(
              ([nodeId, value]) => typeof value === 'boolean' && suppressionTargets.has(nodeId),
            ),
          ) as Record<string, boolean>,
        }))
    : [];
  const rawActiveSuppressionSetId = data.active_waypoint_suppression_set_id ?? data.activeWaypointSuppressionSetId;
  const activeWaypointSuppressionSetId: string | null = waypointSuppressionSets.some(
    (s) => s.id === rawActiveSuppressionSetId,
  )
    ? rawActiveSuppressionSetId
    : null;

  // 手で動かした属性カードの位置。もう存在しないウェイポイントのものは、ここで取り除く。
  const rawCardOffsets = (data.attribute_card_offsets ?? {}) as Record<string, AttributeCardOffset | null>;
  const attributeCardOffsets: Record<string, AttributeCardOffset> = {};
  Object.entries(rawCardOffsets).forEach(([nodeId, offset]) => {
    if (!offset || !nodes[nodeId] || !Number.isFinite(offset.x) || !Number.isFinite(offset.y)) return;
    attributeCardOffsets[nodeId] = { x: offset.x, y: offset.y };
  });

  // Attributes the cards show. Options no longer in the schema are dropped, and so are repeats.
  const optionNames = new Set((optionsSchema?.options ?? []).map((o) => o.name));
  const visibleAttributes = Array.isArray(data.visible_attributes)
    ? [...new Set(data.visible_attributes)].filter(
        (attr): attr is string =>
          attr === 'index' ||
          attr === 'transform' ||
          (typeof attr === 'string' && attr.startsWith('options.') && optionNames.has(attr.slice('options.'.length))),
      )
    : [];

  return {
    version: 1,
    root_node_ids: rootNodeIds,
    nodes: normalizeBasePoses(nodes),
    map_sources: mapSources,
    map_layers: mapLayers,
    layer_order: layerOrderOf(layerTree),
    layer_root_ids: layerTree.rootLayerIds,
    layer_groups: layerTree.layerGroups,
    custom_layers: customLayers,
    map_edit_palette: normalizeMapEditPalette(data.map_edit_palette ?? data.mapEditPalette),
    annotation_objects: annotationObjects,
    annotation_groups: normalizeBasePoses(annotationGroups),
    root_annotation_ids: rootAnnotationIds,
    export_regions: exportRegions,
    options_schema: optionsSchema,
    export_templates: exportTemplates,
    export_template_snapshots: exportTemplateSnapshots,
    default_export_formats: defaultExportFormats,
    robot_footprint: robotFootprint,
    occupancy_settings: occupancySettings,
    default_map_opacity: defaultMapOpacity,
    active_path_calculator_plugin_id: activePathCalculatorPluginId,
    path_calculator_params: pathCalculatorParams,
    plugin_param_presets: normalizePluginParamPresets(data.plugin_param_presets),
    auto_recalculate_path: autoRecalculatePath,
    path_color: pathColor,
    path_width: pathWidth,
    path_opacity: pathOpacity,
    sync_path_width_with_footprint: syncPathWidthWithFootprint,
    index_start_index: indexStartIndex,
    export_integers_as_float: exportIntegersAsFloat,
    decimal_precision: decimalPrecision,
    conditional_styles: conditionalStyles,
    conditional_styles_enabled: conditionalStylesEnabled,
    export_profiles: exportProfiles,
    active_export_profile_id: activeExportProfileId,
    layer_visibility_sets: layerVisibilitySets,
    active_layer_visibility_set_id: activeLayerVisibilitySetId,
    waypoint_suppression_sets: waypointSuppressionSets,
    active_waypoint_suppression_set_id: activeWaypointSuppressionSetId,
    attribute_card_offsets: attributeCardOffsets,
    visible_attributes: visibleAttributes,
    geo_map: normalizeGeoMap(data.geo_map),
    custom_ui_data: customUiData,
  };
}

/**
 * v0 (レガシー形式: edit_layers, generated_layers, キャメルケース混在, versionなし) から v1 へのマイグレーション
 */
export function migrateV0ToV1(raw: any): StrictProjectData {
  return normalizeV1({
    ...raw,
    version: 1,
  });
}

/**
 * 外部から読み込まれた生のプロジェクトデータを最新スキーマの StrictProjectData へ完全正規化する。
 * すべての後方互換・キー名揺れ・デフォルト値補完はこの関数（およびマイグレータ）で完結する。
 */
export function migrateAndNormalizeProjectData(raw: any): StrictProjectData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultProjectData();
  }

  // バージョン判定: version フィールドが存在しない、または 0 の場合は v0 (レガシー) として扱う
  let current = { ...raw };
  const currentVersion = typeof current.version === 'number' ? current.version : 0;

  if (currentVersion === 0) {
    current = migrateV0ToV1(current);
  }
  // 将来 version 2 が登場した場合はここで if (current.version === 1) current = migrateV1ToV2(current);

  return normalizeV1(current);
}

export function createDefaultProjectData(): StrictProjectData {
  return normalizeV1({ version: 1 });
}
