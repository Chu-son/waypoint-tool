import { memo } from 'react';
import { FederatedPointerEvent } from 'pixi.js';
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

interface RenderEditObjectOptions {
  layerId: string;
  obj: EditObject;
  opacity: number;
  scale: number;
  selectedEditObjectId: string | null;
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
 * Renders an EditObject for a ManualCustomLayer.
 */
function renderSingleEditObject({
  layerId,
  obj,
  opacity,
  scale,
  selectedEditObjectId,
  isExportPreview,
  isPreview = false,
  isReference = false,
  interactive = false,
  onObjectPointerDown,
  onObjectHandlePointerDown,
  onObjectResizeHandlePointerDown,
}: RenderEditObjectOptions) {
  const safeScale = Math.max(scale, 0.001);
  const isEffectiveExportPreview = isExportPreview && !isReference;
  const isSelected = !isEffectiveExportPreview && !isPreview && selectedEditObjectId === obj.id;
  const fillVal = Math.min(255, Math.max(0, Math.round(obj.fillValue)));
  const colorHex = (fillVal << 16) | (fillVal << 8) | fillVal;
  const strokeColor = isSelected ? CANVAS_ACCENT_COLOR : isPreview ? CANVAS_PREVIEW_COLOR : colorHex;
  const bodyEventMode = interactive && !isEffectiveExportPreview && !isPreview ? 'dynamic' : 'none';

  if (obj.type === 'rect') {
    const handleOffset = obj.width / 2 + 20 / safeScale;
    const rectCorners = [
      { name: 'nw', x: -obj.width / 2, y: -obj.height / 2 },
      { name: 'ne', x: obj.width / 2, y: -obj.height / 2 },
      { name: 'se', x: obj.width / 2, y: obj.height / 2 },
      { name: 'sw', x: -obj.width / 2, y: obj.height / 2 },
    ];

    return (
      <pixiContainer key={obj.id} x={obj.cx} y={obj.cy} rotation={obj.angle}>
        {/* Main rectangle graphics */}
        <pixiGraphics
          eventMode={bodyEventMode}
          cursor="pointer"
          onPointerDown={(e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id)}
          draw={(g) => {
            g.clear();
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
            g.rect(-obj.width / 2, -obj.height / 2, obj.width, obj.height);
            if (!isEffectiveExportPreview || isPreview) {
              g.fill();
            }
            if (!isEffectiveExportPreview || isSelected || isPreview) {
              g.stroke();
            }
          }}
        />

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
      <pixiContainer key={obj.id} x={obj.cx} y={obj.cy}>
        <pixiGraphics
          eventMode={bodyEventMode}
          cursor="pointer"
          onPointerDown={(e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id)}
          draw={(g) => {
            g.clear();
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
            g.circle(0, 0, obj.radius);
            if (!isEffectiveExportPreview || isPreview) {
              g.fill();
            }
            if (!isEffectiveExportPreview || isSelected || isPreview) {
              g.stroke();
            }
          }}
        />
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
    if (!obj.points.length) return null;

    const bbox = computePointsBoundingBox(obj.points);
    const freehandCorners = [
      { name: 'nw', x: bbox.minX, y: bbox.minY },
      { name: 'ne', x: bbox.maxX, y: bbox.minY },
      { name: 'se', x: bbox.maxX, y: bbox.maxY },
      { name: 'sw', x: bbox.minX, y: bbox.maxY },
    ];

    return (
      <pixiContainer key={obj.id}>
        <pixiGraphics
          eventMode={bodyEventMode}
          cursor="pointer"
          onPointerDown={(e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id)}
          draw={(g) => {
            g.clear();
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

            if (isSelected) {
              g.strokeStyle = { width: 1 / safeScale, color: CANVAS_ACCENT_COLOR, alpha: 0.8 };
              g.rect(bbox.minX, bbox.minY, bbox.width, bbox.height);
              g.stroke();
            }
          }}
        />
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
    const lineStrokeWidth = Math.max(2 / safeScale, obj.lineWidth || 0);

    return (
      <pixiContainer key={obj.id}>
        <pixiGraphics
          eventMode={bodyEventMode}
          cursor="pointer"
          onPointerDown={(e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id)}
          draw={(g) => {
            g.clear();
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
          }}
        />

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
    const pts = obj.points;
    const lineStrokeWidth = Math.max(2 / safeScale, obj.lineWidth || 0);
    const tracePath = (g: import('pixi.js').Graphics) => {
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    };

    return (
      <pixiContainer key={obj.id}>
        <pixiGraphics
          eventMode={bodyEventMode}
          cursor="pointer"
          onPointerDown={(e: FederatedPointerEvent) => onObjectPointerDown?.(e, layerId, obj.id)}
          draw={(g) => {
            g.clear();
            // Invisible broad stroke for easy hit test
            g.strokeStyle = { width: 14 / safeScale, color: CANVAS_HIT_AREA_COLOR, alpha: 0.001, join: 'round' };
            tracePath(g);
            g.stroke();

            if (isSelected) {
              g.strokeStyle = {
                width: lineStrokeWidth + 4 / safeScale,
                color: CANVAS_ACCENT_COLOR,
                alpha: 0.6,
                join: 'round',
              };
              tracePath(g);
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
              tracePath(g);
              g.stroke();

              // Vertices
              g.fillStyle = { color: isPreview ? CANVAS_PREVIEW_COLOR : colorHex, alpha: opacity };
              for (const p of pts) g.circle(p.x, p.y, 3 / safeScale);
              g.fill();
            } else if (isSelected) {
              g.strokeStyle = { width: lineStrokeWidth, color: CANVAS_ACCENT_COLOR, alpha: 1.0, join: 'round' };
              tracePath(g);
              g.stroke();
            }
          }}
        />

        {/* A handle on every vertex when selected */}
        {isSelected &&
          pts.map((p, i) => (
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
}

/**
 * Renders a single manual custom layer with its vector edit objects.
 */
export function MapEditSingleLayer({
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

  return (
    <pixiContainer key={layer.id}>
      {layer.editObjects.map((obj) =>
        renderSingleEditObject({
          layerId: layer.id,
          obj,
          opacity: layer.opacity,
          scale,
          // Another layer's shapes are never shown as selected, even if one shares the selected id.
          selectedEditObjectId: interactive ? selectedEditObjectId : null,
          isExportPreview,
          isReference: !!layer.is_reference,
          interactive,
          ...(interactive && { onObjectPointerDown, onObjectHandlePointerDown, onObjectResizeHandlePointerDown }),
        }),
      )}
    </pixiContainer>
  );
}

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

  return (
    <>
      {/* Preview object being created */}
      {previewObject &&
        renderSingleEditObject({
          layerId: 'preview',
          obj: previewObject,
          opacity: 0.7,
          scale,
          selectedEditObjectId: null,
          isExportPreview,
          isPreview: true,
        })}

      {/* Brush cursor preview for freehand tool */}
      {!isExportPreview && brushPreviewPos && brushPreviewRadius > 0 && (
        <pixiGraphics
          x={brushPreviewPos.x}
          y={brushPreviewPos.y}
          eventMode="none"
          draw={(g) => {
            g.clear();
            g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_ACCENT_COLOR, alpha: 0.8 };
            g.fillStyle = { color: CANVAS_ACCENT_COLOR, alpha: 0.15 };
            g.circle(0, 0, brushPreviewRadius);
            g.fill();
            g.stroke();
          }}
        />
      )}
    </>
  );
});
