import { memo, useCallback, useMemo } from 'react';
import { FederatedPointerEvent, type Graphics } from 'pixi.js';
import { ManualCustomLayer, EditObject } from '../../../types/store';
import { CanvasHandle } from '../common/CanvasHandle';
import { computePointsBoundingBox } from '../../../utils/geometry';
import { CANVAS_ACCENT_COLOR, CANVAS_HIT_AREA_COLOR, CANVAS_PREVIEW_COLOR } from '../canvasConstants';

export interface SingleLayerProps {
  scale: number;
  layer: ManualCustomLayer;
  selectedEditObjectId: string | null;
  isExportPreview: boolean;
  /** True for the layer being edited: only its shapes react to the pointer. */
  interactive?: boolean;
  onObjectPointerDown?: (e: FederatedPointerEvent, layerId: string, objId: string) => void;
  onObjectHandlePointerDown?: (e: FederatedPointerEvent, layerId: string, objId: string) => void;
  onObjectResizeHandlePointerDown?: (e: FederatedPointerEvent, layerId: string, objId: string, handle: string) => void;
}

type ObjectPointerHandler = (e: FederatedPointerEvent, layerId: string, objId: string) => void;
type ObjectResizeHandler = (e: FederatedPointerEvent, layerId: string, objId: string, handle: string) => void;

type BoundingBox = ReturnType<typeof computePointsBoundingBox>;

/** How a shape is drawn, apart from its geometry. */
interface ShapeLook {
  opacity: number;
  /** The view scale, clamped above zero. */
  safeScale: number;
  isSelected: boolean;
  /** In the export preview, a non-reference shape is part of the blended image and only its outline is drawn. */
  isEffectiveExportPreview: boolean;
  /** The shape being drawn: drawn in the preview colour. */
  isPreview: boolean;
}

