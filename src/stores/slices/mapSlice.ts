import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import {
  MapSource,
  ProjectMapLayer,
  CustomLayer,
  ManualCustomLayer,
  PluginCustomLayer,
  EditObject,
  ExportRegion,
  LayerGroup,
  GroupPoseOffset,
} from '../../types/store';
import { v4 as uuidv4 } from 'uuid';
import type { MapEditPalette } from '../../types/layer';
import { clampFillValue, EMPTY_MAP_EDIT_PALETTE } from '../../utils/mapEditTools';
import {
  allTreeIds,
  descendantLayerIds,
  detachFromLayerTree,
  insertIntoLayerTree,
  layerOrderOf,
  moveInLayerTree,
  placementAbove,
  removeGroupDeep,
  topLevelInStackOrder,
  ungroupInLayerTree,
  wrapInLayerGroup,
  type LayerTree,
  type LayerTreePlacement,
} from '../../utils/layerTree';
import type { DropPosition } from '../../utils/treeOps';
import { selectedCustomLayerId } from '../../utils/layerSelection';
import { getNextSequentialName } from '../../utils/treeUtils';
import { moveClipWithPose } from '../../utils/mapClip';
import { shallowEqual, updateById } from '../../utils/shallowChanges';
import { setWithoutHistoryOf } from '../history/historyGuard';
import { effectiveWaypointFlags, flagsOf } from '../../utils/waypointFlags';
import { DEFAULT_ZOOM_REFERENCE_RESOLUTION, isValidZoomReferenceResolution } from '../../utils/zoomPercent';
import {
  composeOffset,
  isIdentityTransform,
  mapsSharingPoseWithOutside,
  transformEditObject,
  transformPose,
  type RigidTransform,
} from '../../utils/layerGroupTransform';

/** The pose shared by the linked instances of a source (`[0, 0, 0]` when its metadata has none). */
const sourceOrigin = (source: MapSource): [number, number, number] => {
  const raw = source.info?.origin;
  return Array.isArray(raw) ? [Number(raw[0]) || 0, Number(raw[1]) || 0, Number(raw[2]) || 0] : [0, 0, 0];
};

/** The group with `pose_offset` set, or removed when there is none. */
const withPoseOffset = (group: LayerGroup, offset: GroupPoseOffset | undefined): LayerGroup => {
  const next: LayerGroup = { ...group };
  if (offset) next.pose_offset = offset;
  else delete next.pose_offset;
  return next;
};

/** What moving a group does to a map it shares with instances outside the group. */
export type SharedPoseMode = 'move_all' | 'unlink';

