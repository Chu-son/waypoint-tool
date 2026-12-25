import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import { t } from '../../utils/i18n/translate';
import {
  PluginInstance,
  PluginParamPreset,
  PluginSetting,
  PluginCustomLayer,
  AnnotationGroup,
  AnnotationObject,
  GeneratorStash,
  SourceSnapshot,
  WaypointNode,
  PipelineMetadata,
} from '../../types/store';
import { BackendAPI } from '../../api';
import { prepareLayersForExport, enrichInteractionDataWithCustomLayers } from '../../services/mapRasterize';
import {
  applyGeneratorStash,
  computeGeneratorStash,
  resolveGeneratorStash,
  stashedUserFlags,
} from '../../utils/generatorStashUtils';
import { notify } from '../../services/notify';
import { DEFAULT_ANNOTATION_COLOR } from '../../utils/colorPresets';
import { findNodeParentId } from '../../utils/treeUtils';
import { baseMapResolution, insertBelowCustomLayers } from '../../utils/layerStack';
import { captureSnapshot, restoreSnapshot } from '../history/historyModel';
import { resolvePythonPath } from '../../utils/pythonPath';
import { coordinateInputsChanged, interactionKeyOf } from '../../utils/pluginInputTransform';
import { generatorInputEditTarget } from '../generatorInputEdit';
import { resolveBindingExpression } from '../../utils/pluginBindings';
import {
  extractAnnotationsFromRawResult,
  extractCustomLayerItems,
  extractWaypointsFromRawResult,
  pluginWaypointTransform,
  toBaselineWaypoints,
  captureSourceSnapshot,
  flattenSourceSnapshot,
} from '../../utils/pluginResult';
import { deepEqual } from '../../utils/optionValues';
import { v4 as uuidv4 } from 'uuid';

export type PluginPlacement = { type: 'replace_ids'; ids: string[] } | { type: 'use_insertion_target' };

export interface ExecutePluginParams {
  plugin: PluginInstance;
  properties: Record<string, any>;
  interactionData?: Record<string, any>;
  existingExecutionId?: string;
  targetParentWaypointId?: string;
  targetCustomLayerId?: string;
  targetAnnotationGroupId?: string;
  idsToConsume?: string[];
  placement?: PluginPlacement;
  stashToApply?: GeneratorStash;
}

/**
 * One step of the undo of the generator input editor (`generator_input_edit`): the values the changed inputs
 * had before it. `mergeKey` joins consecutive edits of one field (typing in the inspector) into one step.
 */
export type GeneratorInputEdit = { values: Record<string, unknown>; mergeKey?: string };

/** Steps the generator input editor keeps; older ones are dropped. */
const MAX_GENERATOR_INPUT_EDITS = 100;

export type PluginSlice = {
  plugins: Record<string, PluginInstance>;
  pluginSettings: PluginSetting[];
  /**
   * Inspector values remembered per plugin id, saved in the project (`plugin_param_presets`). A plugin
   * with an entry starts the inspector with them, and its "remember" checkbox is on. Not undone.
   */
  pluginParamPresets: Record<string, PluginParamPreset>;
  activePluginId: string | null;
  pluginInteractionData: Record<string, any>;
  pluginActiveProperties: Record<string, any>;
  activeInputIndex: number;
  activePipelineInputRef: { stepId: string; inputId: string } | null;
  /**
   * The undo and redo steps of the generator input editor. The inputs are not part of the project history:
   * while the editor is open, undo and redo step through these instead (see `historySlice`).
   */
  generatorInputUndo: GeneratorInputEdit[];
  generatorInputRedo: GeneratorInputEdit[];
  /** The inputs as they were when the input editor opened: what its Cancel puts back. */
  generatorInputEditOrigin: Record<string, unknown> | null;
  /**
   * Run ids of the generator / pipeline runs in progress, which the loading overlay's Cancel stops
   * (`cancelRunningPlugins`). The path calculator's background runs are not listed.
   */
  runningPluginRunIds: string[];
  /** Stops the runs in `runningPluginRunIds`; each fails with `PLUGIN_RUN_CANCELLED`. */
  cancelRunningPlugins: () => void;

  setPlugins: (plugins: Record<string, PluginInstance>) => void;
  setPluginSettings: (settings: PluginSetting[]) => void;
  updatePluginSetting: (id: string, updates: Partial<PluginSetting>) => void;
  /** Remembers `preset` for the plugin; leaves the project unchanged when it is what is remembered already. */
  savePluginParamPreset: (pluginId: string, preset: PluginParamPreset) => void;
  /** Forgets the plugin's values: its next use starts with the manifest's defaults. */
  clearPluginParamPreset: (pluginId: string) => void;
  setActivePlugin: (pluginId: string | null) => void;
  updatePluginInteractionData: (inputId: string, data: any) => void;
  clearPluginInteractionData: () => void;
  setPluginActiveProperties: (props: Record<string, any>) => void;
  setActiveInputIndex: (index: number) => void;
  setActivePipelineInputRef: (ref: { stepId: string; inputId: string } | null) => void;
  /** Records the values `values` had before an edit as one undo step of the input editor. */
  recordGeneratorInputEdit: (values: Record<string, unknown>, mergeKey?: string) => void;
  undoGeneratorInputEdit: () => void;
  redoGeneratorInputEdit: () => void;
  /** Puts the inputs the editor can change back as they were when it opened, and closes it. */
  cancelGeneratorInputEdit: () => void;
  reloadPlugins: () => Promise<void>;

  executeGeneratorPlugin: (params: ExecutePluginParams) => Promise<{
    success: boolean;
    executionId: string;
    parentWaypointId?: string;
    customLayerIds: string[];
    annotationGroupId?: string;
    error?: string;
  }>;

  executePipeline: (params: {
    pipelinePlugin: PluginInstance;
    manualInputs: Record<string, Record<string, any>>;
    manualProperties: Record<string, Record<string, any>>;
    existingExecutionId?: string;
  }) => Promise<{
    success: boolean;
    pipelineExecutionId: string;
    error?: string;
  }>;

  detachFromPipeline: (params: { nodeId?: string; customLayerId?: string; annotationGroupId?: string }) => void;
};

