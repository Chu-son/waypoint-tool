import { useAppStore } from '../../../stores/appStore';
import { FloatingActionBanner } from '../common/FloatingActionBanner';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { Pencil, Square, Circle, Slash, Check, Trash2, MousePointer2, Spline } from 'lucide-react';
import type { MapEditSubTool } from '../../../types/layer';
import { useResponsiveContainer } from '../../../hooks/useResponsiveContainer';
import { MapEditLineWidthControl, MapEditValueControls } from './MapEditValueControls';
import { useMapEditTarget } from './useMapEditTarget';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';

const SUBTOOLS: { type: MapEditSubTool; labelKey: MessageKey; icon: React.ReactNode }[] = [
  { type: 'select', labelKey: 'mapEdit.tool.select', icon: <MousePointer2 className="size-icon-sm" /> },
  { type: 'line', labelKey: 'mapEdit.tool.line', icon: <Slash className="size-icon-sm" /> },
  { type: 'polyline', labelKey: 'mapEdit.tool.polyline', icon: <Spline className="size-icon-sm" /> },
  { type: 'rect', labelKey: 'mapEdit.tool.rect', icon: <Square className="size-icon-sm" /> },
  { type: 'circle', labelKey: 'mapEdit.tool.circle', icon: <Circle className="size-icon-sm" /> },
  { type: 'freehand', labelKey: 'mapEdit.tool.freehand', icon: <Pencil className="size-icon-sm" /> },
];

const TOOL_LABEL_KEYS: Record<string, MessageKey> = Object.fromEntries(SUBTOOLS.map((st) => [st.type, st.labelKey]));

export function MapEditOverlay() {
  const t = useT();
  const isMapEditMode = useAppStore((state) => state.isMapEditMode);
  const setMapEditMode = useAppStore((state) => state.setMapEditMode);
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const customLayers = useAppStore((state) => state.customLayers);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const setSelectedEditObjectId = useAppStore((state) => state.setSelectedEditObjectId);
  const removeEditObject = useAppStore((state) => state.removeEditObject);

  const mapEditSubTool = useAppStore((state) => state.mapEditSubTool);
  const setMapEditSubTool = useAppStore((state) => state.setMapEditSubTool);
  const mapEditBrushSize = useAppStore((state) => state.mapEditBrushSize);
  const setMapEditBrushSize = useAppStore((state) => state.setMapEditBrushSize);

  const { containerRef, isCompact } = useResponsiveContainer<HTMLDivElement>({
    compact: 780,
    normal: 1020,
  });

  const hasLineWidth = useMapEditTarget().lineWidth !== null;

  if (!isMapEditMode || !activeCustomLayerId) return null;

  const activeLayer = customLayers.find((l) => l.id === activeCustomLayerId && l.type === 'manual') as
    import('../../../types/store').ManualCustomLayer | undefined;
  const selectedObject = activeLayer?.editObjects.find((o) => o.id === selectedEditObjectId);

  const handleDeleteSelectedObject = () => {
    if (activeCustomLayerId && selectedEditObjectId) {
      removeEditObject(activeCustomLayerId, selectedEditObjectId);
      setSelectedEditObjectId(null);
    }
  };

  return (
    <FloatingActionBanner
      ref={containerRef}
      icon={<Pencil className="size-icon-md animate-pulse" />}
      title={
        isCompact
          ? activeLayer?.name || t('mapEdit.layerFallback')
          : t('mapEdit.title', { name: activeLayer?.name || t('mapEdit.layerFallback') })
      }
      subtitle={
        selectedObject
          ? t('mapEdit.selected', {
              type:
                selectedObject.type in TOOL_LABEL_KEYS ? t(TOOL_LABEL_KEYS[selectedObject.type]) : selectedObject.type,
            })
          : isCompact
            ? undefined
            : t('mapEdit.mode')
      }
      statusText={
        <div className="flex items-center gap-1.5 sm:gap-3 px-1 flex-nowrap shrink-0">
          {/* Subtool Selector */}
          <div className="flex items-center gap-0.5 bg-surface-group p-0.5 rounded-group border border-border-group flex-shrink-0">
            {SUBTOOLS.map((st) => (
              <Button
                key={st.type}
                variant={mapEditSubTool === st.type ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setMapEditSubTool(st.type)}
                className={`h-7 text-label ${isCompact ? 'w-7 p-0 justify-center' : 'px-2 gap-1'}`}
                title={
                  st.type === 'select'
                    ? t('mapEdit.hint.select')
                    : st.type === 'polyline'
                      ? t('mapEdit.hint.polyline')
                      : t('mapEdit.hint.draw', { tool: t(st.labelKey) })
                }
              >
                {st.icon}
                {!isCompact && <span>{t(st.labelKey)}</span>}
              </Button>
            ))}
          </div>

          {/* Fill value: of the picked shape, or of the brush */}
          <div className="border-l border-border-base pl-1.5 sm:pl-2 flex-shrink-0">
            <MapEditValueControls variant="banner" compact={isCompact} />
          </div>

          {/* Line width: of the picked line, or of the next one drawn */}
          {hasLineWidth && (
            <div className="border-l border-border-base pl-1.5 flex-shrink-0">
              <MapEditLineWidthControl variant="banner" compact={isCompact} />
            </div>
          )}

          {/* Brush Size (Freehand mode only) */}
          {mapEditSubTool === 'freehand' && (
            <div className="flex items-center gap-1 border-l border-border-base pl-1.5 flex-shrink-0">
              {!isCompact && <span className="text-caption font-semibold text-text-muted">{t('mapEdit.brush')}</span>}
              <div className="w-14 sm:w-18">
                <Slider
                  min="1"
                  max="100"
                  step="1"
                  value={mapEditBrushSize}
                  onChange={(e) => setMapEditBrushSize(parseInt(e.target.value, 10))}
                />
              </div>
              <span className="text-caption font-mono text-text-base w-4 text-right">{mapEditBrushSize}</span>
            </div>
          )}
        </div>
      }
      actions={[
        ...(selectedObject
          ? [
              {
                label: t('common.delete'),
                icon: <Trash2 className="size-icon-sm" />,
                variant: 'danger' as const,
                onClick: handleDeleteSelectedObject,
                title: t('mapEdit.deleteTitle'),
              },
            ]
          : []),
        {
          label: t('common.done'),
          icon: <Check className="size-icon-sm" />,
          variant: 'primary',
          onClick: () => setMapEditMode(false),
          title: t('mapEdit.exit'),
        },
      ]}
    />
  );
}