/** Draws the body of a shape (its handles are separate display objects). */
function drawEditObject(g: Graphics, obj: EditObject, look: ShapeLook, bbox: BoundingBox | null) {
  const { opacity, safeScale, isSelected, isEffectiveExportPreview, isPreview } = look;
  const fillVal = Math.min(255, Math.max(0, Math.round(obj.fillValue)));
  const colorHex = (fillVal << 16) | (fillVal << 8) | fillVal;
  const strokeColor = isSelected ? CANVAS_ACCENT_COLOR : isPreview ? CANVAS_PREVIEW_COLOR : colorHex;

  g.clear();
  if (obj.type === 'rect' || obj.type === 'circle') {
    if (!isEffectiveExportPreview || isPreview) {
      g.fillStyle = { color: colorHex, alpha: opacity };
    }
    if (!isEffectiveExportPreview || isSelected || isPreview) {
      g.strokeStyle = {
        width: isSelected ? 2 / safeScale : 1 / safeScale,
        color: strokeColor,
        alpha: isSelected ? 1.0 : opacity,
      };
    }
    if (obj.type === 'rect') g.rect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
    else g.circle(0, 0, obj.radius);
    if (!isEffectiveExportPreview || isPreview) {
      g.fill();
    }
    if (!isEffectiveExportPreview || isSelected || isPreview) {
      g.stroke();
    }
  } else if (obj.type === 'freehand') {
    if (!isEffectiveExportPreview || isPreview) {
      g.strokeStyle = {
        width: obj.brushRadius * 2,
        color: strokeColor,
        alpha: opacity,
        cap: 'round',
        join: 'round',
      };
      g.fillStyle = { color: colorHex, alpha: opacity };

      const pts = obj.points;
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        g.lineTo(pts[i].x, pts[i].y);
      }
      if (pts.length === 1) {
        g.circle(pts[0].x, pts[0].y, obj.brushRadius);
        g.fill();
      } else {
        g.stroke();
      }
    }

    if (isSelected && bbox) {
      g.strokeStyle = { width: 1 / safeScale, color: CANVAS_ACCENT_COLOR, alpha: 0.8 };
      g.rect(bbox.minX, bbox.minY, bbox.width, bbox.height);
      g.stroke();
    }
  } else if (obj.type === 'line') {
    const lineStrokeWidth = Math.max(2 / safeScale, obj.lineWidth || 0);
    // Invisible broad stroke for easy hit test
    g.strokeStyle = { width: 14 / safeScale, color: CANVAS_HIT_AREA_COLOR, alpha: 0.001 };
    g.moveTo(obj.x1, obj.y1);
    g.lineTo(obj.x2, obj.y2);
    g.stroke();

    // Selection glow outline
    if (isSelected) {
      g.strokeStyle = { width: lineStrokeWidth + 4 / safeScale, color: CANVAS_ACCENT_COLOR, alpha: 0.6 };
      g.moveTo(obj.x1, obj.y1);
      g.lineTo(obj.x2, obj.y2);
      g.stroke();
    }

    // Visible line stroke
    if (!isEffectiveExportPreview || isPreview) {
      g.strokeStyle = {
        width: lineStrokeWidth,
        color: strokeColor,
        alpha: opacity,
        cap: 'round',
      };
      g.moveTo(obj.x1, obj.y1);
      g.lineTo(obj.x2, obj.y2);
      g.stroke();

      // Endpoints
      g.fillStyle = { color: colorHex, alpha: opacity };
      g.circle(obj.x1, obj.y1, 3 / safeScale);
      g.circle(obj.x2, obj.y2, 3 / safeScale);
      g.fill();
    } else if (isSelected) {
      g.strokeStyle = { width: lineStrokeWidth, color: CANVAS_ACCENT_COLOR, alpha: 1.0 };
      g.moveTo(obj.x1, obj.y1);
      g.lineTo(obj.x2, obj.y2);
      g.stroke();
    }
  } else if (obj.type === 'polyline') {
    const pts = obj.points;
    const lineStrokeWidth = Math.max(2 / safeScale, obj.lineWidth || 0);
    const tracePath = () => {
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    };

    // Invisible broad stroke for easy hit test
    g.strokeStyle = { width: 14 / safeScale, color: CANVAS_HIT_AREA_COLOR, alpha: 0.001, join: 'round' };
    tracePath();
    g.stroke();

    if (isSelected) {
      g.strokeStyle = {
        width: lineStrokeWidth + 4 / safeScale,
        color: CANVAS_ACCENT_COLOR,
        alpha: 0.6,
        join: 'round',
      };
      tracePath();
      g.stroke();
    }

    if (!isEffectiveExportPreview || isPreview) {
      g.strokeStyle = {
        width: lineStrokeWidth,
        color: strokeColor,
        alpha: opacity,
        cap: 'round',
        join: 'round',
      };
      tracePath();
      g.stroke();

      // Vertices
      g.fillStyle = { color: isPreview ? CANVAS_PREVIEW_COLOR : colorHex, alpha: opacity };
      for (const p of pts) g.circle(p.x, p.y, 3 / safeScale);
      g.fill();
    } else if (isSelected) {
      g.strokeStyle = { width: lineStrokeWidth, color: CANVAS_ACCENT_COLOR, alpha: 1.0, join: 'round' };
      tracePath();
      g.stroke();
    }
  }
}

interface EditObjectShapeProps {
  layerId: string;
  obj: EditObject;
  opacity: number;
  scale: number;
  /** Whether this is the picked shape of the layer being edited. */
  selected: boolean;
  isExportPreview: boolean;
  /** The shape being drawn: never picked, drawn in the preview colour. */
  isPreview?: boolean;
  isReference?: boolean;
  /** Whether pointer presses on the shape reach the handlers; off for layers that are not being edited. */
  interactive?: boolean;
  onObjectPointerDown?: ObjectPointerHandler;
  onObjectHandlePointerDown?: ObjectPointerHandler;
  onObjectResizeHandlePointerDown?: ObjectResizeHandler;
}

/**
 * One shape of a ManualCustomLayer, with its handles while picked.
 *
 * Memoized, with a `draw` that changes only with what it draws (docs/PERFORMANCE.md): a layer can hold many
 * shapes, freehand strokes with many points among them, and redrawing them all on each pointer move of a
 * drag or of the brush made editing slow.
 */
