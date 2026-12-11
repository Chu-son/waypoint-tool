import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  CanvasTextMetrics,
  Rectangle,
  TextStyle,
  type Container,
  type FederatedPointerEvent,
  type Graphics,
} from 'pixi.js';
import { useAppStore } from '../../../stores/appStore';
import type { AttributeCardOffset } from '../../../types/waypoint';
import {
  CANVAS_ACCENT_COLOR,
  CANVAS_CARD_FALSE_COLOR,
  CANVAS_CARD_GUIDE_COLOR,
  CANVAS_CARD_NOTE_COLOR,
  CANVAS_CARD_NUMBER_COLOR,
  CANVAS_CARD_PRESET_TEXT_COLOR,
  CANVAS_CARD_STRING_COLOR,
  CANVAS_CARD_TRUE_COLOR,
  CANVAS_CONTRAST_COLOR,
  CANVAS_LABEL_BG,
  CANVAS_LABEL_BG_ALT,
  CANVAS_MUTED_COLOR,
} from '../canvasConstants';
import { leaderEnd } from '../utils/attributeCardLayout';
import {
  CARD_STRIP_WIDTH,
  type CardArrangement,
  type CardTextStyleName,
  type MeasureCardText,
} from '../utils/attributeCardArrange';

const FONT_FAMILY = ['Arial', 'Noto Sans JP', 'sans-serif'];
const MONO_FAMILY = ['Menlo', 'Consolas', 'DejaVu Sans Mono', 'monospace'];

/** Look of each style of text; values are in a monospace font, so that numbers line up. */
const STYLE_SPECS: Record<CardTextStyleName, { fill: number; fontWeight?: 'bold' | '500'; mono?: boolean }> = {
  number: { fill: CANVAS_CARD_NUMBER_COLOR, mono: true },
  string: { fill: CANVAS_CARD_STRING_COLOR, mono: true },
  true: { fill: CANVAS_CARD_TRUE_COLOR, mono: true },
  false: { fill: CANVAS_CARD_FALSE_COLOR, mono: true },
  unset: { fill: CANVAS_CARD_NOTE_COLOR, mono: true },
  key: { fill: CANVAS_MUTED_COLOR },
  note: { fill: CANVAS_CARD_NOTE_COLOR },
  title: { fill: CANVAS_CONTRAST_COLOR, fontWeight: '500' },
  preset: { fill: CANVAS_CARD_PRESET_TEXT_COLOR },
  index: { fill: CANVAS_MUTED_COLOR, mono: true },
  badge: { fill: CANVAS_LABEL_BG, fontWeight: 'bold', mono: true },
  name: { fill: CANVAS_CONTRAST_COLOR, fontWeight: 'bold' },
  group: { fill: CANVAS_MUTED_COLOR },
};

const styleCache = new Map<string, TextStyle>();

/** The shared style of a text, created when first used. Wrapped texts get one per wrap width. */
function cardTextStyle(name: CardTextStyleName, wrapWidth: number | null): TextStyle {
  const key = `${name}:${wrapWidth ?? ''}`;
  let style = styleCache.get(key);
  if (!style) {
    const spec = STYLE_SPECS[name];
    style = new TextStyle({
      fill: spec.fill,
      fontSize: spec.mono ? 11 : 12,
      fontFamily: spec.mono ? MONO_FAMILY : FONT_FAMILY,
      fontWeight: spec.fontWeight ?? 'normal',
      lineHeight: 16,
      ...(wrapWidth !== null ? { wordWrap: true, wordWrapWidth: wrapWidth, breakWords: true } : {}),
    });
    styleCache.set(key, style);
  }
  return style;
}

/** Size of a text on a card, as PixiJS draws it. */
export const measureCardText: MeasureCardText = (text, style, wrapWidth) => {
  const { width, height } = CanvasTextMetrics.measureText(text, cardTextStyle(style, wrapWidth));
  return { width: Math.ceil(width), height: Math.ceil(height) };
};

const CORNER_RADIUS = 5;
const PRESET_TAG_ALPHA = 0.25;
const HEADER_ALPHA = 0.18;
/** Length of the dashes and gaps of the outline of a card shown only while hovered. */
const DASH = 4;

