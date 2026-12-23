import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import { AppModeState, AppModeTransition } from '../../types/mode';
import type { ActiveSelection, SelectOptions } from '../../types/selection';
import { ModalType, ModalStack } from '../../types/modal';
import {
  writeMapElementsToClipboard,
  readMapElementsFromClipboard,
  WaypointClipboardPayload,
  AnnotationClipboardPayload,
} from '../../utils/mapElementClipboard';
import { filterTopLevelIds } from '../../utils/mapElementTreeUtils';
import { collectDescendantIds, getFlattenedNodeIds } from '../../utils/treeUtils';
import { selectedCustomLayerId } from '../../utils/layerSelection';
import { activateTab } from '../../utils/dockLayout';
import { applyDockOperation } from '../dockAccess';

export type CanvasAbortHandler = () => boolean;

export interface ModeTransitionListener {
  onExit?: (currentMode: AppModeState, targetMode: AppModeState) => void;
  onEnter?: (newMode: AppModeState, previousMode: AppModeState) => void;
}

export interface InteractionSlice {
  appMode: AppModeState;
  selection: ActiveSelection;
  modalStack: ModalStack;

  // Actions
  transitionToMode: (mode: AppModeTransition) => void;
  updateAppMode: (updates: Partial<AppModeState>) => void;
  /**
   * `focusInspector: false` keeps the Inspector where it is even while `autoFocusInspector` is on: a
   * right-click selects its row and opens a menu over the panel the row is in.
   */
  setSelection: (selection: ActiveSelection, options?: SelectOptions) => void;
  pushModal: (modal: ModalType) => void;
  popModal: () => ModalType | undefined;
  closeModal: (modal: ModalType) => void;

  // Map Element Unified Operations
  copySelectedMapElements: () => Promise<boolean>;
  cutSelectedMapElements: () => Promise<boolean>;
  pasteMapElements: (options?: { asGroup?: boolean }) => Promise<boolean>;
  duplicateSelectedMapElements: () => string[];

  // Escape Pipeline & Canvas Delegate Registration
  registerCanvasAbortHandler: (handler: CanvasAbortHandler) => () => void;
  abortCanvasGestures: () => boolean;
  subscribeModeTransition: (listener: ModeTransitionListener) => () => void;
  handleGlobalEscape: () => boolean;
}

/**
 * Brings the Inspector forward. Selecting an item only does so while `autoFocusInspector` is on; tool modes
 * that work in the Inspector (`force`) always do.
 */
function applyInspectorTabUpdates(state: AppState, updates: Partial<AppState>, force = false) {
  if (!force && !state.autoFocusInspector) return;
  // Does nothing while the Inspector is already on screen (e.g. in a second column), so it never disturbs the layout.
  Object.assign(
    updates,
    applyDockOperation(state, (dock) => activateTab(dock, 'inspector')),
  );
}

