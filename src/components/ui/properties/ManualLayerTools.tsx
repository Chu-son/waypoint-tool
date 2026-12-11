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
        <FieldLabel className="text-caption">Vector Drawing Tools</FieldLabel>
        <div className="grid grid-cols-3 gap-1.5 bg-surface-group p-1 rounded-group border border-border-group">
          {DRAW_TOOLS.map(({ tool, label, Icon }) => (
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
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <MapEditValueControls variant="panel" />
      <MapEditLineWidthControl variant="panel" />

      {mapEditSubTool === 'freehand' && (
        <div className="space-y-1">
          <div className="flex justify-between items-center text-caption text-text-muted font-medium">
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

      <div className="space-y-2 pt-2 border-t border-border-base">
        <div className="flex justify-between items-center">
          <FieldLabel className="text-caption">Drawn Objects</FieldLabel>
          <span className="text-caption text-text-muted">{layer.editObjects.length} objects</span>
        </div>
        {layer.editObjects.length === 0 ? (
          <p className="text-caption text-text-muted bg-surface-group p-2.5 rounded-group text-center border border-border-group">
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
                    'p-2 rounded-group border text-label flex items-center justify-between cursor-pointer transition-all',
                    selectedEditObjectId === obj.id
                      ? 'bg-primary-base/10 border-primary-base/50 text-text-base'
                      : 'bg-surface-group border-border-group text-text-muted hover:bg-surface-hover',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <ObjectIcon className="size-icon-sm" />
                    <span className="font-medium capitalize">
                      {obj.type} #{idx + 1}
                    </span>
                    <span
                      className="text-caption px-1 py-0.5 rounded-chip bg-surface-field text-text-muted font-mono"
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
                    <Trash2 className="size-icon-sm" />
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
