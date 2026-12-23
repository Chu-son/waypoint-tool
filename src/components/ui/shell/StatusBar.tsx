import React from 'react';
import { useAppStore } from '../../../stores/appStore';
import { useResolvedMapLayers } from '../../../hooks/useResolvedMapLayers';
import {
  MousePointer2,
  MapPin,
  Pencil,
  Layers,
  Sparkles,
  Plug,
  Copy,
  Crop,
  AppWindow,
  Magnet,
  Check,
  Loader2,
  Maximize2,
  X,
} from 'lucide-react';
import { Slider } from '../common/Slider';
import { Kbd } from '../common/Kbd';
import { getPrecedingManualWaypoint, getFlattenedWaypointIds, getActiveWaypointIds } from '../../../utils/treeUtils';
import { quaternionToYaw } from '../../../utils/transformUtils';
import {
  computeStatusInteraction,
  computeTotalPathDistance,
  StatusIconType,
  StatusModeVariant,
} from '../../../utils/statusUtils';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';
import { UiScaleControl } from './UiScaleControl';
import { zoomPercent } from '../../../utils/zoomPercent';

function ModeIcon({ icon }: { icon: StatusIconType }) {
  const size = 12;
  switch (icon) {
    case 'waypoint':
      return <MapPin size={size} />;
    case 'annotation':
      return <Pencil size={size} />;
    case 'layer':
      return <Layers size={size} />;
    case 'generator':
      return <Sparkles size={size} />;
    case 'plugin':
      return <Plug size={size} />;
    case 'copy':
      return <Copy size={size} />;
    case 'region':
      return <Crop size={size} />;
    case 'modal':
      return <AppWindow size={size} />;
    case 'select':
    default:
      return <MousePointer2 size={size} />;
  }
}

function getModeBadgeClasses(variant: StatusModeVariant): string {
  switch (variant) {
    case 'primary':
      return 'bg-primary-base/15 border-primary-base/40 text-primary-text';
    case 'reference':
      return 'bg-accent-reference/15 border-accent-reference/40 text-accent-reference';
    case 'obstacle':
      return 'bg-occupancy-obstacle/15 border-occupancy-obstacle/40 text-occupancy-obstacle';
    case 'anchor':
      return 'bg-accent-anchor/15 border-accent-anchor/40 text-accent-anchor';
    case 'generator':
      return 'bg-accent-generator/15 border-accent-generator/40 text-accent-generator';
    case 'default':
    default:
      return 'bg-surface-base border-border-base text-text-base';
  }
}