/** Outline of a `width` × `height` box in dashes. */
function dashedRect(g: Graphics, width: number, height: number) {
  const edges: [number, number, number, number][] = [
    [0, 0, width, 0],
    [width, 0, width, height],
    [width, height, 0, height],
    [0, height, 0, 0],
  ];
  edges.forEach(([x1, y1, x2, y2]) => {
    const length = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 0; d < length; d += DASH * 2) {
      const t1 = d / length;
      const t2 = Math.min(d + DASH, length) / length;
      g.moveTo(x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1);
      g.lineTo(x1 + (x2 - x1) * t2, y1 + (y2 - y1) * t2);
    }
  });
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
  /** Kept, with what it has drawn, but not shown (while zooming). */
  hidden: boolean;
}

/**
 * What a card or a leader line covers, in the screen pixels of its container, so that PixiJS skips drawing it
 * while it is off screen without measuring it every frame. The margin takes in the outline and the line width.
 */
function cullAreaOf(left: number, top: number, width: number, height: number) {
  const margin = 4;
  return new Rectangle(left - margin, top - margin, width + margin * 2, height + margin * 2);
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
  hidden,
}: PlacementProps) {
  const { x, y } = useShownOffset(nodeId, offsetX, offsetY);
  const cullArea = useMemo(() => {
    const end = leaderEnd({ x, y }, { width, height });
    return cullAreaOf(Math.min(0, end.x), Math.min(0, end.y), Math.abs(end.x), Math.abs(end.y));
  }, [x, y, width, height]);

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
    <pixiContainer
      x={px}
      y={py}
      scale={{ x: 1 / safeScale, y: -1 / safeScale }}
      alpha={alpha}
      visible={!hidden}
      cullable
      cullArea={cullArea}
      cullableChildren={false}
    >
      <pixiGraphics eventMode="none" draw={drawLine} />
    </pixiContainer>
  );
});

interface AttributeCardProps extends PlacementProps {
  /** What the card shows and where; its size is `width` × `height`. */
  arrangement: CardArrangement;
  /** Shown only while the pointer is over its waypoint: drawn with a dashed outline. */
  isHoverPreview: boolean;
  /** False when the canvas may not pick the waypoint: pointer events pass through to what lies below. */
  interactive: boolean;
  isSelectTool: boolean;
  onPointerDown: (e: FederatedPointerEvent, nodeId: string, offset: AttributeCardOffset) => void;
  onContextMenu?: (e: FederatedPointerEvent, nodeId: string) => void;
  /** The pointer came onto (`true`) or left the card. */
  onHover: (nodeId: string, entered: boolean) => void;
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
  hidden,
  arrangement,
  isHoverPreview,
  interactive,
  isSelectTool,
  onPointerDown,
  onContextMenu,
  onHover,
}: AttributeCardProps) {
  const { x, y } = useShownOffset(nodeId, offsetX, offsetY);
  const cullArea = useMemo(() => cullAreaOf(x, y, width, height), [x, y, width, height]);
  const handlePointerOver = useCallback(() => onHover(nodeId, true), [nodeId, onHover]);
  const handlePointerOut = useCallback(() => onHover(nodeId, false), [nodeId, onHover]);
  // A card taken away under the pointer gets no pointerout.
  useEffect(() => handlePointerOut, [handlePointerOut]);

  // Drawn once into a texture: a card holds tens of texts, and a thousand cards would cost every frame.
  const cardRef = useRef<Container>(null);
  useEffect(() => {
    const card = cardRef.current;
    card?.cacheAsTexture?.(true);
    return () => card?.cacheAsTexture?.(false);
  }, []);
  useEffect(() => {
    cardRef.current?.updateCacheTexture?.();
  }, [arrangement, width, height, color, isSelected, isHoverPreview]);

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
      const { headerHeight, boxes, guides } = arrangement;
      g.clear();
      if (isHoverPreview) {
        g.rect(0, 0, width, height);
        g.fill({ color: CANVAS_LABEL_BG, alpha: 0.85 });
        dashedRect(g, width, height);
        g.stroke({ width: 1, color: edge });
      } else {
        g.roundRect(0, 0, width, height, CORNER_RADIUS);
        g.fill({ color: CANVAS_LABEL_BG, alpha: 0.92 });
      }
      if (headerHeight > 0) {
        // The header band takes the top corners of the card.
        g.roundRect(0, 0, width, headerHeight + CORNER_RADIUS, CORNER_RADIUS);
        g.fill({ color, alpha: HEADER_ALPHA });
        g.rect(0, headerHeight, width, CORNER_RADIUS);
        g.fill({ color: CANVAS_LABEL_BG });
        g.moveTo(0, headerHeight);
        g.lineTo(width, headerHeight);
        g.stroke({ width: 1, color, alpha: 0.4 });
      } else {
        g.rect(0, CORNER_RADIUS, CARD_STRIP_WIDTH, height - CORNER_RADIUS * 2);
        g.fill({ color });
      }
      guides.forEach(({ x: gx, y1, y2 }) => {
        g.moveTo(gx, y1);
        g.lineTo(gx, y2);
      });
      if (guides.length > 0) g.stroke({ width: 1, color: CANVAS_CARD_GUIDE_COLOR });
      boxes.forEach((box) => {
        g.roundRect(box.x, box.y, box.width, box.height, 3);
        if (box.role === 'badge') g.fill({ color });
        else if (box.role === 'preset') g.fill({ color: CANVAS_ACCENT_COLOR, alpha: PRESET_TAG_ALPHA });
        else g.fill({ color: CANVAS_LABEL_BG_ALT });
      });
      if (!isHoverPreview) {
        g.roundRect(0, 0, width, height, CORNER_RADIUS);
        g.stroke({ width: isSelected ? 2 : 1, color: edge });
      }
    },
    [arrangement, width, height, color, isSelected, isHoverPreview],
  );

  return (
    <pixiContainer
      label="attribute-card"
      x={px}
      y={py}
      scale={{ x: 1 / safeScale, y: -1 / safeScale }}
      alpha={alpha}
      visible={!hidden}
      cullable
      cullArea={cullArea}
      cullableChildren={false}
      eventMode={interactive && !hidden ? 'passive' : 'none'}
    >
      <pixiContainer ref={cardRef} x={x} y={y}>
        <pixiGraphics
          eventMode={interactive ? 'dynamic' : 'none'}
          cursor={isSelectTool ? 'move' : 'default'}
          onPointerDown={handlePointerDown}
          onRightDown={handleContextMenu}
          onRightClick={handleContextMenu}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
          draw={drawCard}
        />
        {arrangement.texts.map((t, i) => (
          <pixiText
            key={i}
            eventMode="none"
            text={t.text}
            style={cardTextStyle(t.style, t.wrapWidth)}
            x={t.x}
            y={t.y}
          />
        ))}
      </pixiContainer>
    </pixiContainer>
  );
});

