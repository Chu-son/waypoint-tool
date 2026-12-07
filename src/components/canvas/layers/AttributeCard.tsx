import { memo, useCallback } from 'react';
import { CanvasTextMetrics, TextStyle, type FederatedPointerEvent, type Graphics } from 'pixi.js';
import { useAppStore } from '../../../stores/appStore';
import type { AttributeCardOffset } from '../../../types/waypoint';
import { CANVAS_ACCENT_COLOR, CANVAS_CONTRAST_COLOR, CANVAS_LABEL_BG } from '../canvasConstants';
import { leaderEnd, type Size } from '../utils/attributeCardLayout';

let cardTextStyle: TextStyle | null = null;

/** The text style of every card, created when the first one is shown. */
function getCardTextStyle(): TextStyle {
  cardTextStyle ??= new TextStyle({
    fill: CANVAS_CONTRAST_COLOR,
    fontSize: 12,
    fontFamily: 'Arial',
    lineHeight: 16,
  });
  return cardTextStyle;
}

const PADDING_X = 8;
const PADDING_Y = 5;
/** Strip on the left edge in the color of the waypoint. */
const STRIP_WIDTH = 3;
const CORNER_RADIUS = 4;

/** Size of the card around `text`, in screen pixels. */
export function measureAttributeCard(text: string): Size {
  const { width, height } = CanvasTextMetrics.measureText(text, getCardTextStyle());
  return { width: Math.ceil(width) + STRIP_WIDTH + PADDING_X * 2, height: Math.ceil(height) + PADDING_Y * 2 };
}

/** Where the card is now: under the pointer while it is dragged, else where the layout put it. */
function useShownOffset(nodeId: string, x: number, y: number): AttributeCardOffset {
  const dragged = useAppStore(({ attributeCardDrag: drag }) => (drag?.nodeId === nodeId ? drag.offset : null));
  return dragged ?? { x, y };
}

interface PlacementProps {
  nodeId: string;
  /** World position of the waypoint. */
  px: number;
  py: number;
  safeScale: number;
  /** Top-left corner of the card from the waypoint, in screen pixels. */
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  /** Color of the waypoint, shared by its card and leader line. */
  color: number;
  alpha: number;
  isSelected: boolean;
}

/** The line from a waypoint to its card. */
export const AttributeCardLeader = memo(function AttributeCardLeader({
  nodeId,
  px,
  py,
  safeScale,
  offsetX,
  offsetY,
  width,
  height,
  color,
  alpha,
  isSelected,
}: PlacementProps) {
  const { x, y } = useShownOffset(nodeId, offsetX, offsetY);

  const drawLine = useCallback(
    (g: Graphics) => {
      const end = leaderEnd({ x, y }, { width, height });
      g.clear();
      g.moveTo(0, 0);
      g.lineTo(end.x, end.y);
      // A dark edge keeps the line visible on the white of a map.
      g.stroke({ width: isSelected ? 5 : 4, color: CANVAS_LABEL_BG, alpha: 0.6 });
      g.moveTo(0, 0);
      g.lineTo(end.x, end.y);
      g.stroke({ width: isSelected ? 2.5 : 1.5, color: isSelected ? CANVAS_ACCENT_COLOR : color });
    },
    [x, y, width, height, color, isSelected],
  );

  return (
    <pixiContainer x={px} y={py} scale={{ x: 1 / safeScale, y: -1 / safeScale }} alpha={alpha}>
      <pixiGraphics eventMode="none" draw={drawLine} />
    </pixiContainer>
  );
});

interface AttributeCardProps extends PlacementProps {
  text: string;
  /** False when the canvas may not pick the waypoint: pointer events pass through to what lies below. */
  interactive: boolean;
  isSelectTool: boolean;
  onPointerDown: (e: FederatedPointerEvent, nodeId: string, offset: AttributeCardOffset) => void;
  onContextMenu?: (e: FederatedPointerEvent, nodeId: string) => void;
}

/** The attribute values of one waypoint. Pressing it picks the waypoint; dragging moves the card only. */
export const AttributeCard = memo(function AttributeCard({
  nodeId,
  px,
  py,
  safeScale,
  offsetX,
  offsetY,
  width,
  height,
  color,
  alpha,
  isSelected,
  text,
  interactive,
  isSelectTool,
  onPointerDown,
  onContextMenu,
}: AttributeCardProps) {
  const { x, y } = useShownOffset(nodeId, offsetX, offsetY);

  const handleContextMenu = useCallback(
    (e: FederatedPointerEvent) => {
      e.stopPropagation();
      onContextMenu?.(e, nodeId);
    },
    [nodeId, onContextMenu],
  );
  const handlePointerDown = useCallback(
    (e: FederatedPointerEvent) => {
      if (e.button === 2) handleContextMenu(e);
      else onPointerDown(e, nodeId, { x: offsetX, y: offsetY });
    },
    [nodeId, offsetX, offsetY, onPointerDown, handleContextMenu],
  );

  const drawCard = useCallback(
    (g: Graphics) => {
      const edge = isSelected ? CANVAS_ACCENT_COLOR : color;
      g.clear();
      g.roundRect(0, 0, width, height, CORNER_RADIUS);
      g.fill({ color: CANVAS_LABEL_BG, alpha: 0.92 });
      g.stroke({ width: isSelected ? 2 : 1, color: edge });
      g.rect(0, CORNER_RADIUS, STRIP_WIDTH, height - CORNER_RADIUS * 2);
      g.fill({ color });
    },
    [width, height, color, isSelected],
  );

  return (
    <pixiContainer
      label="attribute-card"
      x={px}
      y={py}
      scale={{ x: 1 / safeScale, y: -1 / safeScale }}
      alpha={alpha}
      eventMode={interactive ? 'passive' : 'none'}
    >
      <pixiContainer x={x} y={y}>
        <pixiGraphics
          eventMode={interactive ? 'dynamic' : 'none'}
          cursor={isSelectTool ? 'move' : 'default'}
          onPointerDown={handlePointerDown}
          onRightDown={handleContextMenu}
          onRightClick={handleContextMenu}
          draw={drawCard}
        />
        <pixiText eventMode="none" text={text} style={getCardTextStyle()} x={STRIP_WIDTH + PADDING_X} y={PADDING_Y} />
      </pixiContainer>
    </pixiContainer>
  );
});
