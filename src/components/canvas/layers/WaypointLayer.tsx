import { memo, useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { FederatedPointerEvent, Graphics } from 'pixi.js';
import { useT } from '../../../hooks/useT';
import type { Translate } from '../../../utils/i18n/translate';
import { waypointDisplayName } from '../../../utils/waypointName';
import { layoutAttributeCards } from '../utils/attributeCardLayout';
import { medianNearestNeighbourDistance } from '../utils/waypointSpacing';
import { useProgressiveCards } from '../hooks/useProgressiveCards';
import { buildAttributeCardContent, type AttributeCardContent } from '../utils/attributeCardContent';
import {
  arrangeAttributeCard,
  CARD_MAX_WIDTH,
  EXPANDED_CARD_MAX_WIDTH,
  type CardArrangement,
} from '../utils/attributeCardArrange';
import {
  AttributeCard,
  AttributeCardLeader,
  BADGE_HEIGHT,
  BADGE_OFFSET,
  badgeWidth,
  measureCardText,
  WaypointNumberBadge,
} from './AttributeCard';
import { getActiveWaypointIds, getNodesAfterInsertionTarget } from '../../../utils/treeUtils';
import {
  effectiveWaypointFlags,
  flagsOf,
  isWaypointCanvasSelectable,
  isWaypointDrawn,
} from '../../../utils/waypointFlags';
import { quaternionToYaw } from '../../../utils/transformUtils';
import { resolveOptionsSchema } from '../../../utils/optionSchema';
import {
  CANVAS_ACCENT_COLOR,
  CANVAS_ACCENT_HOVER_COLOR,
  CANVAS_CONTRAST_COLOR,
  CANVAS_HIDDEN_WAYPOINT_COLOR,
  CANVAS_HIT_AREA_COLOR,
  CANVAS_SUPPRESSED_WAYPOINT_COLOR,
  WAYPOINT_COLORS,
} from '../canvasConstants';
import {
  parseColorSafe,
  resolveWaypointConditionalStyle,
  ResolvedWaypointStyle,
} from '../../../utils/conditionalStyles';
import { AttributeCardOffset, WaypointNode, WaypointShape } from '../../../types/store';

function drawWaypointShape(g: any, shape: WaypointShape, s: number) {
  if (shape === 'circle') {
    g.circle(0, 0, 6 * s);
    g.fill();
    g.stroke();
    // +X 進行方向ノッチ
    g.moveTo(5 * s, -3 * s);
    g.lineTo(10 * s, 0);
    g.lineTo(5 * s, 3 * s);
    g.fill();
    g.stroke();
  } else if (shape === 'square') {
    g.rect(-5 * s, -5 * s, 10 * s, 10 * s);
    g.fill();
    g.stroke();
    // +X 進行方向ノッチ
    g.moveTo(5 * s, -3 * s);
    g.lineTo(10 * s, 0);
    g.lineTo(5 * s, 3 * s);
    g.fill();
    g.stroke();
  } else if (shape === 'diamond') {
    g.moveTo(8 * s, 0);
    g.lineTo(0, 6 * s);
    g.lineTo(-8 * s, 0);
    g.lineTo(0, -6 * s);
    g.closePath();
    g.fill();
    g.stroke();
    // +X 進行方向ポインター
    g.moveTo(8 * s, -2 * s);
    g.lineTo(12 * s, 0);
    g.lineTo(8 * s, 2 * s);
    g.fill();
    g.stroke();
  } else if (shape === 'star') {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 9 * s : 4 * s;
      const angle = (i * Math.PI) / 5;
      pts.push([r * Math.cos(angle), r * Math.sin(angle)]);
    }
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      g.lineTo(pts[i][0], pts[i][1]);
    }
    g.closePath();
    g.fill();
    g.stroke();
  } else {
    // Default Arrow
    g.moveTo(10 * s, 0);
    g.lineTo(-5 * s, 5 * s);
    g.lineTo(-5 * s, -5 * s);
    g.lineTo(10 * s, 0);
    g.fill();
    g.stroke();
    g.circle(0, 0, 3 * s);
    g.fill();
  }
}

type NodePointerHandler = (e: FederatedPointerEvent, nodeId: string) => void;

