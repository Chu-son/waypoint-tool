import { memo, useCallback } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { FederatedPointerEvent, type Graphics } from 'pixi.js';
import { editableGeneratorInputs } from '../../../stores/generatorInputEdit';
import { interactionKeyOf } from '../../../utils/pluginInputTransform';
import { headingHandlePosition, inputHasHeading } from '../utils/hitTest';
import { isPointInput, rectCornerCursor, type PointInput } from '../utils/pluginInputGeometry';
import { CanvasHandle } from '../common/CanvasHandle';
import { quaternionToYaw } from '../../../utils/transformUtils';
import {
  CANVAS_CONTRAST_COLOR,
  CANVAS_HIT_AREA_COLOR,
  CANVAS_LABEL_BG_ALT,
  CANVAS_PLUGIN_HINT_COLOR,
  CANVAS_PLUGIN_INPUT_COLOR,
  CANVAS_PLUGIN_INPUT_LIGHT_COLOR,
} from '../canvasConstants';

interface PluginLayerProps {
  scale: number;
  onRectDragCornerDown: (
    e: FederatedPointerEvent,
    key: string,
    corner: 'min' | 'max' | 'topRight' | 'bottomLeft',
  ) => void;
  onRectRotationDown: (e: FederatedPointerEvent, key: string) => void;
}