export type MapSlice = {
  /** Loaded map files (image + metadata). Shared by every instance in `mapLayers` that references it. */
  mapSources: MapSource[];
  /** Map instances: each draws one source (or part of it) at a position in the stack. */
  mapLayers: ProjectMapLayer[];
  customLayers: CustomLayer[];
  /** Two fill values the user keeps at hand while drawing on hand-drawn layers; saved with the project. */
  mapEditPalette: MapEditPalette;
  /**
   * The layer tree: the single source of the stacking order. Top-level layers and groups, top of the
   * stack first; groups hold the rest in `children_ids`. The flat compositing order is `layerOrderOf`.
   */
  rootLayerIds: string[];
  layerGroups: Record<string, LayerGroup>;
  activeCustomLayerId: string | null;
  defaultMapOpacity: number;
  setDefaultMapOpacity: (opacity: number) => void;
  enableSnapping: boolean;
  cursorPosition: { x: number; y: number } | null;
  mapScale: number;
  /**
   * App setting: map resolution (m/px) that the zoom readout counts from. 100% shows one pixel of such a map
   * as one screen pixel.
   */
  zoomReferenceResolution: number;
  setZoomReferenceResolution: (resolution: number) => void;
  showPaths: boolean;
  showGrid: boolean;
  showFootprints: boolean;
  shouldFitToMaps: number;
  isExportPreview: boolean;
  showOccupancyHighlight: boolean;
  occupancyHighlightAlpha: number;
  /** View > Highlight Suppressed / Hidden Waypoints: hidden waypoints are drawn too, and both stand out. */
  highlightExcludedWaypoints: boolean;
  /** View > Allow Selecting Suppressed Waypoints: whether the canvas can pick suppressed waypoints. */
  allowSelectingSuppressed: boolean;
  setHighlightExcludedWaypoints: (enabled: boolean) => void;
  /** Turning it off also drops suppressed waypoints from the selection, since they could no longer be picked. */
  setAllowSelectingSuppressed: (allowed: boolean) => void;

  /** Adds a map on top of the stack, or with `atSelection` where the user is working (see `placementForNew`). */
  addMapLayer: (
    name: string,
    info: any,
    base64: string,
    width: number,
    height: number,
    options?: { atSelection?: boolean },
  ) => void;
  /** Adds another instance of the same map directly above `id` (for using a different part of it). */
  duplicateMapLayer: (id: string) => string | null;
  updateMapLayer: (id: string, updates: Partial<Omit<ProjectMapLayer, 'id' | 'sourceId'>>) => void;
  /** Edits map data shared by all instances: occupancy thresholds and, for linked instances, the pose. */
  updateMapSource: (id: string, updates: Partial<Omit<MapSource, 'id'>>) => void;
  /**
   * Moves a map instance. A linked instance moves the shared pose, so every linked instance of the map
   * moves with it; an unlinked one moves alone. The use areas of the instances that moved follow the map.
   */
  setMapLayerOrigin: (id: string, origin: [number, number, number]) => void;
  /** Unlinks (the map stays where it is) or re-links (it returns to the shared pose) an instance's pose. */
  setMapLayerPoseLinked: (id: string, linked: boolean) => void;
  removeMapLayer: (id: string) => void;

  /** Moves layers and groups before / after / inside `targetId`. One undo step; returns false when refused. */
  moveLayerItems: (ids: string[], targetId: string, position: DropPosition) => boolean;
  /** Wraps layers and groups in a new group where the topmost of them was. One undo step. */
  groupLayerItems: (ids: string[], name?: string) => string | null;
  /** Adds an empty group where the user is working (see `addManualCustomLayer`) and selects it. One undo step. */
  addLayerGroup: (name?: string) => string;
  /** Replaces a group by its contents. One undo step. */
  ungroupLayerGroup: (groupId: string) => void;
  /**
   * Deletes a group. `withContents` also deletes every layer inside (map deletions cannot be undone, as
   * with `removeMapLayer`); otherwise the contents take the group's place.
   */
  removeLayerGroup: (groupId: string, options: { withContents: boolean }) => void;
  renameLayerGroup: (groupId: string, name: string) => void;
  /** Toggles the group's own flag; the layers inside keep theirs. */
  setLayerGroupVisible: (groupId: string, visible: boolean) => void;
  /** Sets the own visible flag of layers and groups alike. */
  setLayerItemsVisible: (ids: string[], visible: boolean) => void;
  /**
   * Moves everything inside a group (at any depth) as one rigid body: map poses, plugin layer poses and
   * the objects of hand-drawn layers; the use areas of the maps follow. A map shared with instances outside
   * the group moves for all of them (`move_all`), or only for the group's instances, which are unlinked
   * from the shared pose (`unlink`). One undo step (a held nudge runs in one transaction); returns false
   * when there is nothing to move.
   */
  transformLayerGroup: (
    groupId: string,
    transform: RigidTransform,
    options?: { sharedPose?: SharedPoseMode },
  ) => boolean;
  /**
   * Copies map instances (sharing their map) and hand-drawn layers right above the originals, and selects
   * the copies. Plugin layers are left out: they belong to the plugin run that made them.
   */
  duplicateLayerItems: (ids: string[]) => string[];

  /** Adds a hand-drawn layer on top of the stack, or with `atSelection` where the user is working. */
  addManualCustomLayer: (
    name?: string,
    is_reference?: boolean,
    options?: { atSelection?: boolean },
  ) => ManualCustomLayer;
  addPluginCustomLayer: (layer: PluginCustomLayer) => void;
  updateCustomLayer: (id: string, updates: Partial<CustomLayer>) => void;
  removeCustomLayer: (id: string) => void;
  setActiveCustomLayerId: (id: string | null) => void;

  /** Puts a fill value in a palette slot, or empties it with `null`. Undoable; records nothing when unchanged. */
  setMapEditPaletteSlot: (index: 0 | 1, value: number | null) => void;
  addEditObject: (layerId: string, obj: EditObject) => void;
  removeEditObject: (layerId: string, objId: string) => void;
  updateEditObject: (layerId: string, objId: string, updates: Partial<EditObject>) => void;

  setEnableSnapping: (enable: boolean) => void;
  setCursorPosition: (pos: { x: number; y: number } | null) => void;
  setMapScale: (scale: number) => void;
  setShowPaths: (show: boolean) => void;
  setShowGrid: (show: boolean) => void;
  setShowFootprints: (show: boolean) => void;
  triggerFitToMaps: () => void;
  setIsExportPreview: (enabled: boolean) => void;
  setShowOccupancyHighlight: (show: boolean) => void;
  setOccupancyHighlightAlpha: (alpha: number) => void;

  exportRegions: ExportRegion[];
  addExportRegion: (region: ExportRegion) => void;
  updateExportRegion: (id: string, updates: Partial<ExportRegion>) => void;
  removeExportRegion: (id: string) => void;
};

