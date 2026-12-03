import { useAppStore } from '../../../stores/appStore';
import type { EditObject } from '../../../types/layer';
import { clampFillValue, clampLineWidth, hasLineWidth, isLineTool } from '../../../utils/mapEditTools';

interface TargetValues {
  fillValue: number;
  setFillValue: (value: number) => void;
  /** Line width in metres, or `null` when the target has none (a rectangle, or a tool that draws no lines). */
  lineWidth: number | null;
  setLineWidth: (width: number) => void;
}

/**
 * What the value controls of the hand-drawn layer editor change.
 *
 * With a shape picked (the select tool), they edit that shape; otherwise they set the brush, the values of the
 * next shape drawn. Never both: changing the brush leaves the shapes alone.
 */
export type MapEditTarget =
  ({ kind: 'brush' } & TargetValues) | ({ kind: 'object'; layerId: string; object: EditObject } & TargetValues);

export function useMapEditTarget(): MapEditTarget {
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const customLayers = useAppStore((state) => state.customLayers);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const mapEditSubTool = useAppStore((state) => state.mapEditSubTool);
  const mapEditFillValue = useAppStore((state) => state.mapEditFillValue);
  const setMapEditFillValue = useAppStore((state) => state.setMapEditFillValue);
  const mapEditLineWidth = useAppStore((state) => state.mapEditLineWidth);
  const setMapEditLineWidth = useAppStore((state) => state.setMapEditLineWidth);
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
      // A line saved without a width is drawn as the thinnest line, which width 0 also means.
      lineWidth: hasLineWidth(object) ? (object.lineWidth ?? 0) : null,
      setLineWidth: (width) => updateEditObject(layer.id, object.id, { lineWidth: clampLineWidth(width) }),
    };
  }
  return {
    kind: 'brush',
    fillValue: mapEditFillValue,
    setFillValue: (value) => setMapEditFillValue(clampFillValue(value)),
    lineWidth: isLineTool(mapEditSubTool) ? mapEditLineWidth : null,
    setLineWidth: setMapEditLineWidth,
  };
}
