import type { AppState } from '../appStore';
import { ExportTemplate, StrictProjectData } from '../../types/store';
import { migrateAndNormalizeProjectData } from '../migrations/projectMigration';
import { layerOrderOf } from '../../utils/layerTree';
import { collectTemplateSnapshots } from '../../utils/exportTemplateScope';

/**
 * 既存テスト（customLayersReference.test.ts, generatedLayersAndPath.test.ts）のための後方互換ラッパー
 */
export function normalizeProjectData(data: any) {
  const normalized = migrateAndNormalizeProjectData(data);
  return {
    customLayers: normalized.custom_layers,
    workflowState: normalized.custom_ui_data?.workflow_state
      ? {
          currentStepIndex: normalized.custom_ui_data.workflow_state.current_step_index,
          maxReachedStepIndex: normalized.custom_ui_data.workflow_state.max_reached_step_index,
          workflowVariables: normalized.custom_ui_data.workflow_state.workflow_variables,
          stepExecutionIds: normalized.custom_ui_data.workflow_state.step_execution_ids,
        }
      : null,
  };
}

export function buildProjectData(state: AppState): StrictProjectData {
  const annotationObjectsToSave = Object.values(state.annotationObjects || {});

  return {
    version: 1,
    root_node_ids: state.rootNodeIds,
    nodes: state.nodes,
    map_sources: state.mapSources,
    map_layers: state.mapLayers,
    // The flat order is still written so that versions without layer groups open the stack correctly.
    layer_order: layerOrderOf(state),
    layer_root_ids: state.rootLayerIds,
    layer_groups: state.layerGroups,
    custom_layers: state.customLayers,
    map_edit_palette: state.mapEditPalette,
    annotation_objects: annotationObjectsToSave,
    annotation_groups: state.annotationGroups || {},
    root_annotation_ids: state.rootAnnotationIds || [],
    export_regions: state.exportRegions,
    layer_visibility_sets: state.layerVisibilitySets,
    active_layer_visibility_set_id: state.activeLayerVisibilitySetId,
    waypoint_suppression_sets: state.waypointSuppressionSets,
    active_waypoint_suppression_set_id: state.activeWaypointSuppressionSetId,
    attribute_card_offsets: state.attributeCardOffsets,
    visible_attributes: state.visibleAttributes,
    options_schema: state.optionsSchema,
    export_templates: state.exportTemplates.filter((t: ExportTemplate) => t.scope === 'local'),
    export_template_snapshots: collectTemplateSnapshots(state.exportProfiles, state.exportTemplates),
    default_export_formats: state.defaultExportFormats,
    robot_footprint: state.robotFootprint,
    occupancy_settings: state.occupancySettings,
    default_map_opacity: state.defaultMapOpacity,
    active_path_calculator_plugin_id: state.activePathCalculatorPluginId,
    path_calculator_params: state.pathCalculatorParams,
    plugin_param_presets: state.pluginParamPresets,
    auto_recalculate_path: state.autoRecalculatePath,
    path_color: state.pathColor,
    path_width: state.pathWidth,
    path_opacity: state.pathOpacity,
    sync_path_width_with_footprint: state.syncPathWidthWithFootprint,
    index_start_index: state.indexStartIndex,
    export_integers_as_float: state.exportIntegersAsFloat,
    decimal_precision: state.decimalPrecision,
    conditional_styles: state.conditionalStyles,
    conditional_styles_enabled: state.conditionalStylesEnabled,
    export_profiles: state.exportProfiles,
    active_export_profile_id: state.activeExportProfileId,
    geo_map: state.geoMap,
    custom_ui_data: {
      workflow_state: {
        current_step_index: state.currentStepIndex,
        max_reached_step_index: state.maxReachedStepIndex,
        workflow_variables: state.workflowVariables,
        step_execution_ids: state.stepExecutionIds,
      },
    },
  };
}