const EditObjectShape = memo(function EditObjectShape({
  layerId,
  obj,
  opacity,
  scale,
  selected,
  isExportPreview,
  isPreview = false,
  isReference = false,
  interactive = false,
  onObjectPointerDown,
  onObjectHandlePointerDown,
  onObjectResizeHandlePointerDown,
}: EditObjectShapeProps) {
  const safeScale = Math.max(scale, 0.001);
  const isEffectiveExportPreview = isExportPreview && !isReference;
  const isSelected = !isEffectiveExportPreview && !isPreview && selected;
  const bodyEventMode = interactive && !isEffectiveExportPreview && !isPreview ? 'dynamic' : 'none';

  const bbox = useMemo(
    () => (obj.type === 'freehand' && obj.points.length ? computePointsBoundingBox(obj.points) : null),
    [obj],
  );
  // A freehand stroke uses the scale only for its selection outline, so zooming leaves an unpicked one as drawn.
  const drawScale = obj.type === 'freehand' && !isSelected ? 1 : safeScale;
  const draw = useCallback(
    (g: Graphics) =>
      drawEditObject(g, obj, { opacity, safeScale: drawScale, isSelected, isEffectiveExportPreview, isPreview }, bbox),
    [obj, opacity, drawScale, isSelected, isEffectiveExportPreview, isPreview, bbox],
  );
  const onBodyPointerDown = useCallback(
    (e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id),
    [onObjectPointerDown, layerId, obj.id],
  );

  const body = (
    <pixiGraphics eventMode={bodyEventMode} cursor="pointer" onPointerDown={onBodyPointerDown} draw={draw} />
  );

  if (obj.type === 'rect') {
    const handleOffset = obj.width / 2 + 20 / safeScale;
    const rectCorners = [
      { name: 'nw', x: -obj.width / 2, y: -obj.height / 2 },
      { name: 'ne', x: obj.width / 2, y: -obj.height / 2 },
      { name: 'se', x: obj.width / 2, y: obj.height / 2 },
      { name: 'sw', x: -obj.width / 2, y: obj.height / 2 },
    ];

    return (
      <pixiContainer x={obj.cx} y={obj.cy} rotation={obj.angle}>
        {/* Main rectangle graphics */}
        {body}

        {/* Corner resize handles (when selected) */}
        {isSelected &&
          rectCorners.map((c) => (
            <CanvasHandle
              key={c.name}
              x={c.x}
              y={c.y}
              scale={scale}
              type="square"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="pointer"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, c.name)
              }
            />
          ))}

        {/* Rotation handle (when selected) */}
        {isSelected && (
          <CanvasHandle
            x={handleOffset}
            y={0}
            scale={scale}
            type="circle"
            colorHex={CANVAS_ACCENT_COLOR}
            cursor="grab"
            onPointerDown={(e: FederatedPointerEvent) => onObjectHandlePointerDown?.(e, layerId, obj.id)}
          />
        )}
      </pixiContainer>
    );
  } else if (obj.type === 'circle') {
    const quadHandles = [
      { name: 'e', x: obj.radius, y: 0 },
      { name: 'w', x: -obj.radius, y: 0 },
      { name: 'n', x: 0, y: obj.radius },
      { name: 's', x: 0, y: -obj.radius },
    ];

    return (
      <pixiContainer x={obj.cx} y={obj.cy}>
        {body}
        {isSelected &&
          quadHandles.map((qh) => (
            <CanvasHandle
              key={qh.name}
              x={qh.x}
              y={qh.y}
              scale={scale}
              type="circle"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="pointer"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, qh.name)
              }
            />
          ))}
      </pixiContainer>
    );
  } else if (obj.type === 'freehand') {
    if (!bbox) return null;

    const freehandCorners = [
      { name: 'nw', x: bbox.minX, y: bbox.minY },
      { name: 'ne', x: bbox.maxX, y: bbox.minY },
      { name: 'se', x: bbox.maxX, y: bbox.maxY },
      { name: 'sw', x: bbox.minX, y: bbox.maxY },
    ];

    return (
      <pixiContainer>
        {body}
        {isSelected &&
          freehandCorners.map((fc) => (
            <CanvasHandle
              key={fc.name}
              x={fc.x}
              y={fc.y}
              scale={scale}
              type="square"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="pointer"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, fc.name)
              }
            />
          ))}
      </pixiContainer>
    );
  } else if (obj.type === 'line') {
    const midX = (obj.x1 + obj.x2) / 2;
    const midY = (obj.y1 + obj.y2) / 2;

    return (
      <pixiContainer>
        {body}

        {/* Handles when selected */}
        {isSelected && (
          <>
            <CanvasHandle
              x={obj.x1}
              y={obj.y1}
              scale={scale}
              type="square"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="crosshair"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, 'start')
              }
            />
            <CanvasHandle
              x={obj.x2}
              y={obj.y2}
              scale={scale}
              type="square"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="crosshair"
              onPointerDown={(e: FederatedPointerEvent) => onObjectResizeHandlePointerDown?.(e, layerId, obj.id, 'end')}
            />
            <CanvasHandle
              x={midX}
              y={midY}
              scale={scale}
              type="circle"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="move"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, 'midpoint')
              }
            />
          </>
        )}
      </pixiContainer>
    );
  } else if (obj.type === 'polyline') {
    if (obj.points.length === 0) return null;

    return (
      <pixiContainer>
        {body}

        {/* A handle on every vertex when selected */}
        {isSelected &&
          obj.points.map((p, i) => (
            <CanvasHandle
              key={i}
              x={p.x}
              y={p.y}
              scale={scale}
              type="square"
              colorHex={CANVAS_ACCENT_COLOR}
              cursor="crosshair"
              onPointerDown={(e: FederatedPointerEvent) =>
                onObjectResizeHandlePointerDown?.(e, layerId, obj.id, `v${i}`)
              }
            />
          ))}
      </pixiContainer>
    );
  }
  return null;
});

