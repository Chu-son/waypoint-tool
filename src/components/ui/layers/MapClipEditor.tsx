import { useMemo } from 'react';
import { Crop, Plus, SquareDashedMousePointer, Trash2 } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { Button } from '../common/Button';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { ToggleSwitch } from '../common/ToggleSwitch';
import type { ClipRect, MapLayerClip, ResolvedMapLayer } from '../../../types/store';
import { boundsToRect, halfOfBounds, mapWorldBounds, type ClipSide } from '../../../utils/mapClip';
import { InspectorGroup } from '../properties/InspectorGroup';
import { useT } from '../../../hooks/useT';

interface MapClipEditorProps {
  layer: ResolvedMapLayer;
  onChange: (clip: MapLayerClip | null) => void;
}

const HALVES: readonly ClipSide[] = ['left', 'right', 'bottom', 'top'];

/**
 * Chooses which part of a map instance takes part in drawing and export, as a union of world-space
 * rectangles. Duplicate the map layer and give each copy a different area to combine several regions
 * of the same map (e.g. an L-shape from two rectangles).
 */
export function MapClipEditor({ layer, onChange }: MapClipEditorProps) {
  const t = useT();
  const bounds = useMemo(() => mapWorldBounds(layer), [layer]);
  const rects = layer.clip?.rects ?? [];

  const isDrawing = useAppStore(
    (state) => state.appMode.mode === 'map_clip_edit' && state.appMode.layerId === layer.id,
  );
  const toggleDrawing = () =>
    useAppStore
      .getState()
      .transitionToMode(isDrawing ? { mode: 'select' } : { mode: 'map_clip_edit', layerId: layer.id });

  // A button press is one undo step (the store records it); typing in a number field is one step from
  // focus to blur.
  const commit = (clip: MapLayerClip | null) => onChange(clip);
  const setRects = (next: ClipRect[]) => commit({ rects: next });
  const updateRect = (index: number, updates: Partial<ClipRect>) =>
    onChange({ rects: rects.map((r, i) => (i === index ? { ...r, ...updates } : r)) });

  return (
    <InspectorGroup
      id="map.clip"
      title={
        <>
          <Crop className="size-icon-sm shrink-0 text-primary-text" />
          {t('layers.clip.title')}
        </>
      }
      actions={
        <ToggleSwitch
          checked={layer.clip !== null}
          onChange={(enabled) => {
            if (!enabled && isDrawing) useAppStore.getState().transitionToMode({ mode: 'select' });
            commit(enabled ? { rects: [boundsToRect(bounds)] } : null);
          }}
          title={t('layers.clip.toggle')}
        />
      }
    >
      {layer.clip !== null && (
        <>
          <Button
            type="button"
            variant={isDrawing ? 'primary' : 'secondary'}
            size="sm"
            className="w-full gap-1.5"
            aria-pressed={isDrawing}
            onClick={toggleDrawing}
            title={t('layers.clip.drawTitle')}
          >
            <SquareDashedMousePointer className="size-icon-sm" />
            <span>{isDrawing ? t('layers.clip.doneDrawing') : t('layers.clip.draw')}</span>
          </Button>

          <div className="grid grid-cols-2 gap-1.5">
            {HALVES.map((side) => (
              <Button
                key={side}
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 text-caption text-text-muted hover:text-text-base"
                onClick={() => setRects([halfOfBounds(bounds, side)])}
              >
                {t(`layers.clip.half.${side}`)}
              </Button>
            ))}
          </div>

          {rects.map((rect, index) => (
            <div
              key={index}
              role="group"
              aria-label={t('layers.clip.area', { index: index + 1 })}
              className="space-y-1 rounded-control border border-border-base p-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-caption font-medium text-text-muted">
                  {t('layers.clip.areaUnit', { index: index + 1 })}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 text-text-muted hover:text-danger-base disabled:opacity-30"
                  disabled={rects.length <= 1}
                  onClick={() => setRects(rects.filter((_, i) => i !== index))}
                  title={t('layers.clip.removeArea', { index: index + 1 })}
                >
                  <Trash2 className="size-icon-sm" />
                </Button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                <LabeledNumericInput
                  label={'X'}
                  value={rect.x}
                  step={0.1}
                  onChange={(x) => updateRect(index, { x })}
                  {...historyEditHandlers}
                />
                <LabeledNumericInput
                  label={'Y'}
                  value={rect.y}
                  step={0.1}
                  onChange={(y) => updateRect(index, { y })}
                  {...historyEditHandlers}
                />
                <LabeledNumericInput
                  label={'W'}
                  value={rect.width}
                  step={0.1}
                  min={0}
                  onChange={(width) => updateRect(index, { width })}
                  {...historyEditHandlers}
                />
                <LabeledNumericInput
                  label={'H'}
                  value={rect.height}
                  step={0.1}
                  min={0}
                  onChange={(height) => updateRect(index, { height })}
                  {...historyEditHandlers}
                />
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-caption text-text-muted hover:text-text-base gap-1"
            onClick={() => setRects([...rects, boundsToRect(bounds)])}
          >
            <Plus className="size-icon-sm" />
            <span>{t('layers.clip.addArea')}</span>
          </Button>
        </>
      )}
    </InspectorGroup>
  );
}
