import { useState, useMemo, useEffect, useLayoutEffect } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { BackendAPI } from '../../../api';
import { v4 as uuidv4 } from 'uuid';
import type {
  DefaultExportFormat,
  ExportProfile,
  ExportRegion,
  ExportTargetItem,
  ExportTargetType,
  ExportTemplate,
} from '../../../types/store';
import { useStableCallback } from '../../../hooks/useStableCallback';
import { buildExportItemAlerts } from './exportItemAlerts';
import { formatExtensionOf, itemPathFields, pathPartsOf } from '../../../utils/exportPathParts';
import {
  resolveExportFiles,
  buildExportTreePreview,
  findDuplicateOutputPaths,
  resolveMapListFiles,
} from '../../../utils/exportTemplateEngine';
import {
  collectIntegerOptionKeys,
  extractGlobalsForExport,
  extractGeoForExport,
  extractWaypointsForExport,
  countWaypointsWithInvalidOptions,
} from '../../../utils/exportWaypointUtils';
import {
  buildExportPackageItems,
  buildWaypointVariants,
  findMapVisibilityProblems,
  findMissingTemplatePatterns,
  findWaypointSuppressionProblems,
  formatSessionTimestamp,
} from '../../../utils/exportPackage';
import { resolveOptionsSchema } from '../../../utils/optionSchema';
import { prepareLayersForExport } from '../../../services/mapRasterize';
import { DEFAULT_EXPORT_PROFILES, DEFAULT_ACTIVE_EXPORT_PROFILE_ID } from '../../../stores/migrations/projectMigration';
import { confirmAction, notify } from '../../../services/notify';
import { useT } from '../../../hooks/useT';
import { captureCanvasPng } from '../../canvas/canvasCapture';
import { dirNameOf, fileNameOf, isForeignAbsolutePath } from '../../../utils/pathString';
import { isWindowsHost } from '../../../utils/platform';

const NO_TEMPLATES: ExportTemplate[] = [];
const NO_FORMATS: DefaultExportFormat[] = [];
const NO_REGIONS: ExportRegion[] = [];

/** What the dialog keeps while it is closed; it lives in the component that stays mounted. */
export interface ExportSession {
  /** The item selected last time, selected again when the dialog reopens. */
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
}

interface UseExportPlanOptions {
  onClose: () => void;
  session: ExportSession;
}

/**
 * State and actions behind the open export dialog: profile/item editing, file preview, conflict
 * check and execution. Used only while the dialog is open.
 */