const treeOf = (state: LayerTree): LayerTree => ({
  rootLayerIds: state.rootLayerIds,
  layerGroups: state.layerGroups,
});

const TOP_OF_STACK: LayerTreePlacement = { parentId: null, beforeId: null };

/**
 * Where a layer the user adds goes: directly above the topmost selected layer (in its group), at the top
 * of a selected group, or on top of the stack when nothing in the tree is selected.
 */
const placementForNew = (state: AppState): LayerTreePlacement => {
  if (state.selection.type !== 'layers') return TOP_OF_STACK;
  const [topmost] = topLevelInStackOrder(treeOf(state), state.selection.ids);
  if (!topmost) return TOP_OF_STACK;
  if (state.layerGroups[topmost]) return { parentId: topmost, beforeId: null };
  return placementAbove(treeOf(state), topmost);
};

/** `tree` with a new layer at `placement`; a layer already in the tree keeps its place. */
const withNewLayer = (tree: LayerTree, id: string, placement: LayerTreePlacement = TOP_OF_STACK): LayerTree =>
  layerOrderOf(tree).includes(id) ? tree : insertIntoLayerTree(tree, [id], placement);

/** The selection fields for selecting `ids` in the layer tree (see `setSelection`). */
const layerSelectionOf = (
  ids: string[],
  stack: Pick<AppState, 'mapLayers' | 'layerGroups'>,
  selectedObjectId: string | null = null,
): Pick<AppState, 'selection' | 'activeCustomLayerId' | 'selectedEditObjectId'> => {
  if (ids.length === 0) return { selection: { type: 'none' }, activeCustomLayerId: null, selectedEditObjectId: null };
  const customLayerId = selectedCustomLayerId(ids, stack);
  const objectId = customLayerId ? selectedObjectId : null;
  return {
    selection: { type: 'layers', ids, selectedObjectId: objectId },
    activeCustomLayerId: customLayerId,
    selectedEditObjectId: objectId,
  };
};

/** The selection without the items of the layer tree that are gone from `tree` (unchanged when none are). */
const pruneLayerSelection = (state: AppState, tree: LayerTree): Partial<AppState> => {
  if (state.selection.type !== 'layers') return {};
  const present = new Set(allTreeIds(tree));
  const ids = state.selection.ids.filter((id) => present.has(id));
  if (ids.length === state.selection.ids.length) return {};
  return layerSelectionOf(ids, { ...state, ...tree }, state.selection.selectedObjectId);
};

/**
 * The state without the layers `ids` (map instances and custom layers): sources no instance uses any more
 * go too, and so do removed layers from the selection.
 */
const withoutLayers = (state: AppState, ids: readonly string[]): Partial<AppState> => {
  const removed = new Set(ids);
  const mapLayers = state.mapLayers.filter((l) => !removed.has(l.id));
  const usedSources = new Set(mapLayers.map((l) => l.sourceId));
  const removedSources = new Set(
    state.mapLayers.filter((l) => removed.has(l.id) && !usedSources.has(l.sourceId)).map((l) => l.sourceId),
  );
  const tree = detachFromLayerTree(treeOf(state), ids);
  return {
    mapLayers,
    mapSources: state.mapSources.filter((s) => !removedSources.has(s.id)),
    customLayers: state.customLayers.filter((l) => !removed.has(l.id)),
    ...tree,
    ...pruneLayerSelection(state, tree),
  };
};