/** Puts back the newest step of `from`, keeping the values it replaces as a step of `to`. */
function stepGeneratorInputEdit(
  state: AppState,
  from: 'generatorInputUndo' | 'generatorInputRedo',
  to: 'generatorInputUndo' | 'generatorInputRedo',
): Partial<AppState> {
  const stack = state[from];
  const step = stack[stack.length - 1];
  if (!step) return {};
  const current = Object.fromEntries(Object.keys(step.values).map((key) => [key, state.pluginInteractionData[key]]));
  return {
    pluginInteractionData: { ...state.pluginInteractionData, ...step.values },
    [from]: stack.slice(0, -1),
    [to]: [...state[to], { values: current }],
  };
}

/** Runs a plugin that the loading overlay's Cancel can stop (listed in `runningPluginRunIds` while it runs). */
async function runCancellablePlugin(
  set: (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void,
  ...[plugin, context, pythonPath, mapLayers]: Parameters<typeof BackendAPI.runPlugin>
): Promise<any> {
  const runId = uuidv4();
  set((state) => ({ runningPluginRunIds: [...state.runningPluginRunIds, runId] }));
  try {
    return await BackendAPI.runPlugin(plugin, context, pythonPath, mapLayers, runId);
  } finally {
    set((state) => ({ runningPluginRunIds: state.runningPluginRunIds.filter((id) => id !== runId) }));
  }
}

export const createPluginSlice: StateCreator<AppState, [], [], PluginSlice> = (set, get) => ({
  plugins: {},
  pluginSettings: [],
  pluginParamPresets: {},
  activePluginId: null,
  pluginInteractionData: {},
  pluginActiveProperties: {},
  activeInputIndex: 0,
  activePipelineInputRef: null,
  generatorInputUndo: [],
  generatorInputRedo: [],
  generatorInputEditOrigin: null,
  runningPluginRunIds: [],

  cancelRunningPlugins: () => {
    for (const runId of get().runningPluginRunIds) {
      void BackendAPI.cancelPluginRun(runId).catch((err) => console.warn('Failed to cancel plugin run:', err));
    }
  },

  setPlugins: (plugins) => {
    const merged: Record<string, PluginInstance> = { ...plugins };
    Object.values(plugins).forEach((p) => {
      if (p.manifest?.legacy_ids) {
        for (const legacyId of p.manifest.legacy_ids) {
          if (!merged[legacyId]) {
            merged[legacyId] = p;
          }
        }
      }
    });
    set({ plugins: merged });
  },

  setPluginSettings: (settings) => set({ pluginSettings: Array.isArray(settings) ? settings : [], isDirty: true }),

  updatePluginSetting: (id, updates) =>
    set((state) => {
      const list = Array.isArray(state.pluginSettings) ? state.pluginSettings : [];
      const index = list.findIndex((p) => p.id === id);
      if (index >= 0) {
        return {
          pluginSettings: list.map((p) => (p.id === id ? { ...p, ...updates } : p)),
          isDirty: true,
        };
      }
      const newSetting: PluginSetting = {
        id,
        enabled: true,
        order: list.length,
        isBuiltin: false,
        ...updates,
      };
      return {
        pluginSettings: [...list, newSetting],
        isDirty: true,
      };
    }),

  savePluginParamPreset: (pluginId, preset) =>
    set((state) => {
      if (deepEqual(state.pluginParamPresets[pluginId], preset)) return {};
      return { pluginParamPresets: { ...state.pluginParamPresets, [pluginId]: preset }, isDirty: true };
    }),

  clearPluginParamPreset: (pluginId) =>
    set((state) => {
      if (!(pluginId in state.pluginParamPresets)) return {};
      const { [pluginId]: _removed, ...rest } = state.pluginParamPresets;
      return { pluginParamPresets: rest, isDirty: true };
    }),

  setActivePlugin: (pluginId) =>
    set((state) => {
      if (state.activePluginId === pluginId) {
        return { isAnnotationEditMode: false, activePipelineInputRef: null };
      }
      const plugin = pluginId && state.plugins ? state.plugins[pluginId] : null;
      const isMapLayerGen = plugin?.manifest?.category === 'map_layer_generator';
      return {
        activePluginId: pluginId,
        pluginInteractionData: {},
        pluginActiveProperties: {},
        activeInputIndex: 0,
        activePipelineInputRef: null,
        isAnnotationEditMode: false,
        ...(!isMapLayerGen ? { activeCustomLayerId: null, isMapEditMode: false } : {}),
      };
    }),

  updatePluginInteractionData: (inputId, data) =>
    set((state) => ({
      pluginInteractionData: {
        ...state.pluginInteractionData,
        [inputId]: data,
      },
    })),

  clearPluginInteractionData: () =>
    set({
      pluginInteractionData: {},
      pluginActiveProperties: {},
      activeInputIndex: 0,
      activePipelineInputRef: null,
    }),

  setPluginActiveProperties: (props) => set({ pluginActiveProperties: props }),

  setActiveInputIndex: (index) => set({ activeInputIndex: index }),

  setActivePipelineInputRef: (ref) => set({ activePipelineInputRef: ref }),

  recordGeneratorInputEdit: (values, mergeKey) =>
    set((state) => {
      const last = state.generatorInputUndo[state.generatorInputUndo.length - 1];
      if (mergeKey !== undefined && last?.mergeKey === mergeKey) return { generatorInputRedo: [] };
      return {
        generatorInputUndo: [...state.generatorInputUndo, { values, mergeKey }].slice(-MAX_GENERATOR_INPUT_EDITS),
        generatorInputRedo: [],
      };
    }),

  undoGeneratorInputEdit: () =>
    set((state) => stepGeneratorInputEdit(state, 'generatorInputUndo', 'generatorInputRedo')),
  redoGeneratorInputEdit: () =>
    set((state) => stepGeneratorInputEdit(state, 'generatorInputRedo', 'generatorInputUndo')),

  cancelGeneratorInputEdit: () => {
    const state = get();
    const target = generatorInputEditTarget(state);
    const origin = state.generatorInputEditOrigin;
    if (target && origin) {
      const restored = { ...state.pluginInteractionData };
      for (const input of target.inputs) {
        const key = interactionKeyOf(input);
        if (!key) continue;
        if (key in origin) restored[key] = origin[key];
        else delete restored[key];
      }
      set({ pluginInteractionData: restored });
    }
    get().transitionToMode({ mode: 'select' });
  },

  executeGeneratorPlugin: async (params) => {
    const {
      plugin,
      properties,
      interactionData = {},
      existingExecutionId,
      targetParentWaypointId,
      targetCustomLayerId,
      targetAnnotationGroupId,
      idsToConsume = [],
      stashToApply,
    } = params;

    const {
      globalPythonPath,
      pluginSettings,
      customLayers,
      nodes,
      selectedNodeIds,
      robotFootprint,
      annotationObjects,
    } = get();

    const executionId = existingExecutionId || uuidv4();
    const inputs = plugin.manifest.inputs || [];
    const needsSelection = plugin.manifest.needs?.includes('selected_points') || false;

    if (needsSelection && selectedNodeIds.length === 0 && !params.existingExecutionId) {
      throw new Error(t('pluginRun.needsSelection'));
    }

    const contextData: any = {
      properties,
      interaction_data: {},
    };

    inputs.forEach((inp) => {
      const key = inp.name || inp.id;
      if (key && interactionData[key] !== undefined && interactionData[key] !== null && interactionData[key] !== '') {
        contextData.interaction_data[key] = interactionData[key];
      }
    });

    if (needsSelection) {
      contextData.selected_points = selectedNodeIds.map((id) => nodes[id]?.transform).filter(Boolean);
    }

    let sourceSnapshot: SourceSnapshot | undefined = undefined;
    if (plugin.manifest.needs?.includes('waypoint_range')) {
      // 初回実行では消費するノード（グループ・入れ子のジェネレーターを含む部分木）をここで写しとして凍結する。
      // 再生成では、そのジェネレーターが保持している写しを使う（同じインデックスにはもうジェネレーター自身が
      // いるため、解決し直せない）。
      const existingGenerator = targetParentWaypointId
        ? nodes[targetParentWaypointId]
        : existingExecutionId
          ? Object.values(nodes).find((n) => n.type === 'generator' && n.source_execution_id === existingExecutionId)
          : undefined;
      const consumedIds = params.placement?.type === 'replace_ids' ? params.placement.ids : idsToConsume;

      if (existingGenerator?.source_snapshot) {
        sourceSnapshot = existingGenerator.source_snapshot;
      } else if (consumedIds.length > 0) {
        sourceSnapshot = captureSourceSnapshot(consumedIds, nodes);
      } else {
        throw new Error(t('pluginRun.needsRange'));
      }
      contextData.waypoint_range = flattenSourceSnapshot(sourceSnapshot);
    }

    if (plugin.manifest.needs?.includes('robot_footprint')) {
      contextData.robot_footprint = robotFootprint;
    }

    const pythonPathToUse = resolvePythonPath(plugin, pluginSettings, globalPythonPath);

    const needsOccupancyGrid = plugin.manifest.needs?.some(
      (n) => n === 'occupancy_grid' || n === 'occupancy_grid_in_region',
    );

    const layersToPass = needsOccupancyGrid ? await prepareLayersForExport(get()) : undefined;

    const baseRes = baseMapResolution(get());
    const enrichedInteractionData = await enrichInteractionDataWithCustomLayers(
      plugin.manifest.inputs,
      contextData.interaction_data || {},
      customLayers,
      baseRes,
      annotationObjects,
    );

    const finalContextData = {
      ...contextData,
      interaction_data: enrichedInteractionData,
    };

    const rawResult: any = await runCancellablePlugin(set, plugin, finalContextData, pythonPathToUse, layersToPass);

    let resultingParentWaypointId: string | undefined = undefined;
    const resultingCustomLayerIds: string[] = [];
    let resultingAnnotationGroupId: string | undefined = undefined;
    let unmatchedStashCount = 0;

    get().runInHistoryTransaction(() => {
      const store = get();

      // ----------------------------------------------------
      // 1. Waypoint Output Handling
      // ----------------------------------------------------
      const {
        items: waypointItems,
        pluginData: waypointPluginData,
        groupName: waypointGroupName,
      } = extractWaypointsFromRawResult(rawResult);

      if (waypointItems && waypointItems.length > 0) {
        const baselineWaypoints = toBaselineWaypoints(waypointItems);

        let parentId = targetParentWaypointId;
        if (!parentId && existingExecutionId) {
          // Find parent node with matching execution_id
          const found = Object.values(store.nodes).find(
            (n) => n.type === 'generator' && n.source_execution_id === existingExecutionId,
          );
          if (found) parentId = found.id;
        }

        if (parentId && store.nodes[parentId]) {
          // Existing generator node -> replace children
          const existingParent = store.nodes[parentId];
          if (existingParent.children_ids && existingParent.children_ids.length > 0) {
            store.removeNodes(existingParent.children_ids);
          }
          // Inputs placed anew give an output somewhere else: the reference pose of the earlier output (from
          // a bulk move) no longer fits it, and the pose goes back to the centre of the new output.
          const placedAnew = coordinateInputsChanged(
            inputs,
            existingParent.generator_params?.interaction_data,
            finalContextData.interaction_data,
          );
          store.updateNode(parentId, {
            plugin_id: plugin.id,
            source_execution_id: executionId,
            generator_params: finalContextData,
            plugin_data: waypointPluginData || rawResult.plugin_data || existingParent.plugin_data,
            name: waypointGroupName || existingParent.name,
            baseline_waypoints: baselineWaypoints,
            ...(placedAnew && { base_pose: undefined }),
          });
          resultingParentWaypointId = parentId;
        } else {
          // New parent generator node
          parentId = uuidv4();
          const placement: PluginPlacement =
            params.placement ||
            (idsToConsume && idsToConsume.length > 0
              ? { type: 'replace_ids', ids: idsToConsume }
              : { type: 'use_insertion_target' });

          let targetParentId: string | null | undefined = undefined;
          let targetIndex: number | undefined = undefined;

          if (placement.type === 'replace_ids' && placement.ids.length > 0) {
            const firstId = placement.ids[0];
            const currentNodes = get().nodes;
            const currentRootIds = get().rootNodeIds;
            const parentOfFirst = findNodeParentId(firstId, currentRootIds, currentNodes);
            targetParentId = parentOfFirst;
            const siblings = parentOfFirst ? currentNodes[parentOfFirst]?.children_ids || [] : currentRootIds;
            const idx = siblings.indexOf(firstId);
            if (idx !== -1) {
              targetIndex = idx;
            }
            store.removeNodes(placement.ids);
          }

          const generatorNode: WaypointNode = {
            id: parentId,
            type: 'generator',
            name: waypointGroupName || plugin.manifest.name,
            plugin_id: plugin.id,
            source_execution_id: executionId,
            generator_params: finalContextData,
            plugin_data: waypointPluginData || rawResult.plugin_data,
            children_ids: [],
            baseline_waypoints: baselineWaypoints,
            source_snapshot: sourceSnapshot,
          };

          store.addNodes([generatorNode], targetParentId, targetIndex);
          resultingParentWaypointId = parentId;
        }

        // Apply stash if provided
        const resolved = stashToApply
          ? resolveGeneratorStash(waypointItems, stashToApply)
          : { waypoints: waypointItems, unmatched: 0 };
        unmatchedStashCount = resolved.unmatched;
        const waypointsToInstantiate = resolved.waypoints;

        // Add child waypoint nodes in a single atomic batch
        const childNodes: WaypointNode[] = waypointsToInstantiate.map((wp) => ({
          id: uuidv4(),
          type: 'manual' as const,
          name: wp.name,
          transform: pluginWaypointTransform(wp),
          options: wp.options || {},
          ...stashedUserFlags(wp),
        }));

        if (childNodes.length > 0) {
          store.addNodes(childNodes, parentId);
        }
      }

      // ----------------------------------------------------
      // 2. Custom Layer Output Handling
      // ----------------------------------------------------
      extractCustomLayerItems(rawResult).forEach((layerItem) => {
        let existingLayerId = targetCustomLayerId;
        if (!existingLayerId && existingExecutionId) {
          const found = store.customLayers.find(
            (l) => l.type === 'plugin' && (l as any).source_execution_id === existingExecutionId,
          );
          if (found) existingLayerId = found.id;
        }

        const layerPluginData = layerItem.plugin_data || rawResult.plugin_data;

        if (existingLayerId) {
          store.updateCustomLayer(existingLayerId, {
            name: layerItem.name || 'Generated Layer',
            image_base64: layerItem.image_base64,
            info: layerItem.info,
            blend_mode: layerItem.blend_mode || 'overwrite',
            opacity: layerItem.opacity ?? 0.7,
            params: properties,
            interaction_data: contextData.interaction_data,
            plugin_id: plugin.id,
            source_execution_id: executionId,
            plugin_data: layerPluginData,
          } as Partial<PluginCustomLayer>);
          resultingCustomLayerIds.push(existingLayerId);
        } else {
          const newLayerId = layerItem.id || uuidv4();
          const newPluginLayer: PluginCustomLayer = {
            id: newLayerId,
            name: layerItem.name || `${plugin.manifest.name} Layer`,
            type: 'plugin',
            plugin_id: plugin.id,
            source_execution_id: executionId,
            plugin_data: layerPluginData,
            params: properties,
            interaction_data: contextData.interaction_data,
            image_base64: layerItem.image_base64,
            info: layerItem.info,
            visible: true,
            opacity: layerItem.opacity ?? 0.7,
            blend_mode: layerItem.blend_mode || 'overwrite',
            is_reference: false,
          };
          store.addPluginCustomLayer(newPluginLayer);
          resultingCustomLayerIds.push(newLayerId);
        }
      });

      // ----------------------------------------------------
      // 3. Annotation Output Handling
      // ----------------------------------------------------
      const {
        items: annotationItems,
        pluginData: annotationPluginData,
        groupName: annotationGroupName,
      } = extractAnnotationsFromRawResult(rawResult);

      if (annotationItems.length > 0) {
        let groupId = targetAnnotationGroupId;
        if (!groupId && existingExecutionId) {
          const found = Object.values(store.annotationGroups).find(
            (g) => g.source_execution_id === existingExecutionId,
          );
          if (found) groupId = found.id;
        }

        const annoPluginData = annotationPluginData || rawResult.plugin_data;

        if (groupId && store.annotationGroups[groupId]) {
          // Existing group -> remove old children and replace
          const existingGroup = store.annotationGroups[groupId];
          if (existingGroup.children_ids && existingGroup.children_ids.length > 0) {
            store.removeAnnotationObjects(existingGroup.children_ids);
          }

          const newChildrenIds: string[] = [];
          annotationItems.forEach((anno) => {
            const childId = anno.id || uuidv4();
            const childObj: AnnotationObject = {
              id: childId,
              name: anno.name || `${existingGroup.name} Item`,
              type: anno.type || 'point',
              visible: anno.visible ?? true,
              labelVisible: anno.labelVisible ?? true,
              color: anno.color || existingGroup.color || DEFAULT_ANNOTATION_COLOR,
              group_id: groupId,
              source_execution_id: executionId,
              plugin_data: anno.plugin_data,
              ...(anno as any),
            };
            store.addAnnotationObject(childObj, groupId);
            newChildrenIds.push(childId);
          });

          store.updateAnnotationGroup(groupId, {
            name: annotationGroupName || existingGroup.name,
            plugin_id: plugin.id,
            source_execution_id: executionId,
            generator_params: finalContextData,
            plugin_data: annoPluginData || existingGroup.plugin_data,
            children_ids: newChildrenIds,
          });
          resultingAnnotationGroupId = groupId;
        } else {
          // New Annotation Group
          groupId = uuidv4();
          const newGroup: AnnotationGroup = {
            id: groupId,
            name: annotationGroupName || `${plugin.manifest.name} Annotations`,
            type: 'generator',
            visible: true,
            color: DEFAULT_ANNOTATION_COLOR,
            children_ids: [],
            plugin_id: plugin.id,
            source_execution_id: executionId,
            generator_params: finalContextData,
            plugin_data: annoPluginData,
          };
          store.addAnnotationGroup(newGroup);

          annotationItems.forEach((anno) => {
            const childId = anno.id || uuidv4();
            const childObj: AnnotationObject = {
              id: childId,
              name: anno.name || 'Annotation',
              type: anno.type || 'point',
              visible: anno.visible ?? true,
              labelVisible: anno.labelVisible ?? true,
              color: anno.color || DEFAULT_ANNOTATION_COLOR,
              group_id: groupId,
              source_execution_id: executionId,
              plugin_data: anno.plugin_data,
              ...(anno as any),
            };
            store.addAnnotationObject(childObj, groupId);
          });
          resultingAnnotationGroupId = groupId;
        }
      }
    });

    if (unmatchedStashCount > 0) {
      void notify(t('regen.unmatchedEdits', { count: unmatchedStashCount }), {
        title: t('regen.title'),
        kind: 'warning',
      });
    }

    return {
      success: true,
      executionId,
      parentWaypointId: resultingParentWaypointId,
      customLayerIds: resultingCustomLayerIds,
      annotationGroupId: resultingAnnotationGroupId,
    };
  },

  executePipeline: async (params) => {
    const { pipelinePlugin, manualInputs, manualProperties, existingExecutionId } = params;

    const recipe = pipelinePlugin.manifest?.pipeline;
    const steps = recipe?.steps || [];
    const pipelineExecutionId = existingExecutionId || uuidv4();
    const pipelineId = pipelinePlugin.id;

    if (steps.length === 0) {
      return {
        success: false,
        pipelineExecutionId,
        error: 'Pipeline contains no steps',
      };
    }

    // Captured for rolling back on failure
    const initialState = captureSnapshot(get());
    const initialNodes = initialState.nodes;
    const initialSelectedNodeIds = [...get().selectedNodeIds];
    const nested = get().historyTransactionDepth > 0;

    // Snapshot selected points at execution initiation so intermediate step mutations do not clobber them
    const initialSelectedPoints = initialSelectedNodeIds
      .map((id) => (get().nodes[id] || initialNodes[id])?.transform)
      .filter(Boolean);

    // Begin atomic transaction for the whole pipeline execution
    get().beginHistoryTransaction();

    const stepOutputs: Record<
      string,
      {
        inputs?: Record<string, any>;
        properties?: Record<string, any>;
        custom_layers: PluginCustomLayer[];
        custom_layer?: PluginCustomLayer;
        waypoints: any[];
        waypoint?: any;
        annotations: any[];
        annotation?: any;
        plugin_data?: any;
        raw: any;
      }
    > = {};

    const intermediateLayers: PluginCustomLayer[] = [];

    // Snapshot of previous inputs/properties for dirty check / skip optimization
    let previousInputsSnapshot: Record<string, Record<string, any>> | undefined;
    let previousPropertiesSnapshot: Record<string, Record<string, any>> | undefined;

    if (existingExecutionId) {
      const existingLayer = get().customLayers.find(
        (l) =>
          l.pipeline_metadata?.pipeline_execution_id === existingExecutionId && l.pipeline_metadata?.pipeline_inputs,
      );
      const existingNode = Object.values(get().nodes).find(
        (n) =>
          n.pipeline_metadata?.pipeline_execution_id === existingExecutionId && n.pipeline_metadata?.pipeline_inputs,
      );
      const existingGroup = Object.values(get().annotationGroups).find(
        (g) =>
          g.pipeline_metadata?.pipeline_execution_id === existingExecutionId && g.pipeline_metadata?.pipeline_inputs,
      );
      const metaWithSnapshots =
        existingLayer?.pipeline_metadata || existingNode?.pipeline_metadata || existingGroup?.pipeline_metadata;

      if (metaWithSnapshots) {
        previousInputsSnapshot = metaWithSnapshots.pipeline_inputs;
        previousPropertiesSnapshot = metaWithSnapshots.pipeline_properties;
      }
    }

    const dirtySteps = new Set<string>();

    try {
      for (const step of steps) {
        const stepId = step.step_id;
        const stepName = step.name || stepId;
        const targetPlugin = get().plugins[step.plugin_id];

        if (!targetPlugin) {
          throw new Error(t('pluginRun.stepPluginNotFound', { plugin: step.plugin_id, step: stepId }));
        }

        const stepExecutionId = uuidv4();
        const pipelineMetadata: PipelineMetadata = {
          pipeline_id: pipelineId,
          pipeline_execution_id: pipelineExecutionId,
          step_id: stepId,
          step_execution_id: stepExecutionId,
          pipeline_inputs: manualInputs,
          pipeline_properties: manualProperties,
        };

        // 1. Prepare properties
        const stepProperties: Record<string, any> = {};
        for (const prop of targetPlugin.manifest?.properties || []) {
          if (prop.default !== undefined) {
            stepProperties[prop.name] = prop.default;
          }
        }
        if (manualProperties[stepId]) {
          Object.assign(stepProperties, manualProperties[stepId]);
        } else if (manualProperties[targetPlugin.id]) {
          Object.assign(stepProperties, manualProperties[targetPlugin.id]);
        }
        if (step.property_overrides) {
          Object.assign(stepProperties, step.property_overrides);
        }

        // 2. Prepare interactionData (inputs)
        const stepInteractionData: Record<string, any> = {};
        for (const inp of targetPlugin.manifest?.inputs || []) {
          const canonicalKey = inp.name || inp.id;
          if (inp.default !== undefined) {
            stepInteractionData[canonicalKey] = inp.default;
            if (inp.id) stepInteractionData[inp.id] = inp.default;
            if (inp.name) stepInteractionData[inp.name] = inp.default;
          }
        }
        if (manualInputs[stepId]) {
          Object.assign(stepInteractionData, manualInputs[stepId]);
        } else if (manualInputs[targetPlugin.id]) {
          Object.assign(stepInteractionData, manualInputs[targetPlugin.id]);
        }

        // 3. Inject bindings
        for (const [targetKey, expr] of Object.entries(step.bindings || {})) {
          const resolvedValue = resolveBindingExpression(expr, stepOutputs, manualInputs);
          if (targetKey.startsWith('inputs.')) {
            const rawKey = targetKey.slice(7);
            const matchingInp = targetPlugin.manifest?.inputs?.find((i) => i.id === rawKey || i.name === rawKey);
            const canonicalKey = matchingInp ? matchingInp.name || matchingInp.id : rawKey;
            stepInteractionData[canonicalKey] = resolvedValue;
            stepInteractionData[rawKey] = resolvedValue;
          } else if (targetKey.startsWith('properties.')) {
            const key = targetKey.slice(11);
            stepProperties[key] = resolvedValue;
          } else {
            const matchingInp = targetPlugin.manifest?.inputs?.find((i) => i.id === targetKey || i.name === targetKey);
            if (matchingInp) {
              const canonicalKey = matchingInp.name || matchingInp.id;
              stepInteractionData[canonicalKey] = resolvedValue;
              stepInteractionData[targetKey] = resolvedValue;
            } else {
              stepProperties[targetKey] = resolvedValue;
              stepInteractionData[targetKey] = resolvedValue;
            }
          }
        }

        // 4. Validate requirements
        const needsSelection = targetPlugin.manifest?.needs?.includes('selected_points');
        if (needsSelection && initialSelectedPoints.length === 0 && !existingExecutionId) {
          throw new Error(t('pluginRun.stepNeedsSelection', { step: stepId }));
        }

        const contextData: any = {
          properties: stepProperties,
          interaction_data: {},
        };

        for (const inp of targetPlugin.manifest?.inputs || []) {
          const canonicalKey = inp.name || inp.id;
          const val =
            stepInteractionData[canonicalKey] !== undefined
              ? stepInteractionData[canonicalKey]
              : inp.id && stepInteractionData[inp.id] !== undefined
                ? stepInteractionData[inp.id]
                : inp.name && stepInteractionData[inp.name] !== undefined
                  ? stepInteractionData[inp.name]
                  : undefined;
          if (canonicalKey && val !== undefined && val !== null && val !== '') {
            contextData.interaction_data[canonicalKey] = val;
          }
        }

        if (needsSelection) {
          contextData.selected_points = initialSelectedPoints;
        }

        if (targetPlugin.manifest?.needs?.includes('robot_footprint')) {
          contextData.robot_footprint = get().robotFootprint;
        }

        // 5. Python interpreter path
        const pythonPathToUse = resolvePythonPath(targetPlugin, get().pluginSettings, get().globalPythonPath);

        // 6. Pass map layers and custom layers (including intermediate non-exported layers)
        const allAvailableCustomLayers = [...get().customLayers, ...intermediateLayers];
        const needsOccupancyGrid = targetPlugin.manifest?.needs?.some(
          (n) => n === 'occupancy_grid' || n === 'occupancy_grid_in_region',
        );
        const layersToPass = needsOccupancyGrid
          ? await prepareLayersForExport({
              ...get(),
              customLayers: allAvailableCustomLayers,
              ...insertBelowCustomLayers(get(), get().customLayers, intermediateLayers),
            })
          : undefined;

        const baseRes = baseMapResolution(get());
        const enrichedInteractionData = await enrichInteractionDataWithCustomLayers(
          targetPlugin.manifest?.inputs,
          contextData.interaction_data || {},
          allAvailableCustomLayers,
          baseRes,
          get().annotationObjects,
        );

        const finalContextData = {
          ...contextData,
          interaction_data: enrichedInteractionData,
        };

        // Check dirty status for skip optimization
        let dependsOnDirtyStep = false;
        for (const expr of Object.values(step.bindings || {})) {
          const match = expr.match(/^\$steps\.([a-zA-Z0-9_-]+)/);
          if (match && dirtySteps.has(match[1])) {
            dependsOnDirtyStep = true;
            break;
          }
        }

        const currentStepInputs = manualInputs[stepId] || manualInputs[targetPlugin.id] || {};
        const prevStepInputs = previousInputsSnapshot?.[stepId] || previousInputsSnapshot?.[targetPlugin.id] || {};
        const inputsChanged = JSON.stringify(currentStepInputs) !== JSON.stringify(prevStepInputs);

        const currentStepProps = manualProperties[stepId] || manualProperties[targetPlugin.id] || {};
        const prevStepProps =
          previousPropertiesSnapshot?.[stepId] || previousPropertiesSnapshot?.[targetPlugin.id] || {};
        const propertiesChanged = JSON.stringify(currentStepProps) !== JSON.stringify(prevStepProps);

        const existingStepLayers = existingExecutionId
          ? get().customLayers.filter(
              (l): l is PluginCustomLayer =>
                l.type === 'plugin' &&
                l.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                l.pipeline_metadata?.step_id === stepId,
            )
          : [];

        const existingParent = existingExecutionId
          ? Object.values(get().nodes).find(
              (n) =>
                n.type === 'generator' &&
                n.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                n.pipeline_metadata?.step_id === stepId,
            )
          : undefined;

        const existingGroup = existingExecutionId
          ? Object.values(get().annotationGroups).find(
              (g) =>
                g.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                g.pipeline_metadata?.step_id === stepId,
            )
          : undefined;

        const hasExistingArtifacts = Boolean(existingStepLayers.length > 0 || existingParent || existingGroup);

        const isStepDirty =
          !existingExecutionId ||
          !previousInputsSnapshot ||
          !hasExistingArtifacts ||
          dependsOnDirtyStep ||
          inputsChanged ||
          propertiesChanged;

        const exportsDef = step.exports;
        const shouldExportLayers = exportsDef?.custom_layers !== false;
        const shouldExportWaypoints = exportsDef?.waypoints !== false;
        const shouldExportAnnotations = exportsDef?.annotations !== false;

        let rawResult: any = null;
        let constructedLayers: PluginCustomLayer[] = [];
        let rawWaypoints: any[] = [];
        let waypointPluginData: Record<string, any> | undefined = undefined;
        let waypointGroupName: string | undefined = undefined;
        let rawAnnotations: any[] = [];
        let annotationPluginData: Record<string, any> | undefined = undefined;
        let annotationGroupName: string | undefined = undefined;

        if (!isStepDirty) {
          console.info(`[PIPELINE] Step "${stepId}" is clean. Skipping backend execution and reusing cached outputs.`);

          if (existingStepLayers.length > 0) {
            constructedLayers = existingStepLayers.map((l) => ({
              ...l,
              params: stepProperties,
              interaction_data: finalContextData.interaction_data,
              pipeline_metadata: pipelineMetadata,
            }));
          }

          if (existingParent) {
            waypointPluginData = existingParent.plugin_data;
            waypointGroupName = existingParent.name;
            if (existingParent.children_ids && existingParent.children_ids.length > 0) {
              rawWaypoints = existingParent.children_ids
                .map((cid) => get().nodes[cid])
                .filter(Boolean)
                .map((n) => ({
                  name: n.name,
                  transform: n.transform,
                  options: n.options,
                }));
            } else if (existingParent.baseline_waypoints) {
              rawWaypoints = existingParent.baseline_waypoints.map((bw) => ({
                name: bw.name,
                transform: bw.transform,
                options: bw.options,
              }));
            }
          }

          if (existingGroup) {
            annotationPluginData = existingGroup.plugin_data;
            annotationGroupName = existingGroup.name;
            if (existingGroup.children_ids) {
              rawAnnotations = existingGroup.children_ids.map((cid) => get().annotationObjects[cid]).filter(Boolean);
            }
          }
        } else {
          dirtySteps.add(stepId);

          // 7. Run plugin backend API
          rawResult = await runCancellablePlugin(set, targetPlugin, finalContextData, pythonPathToUse, layersToPass);

          // 8. Process outputs
          // Custom Layers output
          constructedLayers = extractCustomLayerItems(rawResult).map((layerItem) => {
            return {
              id: layerItem.id || uuidv4(),
              name: layerItem.name || `${stepName || targetPlugin.manifest.name} Layer`,
              type: 'plugin' as const,
              plugin_id: targetPlugin.id,
              source_execution_id: stepExecutionId,
              plugin_data: layerItem.plugin_data || rawResult.plugin_data,
              params: stepProperties,
              interaction_data: finalContextData.interaction_data,
              image_base64: layerItem.image_base64,
              info: layerItem.info,
              visible: true,
              opacity: layerItem.opacity ?? 0.7,
              blend_mode: layerItem.blend_mode || 'overwrite',
              is_reference: false,
              pipeline_metadata: pipelineMetadata,
            };
          });

          // Waypoints output
          const extractedWp = extractWaypointsFromRawResult(rawResult);
          rawWaypoints = extractedWp.items;
          waypointPluginData = extractedWp.pluginData;
          waypointGroupName = extractedWp.groupName;

          // Annotations output
          const extractedAnnotations = extractAnnotationsFromRawResult(rawResult);
          if (extractedAnnotations.items.length > 0) {
            rawAnnotations = extractedAnnotations.items;
            annotationPluginData = extractedAnnotations.pluginData;
            annotationGroupName = extractedAnnotations.groupName;
          }
        }

        // Store outputs in memory context for subsequent steps (with convenient singular aliases)
        stepOutputs[stepId] = {
          inputs: finalContextData.interaction_data,
          properties: stepProperties,
          custom_layers: constructedLayers,
          custom_layer: constructedLayers[0],
          waypoints: rawWaypoints,
          waypoint: rawWaypoints[0],
          annotations: rawAnnotations,
          annotation: rawAnnotations[0],
          plugin_data: rawResult?.plugin_data || waypointPluginData || annotationPluginData,
          raw: rawResult,
        };

        if (!shouldExportLayers) {
          intermediateLayers.push(...constructedLayers);
        }

        // 9. Mutate store inside runInHistoryTransaction
        get().runInHistoryTransaction(() => {
          const store = get();

          if (!isStepDirty) {
            // Re-apply updated pipeline metadata snapshot without replacing items
            if (shouldExportLayers && existingStepLayers.length > 0) {
              existingStepLayers.forEach((l) => {
                store.updateCustomLayer(l.id, { pipeline_metadata: pipelineMetadata });
              });
            }
            if (shouldExportWaypoints && existingParent) {
              store.updateNode(existingParent.id, { pipeline_metadata: pipelineMetadata });
            }
            if (shouldExportAnnotations && existingGroup) {
              store.updateAnnotationGroup(existingGroup.id, { pipeline_metadata: pipelineMetadata });
            }
            return;
          }

          // Custom layers export
          if (shouldExportLayers && constructedLayers.length > 0) {
            const existingStepLayers = existingExecutionId
              ? store.customLayers.filter(
                  (l) =>
                    l.type === 'plugin' &&
                    l.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                    l.pipeline_metadata?.step_id === stepId,
                )
              : [];

            constructedLayers.forEach((constructedLayer, idx) => {
              const existingLayer = existingStepLayers[idx];
              if (existingLayer) {
                store.updateCustomLayer(existingLayer.id, {
                  ...constructedLayer,
                  id: existingLayer.id,
                });
                constructedLayer.id = existingLayer.id;
              } else {
                store.addPluginCustomLayer(constructedLayer);
              }
            });
          }

          // Waypoints export
          if (shouldExportWaypoints && rawWaypoints.length > 0) {
            let targetParentId: string | undefined = undefined;
            if (existingExecutionId) {
              const found = Object.values(store.nodes).find(
                (n) =>
                  n.type === 'generator' &&
                  n.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                  n.pipeline_metadata?.step_id === stepId,
              );
              if (found) targetParentId = found.id;
            }

            let stashToApply: GeneratorStash | undefined = undefined;
            if (targetParentId && store.nodes[targetParentId]) {
              const existingParent = store.nodes[targetParentId];
              const stash = computeGeneratorStash(existingParent, store.nodes);
              if (Object.keys(stash).length > 0) {
                stashToApply = stash;
              }
            }

            const baselineWaypoints = toBaselineWaypoints(rawWaypoints);

            const waypointsToInstantiate = stashToApply
              ? applyGeneratorStash(rawWaypoints, stashToApply)
              : rawWaypoints;

            let parentId = targetParentId;
            if (parentId && store.nodes[parentId]) {
              const existingParent = store.nodes[parentId];
              if (existingParent.children_ids && existingParent.children_ids.length > 0) {
                store.removeNodes(existingParent.children_ids);
              }
              store.updateNode(parentId, {
                plugin_id: targetPlugin.id,
                source_execution_id: stepExecutionId,
                generator_params: finalContextData,
                plugin_data: waypointPluginData || rawResult.plugin_data || existingParent.plugin_data,
                name: waypointGroupName || existingParent.name,
                baseline_waypoints: baselineWaypoints,
                pipeline_metadata: pipelineMetadata,
              });
            } else {
              parentId = uuidv4();
              const generatorNode: WaypointNode = {
                id: parentId,
                type: 'generator',
                name: waypointGroupName || stepName || targetPlugin.manifest.name,
                plugin_id: targetPlugin.id,
                source_execution_id: stepExecutionId,
                generator_params: finalContextData,
                plugin_data: waypointPluginData || rawResult.plugin_data,
                children_ids: [],
                baseline_waypoints: baselineWaypoints,
                pipeline_metadata: pipelineMetadata,
              };
              store.addNodes([generatorNode]);
            }

            const childNodes: WaypointNode[] = waypointsToInstantiate.map((wp) => ({
              id: uuidv4(),
              type: 'manual' as const,
              name: wp.name,
              transform: pluginWaypointTransform(wp),
              options: wp.options || {},
              pipeline_metadata: pipelineMetadata,
              ...stashedUserFlags(wp),
            }));
            if (childNodes.length > 0) {
              store.addNodes(childNodes, parentId);
            }
          }

          // Annotations export
          if (shouldExportAnnotations && rawAnnotations.length > 0) {
            let targetGroupId: string | undefined = undefined;
            if (existingExecutionId) {
              const found = Object.values(store.annotationGroups).find(
                (g) =>
                  g.pipeline_metadata?.pipeline_execution_id === existingExecutionId &&
                  g.pipeline_metadata?.step_id === stepId,
              );
              if (found) targetGroupId = found.id;
            }

            let groupId = targetGroupId;
            if (groupId && store.annotationGroups[groupId]) {
              const existingGroup = store.annotationGroups[groupId];
              if (existingGroup.children_ids && existingGroup.children_ids.length > 0) {
                store.removeAnnotationObjects(existingGroup.children_ids);
              }
              const newChildrenIds: string[] = [];
              rawAnnotations.forEach((anno) => {
                const childId = anno.id || uuidv4();
                const childObj: AnnotationObject = {
                  id: childId,
                  name: anno.name || `${existingGroup.name} Item`,
                  type: anno.type || 'point',
                  visible: anno.visible ?? true,
                  labelVisible: anno.labelVisible ?? true,
                  color: anno.color || existingGroup.color || DEFAULT_ANNOTATION_COLOR,
                  group_id: groupId,
                  source_execution_id: stepExecutionId,
                  plugin_data: anno.plugin_data,
                  pipeline_metadata: pipelineMetadata,
                  ...(anno as any),
                };
                store.addAnnotationObject(childObj, groupId);
                newChildrenIds.push(childId);
              });

              store.updateAnnotationGroup(groupId, {
                name: annotationGroupName || existingGroup.name,
                plugin_id: targetPlugin.id,
                source_execution_id: stepExecutionId,
                generator_params: finalContextData,
                plugin_data: annotationPluginData || rawResult.plugin_data || existingGroup.plugin_data,
                children_ids: newChildrenIds,
                pipeline_metadata: pipelineMetadata,
              });
            } else {
              groupId = uuidv4();
              const newGroup: AnnotationGroup = {
                id: groupId,
                name: annotationGroupName || `${stepName || targetPlugin.manifest.name} Annotations`,
                type: 'generator',
                visible: true,
                color: DEFAULT_ANNOTATION_COLOR,
                children_ids: [],
                plugin_id: targetPlugin.id,
                source_execution_id: stepExecutionId,
                generator_params: finalContextData,
                plugin_data: annotationPluginData || rawResult.plugin_data,
                pipeline_metadata: pipelineMetadata,
              };
              store.addAnnotationGroup(newGroup);

              rawAnnotations.forEach((anno) => {
                const childId = anno.id || uuidv4();
                const childObj: AnnotationObject = {
                  id: childId,
                  name: anno.name || 'Annotation',
                  type: anno.type || 'point',
                  visible: anno.visible ?? true,
                  labelVisible: anno.labelVisible ?? true,
                  color: anno.color || DEFAULT_ANNOTATION_COLOR,
                  group_id: groupId,
                  source_execution_id: stepExecutionId,
                  plugin_data: anno.plugin_data,
                  pipeline_metadata: pipelineMetadata,
                  ...(anno as any),
                };
                store.addAnnotationObject(childObj, groupId);
              });
            }
          }
        });
      }

      get().endHistoryTransaction();
      return { success: true, pipelineExecutionId };
    } catch (err: any) {
      // Roll back cleanly: everything the pipeline changed, and its history entry
      if (nested) {
        set(restoreSnapshot(get(), initialState));
        get().endHistoryTransaction();
      } else {
        get().cancelHistoryTransaction();
      }

      return {
        success: false,
        pipelineExecutionId,
        error: err?.message || String(err),
      };
    }
  },

  detachFromPipeline: (params) => {
    const { nodeId, customLayerId, annotationGroupId } = params;
    get().runInHistoryTransaction(() => {
      const store = get();
      if (nodeId && store.nodes[nodeId]) {
        const node = store.nodes[nodeId];
        store.updateNode(nodeId, { pipeline_metadata: undefined });
        if (node.children_ids) {
          node.children_ids.forEach((childId) => {
            if (store.nodes[childId]) {
              store.updateNode(childId, { pipeline_metadata: undefined });
            }
          });
        }
      }
      if (customLayerId) {
        const layer = store.customLayers.find((l) => l.id === customLayerId);
        if (layer) {
          store.updateCustomLayer(customLayerId, { pipeline_metadata: undefined });
        }
      }
      if (annotationGroupId && store.annotationGroups[annotationGroupId]) {
        const group = store.annotationGroups[annotationGroupId];
        store.updateAnnotationGroup(annotationGroupId, { pipeline_metadata: undefined });
        if (group.children_ids) {
          group.children_ids.forEach((childId) => {
            if (store.annotationObjects[childId]) {
              store.updateAnnotationObject(childId, { pipeline_metadata: undefined });
            }
          });
        }
      }
    });
  },

  reloadPlugins: async () => {
    try {
      const installedPlugins = await BackendAPI.fetchInstalledPlugins();
      const newMap: Record<string, PluginInstance> = {};

      installedPlugins.forEach((p: PluginInstance) => {
        newMap[p.id] = p;
      });

      const { pluginSettings } = get();
      for (const setting of pluginSettings) {
        if (!setting.isBuiltin && setting.path) {
          try {
            const customPlugin = await BackendAPI.scanCustomPlugin(setting.path);
            newMap[customPlugin.id] = customPlugin;
          } catch (err) {
            console.warn(`[AppStore] Failed to re-scan custom plugin at ${setting.path}:`, err);
          }
        }
      }

      // Alias resolution for legacy_ids
      Object.values(newMap).forEach((p) => {
        if (p.manifest?.legacy_ids) {
          for (const legacyId of p.manifest.legacy_ids) {
            if (!newMap[legacyId]) {
              newMap[legacyId] = p;
            }
          }
        }
      });

      set({ plugins: newMap });
      console.log('[AppStore] Plugins reloaded successfully (with custom merging).');
    } catch (err) {
      console.error('Failed to reload plugins:', err);
      throw err;
    }
  },
});
