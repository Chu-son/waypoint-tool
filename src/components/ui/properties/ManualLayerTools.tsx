import { Slash, Square, Circle, Pencil, Trash2, MousePointer2, Spline } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import type { ManualCustomLayer } from '../../../types/store';
import type { MapEditSubTool } from '../../../types/layer';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { FieldLabel } from '../common/FieldLabel';
import { cn } from '../../../utils/cn';
import { MapEditLineWidthControl, MapEditValueControls } from '../overlays/MapEditValueControls';

const DRAW_TOOLS: { tool: MapEditSubTool; label: string; Icon: LucideIcon }[] = [
  { tool: 'select', label: 'Select', Icon: MousePointer2 },
  { tool: 'line', label: 'Line', Icon: Slash },
  { tool: 'polyline', label: 'Polyline', Icon: Spline },
  { tool: 'rect', label: 'Rectangle', Icon: Square },
  { tool: 'circle', label: 'Circle', Icon: Circle },
  { tool: 'freehand', label: 'Brush', Icon: Pencil },
];

const OBJECT_ICONS: Record<string, LucideIcon> = { line: Slash, polyline: Spline, rect: Square, circle: Circle };

/** Drawing tools, fill type, brush size and the drawn-object list of a manual (vector) map layer. */
export function ManualLayerTools({ layer }: { layer: ManualCustomLayer }) {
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
    <div className="space-y-4">
      <div className="space-y-2">
        <FieldLabel className="text-[10px]">Vector Drawing Tools</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5 bg-surface-base/60 p-1 rounded-xl border border-border-base/40">
          {DRAW_TOOLS.map(({ tool, label, Icon }) => (
            <button
              key={tool}
              type="button"
              onClick={() => {
                setMapEditSubTool(tool);
                setMapEditMode(true);
              }}
              className={cn(
                'flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-semibold gap-1 transition-all',
                isMapEditMode && mapEditSubTool === tool
                  ? 'bg-primary-base text-text-inverse shadow-sm'
                  : 'text-text-muted hover:text-text-base hover:bg-surface-hover/50',
              )}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <MapEditValueControls variant="panel" />
      <MapEditLineWidthControl variant="panel" />

      {mapEditSubTool === 'freehand' && (
        <div className="space-y-1">
          <div className="flex justify-between items-center text-[10px] text-text-muted font-medium">
            <span>Brush Radius</span>
            <span>{mapEditBrushSize} px</span>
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

      <div className="space-y-2 pt-2 border-t border-border-base/30">
        <div className="flex justify-between items-center">
          <FieldLabel className="text-[10px]">Drawn Objects</FieldLabel>
          <span className="text-[10px] text-text-muted">{layer.editObjects.length} objects</span>
        </div>
        {layer.editObjects.length === 0 ? (
          <p className="text-[11px] text-text-muted bg-surface-base/40 p-2.5 rounded-xl text-center border border-border-base/20">
            No objects drawn yet. Drag on canvas to draw.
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
                    'p-2 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition-all',
                    selectedEditObjectId === obj.id
                      ? 'bg-primary-base/10 border-primary-base/50 text-text-base'
                      : 'bg-surface-base/40 border-border-base/30 text-text-muted hover:bg-surface-hover/40',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ObjectIcon size={13} />
                    <span className="font-medium capitalize">
                      {obj.type} #{idx + 1}
                    </span>
                    <span
                      className="text-[9px] px-1 py-0.5 rounded bg-surface-panel/80 text-text-muted font-mono"
                      title="塗りの値 (0 = 障害物, 255 = 自由領域)"
                    >
                      {obj.fillValue}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-text-muted hover:text-danger-base"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeEditObject(layer.id, obj.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