export const StatusBar: React.FC = () => {
  const cursorPosition = useAppStore((state) => state.cursorPosition);
  const mapScale = useAppStore((state) => state.mapScale);
  const zoomReferenceResolution = useAppStore((state) => state.zoomReferenceResolution);
  const nodes = useAppStore((state) => state.nodes);
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const selection = useAppStore((state) => state.selection);
  const appMode = useAppStore((state) => state.appMode);
  const insertionTarget = useAppStore((state) => state.insertionTarget);
  const modalStack = useAppStore((state) => state.modalStack);
  const isSettingsModalOpen = useAppStore((state) => state.isSettingsModalOpen);
  const isExportModalOpen = useAppStore((state) => state.isExportModalOpen);
  const isImportModalOpen = useAppStore((state) => state.isImportModalOpen);
  const isExportMapsModalOpen = useAppStore((state) => state.isExportMapsModalOpen);
  const isShortcutsModalOpen = useAppStore((state) => state.isShortcutsModalOpen);
  const isWelcomeModalOpen = useAppStore((state) => state.isWelcomeModalOpen);
  const isInitialLaunch = useAppStore((state) => state.isInitialLaunch);
  const pluginDataModalState = useAppStore((state) => state.pluginDataModalState);
  const customLayers = useAppStore((state) => state.customLayers);
  const mapInstances = useAppStore((state) => state.mapLayers);
  const layerGroups = useAppStore((state) => state.layerGroups);
  const mapLayers = useResolvedMapLayers();
  const enableSnapping = useAppStore((state) => state.enableSnapping);
  const setEnableSnapping = useAppStore((state) => state.setEnableSnapping);
  const isDirty = useAppStore((state) => state.isDirty);
  const saveProject = useAppStore((state) => state.saveProject);
  const triggerFitToMaps = useAppStore((state) => state.triggerFitToMaps);
  const handleGlobalEscape = useAppStore((state) => state.handleGlobalEscape);

  const showOccupancyHighlight = useAppStore((state) => state.showOccupancyHighlight);
  const occupancyHighlightAlpha = useAppStore((state) => state.occupancyHighlightAlpha);
  const setOccupancyHighlightAlpha = useAppStore((state) => state.setOccupancyHighlightAlpha);
  const activeLoadingTasks = useAppStore((state) => state.activeLoadingTasks);

  // Also re-renders the status texts from computeStatusInteraction in a new language.
  const t = useT();

  const backgroundTasks = Object.values(activeLoadingTasks || {}).filter((t) => t.blocking === false);
  const activeBgTask = backgroundTasks.sort((a, b) => b.createdAt - a.createdAt)[0];

  // 状態機械に基づくモード・Escアクションの計算
  const statusInfo = computeStatusInteraction({
    modalStack,
    isSettingsModalOpen,
    isExportModalOpen,
    isImportModalOpen,
    isExportMapsModalOpen,
    isShortcutsModalOpen,
    isWelcomeModalOpen,
    isInitialLaunch,
    pluginDataModalState,
    appMode,
    selection,
    nodes,
    customLayers,
    mapLayers: mapInstances,
    layerGroups,
  });

  // 直前のマニュアルウェイポイント（相対座標計算用）
  const latestNode = getPrecedingManualWaypoint(rootNodeIds, nodes, insertionTarget);

  let relativeText = '';
  if (latestNode && latestNode.transform && cursorPosition) {
    const transform = latestNode.transform;
    const Wx = transform.x ?? 0;
    const Wy = transform.y ?? 0;
    const yaw = quaternionToYaw(transform);

    const dx = cursorPosition.x - Wx;
    const dy = cursorPosition.y - Wy;
    const dist = Math.hypot(dx, dy);
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = (angleRad * 180) / Math.PI;

    // Convert to local coordinate frame of the latest waypoint
    const localX = dx * Math.cos(-yaw) - dy * Math.sin(-yaw);
    const localY = dx * Math.sin(-yaw) + dy * Math.cos(-yaw);

    relativeText = t('status.relative', {
      dist: dist.toFixed(2),
      angle: angleDeg.toFixed(0),
      x: localX.toFixed(2),
      y: localY.toFixed(2),
    });
  }

  // 統計情報
  const allWaypointIds = getFlattenedWaypointIds(rootNodeIds, nodes);
  const totalWaypointsCount = allWaypointIds.length;
  const suppressedWaypointsCount = totalWaypointsCount - getActiveWaypointIds(rootNodeIds, nodes).length;
  const totalDistance = computeTotalPathDistance(rootNodeIds, nodes);

  // マップ解像度
  const activeMapLayer = mapLayers.find((l) => l.visible) || mapLayers[0];
  const mapResolution = activeMapLayer?.info?.resolution;

  return (
    <div className="h-7 flex items-center justify-between px-3 bg-surface-panel border-t border-border-base text-label text-text-muted flex-shrink-0 z-50 select-none gap-2">
      {/* Left Section: Status / Mode Badge / Esc Guide / Tasks / Occupancy Slider */}
      <div className="flex items-center space-x-2 overflow-hidden text-ellipsis whitespace-nowrap min-w-0">
        {showOccupancyHighlight ? (
          <div className="flex items-center gap-2.5 text-caption shrink-0">
            <span className="font-semibold text-text-base flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-accent-reference animate-pulse inline-block" />
              {t('status.highlight')}
            </span>
            <span className="text-occupancy-obstacle font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-control bg-occupancy-obstacle inline-block" />
              {t('status.obstacle')}
            </span>
            <span className="text-occupancy-free font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-control bg-occupancy-free inline-block" />
              {t('status.free')}
            </span>
            <span className="text-occupancy-unknown font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-control bg-occupancy-unknown inline-block" />
              {t('status.unknown')}
            </span>
            <div className="flex items-center gap-1.5 ml-1 w-24">
              <Slider
                min={0.1}
                max={1.0}
                step={0.05}
                value={occupancyHighlightAlpha}
                onChange={(e) => setOccupancyHighlightAlpha(parseFloat(e.target.value))}
                title={t('status.highlightAlpha', { value: Math.round(occupancyHighlightAlpha * 100) })}
              />
              <span className="text-caption font-mono shrink-0">{Math.round(occupancyHighlightAlpha * 100)}%</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-hidden">
            {/* Mode Badge */}
            <span
              className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-control text-caption font-medium border shrink-0 transition-colors',
                getModeBadgeClasses(statusInfo.modeVariant),
              )}
              title={statusInfo.hintText || statusInfo.modeBadgeText}
            >
              <ModeIcon icon={statusInfo.modeIcon} />
              <span className="truncate max-w-[180px]">{statusInfo.modeBadgeText}</span>
            </span>

            {/* Next on Esc Guide Button */}
            {statusInfo.escActionLabel && (
              <button
                type="button"
                onClick={() => handleGlobalEscape()}
                className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-row bg-surface-base border border-border-base text-text-muted hover:text-text-base hover:border-border-focus hover:bg-surface-hover transition-colors text-caption shrink-0"
                title={t('status.escTitle', { action: statusInfo.escActionLabel })}
              >
                <Kbd className="text-caption px-1 py-0.2">{'Esc'}</Kbd>
                <span className="text-caption text-text-muted">{statusInfo.escActionLabel}</span>
              </button>
            )}

            {/* Active Background Task */}
            {activeBgTask && (
              <span className="text-primary-text font-medium flex items-center gap-1.5 animate-pulse text-caption shrink-0">
                <Loader2 className="size-icon-sm animate-spin" />
                <span className="truncate max-w-[200px]">{activeBgTask.message}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center Section: Cursor Coordinates & Relative Measurements. It takes the room the sides leave, and the
          relative measurement is cut short first, so that nothing runs over the metrics on the right. */}
      <div className="flex-1 flex items-center justify-center space-x-3 min-w-0 overflow-hidden whitespace-nowrap text-caption">
        {cursorPosition ? (
          <>
            <span className="font-mono text-text-base shrink-0" title={t('status.worldTitle')}>
              {t('status.world', { x: cursorPosition.x.toFixed(3), y: cursorPosition.y.toFixed(3) })}
            </span>
            {relativeText && (
              <span
                className="font-mono text-primary-text/90 hidden md:block min-w-0 truncate"
                title={t('status.relativeTitle')}
              >
                {relativeText}
              </span>
            )}
          </>
        ) : (
          <span className="font-mono text-text-muted/50">{t('status.outside')}</span>
        )}

        {insertionTarget && (
          <button
            type="button"
            onClick={() => useAppStore.getState().setInsertionTarget(null)}
            className="shrink-0 cursor-pointer font-sans text-caption px-1.5 py-0.5 rounded-row bg-primary-base/15 border border-primary-base/40 text-primary-text hover:bg-primary-base/25 transition-colors flex items-center gap-1"
            title={t('status.insertTitle')}
          >
            <MapPin className="size-icon-sm text-primary-text shrink-0" />
            <span>
              {t('status.insertAt', {
                parent: insertionTarget.parentId
                  ? nodes[insertionTarget.parentId]?.name || t('status.group')
                  : t('status.root'),
                index: insertionTarget.index,
              })}
            </span>
            <X className="size-icon-sm shrink-0 text-primary-text ml-0.5" />
          </button>
        )}
      </div>

      {/* Right Section: Metrics, Snapping, Dirty, Resolution, Zoom & Fit */}
      <div className="flex justify-end items-center space-x-2.5 shrink-0 whitespace-nowrap text-caption">
        {/* Node Count & Path Distance */}
        {totalWaypointsCount > 0 && (
          <div className="hidden lg:flex items-center gap-2 text-text-muted shrink-0">
            <span
              title={
                suppressedWaypointsCount > 0
                  ? t('status.countTitleSuppressed', { count: suppressedWaypointsCount })
                  : t('status.countTitle')
              }
            >
              {selection.type === 'nodes' && selection.ids.length > 0 ? (
                <span className="text-primary-text font-medium">{selection.ids.length}</span>
              ) : (
                <span>0</span>
              )}
              <span className="text-text-muted/60"> / </span>
              <span>{t('status.waypointCount', { count: totalWaypointsCount })}</span>
              {suppressedWaypointsCount > 0 && (
                <span className="text-status-warning">
                  {t('status.suppressedCount', { count: suppressedWaypointsCount })}
                </span>
              )}
            </span>
            {totalDistance > 0 && (
              <span className="text-text-muted/80 font-mono" title={t('status.pathLengthTitle')}>
                {`(${totalDistance.toFixed(1)}m)`}
              </span>
            )}
          </div>
        )}

        {/* Snapping Quick Toggle */}
        <button
          type="button"
          onClick={() => setEnableSnapping(!enableSnapping)}
          className={cn(
            'flex items-center gap-1 px-1.5 py-0.5 rounded-control border text-caption transition-colors shrink-0',
            enableSnapping
              ? 'bg-primary-base/15 border-primary-base/40 text-primary-text'
              : 'bg-surface-base border-border-base text-text-muted/60 hover:text-text-base',
          )}
          title={t(enableSnapping ? 'status.snapOn' : 'status.snapOff')}
        >
          <Magnet className="size-icon-sm" />
          <span>{t('status.snap')}</span>
        </button>

        {/* Dirty / Save Indicator */}
        {isDirty ? (
          <button
            type="button"
            onClick={() => saveProject()}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-row bg-status-warning/15 border border-status-warning/40 text-status-warning hover:bg-status-warning/25 transition-colors font-medium text-caption shrink-0"
            title={t('status.unsavedTitle')}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-status-warning animate-pulse inline-block" />
            <span>{t('status.unsaved')}</span>
          </button>
        ) : (
          <span
            className="hidden sm:flex items-center gap-1 text-text-muted/70 text-caption shrink-0"
            title={t('status.savedTitle')}
          >
            <Check className="size-icon-sm text-status-success" />
            <span>{t('status.saved')}</span>
          </span>
        )}

        {/* Map Resolution */}
        {typeof mapResolution === 'number' && (
          <span
            className="hidden xl:inline-block font-mono text-text-muted/80 shrink-0"
            title={t('status.resolutionTitle')}
          >
            {`${mapResolution.toFixed(3)}m/px`}
          </span>
        )}

        <UiScaleControl />

        {/* Zoom & Fit Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <span
            className="font-mono text-text-base text-caption"
            title={t('status.zoomTitle', { resolution: zoomReferenceResolution })}
          >
            {zoomPercent(mapScale, zoomReferenceResolution).toFixed(0)}%
          </span>
          <button
            type="button"
            onClick={() => triggerFitToMaps()}
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-row bg-surface-base border border-border-base text-text-muted hover:text-text-base hover:bg-surface-hover hover:border-border-focus transition-colors text-caption shrink-0"
            title={t('status.fitTitle')}
          >
            <Maximize2 className="size-icon-sm" />
            <span>{t('status.fit')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