export const createInteractionSlice: StateCreator<AppState, [], [], InteractionSlice> = (set, get) => {
  const canvasAbortHandlers = new Set<CanvasAbortHandler>();
  const transitionListeners = new Set<ModeTransitionListener>();

  const abortCanvasGestures = (): boolean => {
    let aborted = false;
    for (const handler of Array.from(canvasAbortHandlers).reverse()) {
      try {
        if (handler()) {
          aborted = true;
        }
      } catch (err) {
        console.error('[abortCanvasGestures] Error in canvasAbortHandler:', err);
      }
    }
    return aborted;
  };

  return {
    appMode: { mode: 'select' },
    selection: { type: 'none' },
    modalStack: ['welcome'],

    abortCanvasGestures,

    transitionToMode: (mode: AppModeTransition) => {
      const currentMode = get().appMode;

      let normalizedMode: AppModeState;
      switch (mode.mode) {
        case 'select':
          normalizedMode = { mode: 'select' };
          break;
        case 'waypoint_add':
          normalizedMode = {
            mode: 'waypoint_add',
            snapInput: mode.snapInput ?? '',
            lockedWaypointId: mode.lockedWaypointId ?? null,
            forcedAxis: mode.forcedAxis ?? null,
            forcedSign: mode.forcedSign ?? null,
          };
          break;
        case 'generator_add':
          normalizedMode = {
            mode: 'generator_add',
            pluginId: mode.pluginId ?? null,
          };
          break;
        case 'annotation_edit':
          normalizedMode = {
            mode: 'annotation_edit',
            subTool: mode.subTool ?? 'select',
            targetGroupId: mode.targetGroupId ?? null,
          };
          break;
        case 'custom_layer_edit':
          normalizedMode = {
            mode: 'custom_layer_edit',
            targetLayerId: mode.targetLayerId,
            subTool: mode.subTool ?? 'rect',
            fillValue: mode.fillValue ?? 100,
            brushSize: mode.brushSize ?? 1,
          };
          break;
        case 'export_region_edit':
          normalizedMode = { mode: 'export_region_edit' };
          break;
        case 'generator_input_edit':
          normalizedMode = { mode: 'generator_input_edit', nodeId: mode.nodeId, inputKey: mode.inputKey };
          break;
        case 'element_paste':
          normalizedMode = {
            mode: 'element_paste',
            field: mode.field,
            value: mode.value,
            coordSystem: mode.coordSystem,
            previewNodeId: mode.previewNodeId ?? null,
          };
          break;
        case 'measure':
          normalizedMode = { mode: 'measure' };
          break;
        case 'geo_map_align':
          normalizedMode = { mode: 'geo_map_align' };
          break;
        case 'map_clip_edit':
          normalizedMode = { mode: 'map_clip_edit', layerId: mode.layerId };
          break;
      }

      // Phase 2: OnExit (現在のモードの終了処理)
      // 進行中の過渡ジェスチャー（ドラッグ、回転、描画等）を強制アボート
      abortCanvasGestures();

      // 登録された遷移リスナーの onExit を同期実行
      transitionListeners.forEach((listener) => {
        try {
          listener.onExit?.(currentMode, normalizedMode);
        } catch (err) {
          console.error('[transitionToMode] Error in modeTransitionListener.onExit:', err);
        }
      });

      // Phase 3: State Mutation
      set((state) => {
        const updates: Partial<AppState> = {
          appMode: normalizedMode,
        };
        // The undo of the input editor and what its Cancel puts back belong to one editing session: switching
        // to another input of the same generator goes on with it.
        const sameEditSession =
          currentMode.mode === 'generator_input_edit' &&
          normalizedMode.mode === 'generator_input_edit' &&
          currentMode.nodeId === normalizedMode.nodeId;
        if (
          !sameEditSession &&
          (currentMode.mode === 'generator_input_edit' || normalizedMode.mode === 'generator_input_edit')
        ) {
          updates.generatorInputUndo = [];
          updates.generatorInputRedo = [];
          updates.generatorInputEditOrigin =
            normalizedMode.mode === 'generator_input_edit' ? { ...state.pluginInteractionData } : null;
        }

        switch (normalizedMode.mode) {
          case 'select':
            updates.activeTool = 'select';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.activePluginId = null;
            // The inputs edited on the canvas stay in the inspector of the generator until it is regenerated.
            if (currentMode.mode !== 'generator_input_edit') updates.pluginInteractionData = {};
            updates.elementCopyState = null;
            // Leaving vector editing deselects its layer (STATE_MACHINE §6); a layer selected while already
            // selecting stays selected (the inspector of a hand-drawn layer switches to the select tool).
            if (state.selection?.type === 'layers' && currentMode.mode === 'custom_layer_edit') {
              updates.selection = { type: 'none' };
              updates.activeCustomLayerId = null;
              updates.selectedEditObjectId = null;
            }
            break;
          case 'waypoint_add':
            updates.activeTool = 'add_point';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.elementCopyState = null;
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (state.selection?.type === 'layers' || state.selection?.type === 'annotations') {
              updates.selection = { type: 'none' };
            }
            break;
          case 'generator_add':
            updates.activeTool = 'add_generator';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            applyInspectorTabUpdates(state, updates, true);
            updates.elementCopyState = null;
            updates.selectedAnnotationIds = [];
            updates.selectedEditObjectId = null;
            if (state.selection?.type === 'annotations') {
              updates.selection = { type: 'none' };
            }
            if (normalizedMode.pluginId) {
              updates.activePluginId = normalizedMode.pluginId;
            }
            break;
          case 'annotation_edit':
            updates.activeTool = 'select';
            updates.isAnnotationEditMode = true;
            updates.activeAnnotationSubTool = normalizedMode.subTool;
            updates.isMapEditMode = false;
            applyInspectorTabUpdates(state, updates, true);
            updates.elementCopyState = null;
            updates.selectedNodeIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (state.selection?.type !== 'annotations') {
              updates.selection = { type: 'none' };
            }
            if (normalizedMode.targetGroupId !== undefined) {
              updates.activeAnnotationGroupId = normalizedMode.targetGroupId;
            }
            break;
          case 'custom_layer_edit':
            updates.activeTool = 'select';
            updates.isMapEditMode = true;
            updates.mapEditSubTool = normalizedMode.subTool;
            updates.activeEditLayerId = normalizedMode.targetLayerId;
            updates.activeCustomLayerId = normalizedMode.targetLayerId;
            updates.selection = {
              type: 'layers',
              ids: [normalizedMode.targetLayerId],
              selectedObjectId: null,
            };
            // Editing starts with no shape picked: shapes are picked with the select tool, once in the editor.
            updates.selectedEditObjectId = null;
            updates.selectedNodeIds = [];
            updates.selectedAnnotationIds = [];
            updates.mapEditFillValue = normalizedMode.fillValue;
            updates.mapEditBrushSize = normalizedMode.brushSize;
            updates.isAnnotationEditMode = false;
            applyInspectorTabUpdates(state, updates, true);
            updates.elementCopyState = null;
            break;
          case 'export_region_edit':
            updates.activeTool = 'add_export_region';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.elementCopyState = null;
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (state.selection?.type === 'layers' || state.selection?.type === 'annotations') {
              updates.selection = { type: 'none' };
            }
            break;
          case 'generator_input_edit':
            // The generator stays selected alone: its inspector is where the inputs are typed and regenerated.
            // The canvas reacts to its inputs only (STATE_MACHINE §3.1).
            updates.activeTool = 'generator_input';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.elementCopyState = null;
            updates.selection = { type: 'nodes', ids: [normalizedMode.nodeId] };
            updates.selectedNodeIds = [normalizedMode.nodeId];
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            applyInspectorTabUpdates(state, updates, true);
            break;
          case 'element_paste':
            updates.activeTool = 'select';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (state.selection?.type === 'layers' || state.selection?.type === 'annotations') {
              updates.selection = { type: 'none' };
            }
            updates.elementCopyState = {
              field: normalizedMode.field,
              value: normalizedMode.value,
              coordSystem: normalizedMode.coordSystem,
              previewNodeId: normalizedMode.previewNodeId,
            };
            break;
          case 'measure':
            updates.activeTool = 'measure';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.activePluginId = null;
            updates.pluginInteractionData = {};
            updates.elementCopyState = null;
            break;
          case 'map_clip_edit':
          case 'geo_map_align':
            // 背景地図の位置合わせ・マップの使用領域の編集中は、ウェイポイント等の選択・編集操作を受け付けない
            updates.activeTool = normalizedMode.mode === 'map_clip_edit' ? 'map_clip' : 'geo_align';
            updates.isMapEditMode = false;
            updates.isAnnotationEditMode = false;
            updates.activePluginId = null;
            updates.pluginInteractionData = {};
            updates.elementCopyState = null;
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (state.selection?.type === 'layers' || state.selection?.type === 'annotations') {
              updates.selection = { type: 'none' };
            }
            break;
        }

        return updates;
      });

      // Phase 4: OnEnter (新しいモードの開始処理)
      transitionListeners.forEach((listener) => {
        try {
          listener.onEnter?.(normalizedMode, currentMode);
        } catch (err) {
          console.error('[transitionToMode] Error in modeTransitionListener.onEnter:', err);
        }
      });
    },

    updateAppMode: (updates: Partial<AppModeState>) => {
      set((state) => ({
        appMode: {
          ...state.appMode,
          ...updates,
        } as AppModeState,
      }));
    },

    setSelection: (selection: ActiveSelection, { focusInspector = true }: SelectOptions = {}) => {
      set((state) => {
        const updates: Partial<AppState> = {
          selection,
        };

        switch (selection.type) {
          case 'none':
            updates.selectedNodeIds = [];
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            break;
          case 'nodes':
            updates.selectedNodeIds = selection.ids;
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (selection.ids.length > 0 && focusInspector) {
              applyInspectorTabUpdates(state, updates);
            }
            if (state.elementCopyState) {
              const targetId = selection.ids.length === 1 ? selection.ids[0] : null;
              updates.elementCopyState = { ...state.elementCopyState, previewNodeId: targetId };
            }
            break;
          case 'annotations':
            updates.selectedNodeIds = [];
            updates.selectedAnnotationIds = selection.ids;
            updates.activeCustomLayerId = null;
            updates.selectedEditObjectId = null;
            if (selection.ids.length > 0 && focusInspector) {
              applyInspectorTabUpdates(state, updates);
            }
            break;
          case 'layers': {
            // The custom layer being worked on is the one selected alone; editing a vector object needs it.
            const customLayerId = selectedCustomLayerId(selection.ids, state);
            updates.selectedNodeIds = [];
            updates.selectedAnnotationIds = [];
            updates.activeCustomLayerId = customLayerId;
            updates.selectedEditObjectId = customLayerId ? selection.selectedObjectId : null;
            if (!customLayerId && selection.selectedObjectId) {
              updates.selection = { ...selection, selectedObjectId: null };
            }
            if (selection.ids.length > 0 && focusInspector) {
              applyInspectorTabUpdates(state, updates);
            }
            break;
          }
        }

        return updates;
      });
    },

    pushModal: (modal: ModalType) => {
      set((state) => {
        const nextStack = state.modalStack.filter((m) => m !== modal);
        nextStack.push(modal);
        const updates: Partial<AppState> = { modalStack: nextStack };

        if (modal === 'settings') updates.isSettingsModalOpen = true;
        else if (modal === 'export') updates.isExportModalOpen = true;
        else if (modal === 'import') updates.isImportModalOpen = true;
        else if (modal === 'export_maps') updates.isExportMapsModalOpen = true;
        else if (modal === 'shortcuts') updates.isShortcutsModalOpen = true;
        else if (modal === 'welcome') updates.isWelcomeModalOpen = true;
        else if (modal === 'plugin_data') {
          updates.pluginDataModalState = {
            ...state.pluginDataModalState,
            isOpen: true,
          };
        }
        // Opened by `openAttributePasteDialog`, which sets what it pastes onto first.

        return updates;
      });
    },

    popModal: () => {
      const currentStack = get().modalStack;
      if (currentStack.length === 0) return undefined;
      const nextStack = [...currentStack];
      const popped = nextStack.pop();

      set((state) => {
        const updates: Partial<AppState> = { modalStack: nextStack };

        if (popped === 'settings') updates.isSettingsModalOpen = false;
        else if (popped === 'export') updates.isExportModalOpen = false;
        else if (popped === 'import') updates.isImportModalOpen = false;
        else if (popped === 'export_maps') updates.isExportMapsModalOpen = false;
        else if (popped === 'shortcuts') updates.isShortcutsModalOpen = false;
        else if (popped === 'welcome') updates.isWelcomeModalOpen = false;
        else if (popped === 'plugin_data') {
          updates.pluginDataModalState = {
            ...state.pluginDataModalState,
            isOpen: false,
          };
        } else if (popped === 'paste_attributes') updates.attributePasteDialog = null;

        return updates;
      });

      return popped;
    },

    closeModal: (modal: ModalType) => {
      set((state) => {
        const nextStack = state.modalStack.filter((m) => m !== modal);
        const updates: Partial<AppState> = { modalStack: nextStack };

        if (modal === 'settings') updates.isSettingsModalOpen = false;
        else if (modal === 'export') updates.isExportModalOpen = false;
        else if (modal === 'import') updates.isImportModalOpen = false;
        else if (modal === 'export_maps') updates.isExportMapsModalOpen = false;
        else if (modal === 'shortcuts') updates.isShortcutsModalOpen = false;
        else if (modal === 'welcome') updates.isWelcomeModalOpen = false;
        else if (modal === 'plugin_data') {
          updates.pluginDataModalState = {
            ...state.pluginDataModalState,
            isOpen: false,
          };
        } else if (modal === 'paste_attributes') updates.attributePasteDialog = null;

        return updates;
      });
    },

    registerCanvasAbortHandler: (handler: CanvasAbortHandler) => {
      canvasAbortHandlers.add(handler);
      return () => {
        canvasAbortHandlers.delete(handler);
      };
    },

    subscribeModeTransition: (listener: ModeTransitionListener) => {
      transitionListeners.add(listener);
      return () => {
        transitionListeners.delete(listener);
      };
    },

    handleGlobalEscape: () => {
      const state = get();

      // Tier 1: Top Modal in Stack or any open modal
      const isModalActuallyOpen = (modal: ModalType): boolean => {
        const s = get();
        switch (modal) {
          case 'settings':
            return s.isSettingsModalOpen;
          case 'export':
            return s.isExportModalOpen;
          case 'import':
            return s.isImportModalOpen;
          case 'export_maps':
            return s.isExportMapsModalOpen;
          case 'shortcuts':
            return s.isShortcutsModalOpen;
          case 'welcome':
            return s.isWelcomeModalOpen;
          case 'plugin_data':
            return !!s.pluginDataModalState?.isOpen;
          case 'paste_attributes':
            return s.attributePasteDialog !== null;
        }
      };

      const activeStack = state.modalStack.filter(isModalActuallyOpen);
      if (activeStack.length !== state.modalStack.length) {
        set({ modalStack: activeStack });
      }

      if (activeStack.length > 0) {
        const top = activeStack[activeStack.length - 1];
        if (top === 'welcome' && state.isInitialLaunch) {
          // Welcome modal cannot be dismissed during initial launch
          return true;
        }
        get().popModal();
        return true;
      }
      if (state.isSettingsModalOpen) {
        get().closeModal('settings');
        return true;
      }
      if (state.isExportModalOpen) {
        get().closeModal('export');
        return true;
      }
      if (state.isImportModalOpen) {
        get().closeModal('import');
        return true;
      }
      if (state.isExportMapsModalOpen) {
        get().closeModal('export_maps');
        return true;
      }
      if (state.isShortcutsModalOpen) {
        get().closeModal('shortcuts');
        return true;
      }
      if (state.isWelcomeModalOpen) {
        if (state.isInitialLaunch) return true;
        get().closeModal('welcome');
        return true;
      }
      if (state.pluginDataModalState?.isOpen) {
        get().closeModal('plugin_data');
        return true;
      }
      if (state.attributePasteDialog) {
        get().closeModal('paste_attributes');
        return true;
      }

      // Tier 2: Active input / textarea / select / contentEditable focus
      if (typeof document !== 'undefined' && document.activeElement) {
        const active = document.activeElement as HTMLElement;
        if (
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.tagName === 'SELECT' ||
            active.isContentEditable)
        ) {
          active.blur();
          return true;
        }
      }

      // Tier 3: Registered Canvas Transient Gestures (drag, yaw, draw, marquee, etc.)
      if (abortCanvasGestures()) {
        return true;
      }

      // Tier 4: Waypoint Add mode snap input or active constraint
      if (state.appMode.mode === 'waypoint_add') {
        if (state.appMode.snapInput !== '') {
          get().updateAppMode({ snapInput: '' });
          return true;
        }
        if (
          state.appMode.forcedAxis !== null ||
          state.appMode.forcedSign !== null ||
          state.appMode.lockedWaypointId !== null
        ) {
          get().updateAppMode({
            forcedAxis: null,
            forcedSign: null,
            lockedWaypointId: null,
          });
          return true;
        }
      }

      // Tier 5: Mutually Exclusive Selection
      // While a hand-drawn layer is edited, its selection is the edit target: Escape lets go of the picked
      // shape only, and otherwise leaves the layer selected for Tier 6 to end the mode.
      // The inputs of a generator are edited while it is selected: Escape ends the editor (Tier 6) and leaves it
      // selected.
      if (state.appMode.mode === 'custom_layer_edit') {
        if (state.selectedEditObjectId) {
          get().setSelectedEditObjectId(null);
          return true;
        }
      } else if (state.appMode.mode !== 'generator_input_edit' && state.selection.type !== 'none') {
        get().setSelection({ type: 'none' });
        return true;
      }

      // Tier 6: Non-select Mode Transition
      if (state.appMode.mode !== 'select') {
        get().transitionToMode({ mode: 'select' });
        return true;
      }

      // Tier 7: Idle (no-op)
      return false;
    },

    copySelectedMapElements: async () => {
      const state = get();
      if (state.selectedNodeIds.length > 0) {
        const flatNodeIds = getFlattenedNodeIds(state.rootNodeIds, state.nodes);
        const topLevelIds = filterTopLevelIds(state.selectedNodeIds, flatNodeIds, (id) =>
          collectDescendantIds(id, state.nodes),
        );
        if (topLevelIds.length === 0) return false;

        const targetNodes: Record<string, any> = {};
        const collect = (id: string) => {
          const n = state.nodes[id];
          if (!n) return;
          targetNodes[id] = n;
          if (n.children_ids) {
            n.children_ids.forEach(collect);
          }
        };
        topLevelIds.forEach(collect);

        const payload: WaypointClipboardPayload = {
          elementType: 'waypoint',
          topLevelIds,
          nodes: targetNodes,
        };
        return await writeMapElementsToClipboard(payload);
      }

      if (state.selectedAnnotationIds.length > 0) {
        const targetObjects: Record<string, any> = {};
        const targetGroups: Record<string, any> = {};

        // アノテーションのトップレベルIDの抽出
        const topLevelIds: string[] = [];
        const selectedSet = new Set(state.selectedAnnotationIds);
        state.selectedAnnotationIds.forEach((id) => {
          let isChildOfSelected = false;
          let curr = id;
          while (curr) {
            const parentId = state.annotationObjects[curr]?.group_id || state.annotationGroups[curr]?.parent_id;
            if (parentId && selectedSet.has(parentId)) {
              isChildOfSelected = true;
              break;
            }
            curr = parentId || '';
          }
          if (!isChildOfSelected) {
            topLevelIds.push(id);
          }
        });

        if (topLevelIds.length === 0) return false;

        const collectAnnotation = (id: string) => {
          if (state.annotationObjects[id]) {
            targetObjects[id] = state.annotationObjects[id];
          } else if (state.annotationGroups[id]) {
            const grp = state.annotationGroups[id];
            targetGroups[id] = grp;
            if (grp.children_ids) {
              grp.children_ids.forEach(collectAnnotation);
            }
          }
        };
        topLevelIds.forEach(collectAnnotation);

        const payload: AnnotationClipboardPayload = {
          elementType: 'annotation',
          topLevelIds,
          annotationObjects: targetObjects,
          annotationGroups: targetGroups,
        };
        return await writeMapElementsToClipboard(payload);
      }

      return false;
    },

    cutSelectedMapElements: async () => {
      const state = get();
      const nodeIdsToCut = [...state.selectedNodeIds];
      const annotIdsToCut = [...state.selectedAnnotationIds];

      const copyOk = await get().copySelectedMapElements();
      if (!copyOk) return false;

      if (nodeIdsToCut.length > 0) {
        get().removeNodes(nodeIdsToCut);
        return true;
      } else if (annotIdsToCut.length > 0) {
        get().removeAnnotationObjects(annotIdsToCut);
        return true;
      }

      return false;
    },

    pasteMapElements: async (options?: { asGroup?: boolean }) => {
      const payload = await readMapElementsFromClipboard();
      if (!payload) return false;

      if (payload.elementType === 'waypoint') {
        const created = get().pasteWaypoints(payload, options);
        return created.length > 0;
      } else if (payload.elementType === 'annotation') {
        const created = get().pasteAnnotations(payload, options);
        return created.length > 0;
      }

      return false;
    },

    duplicateSelectedMapElements: () => {
      const state = get();
      if (state.selectedNodeIds.length > 0) {
        return get().duplicateNodes(state.selectedNodeIds);
      }
      if (state.selectedAnnotationIds.length > 0) {
        return get().duplicateAnnotations(state.selectedAnnotationIds);
      }
      if (state.selection.type === 'layers') {
        return get().duplicateLayerItems(state.selection.ids);
      }
      return [];
    },
  };
};
