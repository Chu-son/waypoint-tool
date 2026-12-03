import { useState, useMemo, useEffect, useLayoutEffect, useRef, type SyntheticEvent } from 'react';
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
import { captureCanvasPng } from '../../canvas/canvasCapture';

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

  // Variable chip inserter input ref (must be called unconditionally before early returns)
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionRef = useRef<{ start: number; end: number } | null>(null);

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
    const filename = currentProjectPath.split(/[/\\]/).pop() || 'untitled';
    return filename.replace(/\.wptroj$/i, '');
  }, [currentProjectPath]);

  // The folder holding the project file; null while the project has never been saved.
  const projectDir = useMemo(() => {
    if (!currentProjectPath) return null;
    const lastSlash = Math.max(currentProjectPath.lastIndexOf('/'), currentProjectPath.lastIndexOf('\\'));
    return lastSlash > -1 ? currentProjectPath.substring(0, lastSlash) : null;
  }, [currentProjectPath]);

  // Root directory: profile-specific or fallback to the project's folder or lastDirectory
  const rootDir = activeProfile.outputRootDir || projectDir || lastDirectory || '';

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
          relativePathPattern: 'waypoints/{{yyyymmdd}}_waypoints.yaml',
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
      void notify('最後のプロファイルは削除できません。');
      return;
    }
    if (await confirmAction(`プロファイル「${activeProfile.name}」を削除しますか？`)) {
      removeExportProfile(activeProfile.id);
    }
  };

  // Item actions
  const handleAddItem = (type: ExportTargetType) => {
    let sourceId = '__default_yaml__';
    let pattern = 'waypoints/{{yyyymmdd}}_waypoints.yaml';

    if (type === 'map_all_regions') {
      sourceId = 'all';
      pattern = 'Map/{{name}}.pgm';
    } else if (type === 'map_region') {
      sourceId = exportRegions[0]?.id || 'default';
      pattern = 'Map/{{name}}.pgm';
    }

    const newItem: ExportTargetItem = {
      id: uuidv4(),
      type,
      sourceId,
      relativePathPattern: pattern,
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

  // Variable chip inserter
  const handleInsertVariable = (varName: string) => {
    if (!selectedItem) return;
    const currentPattern = selectedItem.relativePathPattern;
    const input = inputRef.current;
    const remembered = selectionRef.current;
    const start = Math.min(remembered?.start ?? currentPattern.length, currentPattern.length);
    const end = Math.min(remembered?.end ?? start, currentPattern.length);
    const newPattern = currentPattern.substring(0, start) + varName + currentPattern.substring(end);
    handleUpdateItem(selectedItem.id, { relativePathPattern: newPattern });
    const caret = start + varName.length;
    selectionRef.current = { start: caret, end: caret };
    setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(caret, caret);
    }, 0);
  };

  // Remember the caret so chip clicks (which blur the input) still insert where the user left off
  const handlePatternSelect = (e: SyntheticEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd } = e.currentTarget;
    if (selectionStart !== null && selectionEnd !== null) {
      selectionRef.current = { start: selectionStart, end: selectionEnd };
    }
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
      void notify('エクスポート対象の項目が選択されていません。');
      return;
    }

    if (!rootDir) {
      void notify('出力先ルートフォルダを指定してください。');
      return;
    }

    const missingTemplatePatterns = findMissingTemplatePatterns(enabledItems, exportTemplates);
    if (missingTemplatePatterns.length > 0) {
      void notify(
        `ウェイポイント出力が参照するカスタムテンプレートが見つかりません。出力項目のテンプレートを選び直してください。\n${missingTemplatePatterns.join('\n')}`,
      );
      return;
    }

    const { rootNodeIds, nodes, indexStartIndex, exportIntegersAsFloat, geoMap } = useAppStore.getState();
    // エクスポート内容の構築（既定値の補完・globals の抽出）は ref を解決した実効スキーマで行う。
    const optionsSchema = resolveOptionsSchema(useAppStore.getState().optionsSchema);

    const invalidCount = countWaypointsWithInvalidOptions(rootNodeIds, nodes, optionsSchema);
    if (invalidCount > 0) {
      const proceed = await confirmAction(
        `${invalidCount} 件のウェイポイントで、必須項目が未入力、または値の型がスキーマと一致していません。このままエクスポートを続けますか？`,
      );
      if (!proceed) return;
    }

    const mapProblems = findMapVisibilityProblems(enabledItems, layerVisibilitySets, useAppStore.getState());
    if (mapProblems.missingSetPatterns.length > 0) {
      void notify(
        `マップ出力が参照するレイヤー表示セットが削除されています。出力項目の表示セットを選び直してください。\n${mapProblems.missingSetPatterns.join('\n')}`,
      );
      return;
    }

    const waypointTree = { rootNodeIds, nodes };
    const suppressionProblems = findWaypointSuppressionProblems(enabledItems, waypointSuppressionSets, waypointTree);
    if (suppressionProblems.missingSetPatterns.length > 0) {
      void notify(
        `ウェイポイント出力が参照する抑制セットが削除されています。出力項目の抑制セットを選び直してください。\n${suppressionProblems.missingSetPatterns.join('\n')}`,
      );
      return;
    }

    const waypointFiles = resolvedFiles.filter(
      (f) => f.item.enabled && f.item.type.startsWith('waypoint') && !f.isPairSecondary,
    );
    const duplicateWaypointPaths = findDuplicateOutputPaths(waypointFiles);
    if (duplicateWaypointPaths.length > 0) {
      void notify(
        `同じ出力先に複数のウェイポイントファイルが書き込まれます。出力パスパターンに {{set}} などを含めて、ファイル名が重ならないようにしてください。\n${duplicateWaypointPaths.join('\n')}`,
      );
      return;
    }

    const mapFiles = resolvedFiles.filter((f) => f.item.enabled && f.item.type.startsWith('map'));
    const duplicatePaths = findDuplicateOutputPaths(mapFiles);
    if (duplicatePaths.length > 0) {
      void notify(
        `同じ出力先に複数のマップが書き込まれます。出力パスパターンに {{set}} や {{name}} を含めて、ファイル名が重ならないようにしてください。\n${duplicatePaths.join('\n')}`,
      );
      return;
    }

    const conflictingLists = mapLists.filter((l) => l.hasConflictingModes).map((l) => l.file.fullPath);
    if (conflictingLists.length > 0) {
      void notify(
        `同じマップ一覧ファイルに出力する項目の間で、既存ファイルの扱いが異なります。扱いをそろえてください。\n${conflictingLists.join('\n')}`,
      );
      return;
    }

    if (mapProblems.undecided.length > 0) {
      const detail = mapProblems.undecided.map((u) => `「${u.setName}」: ${u.count} 件`).join('\n');
      const proceed = await confirmAction(
        `セットの保存後に追加されたレイヤーがあります。これらは現在の表示状態のまま出力されます。このままエクスポートを続けますか？\n${detail}`,
      );
      if (!proceed) return;
    }

    if (suppressionProblems.undecided.length > 0) {
      const detail = suppressionProblems.undecided.map((u) => `「${u.setName}」: ${u.count} 件`).join('\n');
      const proceed = await confirmAction(
        `抑制セットの保存後に追加されたウェイポイントやグループがあります。これらは現在の抑制状態のまま出力されます。このままエクスポートを続けますか？\n${detail}`,
      );
      if (!proceed) return;
    }

    try {
      const hasMapItems = enabledItems.some((i) => i.type === 'map_region' || i.type === 'map_all_regions');
      const hasMapShot = enabledItems.some((i) => i.includeMapImage);

      await runWithLoading(
        {
          message: 'エクスポートを実行中...',
          detail: `${enabledItems.length} 件の構成を出力中`,
          blocking: true,
        },
        async (report) => {
          const showStep = (step: string) => report({ detail: `${enabledItems.length} 件の構成を出力中\n${step}` });

          // 1. Prepare map raster layers if map export is required
          let preparedLayers: any[] = [];
          if (hasMapItems) {
            await showStep('マップレイヤーを準備中...');
            // Hidden layers are prepared too: each map item chooses its layers with its own visibility.
            preparedLayers = await prepareLayersForExport(useAppStore.getState(), { includeHidden: true });
          }

          // 2. Extract map shot canvas if requested
          let imageDataB64: string | undefined = undefined;
          if (hasMapShot) {
            await showStep('マップ画像を取得中...');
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
          await showStep('ファイルを書き出し中...');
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

          let alertMsg = `エクスポートが完了しました。\n出力ファイル数: ${result.exported_files_count} 件`;
          if (result.backed_up_files && result.backed_up_files.length > 0) {
            alertMsg += `\nバックアップ作成: ${result.backed_up_files.length} 件 (.bak)`;
          }
          void notify(alertMsg);
          onClose();
        },
      );
    } catch (err) {
      console.error('Failed to execute export:', err);
      void notify(`エクスポートに失敗しました:\n${String(err)}`);
    }
  };

  // Handlers for the memoized panes keep their identity, so a pane redraws only when its own data changes.
  const stable = {
    handleAddItem: useStableCallback(handleAddItem),
    handleDeleteItem: useStableCallback(handleDeleteItem),
    handleInsertVariable: useStableCallback(handleInsertVariable),
    handlePatternSelect: useStableCallback(handlePatternSelect),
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
    inputRef,
    rootDir,
    selectedItem,
    selectedItemId,
    sessionDate,
    setActiveExportProfileId,
    setSelectedItemId,
    treeNodes,
    updateExportProfile,
  };
}
