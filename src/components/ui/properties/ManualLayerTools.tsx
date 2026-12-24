import { Slash, Square, Circle, Pencil, Trash2, MousePointer2, Spline } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import type { ManualCustomLayer } from '../../../types/store';
import type { MapEditSubTool } from '../../../types/layer';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { InspectorGroup } from './InspectorGroup';
import { cn } from '../../../utils/cn';
import { MapEditLineWidthControl, MapEditValueControls } from '../overlays/MapEditValueControls';
import { useT } from '../../../hooks/useT';
import { isMessageKey } from '../../../utils/i18n/translate';
import type { MessageKey } from '../../../utils/i18n/messages/ja';

const DRAW_TOOLS: { tool: MapEditSubTool; labelKey: MessageKey; Icon: LucideIcon }[] = [
  { tool: 'select', labelKey: 'mapEdit.tool.select', Icon: MousePointer2 },
  { tool: 'line', labelKey: 'mapEdit.tool.line', Icon: Slash },
  { tool: 'polyline', labelKey: 'mapEdit.tool.polyline', Icon: Spline },
  { tool: 'rect', labelKey: 'mapEdit.tool.rect', Icon: Square },
  { tool: 'circle', labelKey: 'mapEdit.tool.circle', Icon: Circle },
  { tool: 'freehand', labelKey: 'mapEdit.tool.freehand', Icon: Pencil },
];

const OBJECT_ICONS: Record<string, LucideIcon> = { line: Slash, polyline: Spline, rect: Square, circle: Circle };

/** Drawing tools, fill type, brush size and the drawn-object list of a manual (vector) map layer. */
export function ManualLayerTools({ layer }: { layer: ManualCustomLayer }) {
  const t = useT();
  const objectTypeLabel = (type: string) => {
    const key = `mapEdit.tool.${type}`;
    return isMessageKey(key) ? t(key) : type;
  };
  const isMapEditMode = useAppStore((state) => state.isMapEditMode);
  const setMapEditMode = useAppStore((state) => state.setMapEditMode);
  const mapEditSubTool = useAppStore((state) => state.mapEditSubTool);
  const setMapEditSubTool = useAppStore((state) => state.setMapEditSubTool);
  const mapEditBrushSize = useAppStore((state) => state.mapEditBrushSize);
  const setMapEditBrushSize = useAppStore((state) => state.setMapEditBrushSize);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const setSelectedEditObjectId = useAppStore((state) => state.setSelectedEditObjectId);
  const removeEditObject = useAppStore((state) => state.removeEditObject);

  return (
    <>
      <InspectorGroup id="customLayer.drawingTools" title={t('mapEdit.drawingTools')} bodyClassName="space-y-4">
        <div className="grid grid-cols-3 gap-1.5 bg-surface-panel p-1 rounded-group border border-border-base">
          {DRAW_TOOLS.map(({ tool, labelKey, Icon }) => (
            <button
              key={tool}
              type="button"
              onClick={() => {
                setMapEditSubTool(tool);
                setMapEditMode(true);
              }}
              className={cn(
                'flex flex-col items-center justify-center py-2 px-1 rounded-group text-caption font-semibold gap-1 transition-all',
                isMapEditMode && mapEditSubTool === tool
                  ? 'bg-primary-base text-text-inverse shadow-sm'
                  : 'text-text-muted hover:text-text-base hover:bg-surface-hover',
              )}
            >
              <Icon className="size-icon-sm" />
              <span>{t(labelKey)}</span>
            </button>
          ))}
        </div>

        <MapEditValueControls variant="panel" />
        <MapEditLineWidthControl variant="panel" />

        {mapEditSubTool === 'freehand' && (
          <div className="space-y-1">
            <div className="flex justify-between items-center text-caption text-text-muted font-medium">
              <span>{t('mapEdit.brushRadius')}</span>
              <span>{`${mapEditBrushSize} px`}</span>
            </div>
            <Slider
              min={2}
              max={50}
              step={1}
              value={mapEditBrushSize}
              onChange={(e) => setMapEditBrushSize(parseInt(e.target.value))}
            />
          </div>
        )}
      </InspectorGroup>

      <InspectorGroup
        id="customLayer.drawnObjects"
        title={t('mapEdit.drawnObjects')}
        actions={
          <span className="shrink-0 text-caption text-text-muted">
            {t('mapEdit.objectCount', { count: layer.editObjects.length })}
          </span>
        }
      >
        {layer.editObjects.length === 0 ? (
          <p className="text-caption text-text-muted bg-surface-panel p-2.5 rounded-group text-center border border-border-base">
            {t('mapEdit.noObjects')}
          </p>
        ) : (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {layer.editObjects.map((obj, idx) => {
              const ObjectIcon = OBJECT_ICONS[obj.type] ?? Pencil;
              return (
                <div
                  key={obj.id}
                  onClick={() => {
                    // A shape is picked with the select tool, so picking one from the list switches to it.
                    if (isMapEditMode) setMapEditSubTool('select');
                    setSelectedEditObjectId(obj.id);
                  }}
                  className={cn(
                    'p-2 rounded-group border text-label flex items-center justify-between cursor-pointer transition-all',
                    selectedEditObjectId === obj.id
                      ? 'bg-primary-base/10 border-primary-base/50 text-text-base'
                      : 'bg-surface-group border-border-group text-text-muted hover:bg-surface-hover',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ObjectIcon className="size-icon-sm" />
                    <span className="font-medium">
                      {t('mapEdit.objectName', { type: objectTypeLabel(obj.type), index: idx + 1 })}
                    </span>
                    <span
                      className="text-caption px-1 py-0.5 rounded-chip bg-surface-field text-text-muted font-mono"
                      title={t('mapEdit.fillValueHint')}
                    >
                      {obj.fillValue}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-text-muted hover:text-danger-base"
                    title={t('mapEdit.deleteObject')}
                    aria-label={t('mapEdit.deleteObject')}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeEditObject(layer.id, obj.id);
                    }}
                  >
                    <Trash2 className="size-icon-sm" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </InspectorGroup>
    </>
  );
}