/** Why a waypoint is set apart: left out of the route, or not drawn (shown only while highlighted). */
type Exclusion = 'suppressed' | 'hidden' | null;

/** Opacity of a suppressed waypoint, normally and while View > Highlight is on. */
const SUPPRESSED_ALPHA = 0.3;
const SUPPRESSED_HIGHLIGHT_ALPHA = 0.6;
/** Opacity of a hidden waypoint, which is drawn only while highlighted. */
const HIDDEN_HIGHLIGHT_ALPHA = 0.45;

/** A ring of `dashes` arcs around the marker, so that set-apart waypoints are easy to find. */
function drawExclusionRing(g: Graphics, color: number, dashes: number, radius: number, width: number) {
  const step = (2 * Math.PI) / (dashes * 2);
  for (let i = 0; i < dashes * 2; i += 2) {
    const start = i * step;
    g.moveTo(radius * Math.cos(start), radius * Math.sin(start));
    g.arc(0, 0, radius, start, start + step);
  }
  g.stroke({ width, color, alpha: 0.95 });
}

/** How much a card shows: everything, its header only, or only the number of its waypoint. */
type CardLevel = 'detail' | 'header' | 'badge';

/**
 * Room between waypoints on screen (the typical distance to the nearest one, in pixels) from which cards show
 * everything, and their header only, while the density is `auto`: about the width of a card, and of a header.
 */
const DETAIL_MIN_SPACING_PX = 160;
const HEADER_MIN_SPACING_PX = 60;

/** How long the zoom must rest before the cards are laid out again for it; until then most are hidden. */
export const ZOOM_SETTLE_MS = 150;
/**
 * Most focused cards (selected, or showing every row) that keep showing, and follow the zoom, while zooming.
 * With more, they are hidden like the others: following the zoom costs about as much per card as laying out.
 */
export const MAX_FOCUSED_CARDS = 20;
/** Cards drawn for the first time, or redrawn, per frame; see `useProgressiveCards`. */
const CARDS_PER_FRAME = 40;

/** A card reduced to its header, with the count of the attributes it leaves out; null when it has no header. */
function headerOnly(content: AttributeCardContent, number: string | null, t: Translate): AttributeCardContent | null {
  const name = content.header?.name ?? null;
  if (number === null && name === null) return null;
  const attributes = content.rows.filter((row) => row.depth === 0).length;
  const group = attributes > 0 ? t('canvas.card.attributeCount', { count: attributes }) : null;
  return { header: { number, name, group }, rows: [] };
}

interface WaypointLayerProps {
  scale: number;
  lockedWaypointId: string | null;
  onNodePointerDown: NodePointerHandler;
  onNodeHandlePointerDown: NodePointerHandler;
  /** `offset` is where the pressed card is shown, from its waypoint. */
  onCardPointerDown: (e: FederatedPointerEvent, nodeId: string, offset: AttributeCardOffset) => void;
  /** The pointer came onto (`true`) or left a card. */
  onCardHover: (nodeId: string, entered: boolean) => void;
  onNodeContextMenu?: NodePointerHandler;
}

/**
 * Waypoints (manual root nodes and children of generator nodes) and their attribute cards. Each waypoint and
 * each card is its own memoized component, so dragging one redraws only what changed; pass stable callbacks
 * to keep it that way.
 */