export function useExportPlan({ onClose, session }: UseExportPlanOptions) {
  const t = useT();
  const rawExportProfiles = useAppStore((state) => state.exportProfiles);
  const storeProfiles =
    Array.isArray(rawExportProfiles) && rawExportProfiles.length > 0 ? rawExportProfiles : DEFAULT_EXPORT_PROFILES;
  const storeActiveProfileId = useAppStore((state) => state.activeExportProfileId) || DEFAULT_ACTIVE_EXPORT_PROFILE_ID;
  const replaceExportProfiles = useAppStore((state) => state.replaceExportProfiles);

  // Edits are kept in a draft, seeded when the dialog opens, and only reach the store on save;
  // cancelling discards them.
  const [draft, setDraft] = useState<{ profiles: ExportProfile[]; activeId: string }>(() => ({
    profiles: storeProfiles,
    activeId: storeActiveProfileId,
  }));
  const exportProfiles = draft.profiles;
  const activeExportProfileId = draft.activeId;

  const updateExportProfile = (id: string, updates: Partial<ExportProfile>) =>
    setDraft((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === id ? { ...p, ...updates } : p)) }));
  const setActiveExportProfileId = (id: string) => setDraft((d) => ({ ...d, activeId: id }));
  const addExportProfile = (profile: ExportProfile) =>
    setDraft((d) => ({ profiles: [...d.profiles, profile], activeId: profile.id }));
  const removeExportProfile = (id: string) =>
    setDraft((d) => {
      const profiles = d.profiles.filter((p) => p.id !== id);
      return { profiles, activeId: d.activeId === id ? (profiles[0]?.id ?? d.activeId) : d.activeId };
    });
  const duplicateExportProfile = (id: string) =>
    setDraft((d) => {
      const source = d.profiles.find((p) => p.id === id);
      if (!source) return d;
      const copy: ExportProfile = {
        ...source,
        id: uuidv4(),
        name: `${source.name} (Copy)`,
        items: source.items.map((item) => ({ ...item, id: uuidv4() })),
      };
      return { profiles: [...d.profiles, copy], activeId: copy.id };
    });

  // Fallbacks are shared constants, so the memoized panes see the same arrays on every render.
  const exportTemplates = useAppStore((state) => state.exportTemplates) || NO_TEMPLATES;
  const defaultExportFormats = useAppStore((state) => state.defaultExportFormats) || NO_FORMATS;
  const exportRegions = useAppStore((state) => state.exportRegions) || NO_REGIONS;
  const layerVisibilitySets = useAppStore((state) => state.layerVisibilitySets);
  const waypointSuppressionSets = useAppStore((state) => state.waypointSuppressionSets);
  // The waypoints, the options schema and the number settings only matter when the export runs, so they
  // are read then (`getState()`), not subscribed to: the dialog does not redraw when they change.
  const currentProjectPath = useAppStore((state) => state.currentProjectPath);
  const lastDirectory = useAppStore((state) => state.lastDirectory);
  const setLastDirectory = useAppStore((state) => state.setLastDirectory);
  const runWithLoading = useAppStore((state) => state.runWithLoading);

  // Active profile fallback
  const activeProfile = useMemo(() => {
    const found = exportProfiles.find((p) => p.id === activeExportProfileId);
    const profile = found || exportProfiles[0] || DEFAULT_EXPORT_PROFILES[0];
    return {
      ...profile,
      items: Array.isArray(profile.items) ? profile.items : [],
    };
  }, [exportProfiles, activeExportProfileId]);

  // Local state for UI
  const { selectedItemId, setSelectedItemId } = session;
  // The date and time in output file names and backups. The dialog's content is mounted only while it is
  // open, so this is the time it was opened; the preview and the written files share it until refreshed.
  const [sessionDate, setSessionDate] = useState(() => new Date());
  const refreshSessionDate = () => setSessionDate(new Date());
  const [conflictFiles, setConflictFiles] = useState<Set<string>>(new Set());

  // Derive project name from project path
  const projectName = useMemo(() => {
    if (!currentProjectPath) return 'untitled';
    return (fileNameOf(currentProjectPath) || 'untitled').replace(/\.wptroj$/i, '');
  }, [currentProjectPath]);

  // The folder holding the project file; null while the project has never been saved.
  const projectDir = useMemo(() => {
    if (!currentProjectPath) return null;
    const dir = dirNameOf(currentProjectPath);
    return dir === currentProjectPath ? null : dir;
  }, [currentProjectPath]);

  // The profile's output folder when it was saved on the other OS (a project made on Linux opened on Windows, or the
  // other way round). It cannot be used here, so it is set aside, and the dialog says so.
  const foreignRootDir = isForeignAbsolutePath(activeProfile.outputRootDir, isWindowsHost())
    ? (activeProfile.outputRootDir ?? null)
    : null;

  // Root directory: profile-specific or fallback to the project's folder or lastDirectory
  const rootDir = (foreignRootDir ? '' : activeProfile.outputRootDir) || projectDir || lastDirectory || '';

  const handleRootDirChange = (newDir: string) => {
    updateExportProfile(activeProfile.id, { outputRootDir: newDir });
    setLastDirectory(newDir);
  };

  /** Sets the output root to the folder holding the project file. */
  const handleUseProjectDirAsRoot = () => {
    if (projectDir) handleRootDirChange(projectDir);
  };

  // Resolve files for the tree preview
  const resolvedFiles = useMemo(() => {
    return resolveExportFiles(activeProfile.items, {
      now: sessionDate,
      projectName,
      rootDir,
      availableRegions: exportRegions.map((r) => ({ id: r.id, name: r.name })),
      availableVisibilitySets: layerVisibilitySets,
      availableSuppressionSets: waypointSuppressionSets,
      templates: exportTemplates.map((t) => ({
        id: t.id,
        name: t.name,
        extension: t.extension,
      })),
      defaultFormats: defaultExportFormats.map((f) => ({
        id: f.id,
        name: f.name,
        extension: f.extension,
      })),
    });
  }, [
    activeProfile.items,
    sessionDate,
    projectName,
    rootDir,
    exportRegions,
    layerVisibilitySets,
    waypointSuppressionSets,
    exportTemplates,
    defaultExportFormats,
  ]);

  const itemAlerts = useMemo(
    () => buildExportItemAlerts(activeProfile.items, exportTemplates),
    [activeProfile.items, exportTemplates],
  );

  // Map list files collect the maps that share a folder; they show in the tree next to the maps.
  const mapLists = useMemo(() => resolveMapListFiles(resolvedFiles), [resolvedFiles]);

  // Build tree from resolved files
  const treeNodes = useMemo(() => {
    return buildExportTreePreview([...resolvedFiles, ...mapLists.map((l) => l.file)]);
  }, [resolvedFiles, mapLists]);

  // Check conflicts with debounce
  useEffect(() => {
    if (resolvedFiles.length === 0 || !rootDir) {
      setConflictFiles(new Set());
      return;
    }

    // The check runs off the main thread, so an older answer can arrive after a newer one.
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        // A list that is appended to is not replaced, so an existing one is no conflict.
        const fullPaths = [
          ...resolvedFiles.map((f) => f.fullPath),
          ...mapLists.filter((l) => !l.append).map((l) => l.file.fullPath),
        ];
        const existing = await BackendAPI.checkExportConflicts(fullPaths);
        if (!stale) setConflictFiles(new Set(existing));
      } catch (err) {
        console.error('Failed to check export conflicts:', err);
      }
    }, 300);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [resolvedFiles, mapLists, rootDir]);

  // Select first item if none selected. A layout effect, so the dialog is never painted without a
  // selection when it opens.
  useLayoutEffect(() => {
    if (activeProfile.items.length > 0 && !selectedItemId) {
      setSelectedItemId(activeProfile.items[0].id);
    }
  }, [activeProfile.items, selectedItemId, setSelectedItemId]);

  // Profile actions
  const handleAddProfile = () => {
    const newProfile: ExportProfile = {
      id: uuidv4(),
      name: `新規プロファイル ${exportProfiles.length + 1}`,
      conflictResolution: 'backup_file',
      items: [
        {
          id: uuidv4(),
          type: 'waypoint_default',
          sourceId: '__default_yaml__',
          relativePathPattern: 'waypoints/{{YYYYMMDD}}_waypoints',
          extensionMode: 'format',
          enabled: true,
        },
      ],
    };
    addExportProfile(newProfile);
    setSelectedItemId(newProfile.items[0].id);
  };

  const handleDuplicateProfile = () => {
    duplicateExportProfile(activeProfile.id);
  };

  const handleDeleteProfile = async () => {
    if (exportProfiles.length <= 1) {
      void notify(t('export.lastProfile'));
      return;
    }
    if (await confirmAction(t('export.confirmDeleteProfile', { profile: activeProfile.name }))) {
      removeExportProfile(activeProfile.id);
    }
  };

  // Item actions
  const handleAddItem = (type: ExportTargetType) => {
    let sourceId = '__default_yaml__';
    let pattern = 'waypoints/{{YYYYMMDD}}_waypoints';

    if (type === 'map_all_regions') {
      sourceId = 'all';
      pattern = 'Map/{{name}}';
    } else if (type === 'map_region') {
      sourceId = exportRegions[0]?.id || 'default';
      pattern = 'Map/{{name}}';
    }

    const newItem: ExportTargetItem = {
      id: uuidv4(),
      type,
      sourceId,
      relativePathPattern: pattern,
      extensionMode: 'format',
      mapFormat: 'ros_standard',
      includeMapImage: false,
      enabled: true,
    };

    updateExportProfile(activeProfile.id, {
      items: [...activeProfile.items, newItem],
    });
    setSelectedItemId(newItem.id);
  };

  const handleDeleteItem = (itemId: string) => {
    const updated = activeProfile.items.filter((i) => i.id !== itemId);
    updateExportProfile(activeProfile.id, { items: updated });
    if (selectedItemId === itemId) {
      setSelectedItemId(updated[0]?.id || null);
    }
  };

  const handleToggleItemEnabled = (itemId: string, enabled: boolean) => {
    const updated = activeProfile.items.map((i) => (i.id === itemId ? { ...i, enabled } : i));
    updateExportProfile(activeProfile.id, { items: updated });
  };

  const allItemsEnabled = activeProfile.items.every((i) => i.enabled);
  const handleToggleAllEnabled = () => {
    const updated = activeProfile.items.map((i) => ({ ...i, enabled: !allItemsEnabled }));
    updateExportProfile(activeProfile.id, { items: updated });
  };

  const handleUpdateItem = (itemId: string, updates: Partial<ExportTargetItem>) => {
    const updated = activeProfile.items.map((i) => (i.id === itemId ? { ...i, ...updates } : i));
    updateExportProfile(activeProfile.id, { items: updated });
  };

  // Selected item object
  const selectedItem = activeProfile.items.find((i) => i.id === selectedItemId);

  /** Puts the selected item's file in the folder written by `directoryPattern`, keeping its name. */
  const handleSetSelectedItemFolder = (directoryPattern: string) => {
    if (!selectedItem) return;
    const parts = pathPartsOf(selectedItem, formatExtensionOf(selectedItem, exportTemplates, defaultExportFormats));
    handleUpdateItem(selectedItem.id, itemPathFields({ ...parts, directory: directoryPattern }));
  };

  const commitDraft = () => replaceExportProfiles(exportProfiles, activeProfile.id);

  const handleSaveOnly = () => {
    commitDraft();
    onClose();
  };

  const handleSaveAndExport = async () => {
    commitDraft();
    await handleExecuteExport();
  };

  // Execute export
  const handleExecuteExport = async () => {
    const enabledItems = activeProfile.items.filter((i) => i.enabled);
    if (enabledItems.length === 0) {
      void notify(t('export.noItems'));
      return;
    }

    if (!rootDir) {
      void notify(t('export.noRoot'));
      return;
    }

    const missingTemplatePatterns = findMissingTemplatePatterns(enabledItems, exportTemplates);
    if (missingTemplatePatterns.length > 0) {
      void notify(t('export.missingTemplates', { paths: missingTemplatePatterns.join('\n') }));
      return;
    }

    const { rootNodeIds, nodes, indexStartIndex, exportIntegersAsFloat, geoMap } = useAppStore.getState();
    // エクスポート内容の構築（既定値の補完・globals の抽出）は ref を解決した実効スキーマで行う。
    const optionsSchema = resolveOptionsSchema(useAppStore.getState().optionsSchema);

    const invalidCount = countWaypointsWithInvalidOptions(rootNodeIds, nodes, optionsSchema);
    if (invalidCount > 0) {
      const proceed = await confirmAction(t('export.invalidWaypoints', { count: invalidCount }));
      if (!proceed) return;
    }

    const mapProblems = findMapVisibilityProblems(enabledItems, layerVisibilitySets, useAppStore.getState());
    if (mapProblems.missingSetPatterns.length > 0) {
      void notify(t('export.missingVisibilitySets', { paths: mapProblems.missingSetPatterns.join('\n') }));
      return;
    }

    const waypointTree = { rootNodeIds, nodes };
    const suppressionProblems = findWaypointSuppressionProblems(enabledItems, waypointSuppressionSets, waypointTree);
    if (suppressionProblems.missingSetPatterns.length > 0) {
      void notify(t('export.missingSuppressionSets', { paths: suppressionProblems.missingSetPatterns.join('\n') }));
      return;
    }

    const waypointFiles = resolvedFiles.filter(
      (f) => f.item.enabled && f.item.type.startsWith('waypoint') && !f.isPairSecondary,
    );
    const duplicateWaypointPaths = findDuplicateOutputPaths(waypointFiles);
    if (duplicateWaypointPaths.length > 0) {
      void notify(t('export.duplicateWaypointFiles', { paths: duplicateWaypointPaths.join('\n') }));
      return;
    }

    const mapFiles = resolvedFiles.filter((f) => f.item.enabled && f.item.type.startsWith('map'));
    const duplicatePaths = findDuplicateOutputPaths(mapFiles);
    if (duplicatePaths.length > 0) {
      void notify(t('export.duplicateMaps', { paths: duplicatePaths.join('\n') }));
      return;
    }

    const conflictingLists = mapLists.filter((l) => l.hasConflictingModes).map((l) => l.file.fullPath);
    if (conflictingLists.length > 0) {
      void notify(t('export.conflictingMapLists', { paths: conflictingLists.join('\n') }));
      return;
    }

    const undecidedDetail = (undecided: { setName: string; count: number }[]) =>
      undecided.map((u) => t('export.undecidedLine', { setName: u.setName, count: u.count })).join('\n');

    if (mapProblems.undecided.length > 0) {
      const detail = undecidedDetail(mapProblems.undecided);
      const proceed = await confirmAction(t('export.undecidedLayers', { detail }));
      if (!proceed) return;
    }

    if (suppressionProblems.undecided.length > 0) {
      const detail = undecidedDetail(suppressionProblems.undecided);
      const proceed = await confirmAction(t('export.undecidedWaypoints', { detail }));
      if (!proceed) return;
    }

    try {
      const hasMapItems = enabledItems.some((i) => i.type === 'map_region' || i.type === 'map_all_regions');
      const hasMapShot = enabledItems.some((i) => i.includeMapImage);

      await runWithLoading(
        {
          message: t('export.running'),
          detail: t('export.runningDetail', { count: enabledItems.length }),
          blocking: true,
        },
        async (report) => {
          const showStep = (step: string) =>
            report({ detail: `${t('export.runningDetail', { count: enabledItems.length })}\n${step}` });

          // 1. Prepare map raster layers if map export is required
          let preparedLayers: any[] = [];
          if (hasMapItems) {
            await showStep(t('export.step.layers'));
            // Hidden layers are prepared too: each map item chooses its layers with its own visibility.
            preparedLayers = await prepareLayersForExport(useAppStore.getState(), { includeHidden: true });
          }

          // 2. Extract map shot canvas if requested
          let imageDataB64: string | undefined = undefined;
          if (hasMapShot) {
            await showStep(t('export.step.mapShot'));
            useAppStore.getState().triggerFitToMaps();
            await new Promise((r) => setTimeout(r, 800));
            imageDataB64 = captureCanvasPng()?.split(',')[1];
          }

          // 3. Resolve the package items (waypoint files and map regions)
          const resolvedTargetFiles = resolveExportFiles(enabledItems, {
            now: sessionDate,
            projectName,
            rootDir,
            availableRegions: exportRegions.map((r) => ({ id: r.id, name: r.name })),
            availableVisibilitySets: layerVisibilitySets,
            availableSuppressionSets: waypointSuppressionSets,
            templates: exportTemplates.map((t) => ({
              id: t.id,
              name: t.name,
              extension: t.extension,
            })),
            defaultFormats: defaultExportFormats.map((f) => ({
              id: f.id,
              name: f.name,
              extension: f.extension,
            })),
          });

          const { variants: waypointVariants, variantOfSet } = buildWaypointVariants(
            enabledItems,
            waypointSuppressionSets,
            waypointTree,
            (variantNodes) => extractWaypointsForExport(rootNodeIds, variantNodes, optionsSchema, indexStartIndex),
          );
          const { waypointItems, mapItems } = buildExportPackageItems({
            enabledItems,
            resolvedFiles: resolvedTargetFiles,
            templates: exportTemplates,
            regions: exportRegions,
            visibilitySets: layerVisibilitySets,
            layerStack: useAppStore.getState(),
            waypointVariantOfSet: variantOfSet,
          });

          // 4. Invoke Backend API
          await showStep(t('export.step.write'));
          const result = await BackendAPI.executeExportPackage({
            root_dir: rootDir,
            conflict_resolution: activeProfile.conflictResolution,
            session_timestamp: formatSessionTimestamp(sessionDate),
            globals: extractGlobalsForExport(optionsSchema),
            geo: extractGeoForExport(geoMap),
            float_numbers: exportIntegersAsFloat,
            integer_keys: collectIntegerOptionKeys(optionsSchema),
            waypoints: extractWaypointsForExport(rootNodeIds, nodes, optionsSchema, indexStartIndex),
            waypoint_variants: waypointVariants,
            map_image_b64: imageDataB64,
            layers: preparedLayers,
            waypoint_items: waypointItems,
            map_items: mapItems,
            map_lists: mapLists.map((l) => ({ path: l.file.fullPath, entries: l.entries, append: l.append })),
          });

          let alertMsg = t('export.done', { count: result.exported_files_count });
          if (result.backed_up_files && result.backed_up_files.length > 0) {
            alertMsg += `\n${t('export.doneBackups', { count: result.backed_up_files.length })}`;
          }
          void notify(alertMsg);
          onClose();
        },
      );
    } catch (err) {
      console.error('Failed to execute export:', err);
      void notify(t('export.failed', { error: String(err) }));
    }
  };

  // Handlers for the memoized panes keep their identity, so a pane redraws only when its own data changes.
  const stable = {
    handleAddItem: useStableCallback(handleAddItem),
    handleDeleteItem: useStableCallback(handleDeleteItem),
    handleSetSelectedItemFolder: useStableCallback(handleSetSelectedItemFolder),
    handleToggleAllEnabled: useStableCallback(handleToggleAllEnabled),
    handleToggleItemEnabled: useStableCallback(handleToggleItemEnabled),
    handleUpdateItem: useStableCallback(handleUpdateItem),
    refreshSessionDate: useStableCallback(refreshSessionDate),
  };

  return {
    ...stable,
    activeProfile,
    allItemsEnabled,
    itemAlerts,
    defaultExportFormats,
    exportTemplates,
    conflictFiles,
    exportProfiles,
    exportRegions,
    layerVisibilitySets,
    waypointSuppressionSets,
    handleAddProfile,
    handleDeleteProfile,
    handleDuplicateProfile,
    handleRootDirChange,
    projectDir,
    handleUseProjectDirAsRoot,
    handleSaveAndExport,
    handleSaveOnly,
    rootDir,
    foreignRootDir,
    selectedItem,
    selectedItemId,
    sessionDate,
    setActiveExportProfileId,
    setSelectedItemId,
    treeNodes,
    updateExportProfile,
  };
}
