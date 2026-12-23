import type { AppState } from '../stores/appStore';
import { getActiveWaypointIds } from './treeUtils';
import { WaypointNode } from '../types/store';
import { isMessageKey, t, type MessageKey } from './i18n/translate';

export type StatusModeVariant = 'default' | 'primary' | 'reference' | 'obstacle' | 'anchor' | 'generator';
export type StatusIconType =
  'select' | 'waypoint' | 'annotation' | 'layer' | 'generator' | 'plugin' | 'copy' | 'region' | 'modal';

export interface StatusInteractionInfo {
  modeBadgeText: string;
  modeIcon: StatusIconType;
  modeVariant: StatusModeVariant;
  escActionLabel: string | null;
  escTier: number;
  hintText?: string;
}

/**
 * 状態機械の階層（Tier 1〜Tier 7）を評価し、現在のステータス情報およびEscキーによる遷移先を導出する。
 * 文言は現在の表示言語で返す（呼ぶコンポーネントは `useT()` で言語を購読しておく）。
 */
export function computeStatusInteraction(
  state: Pick<
    AppState,
    | 'modalStack'
    | 'isSettingsModalOpen'
    | 'isExportModalOpen'
    | 'isImportModalOpen'
    | 'isExportMapsModalOpen'
    | 'isShortcutsModalOpen'
    | 'isWelcomeModalOpen'
    | 'isInitialLaunch'
    | 'pluginDataModalState'
    | 'appMode'
    | 'selection'
    | 'nodes'
    | 'customLayers'
    | 'mapLayers'
    | 'layerGroups'
  >,
): StatusInteractionInfo {
  // Tier 1: Modal Stack
  const isModalActuallyOpen = (modal: string): boolean => {
    switch (modal) {
      case 'settings':
        return !!state.isSettingsModalOpen;
      case 'export':
        return !!state.isExportModalOpen;
      case 'import':
        return !!state.isImportModalOpen;
      case 'export_maps':
        return !!state.isExportMapsModalOpen;
      case 'shortcuts':
        return !!state.isShortcutsModalOpen;
      case 'welcome':
        return !!state.isWelcomeModalOpen;
      case 'plugin_data':
        return !!state.pluginDataModalState?.isOpen;
      default:
        return false;
    }
  };

  const activeStack = (state.modalStack || []).filter(isModalActuallyOpen);
  const topModal =
    activeStack.length > 0
      ? activeStack[activeStack.length - 1]
      : state.isSettingsModalOpen
        ? 'settings'
        : state.isExportModalOpen
          ? 'export'
          : state.isImportModalOpen
            ? 'import'
            : state.isExportMapsModalOpen
              ? 'export_maps'
              : state.isShortcutsModalOpen
                ? 'shortcuts'
                : state.isWelcomeModalOpen
                  ? 'welcome'
                  : state.pluginDataModalState?.isOpen
                    ? 'plugin_data'
                    : null;

  if (topModal) {
    const modalNames: Record<string, MessageKey> = {
      settings: 'mode.modal.settings',
      export: 'mode.modal.export',
      import: 'mode.modal.import',
      export_maps: 'mode.modal.exportMaps',
      shortcuts: 'mode.modal.shortcuts',
      welcome: 'mode.modal.welcome',
      plugin_data: 'mode.modal.pluginData',
    };
    const isProtectedWelcome = topModal === 'welcome' && state.isInitialLaunch;
    const modalName = modalNames[topModal];
    return {
      modeBadgeText: t('mode.modal', { name: modalName ? t(modalName) : topModal }),
      modeIcon: 'modal',
      modeVariant: 'default',
      escActionLabel: isProtectedWelcome ? null : t('mode.esc.close'),
      escTier: 1,
      hintText: t(isProtectedWelcome ? 'mode.hint.createOrOpen' : 'mode.hint.dialog'),
    };
  }

  // Tier 4: Waypoint Add mode snap input or active constraint
  const modeState = state.appMode;
  if (modeState?.mode === 'waypoint_add') {
    if (modeState.snapInput) {
      return {
        modeBadgeText: t('mode.snapInput', { value: modeState.snapInput }),
        modeIcon: 'waypoint',
        modeVariant: 'primary',
        escActionLabel: t('mode.esc.clearNumber'),
        escTier: 4,
        hintText: t('mode.hint.snapInput'),
      };
    }
    if (modeState.forcedAxis !== null || modeState.forcedSign !== null || modeState.lockedWaypointId !== null) {
      const axisText = modeState.forcedAxis ? t('mode.axisLock', { axis: modeState.forcedAxis }) : t('mode.snapLock');
      return {
        modeBadgeText: t('mode.addWaypointWith', { detail: axisText }),
        modeIcon: 'waypoint',
        modeVariant: 'primary',
        escActionLabel: t('mode.esc.releaseConstraint'),
        escTier: 4,
        hintText: t('mode.hint.place'),
      };
    }
    return {
      modeBadgeText: t('mode.addWaypoint'),
      modeIcon: 'waypoint',
      modeVariant: 'primary',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.placeWithNumbers'),
    };
  }

  // The input editor keeps its generator selected, so it is told apart before the selection (Tier 5).
  if (modeState?.mode === 'generator_input_edit') {
    return {
      modeBadgeText: t('mode.generatorInputEdit'),
      modeIcon: 'generator',
      modeVariant: 'generator',
      escActionLabel: t('mode.esc.finishEditing'),
      escTier: 6,
      hintText: t('mode.hint.generatorInputEdit'),
    };
  }

  // Tier 5: Mutually Exclusive Selection
  const currentSelection = state.selection;
  if (currentSelection?.type === 'nodes' && currentSelection.ids.length > 0) {
    const count = currentSelection.ids.length;
    // Picking the waypoint to paste onto selects it: the mode is still the copy, and Escape lets go of the pick.
    if (modeState?.mode === 'element_paste') {
      return {
        modeBadgeText: t('mode.elementPaste', { field: modeState.field?.toUpperCase() || '' }),
        modeIcon: 'copy',
        modeVariant: 'anchor',
        escActionLabel: t('mode.esc.deselect'),
        escTier: 5,
        hintText: t('mode.hint.elementPaste'),
      };
    }
    const node = count === 1 ? state.nodes?.[currentSelection.ids[0]] : undefined;
    return {
      modeBadgeText:
        count > 1
          ? t('mode.nodesSelected', { count })
          : node
            ? t('mode.nodeSelectedNamed', { name: node.name ?? '' })
            : t('mode.nodeSelected'),
      modeIcon: 'select',
      modeVariant: 'default',
      escActionLabel: t('mode.esc.deselect'),
      escTier: 5,
      hintText: t('mode.hint.nodes'),
    };
  }

  if (currentSelection?.type === 'annotations' && currentSelection.ids.length > 0) {
    const count = currentSelection.ids.length;
    return {
      modeBadgeText: count === 1 ? t('mode.annotationSelected') : t('mode.annotationsSelected', { count }),
      modeIcon: 'annotation',
      modeVariant: 'reference',
      escActionLabel: t('mode.esc.deselect'),
      escTier: 5,
      hintText: t('mode.hint.annotations'),
    };
  }

  if (currentSelection?.type === 'layers' && currentSelection.ids.length > 0) {
    const [id] = currentSelection.ids;
    const name =
      state.customLayers?.find((l) => l.id === id)?.name ??
      state.mapLayers?.find((l) => l.id === id)?.name ??
      state.layerGroups?.[id]?.name ??
      t('common.layer');
    return {
      modeBadgeText:
        currentSelection.ids.length === 1
          ? t('mode.layerSelected', { name })
          : t('mode.layersSelected', { count: currentSelection.ids.length }),
      modeIcon: 'layer',
      modeVariant: 'obstacle',
      escActionLabel: t('mode.esc.deselect'),
      escTier: 5,
      hintText: t('mode.hint.layers'),
    };
  }

  // Tier 6: Non-select Mode Transition
  if (modeState?.mode === 'generator_add') {
    return {
      modeBadgeText: t('mode.generatorAdd'),
      modeIcon: 'generator',
      modeVariant: 'generator',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.generatorAdd'),
    };
  }

  if (modeState?.mode === 'annotation_edit') {
    const toolKey = `mode.annotationTool.${modeState.subTool}`;
    const toolName = isMessageKey(toolKey) ? t(toolKey) : modeState.subTool;
    return {
      modeBadgeText: t('mode.annotationEdit', { tool: toolName }),
      modeIcon: 'annotation',
      modeVariant: 'reference',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.annotationEdit'),
    };
  }

  if (modeState?.mode === 'custom_layer_edit') {
    return {
      modeBadgeText: t('mode.mapEdit'),
      modeIcon: 'layer',
      modeVariant: 'obstacle',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.mapEdit'),
    };
  }

  if (modeState?.mode === 'export_region_edit') {
    return {
      modeBadgeText: t('mode.exportRegion'),
      modeIcon: 'region',
      modeVariant: 'anchor',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.exportRegion'),
    };
  }

  if (modeState?.mode === 'element_paste') {
    const field = modeState.field?.toUpperCase() || '';
    return {
      modeBadgeText: t('mode.elementPaste', { field }),
      modeIcon: 'copy',
      modeVariant: 'anchor',
      escActionLabel: t('mode.esc.cancelCopy'),
      escTier: 6,
      hintText: t('mode.hint.elementPaste'),
    };
  }

  if (modeState?.mode === 'geo_map_align') {
    return {
      modeBadgeText: t('mode.geoAlign'),
      modeIcon: 'layer',
      modeVariant: 'reference',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.geoAlign'),
    };
  }

  if (modeState?.mode === 'map_clip_edit') {
    return {
      modeBadgeText: t('mode.mapClip'),
      modeIcon: 'layer',
      modeVariant: 'reference',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.mapClip'),
    };
  }

  if (modeState?.mode === 'measure') {
    return {
      modeBadgeText: t('mode.measure'),
      modeIcon: 'region',
      modeVariant: 'reference',
      escActionLabel: t('mode.esc.backToSelect'),
      escTier: 6,
      hintText: t('mode.hint.measure'),
    };
  }

  // Tier 7: Idle
  return {
    modeBadgeText: t('mode.select'),
    modeIcon: 'select',
    modeVariant: 'default',
    escActionLabel: null,
    escTier: 7,
    hintText: t('mode.hint.select'),
  };
}

/**
 * ウェイポイント順序リストから全経路長（メートル）を計算する。抑制したウェイポイントは経路に含めない。
 */
export function computeTotalPathDistance(rootNodeIds: string[], nodes: Record<string, WaypointNode>): number {
  const waypointIds = getActiveWaypointIds(rootNodeIds || [], nodes || {});
  if (waypointIds.length < 2) return 0;

  let totalDistance = 0;
  for (let i = 0; i < waypointIds.length - 1; i++) {
    const nodeA = nodes[waypointIds[i]];
    const nodeB = nodes[waypointIds[i + 1]];
    if (nodeA?.transform && nodeB?.transform) {
      const dx = (nodeB.transform.x ?? 0) - (nodeA.transform.x ?? 0);
      const dy = (nodeB.transform.y ?? 0) - (nodeA.transform.y ?? 0);
      totalDistance += Math.hypot(dx, dy);
    }
  }
  return totalDistance;
}