/**
 * Renders a single manual custom layer with its vector edit objects.
 */
export const MapEditSingleLayer = memo(function MapEditSingleLayer({
  scale,
  layer,
  selectedEditObjectId,
  isExportPreview,
  interactive = false,
  onObjectPointerDown,
  onObjectHandlePointerDown,
  onObjectResizeHandlePointerDown,
}: SingleLayerProps) {
  if (!layer.visible) return null;

  // Only the layer being edited reacts to the pointer.
  const handlers = interactive
    ? { onObjectPointerDown, onObjectHandlePointerDown, onObjectResizeHandlePointerDown }
    : {};

  return (
    <pixiContainer key={layer.id}>
      {layer.editObjects.map((obj) => (
        <EditObjectShape
          key={obj.id}
          layerId={layer.id}
          obj={obj}
          opacity={layer.opacity}
          scale={scale}
          // Another layer's shapes are never shown as selected, even if one shares the selected id.
          selected={interactive && selectedEditObjectId === obj.id}
          isExportPreview={isExportPreview}
          isReference={!!layer.is_reference}
          interactive={interactive}
          {...handlers}
        />
      ))}
    </pixiContainer>
  );
});

interface ToolOverlayProps {
  scale: number;
  previewObject: EditObject | null;
  brushPreviewPos: { x: number; y: number } | null;
  brushPreviewRadius: number;
  isExportPreview: boolean;
}

/**
 * Renders transient creation previews and brush cursor overlay.
 */
export const MapEditToolOverlay = memo(function MapEditToolOverlay({
  scale,
  previewObject,
  brushPreviewPos,
  brushPreviewRadius,
  isExportPreview,
}: ToolOverlayProps) {
  const safeScale = Math.max(scale, 0.001);
  const drawBrush = useCallback(
    (g: Graphics) => {
      g.clear();
      g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_ACCENT_COLOR, alpha: 0.8 };
      g.fillStyle = { color: CANVAS_ACCENT_COLOR, alpha: 0.15 };
      g.circle(0, 0, brushPreviewRadius);
      g.fill();
      g.stroke();
    },
    [safeScale, brushPreviewRadius],
  );

  return (
    <>
      {/* Preview object being created */}
      {previewObject && (
        <EditObjectShape
          layerId="preview"
          obj={previewObject}
          opacity={0.7}
          scale={scale}
          selected={false}
          isExportPreview={isExportPreview}
          isPreview
        />
      )}

      {/* Brush cursor preview for freehand tool */}
      {!isExportPreview && brushPreviewPos && brushPreviewRadius > 0 && (
        <pixiGraphics x={brushPreviewPos.x} y={brushPreviewPos.y} eventMode="none" draw={drawBrush} />
      )}
    </>
  );
});
