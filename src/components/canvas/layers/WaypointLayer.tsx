import { memo, useCallback, useMemo, type ReactElement } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { FederatedPointerEvent, Graphics } from 'pixi.js';
import { layoutAttributeCards } from '../utils/attributeCardLayout';
import { AttributeCard, AttributeCardLeader, measureAttributeCard } from './AttributeCard';
import { getActiveWaypointIds, getNodesAfterInsertionTarget } from '../../../utils/treeUtils';
import {
  effectiveWaypointFlags,
  flagsOf,
  isWaypointCanvasSelectable,
  isWaypointDrawn,
} from '../../../utils/waypointFlags';
import { quaternionToYaw } from '../../../utils/transformUtils';
import { resolveWithDefaults, summarizeValue } from '../../../utils/optionValues';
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

interface WaypointLayerProps {
  scale: number;
  lockedWaypointId: string | null;
  onNodePointerDown: NodePointerHandler;
  onNodeHandlePointerDown: NodePointerHandler;
  /** `offset` is where the pressed card is shown, from its waypoint. */
  onCardPointerDown: (e: FederatedPointerEvent, nodeId: string, offset: AttributeCardOffset) => void;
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

  const afterNodeIds = useMemo(() => {
    return getNodesAfterInsertionTarget(rootNodeIds, nodes, insertionTarget);
  }, [rootNodeIds, nodes, insertionTarget]);

  const renderableNodes = useMemo(() => {
    const result: {
      node: WaypointNode;
      parentIsGenerator: boolean;
      /** Number on the route; null for a suppressed waypoint, which has none. */
      globalIndex: number | null;
      exclusion: Exclusion;
      selectable: boolean;
    }[] = [];
    const view = { highlightExcluded, allowSelectingSuppressed };
    const flags = effectiveWaypointFlags(rootNodeIds, nodes);
    const routeIndex = new Map(getActiveWaypointIds(rootNodeIds, nodes).map((id, i) => [id, i]));

    function traverse(id: string, isUnderGenerator: boolean) {
      const node = nodes[id];
      if (!node) return;
      const isGen = isUnderGenerator || node.type === 'generator';
      if (node.children_ids && node.children_ids.length > 0) {
        node.children_ids.forEach((cid) => traverse(cid, isGen));
      } else if (node.type === 'manual' && node.transform) {
        const nodeFlags = flagsOf(flags, id);
        if (!isWaypointDrawn(nodeFlags, view)) return;
        result.push({
          node,
          parentIsGenerator: isGen,
          globalIndex: routeIndex.get(id) ?? null,
          exclusion: nodeFlags.suppressed ? 'suppressed' : nodeFlags.hidden ? 'hidden' : null,
          selectable: isWaypointCanvasSelectable(nodeFlags, view),
        });
      }
    }

    rootNodeIds.forEach((id) => traverse(id, false));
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

    return renderableNodes.map(({ node, parentIsGenerator, globalIndex, exclusion, selectable }) => {
      const isSelected = selected.has(node.id);

      let isReferenced = false;
      const rootIdx = rootIndex.get(node.id);
      if (rootIdx !== undefined) {
        isReferenced = waypointInputKeys.some((key) => pluginInteractionData[key] === rootIdx);
      }

      const transform = node.transform!;
      const { qx, qy, qz, qw } = transform;
      const yaw = quaternionToYaw(transform);
      const px = isFinite(transform.x) ? transform.x : 0;
      const py = isFinite(transform.y) ? transform.y : 0;

      const lines: string[] = [];
      if (showProperties && visibleAttributes.length > 0) {
        if (visibleAttributes.includes('index')) {
          lines.push(`Index: [${globalIndex === null ? '—' : globalIndex + indexStartIndex}]`);
        }
        if (visibleAttributes.includes('transform')) {
          lines.push(
            `Transform:\n  x: ${transform.x.toFixed(3)}, y: ${transform.y.toFixed(3)}, z: ${(transform.z ?? 0).toFixed(3)}\n  yaw: ${yaw.toFixed(3)}\n  qx: ${qx.toFixed(3)}, qy: ${qy.toFixed(3)}, qz: ${qz.toFixed(3)}, qw: ${qw.toFixed(3)}`,
          );
        }
        const optionKeys = visibleAttributes.filter((attr) => attr.startsWith('options.'));
        optionKeys.forEach((attr) => {
          const key = attr.split('.')[1];
          const optDef = optionsSchema?.options?.find((o) => o.name === key);
          const val = optDef ? resolveWithDefaults(optDef, node.options?.[key]) : node.options?.[key];
          if (val !== undefined && val !== '') {
            const displayLabel = optDef?.label || key;
            const summary = optDef ? summarizeValue(optDef, val) : String(val);
            lines.push(`${displayLabel}: ${summary}`);
          }
        });
      }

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
        lines,
      };
    });
  }, [
    renderableNodes,
    selectedNodeIds,
    rootNodeIds,
    activePluginId,
    plugins,
    pluginInteractionData,
    showProperties,
    visibleAttributes,
    indexStartIndex,
    optionsSchema,
    afterNodeIds,
  ]);

  const safeScale = Math.max(scale, 0.001);

  /** Text and size of each card, by waypoint id. They do not depend on the zoom. */
  const cardContents = useMemo(() => {
    const contents = new Map<string, { text: string; width: number; height: number }>();
    items.forEach(({ node, lines }) => {
      if (lines.length === 0 || resolvedStyleMap.get(node.id)?.labelVisible === false) return;
      const text = lines.join('\n');
      contents.set(node.id, { text, ...measureAttributeCard(text) });
    });
    return contents;
  }, [items, resolvedStyleMap]);

  const cardOffsets = useMemo(() => {
    if (cardContents.size === 0) return new Map<string, AttributeCardOffset>();
    const toScreen = ({ px, py }: { px: number; py: number }) => ({ x: px * safeScale, y: -py * safeScale });
    const cards = items.flatMap((item) => {
      const content = cardContents.get(item.node.id);
      if (!content) return [];
      const { width, height } = content;
      const id = item.node.id;
      return [{ id, anchor: toScreen(item), width, height, preferred: attributeCardOffsets[id] }];
    });
    return layoutAttributeCards(cards, items.map(toScreen));
  }, [items, cardContents, safeScale, attributeCardOffsets]);

  const leaders: ReactElement[] = [];
  const selectedLeaders: ReactElement[] = [];
  const markers: ReactElement[] = [];
  const cards: ReactElement[] = [];

  items.forEach(
    ({ node, parentIsGenerator, isSelected, isReferenced, isAfter, exclusion, selectable, yaw, px, py }) => {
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

      const content = cardContents.get(node.id);
      const offset = cardOffsets.get(node.id);
      if (!content || !offset) return;
      const placement = {
        nodeId: node.id,
        px,
        py,
        safeScale,
        offsetX: offset.x,
        offsetY: offset.y,
        width: content.width,
        height: content.height,
        color,
        alpha,
        isSelected,
      };
      (isSelected ? selectedLeaders : leaders).push(<AttributeCardLeader key={node.id} {...placement} />);
      cards.push(
        <AttributeCard
          key={node.id}
          {...placement}
          text={content.text}
          interactive={selectable}
          isSelectTool={activeTool === 'select'}
          onPointerDown={onCardPointerDown}
          onContextMenu={onNodeContextMenu}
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