/** Top-left corner of a number badge from its waypoint, in screen pixels with Y pointing down. */
export const BADGE_OFFSET = { x: 8, y: -22 } as const;
export const BADGE_HEIGHT = 14;
const BADGE_PAD_X = 4;

/** Width of the badge of `number`, in screen pixels. */
export function badgeWidth(number: string): number {
  return measureCardText(number, 'index', null).width + BADGE_PAD_X * 2;
}

interface WaypointNumberBadgeProps {
  px: number;
  py: number;
  safeScale: number;
  number: string;
  /** Color of the waypoint. */
  color: number;
  alpha: number;
}

/** The number of a waypoint beside its marker, standing in for a card that is not shown. */
export const WaypointNumberBadge = memo(function WaypointNumberBadge({
  px,
  py,
  safeScale,
  number,
  color,
  alpha,
}: WaypointNumberBadgeProps) {
  const width = badgeWidth(number);
  const cullArea = useMemo(() => cullAreaOf(BADGE_OFFSET.x, BADGE_OFFSET.y, width, BADGE_HEIGHT), [width]);
  const draw = useCallback(
    (g: Graphics) => {
      g.clear();
      g.roundRect(0, 0, width, BADGE_HEIGHT, 3);
      g.fill({ color: CANVAS_LABEL_BG, alpha: 0.9 });
      g.stroke({ width: 1, color });
    },
    [width, color],
  );
  return (
    <pixiContainer
      x={px}
      y={py}
      scale={{ x: 1 / safeScale, y: -1 / safeScale }}
      alpha={alpha}
      eventMode="none"
      cullable
      cullArea={cullArea}
      cullableChildren={false}
    >
      <pixiContainer x={BADGE_OFFSET.x} y={BADGE_OFFSET.y}>
        <pixiGraphics draw={draw} />
        <pixiText text={number} style={cardTextStyle('index', null)} x={BADGE_PAD_X} y={-1} />
      </pixiContainer>
    </pixiContainer>
  );
});