const manualLayerOf = (state: AppState, layerId: string) => {
  const layer = state.customLayers.find((l) => l.id === layerId);
  return layer?.type === 'manual' ? layer : undefined;
};

export const createMapSlice: StateCreator<AppState, [], [], MapSlice> = (set, get) => {
  const setWithoutHistory = setWithoutHistoryOf(set);
  const setEditObjects = (layerId: string, editObjects: EditObject[]) =>
    set((state) => ({
      customLayers: state.customLayers.map((l) => (l.id === layerId ? ({ ...l, editObjects } as CustomLayer) : l)),
      isDirty: true,
    }));
  return {
    mapSources: [],
    mapLayers: [],
    customLayers: [],
    mapEditPalette: [...EMPTY_MAP_EDIT_PALETTE],
    rootLayerIds: [],
    layerGroups: {},
    activeCustomLayerId: null,
    defaultMapOpacity: 0.5,
    setDefaultMapOpacity: (opacity: number) => set({ defaultMapOpacity: opacity, isDirty: true }),
    enableSnapping: true,
    cursorPosition: null,
    mapScale: 1,
    zoomReferenceResolution: DEFAULT_ZOOM_REFERENCE_RESOLUTION,
    setZoomReferenceResolution: (resolution) => {
      if (isValidZoomReferenceResolution(resolution)) set({ zoomReferenceResolution: resolution });
    },
    showPaths: true,
    showGrid: true,
    showFootprints: false,
    shouldFitToMaps: 0,
    isExportPreview: false,
    showOccupancyHighlight: false,
    occupancyHighlightAlpha: 0.6,
    highlightExcludedWaypoints: false,
    allowSelectingSuppressed: true,
    exportRegions: [],

    setShowPaths: (show: boolean) => set({ showPaths: show }),
    setShowGrid: (show: boolean) => set({ showGrid: show }),
    setShowFootprints: (show: boolean) => set({ showFootprints: show }),
    triggerFitToMaps: () => set({ shouldFitToMaps: Date.now() }),
    setIsExportPreview: (enabled: boolean) => set({ isExportPreview: enabled }),
    setShowOccupancyHighlight: (show: boolean) => set({ showOccupancyHighlight: show }),
    setOccupancyHighlightAlpha: (alpha: number) => set({ occupancyHighlightAlpha: alpha }),
    setHighlightExcludedWaypoints: (enabled: boolean) => set({ highlightExcludedWaypoints: enabled }),
    setAllowSelectingSuppressed: (allowed: boolean) => {
      set({ allowSelectingSuppressed: allowed });
      if (allowed) return;
      const state = get();
      if (state.selectedNodeIds.length === 0) return;
      const flags = effectiveWaypointFlags(state.rootNodeIds, state.nodes);
      const kept = state.selectedNodeIds.filter((id) => !flagsOf(flags, id).suppressed);
      if (kept.length === state.selectedNodeIds.length) return;
      state.setSelection(kept.length > 0 ? { type: 'nodes', ids: kept } : { type: 'none' });
    },

    addManualCustomLayer: (name, is_reference, options) => {
      const customLayers = get().customLayers;
      const manualCount = customLayers.filter((l) => l.type === 'manual').length + 1;
      const newLayer: ManualCustomLayer = {
        id: uuidv4(),
        name: name || `Custom Layer ${manualCount}`,
        type: 'manual',
        visible: true,
        opacity: 1.0,
        blend_mode: 'overwrite',
        is_reference: is_reference ?? false,
        editObjects: [],
      };
      get().pushHistorySnapshot();
      set((state) => ({
        customLayers: [newLayer, ...state.customLayers],
        ...withNewLayer(treeOf(state), newLayer.id, options?.atSelection ? placementForNew(state) : TOP_OF_STACK),
        ...layerSelectionOf([newLayer.id], state),
        selectedNodeIds: [],
        selectedAnnotationIds: [],
        isDirty: true,
      }));
      return newLayer;
    },

    addPluginCustomLayer: (layer: PluginCustomLayer) => {
      get().pushHistorySnapshot();
      set((state) => ({
        customLayers: [layer, ...state.customLayers],
        ...withNewLayer(treeOf(state), layer.id),
        ...layerSelectionOf([layer.id], state),
        selectedNodeIds: [],
        selectedAnnotationIds: [],
        isDirty: true,
      }));
    },

    updateCustomLayer: (id: string, updates: Partial<CustomLayer>) => {
      const customLayers = updateById(get().customLayers, id, updates);
      if (!customLayers) return;
      get().pushHistorySnapshot();
      set({ customLayers, isDirty: true });
    },

    removeCustomLayer: (id: string) => {
      if (!get().customLayers.some((l) => l.id === id)) return;
      get().pushHistorySnapshot();
      set((state) => ({
        ...withoutLayers(state, [id]),
        ...(state.activeCustomLayerId === id ? { activeCustomLayerId: null } : {}),
        isDirty: true,
      }));
    },

    setActiveCustomLayerId: (id: string | null) => {
      get().setSelection(id ? { type: 'layers', ids: [id], selectedObjectId: null } : { type: 'none' });
    },

    setMapEditPaletteSlot: (index, value) => {
      const next = value === null ? null : clampFillValue(value);
      const palette = get().mapEditPalette;
      if (palette[index] === next) return;
      get().pushHistorySnapshot();
      const updated: MapEditPalette = [...palette];
      updated[index] = next;
      set({ mapEditPalette: updated, isDirty: true });
    },

    addEditObject: (layerId: string, obj: EditObject) => {
      const layer = manualLayerOf(get(), layerId);
      if (!layer) return;
      get().pushHistorySnapshot();
      setEditObjects(layerId, [...layer.editObjects, obj]);
    },

    removeEditObject: (layerId: string, objId: string) => {
      const layer = manualLayerOf(get(), layerId);
      if (!layer?.editObjects.some((o) => o.id === objId)) return;
      get().pushHistorySnapshot();
      setEditObjects(
        layerId,
        layer.editObjects.filter((o) => o.id !== objId),
      );
    },

    updateEditObject: (layerId: string, objId: string, updates: Partial<EditObject>) => {
      const layer = manualLayerOf(get(), layerId);
      const editObjects = layer && updateById(layer.editObjects, objId, updates);
      if (!editObjects) return;
      get().pushHistorySnapshot();
      setEditObjects(layerId, editObjects);
    },

    addExportRegion: (region) => {
      get().pushHistorySnapshot();
      set((state) => ({
        exportRegions: [...state.exportRegions, region],
        isDirty: true,
      }));
    },

    updateExportRegion: (id, updates) => {
      const exportRegions = updateById(get().exportRegions, id, updates);
      if (!exportRegions) return;
      get().pushHistorySnapshot();
      set({ exportRegions, isDirty: true });
    },

    removeExportRegion: (id) => {
      if (!get().exportRegions.some((r) => r.id === id)) return;
      get().pushHistorySnapshot();
      set((state) => ({
        exportRegions: state.exportRegions.filter((r) => r.id !== id),
        isDirty: true,
      }));
    },

    // マップの追加・複製・削除は Undo の対象外（Undo はマップを id ごとに戻すので、増減には影響しない）。
    addMapLayer: (name, info, base64, width, height, options) =>
      setWithoutHistory((state) => {
        const occSettings = state.occupancySettings || {
          defaultOccupiedThresh: 0.65,
          defaultFreeThresh: 0.25,
          defaultNegate: 0,
        };
        const rawOrigin = info?.origin;
        const origin: [number, number, number] =
          Array.isArray(rawOrigin) && rawOrigin.length >= 2
            ? [Number(rawOrigin[0]) || 0, Number(rawOrigin[1]) || 0, Number(rawOrigin[2]) || 0]
            : [0, 0, 0];
        const initialOrigin: [number, number, number] =
          Array.isArray(info?.initial_origin) && info.initial_origin.length >= 2
            ? [
                Number(info.initial_origin[0]) || 0,
                Number(info.initial_origin[1]) || 0,
                Number(info.initial_origin[2]) || 0,
              ]
            : [...origin];
        const mergedInfo = {
          ...info,
          origin,
          initial_origin: initialOrigin,
          occupied_thresh:
            typeof info?.occupied_thresh === 'number' ? info.occupied_thresh : occSettings.defaultOccupiedThresh,
          free_thresh: typeof info?.free_thresh === 'number' ? info.free_thresh : occSettings.defaultFreeThresh,
          negate: typeof info?.negate === 'number' ? info.negate : occSettings.defaultNegate,
        };
        const source: MapSource = {
          id: uuidv4(),
          name,
          info: mergedInfo,
          image_base64: base64,
          width,
          height,
        };
        const layer: ProjectMapLayer = {
          id: uuidv4(),
          sourceId: source.id,
          name,
          visible: true,
          opacity: state.defaultMapOpacity,
          blend_mode: 'overwrite',
          clip: null,
          origin_override: null,
        };
        return {
          mapSources: [...state.mapSources, source],
          mapLayers: [layer, ...state.mapLayers],
          ...withNewLayer(treeOf(state), layer.id, options?.atSelection ? placementForNew(state) : TOP_OF_STACK),
          isDirty: true,
        };
      }),

    duplicateMapLayer: (id: string) => {
      const original = get().mapLayers.find((l) => l.id === id);
      if (!original) return null;
      const copy: ProjectMapLayer = {
        ...original,
        id: uuidv4(),
        name: `${original.name} (copy)`,
        clip: original.clip ? { rects: original.clip.rects.map((r) => ({ ...r })) } : null,
        origin_override: original.origin_override ? [...original.origin_override] : null,
      };
      setWithoutHistory((state) => ({
        mapLayers: [copy, ...state.mapLayers],
        ...withNewLayer(treeOf(state), copy.id, placementAbove(treeOf(state), id)),
        isDirty: true,
      }));
      return copy.id;
    },

    updateMapLayer: (id, updates) => {
      const mapLayers = updateById(get().mapLayers, id, updates);
      if (!mapLayers) return;
      get().pushHistorySnapshot();
      set({ mapLayers, isDirty: true });
    },

    updateMapSource: (id, updates) => {
      const mapSources = updateById(get().mapSources, id, updates);
      if (!mapSources) return;
      get().pushHistorySnapshot();
      set({ mapSources, isDirty: true });
    },

    setMapLayerOrigin: (id, origin) => {
      const { mapLayers, mapSources } = get();
      const layer = mapLayers.find((l) => l.id === id);
      const source = layer && mapSources.find((s) => s.id === layer.sourceId);
      if (!layer || !source) return;
      const from = layer.origin_override ?? sourceOrigin(source);
      if (shallowEqual(from, origin)) return;
      get().pushHistorySnapshot();
      if (layer.origin_override) {
        set((state) => ({
          mapLayers: state.mapLayers.map((l) =>
            l.id === id ? { ...l, origin_override: origin, clip: moveClipWithPose(l.clip, from, origin) } : l,
          ),
          isDirty: true,
        }));
        return;
      }
      set((state) => ({
        mapSources: state.mapSources.map((s) => (s.id === source.id ? { ...s, info: { ...s.info, origin } } : s)),
        mapLayers: state.mapLayers.map((l) =>
          l.sourceId === source.id && !l.origin_override ? { ...l, clip: moveClipWithPose(l.clip, from, origin) } : l,
        ),
        isDirty: true,
      }));
    },

    setMapLayerPoseLinked: (id, linked) => {
      const { mapLayers, mapSources } = get();
      const layer = mapLayers.find((l) => l.id === id);
      const source = layer && mapSources.find((s) => s.id === layer.sourceId);
      if (!layer || !source || linked === !layer.origin_override) return;
      const shared = sourceOrigin(source);
      const next: Partial<ProjectMapLayer> = linked
        ? { origin_override: null, clip: moveClipWithPose(layer.clip, layer.origin_override!, shared) }
        : { origin_override: shared };
      get().pushHistorySnapshot();
      set((state) => ({ mapLayers: state.mapLayers.map((l) => (l.id === id ? { ...l, ...next } : l)), isDirty: true }));
    },

    removeMapLayer: (id: string) =>
      setWithoutHistory((state) => {
        if (!state.mapLayers.some((l) => l.id === id)) return {};
        return { ...withoutLayers(state, [id]), isDirty: true };
      }),

    moveLayerItems: (ids, targetId, position) => {
      const moved = moveInLayerTree(treeOf(get()), ids, targetId, position);
      if (!moved) return false;
      get().pushHistorySnapshot();
      set({ ...moved, isDirty: true });
      return true;
    },

    groupLayerItems: (ids, name) => {
      const state = get();
      const id = uuidv4();
      const groupName =
        name ??
        getNextSequentialName(
          'Group',
          Object.values(state.layerGroups).map((g) => g.name),
        );
      const wrapped = wrapInLayerGroup(treeOf(state), ids, { id, name: groupName });
      if (!wrapped) return null;
      state.pushHistorySnapshot();
      set({ ...wrapped, isDirty: true });
      return id;
    },

    addLayerGroup: (name) => {
      const state = get();
      const id = uuidv4();
      const group: LayerGroup = {
        id,
        name:
          name ??
          getNextSequentialName(
            'Group',
            Object.values(state.layerGroups).map((g) => g.name),
          ),
        visible: true,
        children_ids: [],
      };
      const placement = placementForNew(state);
      state.pushHistorySnapshot();
      set((s) => ({
        ...insertIntoLayerTree({ ...treeOf(s), layerGroups: { ...s.layerGroups, [id]: group } }, [id], placement),
        isDirty: true,
      }));
      get().setSelection({ type: 'layers', ids: [id], selectedObjectId: null });
      return id;
    },

    ungroupLayerGroup: (groupId) => {
      if (!get().layerGroups[groupId]) return;
      get().pushHistorySnapshot();
      set((state) => {
        const tree = ungroupInLayerTree(treeOf(state), groupId);
        return { ...tree, ...pruneLayerSelection(state, tree), isDirty: true };
      });
    },

    removeLayerGroup: (groupId, { withContents }) => {
      if (!get().layerGroups[groupId]) return;
      get().pushHistorySnapshot();
      set((state) => {
        if (!withContents) {
          const tree = ungroupInLayerTree(treeOf(state), groupId);
          return { ...tree, ...pruneLayerSelection(state, tree), isDirty: true };
        }
        // The selection is pruned against the tree without the group, so the group leaves it too.
        const { tree, removedLayerIds } = removeGroupDeep(treeOf(state), groupId);
        return { ...withoutLayers({ ...state, ...tree }, removedLayerIds), isDirty: true };
      });
    },

    renameLayerGroup: (groupId, name) => {
      const group = get().layerGroups[groupId];
      if (!group || group.name === name) return;
      get().pushHistorySnapshot();
      set((state) => ({ layerGroups: { ...state.layerGroups, [groupId]: { ...group, name } }, isDirty: true }));
    },

    setLayerGroupVisible: (groupId, visible) => {
      const group = get().layerGroups[groupId];
      if (!group || group.visible === visible) return;
      get().pushHistorySnapshot();
      set((state) => ({ layerGroups: { ...state.layerGroups, [groupId]: { ...group, visible } }, isDirty: true }));
    },

    transformLayerGroup: (groupId, transform, options) => {
      const state = get();
      if (!state.layerGroups[groupId] || isIdentityTransform(transform)) return false;
      const inside = new Set(descendantLayerIds(state, groupId));
      const unlinkShared = options?.sharedPose === 'unlink';
      const sharedWithOutside = new Set(mapsSharingPoseWithOutside(state, groupId).map((l) => l.sourceId));
      const sourceById = new Map(state.mapSources.map((s) => [s.id, s]));

      // Linked instances move their source's pose, once per source; unlinked ones carry their own pose.
      const movedSources = new Map<string, { from: [number, number, number]; to: [number, number, number] }>();
      const unlinkedPoses = new Map<string, { from: [number, number, number]; to: [number, number, number] }>();
      for (const layer of state.mapLayers) {
        const source = sourceById.get(layer.sourceId);
        if (!inside.has(layer.id) || !source) continue;
        if (layer.origin_override) {
          unlinkedPoses.set(layer.id, {
            from: layer.origin_override,
            to: transformPose(layer.origin_override, transform),
          });
        } else if (unlinkShared && sharedWithOutside.has(source.id)) {
          const from = sourceOrigin(source);
          unlinkedPoses.set(layer.id, { from, to: transformPose(from, transform) });
        } else if (!movedSources.has(source.id)) {
          const from = sourceOrigin(source);
          movedSources.set(source.id, { from, to: transformPose(from, transform) });
        }
      }
      const hasMapMoves = movedSources.size > 0 || unlinkedPoses.size > 0;
      const insideCustoms = state.customLayers.filter((l) => inside.has(l.id));
      if (!hasMapMoves && insideCustoms.length === 0) return false;

      state.pushHistorySnapshot();
      set((s) => ({
        layerGroups: {
          ...s.layerGroups,
          [groupId]: withPoseOffset(
            s.layerGroups[groupId],
            composeOffset(s.layerGroups[groupId].pose_offset, transform),
          ),
        },
        mapSources: s.mapSources.map((source) => {
          const moved = movedSources.get(source.id);
          return moved ? { ...source, info: { ...source.info, origin: moved.to } } : source;
        }),
        mapLayers: s.mapLayers.map((layer) => {
          const own = unlinkedPoses.get(layer.id);
          if (own) {
            return { ...layer, origin_override: own.to, clip: moveClipWithPose(layer.clip, own.from, own.to) };
          }
          const moved = !layer.origin_override && movedSources.get(layer.sourceId);
          return moved ? { ...layer, clip: moveClipWithPose(layer.clip, moved.from, moved.to) } : layer;
        }),
        customLayers: s.customLayers.map((layer): CustomLayer => {
          if (!inside.has(layer.id)) return layer;
          if (layer.type === 'plugin')
            return { ...layer, info: { ...layer.info, origin: transformPose(layer.info.origin, transform) } };
          return { ...layer, editObjects: layer.editObjects.map((o) => transformEditObject(o, transform)) };
        }),
        isDirty: true,
      }));
      return true;
    },

    setLayerItemsVisible: (ids, visible) => {
      const target = new Set(ids);
      const changes = (item: { id: string; visible: boolean }) => target.has(item.id) && item.visible !== visible;
      const { mapLayers, customLayers, layerGroups } = get();
      if (![...mapLayers, ...customLayers, ...Object.values(layerGroups)].some(changes)) return;
      get().pushHistorySnapshot();
      set((state) => ({
        mapLayers: state.mapLayers.map((l) => (changes(l) ? { ...l, visible } : l)),
        customLayers: state.customLayers.map((l) => (changes(l) ? ({ ...l, visible } as CustomLayer) : l)),
        layerGroups: Object.fromEntries(
          Object.entries(state.layerGroups).map(([id, g]) => [id, changes(g) ? { ...g, visible } : g]),
        ),
        isDirty: true,
      }));
    },

    duplicateLayerItems: (ids) => {
      const state = get();
      const ordered = layerOrderOf(state).filter((id) => ids.includes(id));
      const manual = state.customLayers.filter(
        (l): l is ManualCustomLayer => l.type === 'manual' && ordered.includes(l.id),
      );
      const copies: string[] = [];
      const duplicate = () => {
        for (const id of ordered) {
          if (state.mapLayers.some((l) => l.id === id)) {
            const copy = get().duplicateMapLayer(id);
            if (copy) copies.push(copy);
            continue;
          }
          const original = manual.find((l) => l.id === id);
          if (!original) continue;
          const copy: ManualCustomLayer = {
            ...structuredClone(original),
            id: uuidv4(),
            name: `${original.name} (copy)`,
            editObjects: original.editObjects.map((o) => ({ ...structuredClone(o), id: uuidv4() })),
          };
          set((s) => ({
            customLayers: [copy, ...s.customLayers],
            ...withNewLayer(treeOf(s), copy.id, placementAbove(treeOf(s), id)),
            isDirty: true,
          }));
          copies.push(copy.id);
        }
      };
      // Copies of hand-drawn layers are one undo step. Copies of maps alone are not undoable, so they get no
      // transaction: it would see the new map list as a change and keep an undo step for it.
      if (manual.length > 0) state.runInHistoryTransaction(duplicate);
      else duplicate();
      if (copies.length > 0) get().setSelection({ type: 'layers', ids: copies, selectedObjectId: null });
      return copies;
    },

    setEnableSnapping: (enable: boolean) => set({ enableSnapping: enable }),
    setCursorPosition: (pos) => set({ cursorPosition: pos }),
    setMapScale: (scale) => set({ mapScale: scale }),
  };
};
