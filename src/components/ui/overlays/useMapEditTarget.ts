import { useAppStore } from '../../../stores/appStore';
import type { EditObject } from '../../../types/layer';

/** A fill value as stored: a whole number from 0 (black, obstacle) to 255 (white, free space). */
export const clampFillValue = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

/**
 * What the fill controls of the hand-drawn layer editor change.
 *
 * With a shape picked (the select tool), they edit that shape; otherwise they set the brush, the value of the
 * next shape drawn. Never both: changing the brush leaves the shapes alone.
 */
export type MapEditTarget =
  | { kind: 'brush'; fillValue: number; setFillValue: (value: number) => void }
  | {
      kind: 'object';
      layerId: string;
      object: EditObject;
      fillValue: number;
      setFillValue: (value: number) => void;
    };

export function useMapEditTarget(): MapEditTarget {
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const customLayers = useAppStore((state) => state.customLayers);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const mapEditFillValue = useAppStore((state) => state.mapEditFillValue);
  const setMapEditFillValue = useAppStore((state) => state.setMapEditFillValue);
  const updateEditObject = useAppStore((state) => state.updateEditObject);

  const layer = customLayers.find((l) => l.id === activeCustomLayerId);
  const object =
    layer?.type === 'manual' && selectedEditObjectId
      ? layer.editObjects.find((o) => o.id === selectedEditObjectId)
      : undefined;

  if (layer && object) {
    return {
      kind: 'object',
      layerId: layer.id,
      object,
      fillValue: object.fillValue,
      setFillValue: (value) => updateEditObject(layer.id, object.id, { fillValue: clampFillValue(value) }),
    };
  }
  return {
    kind: 'brush',
    fillValue: mapEditFillValue,
    setFillValue: (value) => setMapEditFillValue(clampFillValue(value)),
  };
}