export const PluginLayer = memo(function PluginLayer({
  scale,
  onRectDragCornerDown,
  onRectRotationDown,
}: PluginLayerProps) {
  const activeTool = useAppStore((state) => state.activeTool);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const plugins = useAppStore((state) => state.plugins);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const pluginActiveProperties = useAppStore((state) => state.pluginActiveProperties);
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const activePipelineInputRef = useAppStore((state) => state.activePipelineInputRef);
  const appMode = useAppStore((state) => state.appMode);

  // While a generator's inputs are edited, only its coordinate inputs are drawn (the live data may still hold
  // inputs of another plugin, or the origin of an export region being drawn), with the one being edited
  // drawn in full and handles to turn the points.
  const editedInputs =
    appMode.mode === 'generator_input_edit'
      ? new Map(editableGeneratorInputs({ nodes, plugins }, appMode.nodeId).map((i) => [interactionKeyOf(i), i]))
      : null;
  const editedKey = appMode.mode === 'generator_input_edit' ? appMode.inputKey : null;

  const shouldRender =
    activeTool === 'add_generator' ||
    Boolean(editedInputs) ||
    Boolean(activePipelineInputRef) ||
    Boolean(activeCustomLayerId) ||
    (selectedNodeIds.length === 1 && nodes[selectedNodeIds[0]]?.type === 'generator') ||
    (selectedNodeIds.length === 1 && Boolean(nodes[selectedNodeIds[0]]?.pipeline_metadata));
  if (!shouldRender) return null;

  const entries = Object.entries(pluginInteractionData).filter(([key]) => !editedInputs || editedInputs.has(key));

  return (
    <>
      {entries.map(([key, data]) => {
        const drawn = drawInput(key, data);
        const input = editedInputs?.get(key);
        if (!input) return drawn;
        return (
          <pixiContainer key={`edit-${key}`} alpha={key === editedKey ? 1 : EDIT_OTHER_INPUT_ALPHA}>
            {drawn}
            {inputHasHeading(input) &&
              headingPoints(data).map((point, idx) => (
                <HeadingHandle key={point.id ?? idx} point={point} scale={scale} />
              ))}
          </pixiContainer>
        );
      })}
    </>
  );

  function drawInput(key: string, data: any) {
    if (!data) return null;
    const safeScale = Math.max(scale, 0.001);

    // Rectangle data
    if (data.center && typeof data.width === 'number') {
      const { center, width, height, yaw = 0 } = data;
      if (!isFinite(center.x) || !isFinite(center.y) || !isFinite(width) || !isFinite(height)) return null;

      const halfW = width / 2;
      const halfH = height / 2;

      const corners = [
        { cx: -halfW, cy: halfH, corner: 'min' as const },
        { cx: halfW, cy: -halfH, corner: 'max' as const },
        { cx: halfW, cy: halfH, corner: 'topRight' as const },
        { cx: -halfW, cy: -halfH, corner: 'bottomLeft' as const },
      ];

      return (
        <pixiContainer key={`rect-${key}`} x={center.x} y={center.y} rotation={yaw}>
          <pixiGraphics
            draw={(g) => {
              g.clear();
              g.fillStyle = { color: CANVAS_PLUGIN_INPUT_COLOR, alpha: 0.1 };
              g.rect(-halfW, -halfH, width, height);
              g.fill();
              g.strokeStyle = { width: 2 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
              const dashLen = 8 / safeScale;
              const sides = [
                [-halfW, -halfH, halfW, -halfH],
                [halfW, -halfH, halfW, halfH],
                [halfW, halfH, -halfW, halfH],
                [-halfW, halfH, -halfW, -halfH],
              ];
              sides.forEach(([sx, sy, ex, ey]) => {
                const dx = ex - sx,
                  dy = ey - sy;
                const len = Math.sqrt(dx * dx + dy * dy);
                const nx = dx / len,
                  ny = dy / len;
                let d = 0;
                let draw = true;
                while (d < len) {
                  const segEnd = Math.min(d + dashLen, len);
                  if (draw) {
                    g.moveTo(sx + nx * d, sy + ny * d);
                    g.lineTo(sx + nx * segEnd, sy + ny * segEnd);
                  }
                  d = segEnd;
                  draw = !draw;
                }
              });
              g.stroke();
            }}
          />
          {corners.map(({ cx, cy, corner }) => (
            <CanvasHandle
              key={`corner-${corner}`}
              x={cx}
              y={cy}
              scale={scale}
              type="square"
              colorHex={CANVAS_PLUGIN_INPUT_COLOR}
              cursor={rectCornerCursor({ yaw }, corner)}
              onPointerDown={(e: FederatedPointerEvent) => onRectDragCornerDown(e, key, corner)}
            />
          ))}
          {(() => {
            const stemLen = 20 / safeScale;
            const rotHandleY = halfH + stemLen;
            const handleR = 5 / safeScale;
            return (
              <pixiGraphics
                x={0}
                y={rotHandleY}
                eventMode="dynamic"
                cursor="grab"
                onPointerDown={(e: FederatedPointerEvent) => onRectRotationDown(e, key)}
                draw={(g) => {
                  g.clear();
                  g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
                  g.moveTo(0, stemLen);
                  g.lineTo(0, 0);
                  g.stroke();

                  g.fillStyle = { color: CANVAS_HIT_AREA_COLOR, alpha: 0.001 };
                  g.circle(0, 0, 15 / safeScale);
                  g.fill();

                  g.fillStyle = { color: CANVAS_CONTRAST_COLOR, alpha: 0.9 };
                  g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
                  g.circle(0, 0, handleR);
                  g.fill();
                  g.stroke();

                  g.strokeStyle = { width: 1.2 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
                  const arcR = handleR * 0.55;
                  const arcSteps = 10;
                  for (let i = 0; i < arcSteps; i++) {
                    const a1 = -0.3 + (i / arcSteps) * 4.8;
                    const a2 = -0.3 + ((i + 1) / arcSteps) * 4.8;
                    if (i === 0) g.moveTo(Math.cos(a1) * arcR, Math.sin(a1) * arcR);
                    g.lineTo(Math.cos(a2) * arcR, Math.sin(a2) * arcR);
                  }
                  g.stroke();

                  const lastAngle = -0.3 + 4.8;
                  const tipX = Math.cos(lastAngle) * arcR;
                  const tipY = Math.sin(lastAngle) * arcR;
                  const aSize = 2 / safeScale;
                  g.fillStyle = { color: CANVAS_PLUGIN_INPUT_COLOR, alpha: 1 };
                  g.moveTo(tipX, tipY);
                  g.lineTo(tipX + aSize, tipY - aSize * 0.5);
                  g.lineTo(tipX - aSize * 0.3, tipY - aSize);
                  g.lineTo(tipX, tipY);
                  g.fill();
                }}
              />
            );
          })()}
          {(() => {
            const selectedNode = selectedNodeIds.length === 1 ? nodes[selectedNodeIds[0]] : null;
            const selectedPluginId = selectedNode?.type === 'generator' ? selectedNode.plugin_id : activePluginId;
            const activePlugin = selectedPluginId ? plugins[selectedPluginId] : null;

            let startCorner = '';
            let sweepDir = '';

            activePlugin?.manifest?.properties?.forEach((prop) => {
              if (prop.interaction_hint?.target_input === key) {
                const val = pluginActiveProperties[prop.name] ?? prop.default;
                if (prop.interaction_hint.type === 'start_corner') startCorner = String(val || '');
                if (prop.interaction_hint.type === 'sweep_direction') sweepDir = String(val || '');
              }
            });

            if (!startCorner && !sweepDir) return null;

            if (!startCorner) startCorner = 'Bottom-Left';
            if (!sweepDir) sweepDir = 'Horizontal';

            let cx = 0,
              cy = 0;
            if (startCorner === 'Bottom-Left') {
              cx = -halfW;
              cy = -halfH;
            } else if (startCorner === 'Bottom-Right') {
              cx = halfW;
              cy = -halfH;
            } else if (startCorner === 'Top-Left') {
              cx = -halfW;
              cy = halfH;
            } else if (startCorner === 'Top-Right') {
              cx = halfW;
              cy = halfH;
            }

            let dirX = 0,
              dirY = 0;
            const arrowLen = 12 / safeScale;
            if (sweepDir === 'Horizontal') {
              dirX = cx < 0 ? arrowLen : -arrowLen;
            } else {
              dirY = cy < 0 ? arrowLen : -arrowLen;
            }

            const triSize = 5 / safeScale;
            const angle = Math.atan2(dirY, dirX);

            return (
              <pixiGraphics
                x={cx}
                y={cy}
                draw={(g) => {
                  g.clear();
                  g.fillStyle = { color: CANVAS_PLUGIN_HINT_COLOR, alpha: 0.9 };
                  g.strokeStyle = { width: 1 / safeScale, color: CANVAS_PLUGIN_HINT_COLOR };
                  const tipX = dirX;
                  const tipY = dirY;
                  const perpX = -Math.sin(angle) * triSize;
                  const perpY = Math.cos(angle) * triSize;
                  g.moveTo(tipX, tipY);
                  g.lineTo(tipX - Math.cos(angle) * triSize * 2 + perpX, tipY - Math.sin(angle) * triSize * 2 + perpY);
                  g.lineTo(tipX - Math.cos(angle) * triSize * 2 - perpX, tipY - Math.sin(angle) * triSize * 2 - perpY);
                  g.lineTo(tipX, tipY);
                  g.fill();
                  g.stroke();
                }}
              />
            );
          })()}
        </pixiContainer>
      );
    }

    // Points list data (Array of points)
    if (Array.isArray(data)) {
      return (
        <pixiContainer key={`points-${key}`}>
          {data.map((pt, idx) => {
            if (!pt || typeof pt.x !== 'number' || !isFinite(pt.x) || !isFinite(pt.y)) return null;
            const ptKey = pt.id || `pt-${key}-${idx}`;
            const pqw = pt.qw ?? 1,
              pqz = pt.qz ?? 0;
            const yaw = quaternionToYaw(pt);

            const hasYaw = Math.abs(pqz) > 0.0001 || Math.abs(pqw - 1) > 0.0001;

            return (
              <pixiContainer key={ptKey} x={pt.x} y={pt.y}>
                {/* Orientation arrow if yaw is set */}
                {hasYaw && (
                  <pixiGraphics
                    rotation={yaw}
                    draw={(g) => {
                      g.clear();
                      g.strokeStyle = { width: 2 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
                      g.fillStyle = { color: CANVAS_PLUGIN_INPUT_LIGHT_COLOR, alpha: 0.8 };
                      g.moveTo(12 / safeScale, 0);
                      g.lineTo(-4 / safeScale, 4 / safeScale);
                      g.lineTo(-4 / safeScale, -4 / safeScale);
                      g.lineTo(12 / safeScale, 0);
                      g.fill();
                      g.stroke();
                    }}
                  />
                )}

                {/* Point Circle */}
                <pixiGraphics
                  draw={(g) => {
                    g.clear();
                    // Outer halo
                    g.fillStyle = { color: CANVAS_PLUGIN_INPUT_COLOR, alpha: 0.25 };
                    g.circle(0, 0, 8 / safeScale);
                    g.fill();

                    // Inner solid circle
                    g.fillStyle = { color: CANVAS_PLUGIN_INPUT_COLOR, alpha: 0.9 };
                    g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_CONTRAST_COLOR };
                    g.circle(0, 0, 4.5 / safeScale);
                    g.fill();
                    g.stroke();
                  }}
                />

                {/* Index Badge */}
                <pixiContainer x={6 / safeScale} y={-6 / safeScale} scale={{ x: 1 / safeScale, y: -1 / safeScale }}>
                  <pixiGraphics
                    draw={(g) => {
                      g.clear();
                      g.fillStyle = { color: CANVAS_LABEL_BG_ALT, alpha: 0.85 };
                      g.strokeStyle = { width: 1, color: CANVAS_PLUGIN_INPUT_COLOR };
                      g.roundRect(-4, -4, 16, 12, 3);
                      g.fill();
                      g.stroke();
                    }}
                  />
                  <pixiText
                    text={`#${idx + 1}`}
                    x={4}
                    y={2}
                    anchor={0.5}
                    style={
                      {
                        fontFamily: 'system-ui, sans-serif',
                        fontSize: 9,
                        fontWeight: 'bold',
                        fill: '#f472b6',
                      } as any
                    }
                  />
                </pixiContainer>
              </pixiContainer>
            );
          })}
        </pixiContainer>
      );
    }

    // Single Point data
    if (typeof data.x !== 'number' || !isFinite(data.x) || !isFinite(data.y)) return null;
    const yaw = quaternionToYaw(data);

    return (
      <pixiGraphics
        key={key}
        x={data.x}
        y={data.y}
        rotation={yaw}
        draw={(g) => {
          g.clear();
          g.strokeStyle = { width: 2 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
          g.fillStyle = { color: CANVAS_PLUGIN_INPUT_LIGHT_COLOR, alpha: 0.8 };
          g.moveTo(10 / safeScale, 0);
          g.lineTo(-5 / safeScale, 5 / safeScale);
          g.lineTo(-5 / safeScale, -5 / safeScale);
          g.lineTo(10 / safeScale, 0);
          g.fill();
          g.stroke();
          g.circle(0, 0, 3 / safeScale);
          g.fill();
        }}
      />
    );
  }
});

/** Inputs other than the one being edited are drawn faint while a generator's inputs are edited. */
const EDIT_OTHER_INPUT_ALPHA = 0.5;

/** The points of an input value that have a heading handle: the point itself, or each point of a list. */
function headingPoints(data: unknown): PointInput[] {
  if (Array.isArray(data)) return data.filter(isPointInput);
  return isPointInput(data) ? [data] : [];
}

/** The handle that turns a point input: a stem along its heading ending in a ring (see `hitTestPluginInputs`). */
const HeadingHandle = memo(function HeadingHandle({ point, scale }: { point: PointInput; scale: number }) {
  const handle = headingHandlePosition(point, scale);
  const dx = handle.x - point.x;
  const dy = handle.y - point.y;
  const draw = useCallback(
    (g: Graphics) => {
      const safeScale = Math.max(scale, 0.001);
      g.clear();
      g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_PLUGIN_INPUT_COLOR };
      g.moveTo(0, 0);
      g.lineTo(dx, dy);
      g.stroke();
      g.fillStyle = { color: CANVAS_CONTRAST_COLOR, alpha: 0.9 };
      g.circle(dx, dy, 5 / safeScale);
      g.fill();
      g.stroke();
    },
    [dx, dy, scale],
  );
  return <pixiGraphics x={point.x} y={point.y} draw={draw} />;
});
