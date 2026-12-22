import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { NodeSlice, createNodeSlice } from './slices/nodeSlice';
import { UISlice, createUISlice } from './slices/uiSlice';
import { PluginSlice, createPluginSlice } from './slices/pluginSlice';
import { PathCalculatorSlice, createPathCalculatorSlice } from './slices/pathCalculatorSlice';
import { MapSlice, createMapSlice } from './slices/mapSlice';
import { ProjectSlice, createProjectSlice } from './slices/projectSlice';
import { HistorySlice, createHistorySlice } from './slices/historySlice';
import { CustomUISlice, createCustomUISlice } from './slices/customUiSlice';
import { WorkflowSlice, createWorkflowSlice } from './slices/workflowSlice';
import { AnnotationSlice, createAnnotationSlice } from './slices/annotationSlice';
import { InteractionSlice, createInteractionSlice } from './slices/interactionSlice';
import { MeasureSlice, createMeasureSlice } from './slices/measureSlice';
import { GeoMapSlice, createGeoMapSlice } from './slices/geoMapSlice';
import { LayerVisibilitySlice, createLayerVisibilitySlice } from './slices/layerVisibilitySlice';
import { WaypointSuppressionSlice, createWaypointSuppressionSlice } from './slices/waypointSuppressionSlice';
import { AttributeCardSlice, createAttributeCardSlice } from './slices/attributeCardSlice';
import { ImportSlice, createImportSlice } from './slices/importSlice';
import { BulkAttributeSlice, createBulkAttributeSlice } from './slices/bulkAttributeSlice';
import { STORAGE_VERSION, migrateStorage, type PersistedStorageState } from './migrations/storageMigration';
import { resolveLanguage, systemLocale, type LanguageSetting } from '../utils/i18n/language';
import { setCurrentLanguage } from '../utils/i18n/translate';
import { settingsStorage, skipUnchangedSettings } from './persistence/settingsStorage';
import { historyGuard } from './history/historyGuard';
import { isGlobalTemplate } from '../utils/exportTemplateScope';
import { generatorInputEditTarget } from './generatorInputEdit';

export type AppState = NodeSlice &
  UISlice &
  PluginSlice &
  PathCalculatorSlice &
  MapSlice &
  ProjectSlice &
  HistorySlice &
  CustomUISlice &
  WorkflowSlice &
  AnnotationSlice &
  InteractionSlice &
  MeasureSlice &
  GeoMapSlice &
  LayerVisibilitySlice &
  WaypointSuppressionSlice &
  AttributeCardSlice &
  ImportSlice &
  BulkAttributeSlice;

export const useAppStore = create<AppState>()(
  persist(
    historyGuard((set, get, api) => ({
      ...createNodeSlice(set, get, api),
      ...createUISlice(set, get, api),
      ...createPluginSlice(set, get, api),
      ...createPathCalculatorSlice(set, get, api),
      ...createMapSlice(set, get, api),
      ...createProjectSlice(set, get, api),
      ...createHistorySlice(set, get, api),
      ...createCustomUISlice(set, get, api),
      ...createWorkflowSlice(set, get, api),
      ...createAnnotationSlice(set, get, api),
      ...createInteractionSlice(set, get, api),
      ...createMeasureSlice(set, get, api),
      ...createGeoMapSlice(set, get, api),
      ...createLayerVisibilitySlice(set, get, api),
      ...createWaypointSuppressionSlice(set, get, api),
      ...createAttributeCardSlice(set, get, api),
      ...createImportSlice(set, get, api),
      ...createBulkAttributeSlice(set, get, api),
    })),
    {
      name: 'waypoint-tool-storage',
      // Settings live in a file shared by every launch method (see settingsStorage.ts). Reading it is
      // asynchronous, so main.tsx rehydrates before the first render instead of at store creation.
      // Updates that leave the persisted values as they were (the cursor position, …) are not serialized.
      storage: skipUnchangedSettings(
        createJSONStorage<PersistedStorageState>(() => settingsStorage)!,
        settingsStorage,
      ),
      skipHydration: true,
      version: STORAGE_VERSION,
      migrate: (persistedState: unknown, version: number) => migrateStorage(persistedState, version),
      partialize: (state) => ({
        defaultMapOpacity: state.defaultMapOpacity,
        lastDirectory: state.lastDirectory,
        recentProjects: state.recentProjects,
        enableSnapping: state.enableSnapping,
        // Only this PC's global templates; a project's own templates and snapshots stay with the project.
        exportTemplates: state.exportTemplates.filter(isGlobalTemplate),
        defaultExportFormats: state.defaultExportFormats,
        indexStartIndex: state.indexStartIndex,
        exportIntegersAsFloat: state.exportIntegersAsFloat,
        showPaths: state.showPaths,
        showGrid: state.showGrid,
        showFootprints: state.showFootprints,
        highlightExcludedWaypoints: state.highlightExcludedWaypoints,
        allowSelectingSuppressed: state.allowSelectingSuppressed,
        pluginSettings: state.pluginSettings,
        globalPythonPath: state.globalPythonPath,
        decimalPrecision: state.decimalPrecision,
        enableBlendCache: state.enableBlendCache,
        themeMode: state.themeMode,
        themePreset: state.themePreset,
        designStyle: state.designStyle,
        uiScale: state.uiScale,
        language: state.language,
        showProperties: state.showProperties,
        attributeCardTarget: state.attributeCardTarget,
        attributeCardDensity: state.attributeCardDensity,
        zoomReferenceResolution: state.zoomReferenceResolution,
        mapEditFillValue: state.mapEditFillValue,
        mapEditBrushSize: state.mapEditBrushSize,
        mapEditLineWidth: state.mapEditLineWidth,
        mapEditSubTool: state.mapEditSubTool,
        dockLayout: state.dockLayout,
        autoFocusInspector: state.autoFocusInspector,
        collapsedInspectorGroups: state.collapsedInspectorGroups,
      }),
    },
  ),
);

if (typeof window !== 'undefined') {
  (window as any).useAppStore = useAppStore;
}

// `t()` (utils/i18n) cannot read the store, so it is told the language here: once the saved settings are restored
// (synchronously, before the first render) and on every change.
const syncLanguage = (setting: LanguageSetting) => setCurrentLanguage(resolveLanguage(setting, systemLocale()));
syncLanguage(useAppStore.getState().language);
useAppStore.subscribe((state, prev) => {
  if (state.language !== prev.language) syncLanguage(state.language);
});

// The generator input editor ends once it has lost its target, whatever took it away: another selection (the
// tree, the canvas, a deletion) or the generator gone (STATE_MACHINE §3.1).
useAppStore.subscribe((state) => {
  if (state.appMode.mode === 'generator_input_edit' && !generatorInputEditTarget(state)) {
    state.transitionToMode({ mode: 'select' });
  }
});

// Backward-compatible facet selectors
export const selectAppMode = (state: AppState) => state.appMode;
export const selectActiveSelection = (state: AppState) => state.selection;
export const selectActiveTool = (state: AppState) => state.activeTool;
export const selectSelectedNodeIds = (state: AppState) => state.selectedNodeIds;
export const selectIsMapEditMode = (state: AppState) => state.isMapEditMode;
export const selectIsAnnotationEditMode = (state: AppState) => state.isAnnotationEditMode;