export const WaypointLayer = memo(function WaypointLayer({
  scale,
  lockedWaypointId,
  onNodePointerDown,
  onNodeHandlePointerDown,
  onCardPointerDown,
  onCardHover,
  onNodeContextMenu,
}: WaypointLayerProps) {
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const insertionTarget = useAppStore((state) => state.insertionTarget);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const activeTool = useAppStore((state) => state.activeTool);
  const plugins = useAppStore((state) => state.plugins);
  const activePluginId = useAppStore((state) => state.activePluginId);
  const pluginInteractionData = useAppStore((state) => state.pluginInteractionData);
  const visibleAttributes = useAppStore((state) => state.visibleAttributes);
  const rawOptionsSchema = useAppStore((state) => state.optionsSchema);
  // ラベル表示・条件付き書式の評価は ref を解決した実効スキーマで行う。
  const optionsSchema = resolveOptionsSchema(rawOptionsSchema);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);
  const showProperties = useAppStore((state) => state.showProperties);
  const conditionalStyles = useAppStore((state) => state.conditionalStyles);
  const conditionalStylesEnabled = useAppStore((state) => state.conditionalStylesEnabled);
  const highlightExcluded = useAppStore((state) => state.highlightExcludedWaypoints);
  const allowSelectingSuppressed = useAppStore((state) => state.allowSelectingSuppressed);
  const attributeCardOffsets = useAppStore((state) => state.attributeCardOffsets);
  const expandedCardIds = useAppStore((state) => state.expandedAttributeCardIds);
  const hoveredWaypointId = useAppStore((state) => state.hoveredWaypointId);
  const attributeCardTarget = useAppStore((state) => state.attributeCardTarget);
  const cardDensity = useAppStore((state) => state.attributeCardDensity);
  // In the deps of the card cache: card text is rebuilt only when the language changes.
  const t = useT();

  const afterNodeIds = useMemo(() => {
    return getNodesAfterInsertionTarget(rootNodeIds, nodes, insertionTarget);
  }, [rootNodeIds, nodes, insertionTarget]);

  const renderableNodes = useMemo(() => {
    const result: {
      node: WaypointNode;
      parentIsGenerator: boolean;
      /** Number on the route; null for a suppressed waypoint, which has none. */
      globalIndex: number | null;
      /** Name of the nearest group or generator around the waypoint. */
      groupName: string | null;
      exclusion: Exclusion;
      selectable: boolean;
    }[] = [];
    const view = { highlightExcluded, allowSelectingSuppressed };
    const flags = effectiveWaypointFlags(rootNodeIds, nodes);
    const routeIndex = new Map(getActiveWaypointIds(rootNodeIds, nodes).map((id, i) => [id, i]));

    function traverse(id: string, isUnderGenerator: boolean, groupName: string | null) {
      const node = nodes[id];
      if (!node) return;
      const isGen = isUnderGenerator || node.type === 'generator';
      if (node.children_ids && node.children_ids.length > 0) {
        node.children_ids.forEach((cid) => traverse(cid, isGen, node.name || groupName));
      } else if (node.type === 'manual' && node.transform) {
        const nodeFlags = flagsOf(flags, id);
        if (!isWaypointDrawn(nodeFlags, view)) return;
        result.push({
          node,
          parentIsGenerator: isGen,
          globalIndex: routeIndex.get(id) ?? null,
          groupName,
          exclusion: nodeFlags.suppressed ? 'suppressed' : nodeFlags.hidden ? 'hidden' : null,
          selectable: isWaypointCanvasSelectable(nodeFlags, view),
        });
      }
    }

    rootNodeIds.forEach((id) => traverse(id, false, null));
    return result;
  }, [rootNodeIds, nodes, highlightExcluded, allowSelectingSuppressed]);

  // 条件付き書式のメモ化キャッシュ（ノード・ルール・スキーマ変更時のみ再計算）
  const resolvedStyleMap = useMemo(() => {
    const map = new Map<string, ResolvedWaypointStyle>();
    if (!conditionalStylesEnabled || !conditionalStyles || conditionalStyles.length === 0) {
      return map;
    }
    renderableNodes.forEach(({ node, globalIndex }) => {
      // Rules can test the route number, which a suppressed waypoint does not have.
      if (globalIndex === null) return;
      const style = resolveWaypointConditionalStyle(node, conditionalStyles, conditionalStylesEnabled, optionsSchema, {
        index: globalIndex,
      });
      if (style) {
        map.set(node.id, style);
      }
    });
    return map;
  }, [renderableNodes, conditionalStyles, conditionalStylesEnabled, optionsSchema]);

  // 選択状態・座標・属性ラベル行など、描画とラベル重なり判定の両方で使う値をまとめて1回だけ計算する
  const items = useMemo(() => {
    const selected = new Set(selectedNodeIds);
    // indexOf と同じく、最初に現れた位置
    const rootIndex = new Map<string, number>();
    rootNodeIds.forEach((id, i) => {
      if (!rootIndex.has(id)) rootIndex.set(id, i);
    });
    const activePlugin = activePluginId ? plugins[activePluginId] : null;
    const waypointInputKeys =
      activePlugin?.manifest?.inputs?.filter((inp) => inp.type === 'waypoint')?.map((inp) => inp.name || inp.id) || [];

    return renderableNodes.map(({ node, parentIsGenerator, globalIndex, groupName, exclusion, selectable }) => {
      const isSelected = selected.has(node.id);

      let isReferenced = false;
      const rootIdx = rootIndex.get(node.id);
      if (rootIdx !== undefined) {
        isReferenced = waypointInputKeys.some((key) => pluginInteractionData[key] === rootIdx);
      }

      const transform = node.transform!;
      const yaw = quaternionToYaw(transform);
      const px = isFinite(transform.x) ? transform.x : 0;
      const py = isFinite(transform.y) ? transform.y : 0;
      const number = globalIndex === null ? null : String(globalIndex + indexStartIndex);

      const isAfter = afterNodeIds.has(node.id);
      return {
        node,
        parentIsGenerator,
        isSelected,
        isReferenced,
        isAfter,
        exclusion,
        selectable,
        yaw,
        px,
        py,
        number,
        groupName,
      };
    });
  }, [
    renderableNodes,
    selectedNodeIds,
    rootNodeIds,
    activePluginId,
    plugins,
    pluginInteractionData,
    indexStartIndex,
    afterNodeIds,
  ]);

  const safeScale = Math.max(scale, 0.001);

  // The zoom the cards were last laid out at. Laying out a thousand cards, and moving them, takes long enough
  // to make zooming stutter: while the zoom changes, only the focused cards follow it, and the others are
  // hidden until it rests.
  const [settledScale, setSettledScale] = useState(safeScale);
  useEffect(() => {
    if (settledScale === safeScale) return;
    const timer = setTimeout(() => setSettledScale(safeScale), ZOOM_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [safeScale, settledScale]);
  const isZooming = settledScale !== safeScale;

  // Typical distance between waypoints in metres; only the zoom changes the room they have on screen.
  const spacing = useMemo(
    () => (cardDensity === 'auto' ? medianNearestNeighbourDistance(items.map(({ px, py }) => ({ x: px, y: py }))) : 0),
    [cardDensity, items],
  );
  const roomPx = spacing * settledScale;
  const densityLevel: CardLevel =
    cardDensity === 'full'
      ? 'detail'
      : cardDensity === 'minimized'
        ? 'header'
        : roomPx >= DETAIL_MIN_SPACING_PX
          ? 'detail'
          : roomPx >= HEADER_MIN_SPACING_PX
            ? 'header'
            : 'badge';

  // Arranged cards by waypoint id, kept while the waypoint and the way its card is shown stay the same.
  const arrangementCache = useMemo(
    () => new Map<string, { node: WaypointNode; key: string; arrangement: CardArrangement }>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new cache whenever what the cards show changes
    [visibleAttributes, optionsSchema, t],
  );

  /** The card of a waypoint, arranged; null when it has none. */
  const arrangeCard = useCallback(
    (item: (typeof items)[number], level: 'detail' | 'header', isExpanded: boolean): CardArrangement | null => {
      const { node, number, groupName } = item;
      const key = `${level}|${isExpanded}|${number}|${groupName}`;
      const cached = arrangementCache.get(node.id);
      if (cached && cached.node === node && cached.key === key) return cached.arrangement;
      const content = buildAttributeCardContent({
        transform: node.transform!,
        options: node.options,
        visibleAttributes,
        schema: optionsSchema,
        header: { number, name: waypointDisplayName(node), group: groupName },
        expanded: isExpanded,
        t,
      });
      const shownContent = content && level === 'header' ? headerOnly(content, number, t) : content;
      if (!shownContent) return null;
      const arrangement = arrangeAttributeCard(
        shownContent,
        measureCardText,
        isExpanded ? EXPANDED_CARD_MAX_WIDTH : CARD_MAX_WIDTH,
      );
      arrangementCache.set(node.id, { node, key, arrangement });
      return arrangement;
    },
    [arrangementCache, visibleAttributes, optionsSchema, t],
  );

  /**
   * What each waypoint shows besides its marker: a card, or only its number. The card shown only while its
   * waypoint is hovered is left out, so that hovering does not move the other cards.
   */
  const shown = useMemo(() => {
    const cards = new Map<string, CardArrangement>();
    const badgeIds: string[] = [];
    if (!showProperties || visibleAttributes.length === 0) return { cards, badgeIds };
    const expanded = new Set(expandedCardIds);
    items.forEach((item) => {
      const { node, isSelected, number } = item;
      if (resolvedStyleMap.get(node.id)?.labelVisible === false) return;
      const isExpanded = expanded.has(node.id);
      const level =
        attributeCardTarget !== 'all' && !isSelected ? 'badge' : isSelected || isExpanded ? 'detail' : densityLevel;
      const arrangement = level === 'badge' ? null : arrangeCard(item, level, isExpanded);
      if (arrangement) cards.set(node.id, arrangement);
      else if (number !== null) badgeIds.push(node.id);
    });
    return { cards, badgeIds };
  }, [
    items,
    resolvedStyleMap,
    showProperties,
    visibleAttributes,
    expandedCardIds,
    attributeCardTarget,
    densityLevel,
    arrangeCard,
  ]);

  const toScreen = useCallback(
    ({ px, py }: { px: number; py: number }) => ({ x: px * safeScale, y: -py * safeScale }),
    [safeScale],
  );
  const toSettledScreen = useCallback(
    ({ px, py }: { px: number; py: number }) => ({ x: px * settledScale, y: -py * settledScale }),
    [settledScale],
  );

  /**
   * Cards the user is looking at: those of the selection and those showing every row. They are laid out
   * first, among themselves, so that they stay put when the zoom rests and the others are laid out around them.
   * None when there are too many to follow the zoom.
   */
  const focusIds = useMemo(() => {
    const ids = new Set<string>();
    items.forEach(({ node, isSelected }) => {
      if (isSelected && shown.cards.has(node.id)) ids.add(node.id);
    });
    expandedCardIds.forEach((id) => {
      if (shown.cards.has(id)) ids.add(id);
    });
    return ids.size <= MAX_FOCUSED_CARDS ? ids : new Set<string>();
  }, [items, expandedCardIds, shown]);

  const layoutFocus = useCallback(
    (project: (item: { px: number; py: number }) => { x: number; y: number }) => {
      if (focusIds.size === 0) return new Map<string, AttributeCardOffset>();
      const cards = items.flatMap((item) => {
        const arrangement = shown.cards.get(item.node.id);
        if (!arrangement || !focusIds.has(item.node.id)) return [];
        const { width, height } = arrangement;
        const id = item.node.id;
        return [{ id, anchor: project(item), width, height, preferred: attributeCardOffsets[id] }];
      });
      return layoutAttributeCards(cards, items.map(project));
    },
    [focusIds, items, shown, attributeCardOffsets],
  );
  const settledFocusOffsets = useMemo(() => layoutFocus(toSettledScreen), [layoutFocus, toSettledScreen]);
  const liveFocusOffsets = useMemo(
    () => (isZooming ? layoutFocus(toScreen) : settledFocusOffsets),
    [isZooming, layoutFocus, toScreen, settledFocusOffsets],
  );

  const cardOffsets = useMemo(() => {
    if (shown.cards.size === 0) return new Map<string, AttributeCardOffset>();
    const cards = items.flatMap((item) => {
      const arrangement = shown.cards.get(item.node.id);
      if (!arrangement) return [];
      const { width, height } = arrangement;
      const id = item.node.id;
      const preferred = settledFocusOffsets.get(id) ?? attributeCardOffsets[id];
      return [{ id, anchor: toSettledScreen(item), width, height, preferred }];
    });
    // The focused cards go first, where they were laid out among themselves.
    cards.sort((a, b) => Number(settledFocusOffsets.has(b.id)) - Number(settledFocusOffsets.has(a.id)));
    return layoutAttributeCards(cards, items.map(toSettledScreen));
  }, [items, shown, toSettledScreen, attributeCardOffsets, settledFocusOffsets]);

  /** The card of the hovered waypoint, placed around the cards already there (while zooming, the focused ones). */
  const hoverCard = useMemo(() => {
    if (attributeCardTarget !== 'selected_hover' || !hoveredWaypointId || shown.cards.has(hoveredWaypointId))
      return null;
    if (!showProperties || visibleAttributes.length === 0) return null;
    const item = items.find((i) => i.node.id === hoveredWaypointId);
    if (!item || resolvedStyleMap.get(item.node.id)?.labelVisible === false) return null;
    const isExpanded = expandedCardIds.includes(item.node.id);
    const arrangement = arrangeCard(item, 'detail', isExpanded);
    if (!arrangement) return null;
    const placedOffsets = isZooming ? liveFocusOffsets : cardOffsets;
    const placed = items.flatMap((other) => {
      const offset = placedOffsets.get(other.node.id);
      const card = shown.cards.get(other.node.id);
      if (!offset || !card) return [];
      return [
        { id: other.node.id, anchor: toScreen(other), width: card.width, height: card.height, preferred: offset },
      ];
    });
    const id = item.node.id;
    const hovered = {
      id,
      anchor: toScreen(item),
      width: arrangement.width,
      height: arrangement.height,
      preferred: attributeCardOffsets[id],
    };
    const offset = layoutAttributeCards([...placed, hovered], items.map(toScreen)).get(id);
    return offset ? { id, arrangement, offset } : null;
  }, [
    attributeCardTarget,
    hoveredWaypointId,
    shown,
    showProperties,
    visibleAttributes,
    items,
    resolvedStyleMap,
    expandedCardIds,
    arrangeCard,
    isZooming,
    liveFocusOffsets,
    cardOffsets,
    toScreen,
    attributeCardOffsets,
  ]);

  // The cards drawn so far: new and changed ones come in a few per frame, the focused ones first.
  const drawnCards = useProgressiveCards(shown.cards, focusIds, CARDS_PER_FRAME);

  /** Numbers shown beside markers, leaving out those that would cover another; also for cards not drawn yet. */
  const badges = useMemo(() => {
    const kept = new Set<string>();
    const ids = [...shown.badgeIds, ...[...shown.cards.keys()].filter((id) => !drawnCards.has(id))];
    if (ids.length === 0) return kept;
    const byId = new Map(items.map((item) => [item.node.id, item]));
    const taken: { x: number; y: number; width: number }[] = [];
    ids.forEach((id) => {
      const item = byId.get(id);
      if (!item || item.number === null) return;
      const anchor = toSettledScreen(item);
      const box = { x: anchor.x + BADGE_OFFSET.x, y: anchor.y + BADGE_OFFSET.y, width: badgeWidth(item.number) };
      const overlaps = taken.some(
        (t) => box.x < t.x + t.width && t.x < box.x + box.width && Math.abs(box.y - t.y) < BADGE_HEIGHT,
      );
      if (overlaps) return;
      taken.push(box);
      kept.add(id);
    });
    return kept;
  }, [shown, drawnCards, items, toSettledScreen]);

  const leaders: ReactElement[] = [];
  const selectedLeaders: ReactElement[] = [];
  const markers: ReactElement[] = [];
  const cards: ReactElement[] = [];
  const numberBadges: ReactElement[] = [];

  items.forEach(
    ({ node, parentIsGenerator, isSelected, isReferenced, isAfter, exclusion, selectable, yaw, px, py, number }) => {
      const condStyle = resolvedStyleMap.get(node.id);

      const base = parentIsGenerator ? WAYPOINT_COLORS.generated : WAYPOINT_COLORS.manual;
      let baseColor: number = base.stroke;
      let baseFill: number = base.fill;

      if (condStyle?.color) {
        baseColor = parseColorSafe(condStyle.color, baseColor);
        baseFill = condStyle.fillColor ? parseColorSafe(condStyle.fillColor, baseColor) : baseColor;
      } else if (condStyle?.fillColor) {
        baseFill = parseColorSafe(condStyle.fillColor, baseFill);
      }

      const isLocked = lockedWaypointId === node.id;
      const stateColors = isLocked
        ? WAYPOINT_COLORS.locked
        : isReferenced
          ? WAYPOINT_COLORS.referenced
          : isAfter
            ? WAYPOINT_COLORS.afterInsertion
            : null;
      const color = stateColors ? stateColors.stroke : baseColor;

      const itemScale = condStyle?.scale ?? 1.0;
      const itemOpacity = condStyle?.opacity ?? 1.0;
      const alpha =
        exclusion === 'suppressed'
          ? highlightExcluded
            ? SUPPRESSED_HIGHLIGHT_ALPHA
            : SUPPRESSED_ALPHA
          : exclusion === 'hidden'
            ? HIDDEN_HIGHLIGHT_ALPHA
            : isAfter
              ? 0.35
              : itemOpacity;

      markers.push(
        <WaypointMarker
          key={node.id}
          nodeId={node.id}
          px={px}
          py={py}
          yaw={yaw}
          alpha={alpha}
          exclusionRing={highlightExcluded ? exclusion : null}
          interactive={selectable}
          safeScale={safeScale}
          itemScale={itemScale}
          shape={condStyle?.shape || 'default'}
          isSelected={isSelected}
          normalColor={color}
          normalFill={stateColors ? stateColors.fill : baseFill}
          isSelectTool={activeTool === 'select'}
          onNodePointerDown={onNodePointerDown}
          onNodeHandlePointerDown={onNodeHandlePointerDown}
          onNodeContextMenu={onNodeContextMenu}
        />,
      );

      const isHoverPreview = hoverCard?.id === node.id;
      // Focused and hovered cards follow the zoom; the others keep where they were and hide while zooming.
      const followsZoom = isHoverPreview || focusIds.has(node.id);
      const arrangement = isHoverPreview ? hoverCard.arrangement : drawnCards.get(node.id);
      const offset = isHoverPreview
        ? hoverCard.offset
        : (followsZoom && isZooming ? liveFocusOffsets : cardOffsets).get(node.id);
      if (!arrangement || !offset) {
        if (badges.has(node.id)) {
          numberBadges.push(
            <WaypointNumberBadge
              key={node.id}
              px={px}
              py={py}
              safeScale={safeScale}
              number={number!}
              color={color}
              alpha={alpha}
            />,
          );
        }
        return;
      }
      const placement = {
        nodeId: node.id,
        px,
        py,
        safeScale: followsZoom ? safeScale : settledScale,
        hidden: isZooming && !followsZoom,
        offsetX: offset.x,
        offsetY: offset.y,
        width: arrangement.width,
        height: arrangement.height,
        color,
        alpha,
        isSelected,
      };
      (isSelected || isHoverPreview ? selectedLeaders : leaders).push(
        <AttributeCardLeader key={node.id} {...placement} />,
      );
      cards.push(
        <AttributeCard
          key={node.id}
          {...placement}
          arrangement={arrangement}
          isHoverPreview={isHoverPreview}
          interactive={selectable}
          isSelectTool={activeTool === 'select'}
          onPointerDown={onCardPointerDown}
          onContextMenu={onNodeContextMenu}
          onHover={onCardHover}
        />,
      );
    },
  );

  // Cards lie above all markers; the leader lines run below them. Those of the selection lie on top, so that
  // they can be followed even where the cards are crowded.
  return (
    <>
      {leaders}
      {markers}
      {numberBadges}
      {cards}
      {selectedLeaders}
    </>
  );
});

interface WaypointMarkerProps {
  nodeId: string;
  px: number;
  py: number;
  yaw: number;
  alpha: number;
  /** Ring drawn at full opacity around the marker (View > Highlight); null for none. */
  exclusionRing: Exclusion;
  /** False when the canvas may not pick the waypoint: pointer events pass through to what lies below. */
  interactive: boolean;
  safeScale: number;
  itemScale: number;
  shape: WaypointShape;
  isSelected: boolean;
  normalColor: number;
  normalFill: number;
  isSelectTool: boolean;
  onNodePointerDown: NodePointerHandler;
  onNodeHandlePointerDown: NodePointerHandler;
  onNodeContextMenu?: NodePointerHandler;
}

const SELECTED_COLOR = CANVAS_ACCENT_COLOR;
const SELECTED_FILL = CANVAS_ACCENT_HOVER_COLOR;

/** One waypoint: its marker, and the heading handle while selected. */
const WaypointMarker = memo(function WaypointMarker({
  nodeId,
  px,
  py,
  yaw,
  alpha,
  exclusionRing,
  interactive,
  safeScale,
  itemScale,
  shape,
  isSelected,
  normalColor,
  normalFill,
  isSelectTool,
  onNodePointerDown,
  onNodeHandlePointerDown,
  onNodeContextMenu,
}: WaypointMarkerProps) {
  const handlePointerDown = useCallback(
    (e: FederatedPointerEvent) => {
      if (e.button === 2) {
        e.stopPropagation();
        onNodeContextMenu?.(e, nodeId);
      } else {
        onNodePointerDown(e, nodeId);
      }
    },
    [nodeId, onNodePointerDown, onNodeContextMenu],
  );
  const handleContextMenu = useCallback(
    (e: FederatedPointerEvent) => {
      e.stopPropagation();
      onNodeContextMenu?.(e, nodeId);
    },
    [nodeId, onNodeContextMenu],
  );
  const handleHeadingPointerDown = useCallback(
    (e: FederatedPointerEvent) => onNodeHandlePointerDown(e, nodeId),
    [nodeId, onNodeHandlePointerDown],
  );

  const drawMarker = useCallback(
    (g: Graphics) => {
      g.clear();
      g.strokeStyle = { width: 2 / safeScale, color: isSelected ? SELECTED_COLOR : normalColor };
      g.fillStyle = { color: isSelected ? SELECTED_FILL : normalFill, alpha: 0.8 };
      drawWaypointShape(g, shape, itemScale / safeScale);
    },
    [safeScale, isSelected, normalColor, normalFill, shape, itemScale],
  );

  const drawHeadingHandle = useCallback(
    (g: Graphics) => {
      g.clear();
      g.fillStyle = { color: CANVAS_HIT_AREA_COLOR, alpha: 0.001 };
      g.circle(0, 0, 15 / safeScale);
      g.fill();

      g.strokeStyle = { width: 1.5 / safeScale, color: CANVAS_ACCENT_COLOR };
      g.fillStyle = { color: CANVAS_CONTRAST_COLOR, alpha: 0.9 };
      g.circle(0, 0, 4 / safeScale);
      g.fill();
      g.stroke();

      g.moveTo(-15 / safeScale, 0);
      g.lineTo(-4 / safeScale, 0);
      g.stroke();
    },
    [safeScale],
  );

  const drawRing = useCallback(
    (g: Graphics) => {
      g.clear();
      if (exclusionRing === null) return;
      const radius = (14 * Math.max(1.0, itemScale)) / safeScale;
      if (exclusionRing === 'suppressed') {
        drawExclusionRing(g, CANVAS_SUPPRESSED_WAYPOINT_COLOR, 8, radius, 2 / safeScale);
      } else {
        drawExclusionRing(g, CANVAS_HIDDEN_WAYPOINT_COLOR, 16, radius, 1.5 / safeScale);
      }
    },
    [exclusionRing, itemScale, safeScale],
  );

  const cursor = isSelectTool ? 'pointer' : 'default';
  const eventMode = interactive ? 'dynamic' : 'none';

  return (
    <>
      {/* Drawn apart from the marker so that it keeps full opacity while the marker is dimmed. */}
      {exclusionRing !== null && (
        <pixiContainer x={px} y={py} rotation={yaw}>
          <pixiGraphics eventMode="none" draw={drawRing} />
        </pixiContainer>
      )}
      <pixiContainer x={px} y={py} rotation={yaw} alpha={alpha}>
        <pixiGraphics
          eventMode={eventMode}
          cursor={cursor}
          onPointerDown={handlePointerDown}
          onRightDown={handleContextMenu}
          onRightClick={handleContextMenu}
          draw={drawMarker}
        />

        {isSelected && isSelectTool && (
          <pixiGraphics
            x={(25 * Math.max(1.0, itemScale)) / safeScale}
            y={0}
            eventMode="dynamic"
            cursor="grab"
            onPointerDown={handleHeadingPointerDown}
            draw={drawHeadingHandle}
          />
        )}
      </pixiContainer>
    </>
  );
});
