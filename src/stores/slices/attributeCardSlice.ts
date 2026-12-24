import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import type { AttributeCardOffset } from '../../types/waypoint';
import { shallowEqual } from '../../utils/shallowChanges';

/** Which waypoints show their attribute card; the others show only their number. */
export type AttributeCardTarget = 'all' | 'selected' | 'selected_hover';

/**
 * How much the cards show: everything, their header only, or as much as the room between waypoints allows
 * (everything, the header, then only the number). Selected and expanded cards always show everything.
 */
export type AttributeCardDensity = 'full' | 'minimized' | 'auto';

export const ATTRIBUTE_CARD_DENSITIES: readonly AttributeCardDensity[] = ['full', 'minimized', 'auto'];

export function isAttributeCardDensity(value: unknown): value is AttributeCardDensity {
  return ATTRIBUTE_CARD_DENSITIES.includes(value as AttributeCardDensity);
}

export const ATTRIBUTE_CARD_TARGETS: readonly AttributeCardTarget[] = ['all', 'selected', 'selected_hover'];

export function isAttributeCardTarget(value: unknown): value is AttributeCardTarget {
  return ATTRIBUTE_CARD_TARGETS.includes(value as AttributeCardTarget);
}

export type AttributeCardSlice = {
  /**
   * Where the user dragged attribute cards to, by waypoint id. Cards without an entry are placed automatically.
   * Kept apart from the waypoints: this is how the canvas shows them, not data to export.
   */
  attributeCardOffsets: Record<string, AttributeCardOffset>;
  /** The card being dragged. The other cards stay put until it is dropped. */
  attributeCardDrag: { nodeId: string; offset: AttributeCardOffset } | null;
  /** Cards that show every row, without the limits on lists, depth and rows. Not saved. */
  expandedAttributeCardIds: string[];
  /** Waypoint under the pointer, whose card shows while the target is `selected_hover`. Not saved. */
  hoveredWaypointId: string | null;
  /** App setting. */
  attributeCardTarget: AttributeCardTarget;
  /** App setting. */
  attributeCardDensity: AttributeCardDensity;

  setAttributeCardDrag: (drag: { nodeId: string; offset: AttributeCardOffset } | null) => void;
  /** Keeps the card of a waypoint at `offset`. One undo step. */
  moveAttributeCard: (nodeId: string, offset: AttributeCardOffset) => void;
  /** Lets the cards of these waypoints be placed automatically again. One undo step; none when nothing moves. */
  resetAttributeCards: (nodeIds: string[]) => void;
  /** Same for every card. */
  resetAllAttributeCards: () => void;
  toggleAttributeCardExpanded: (nodeId: string) => void;
  setHoveredWaypointId: (nodeId: string | null) => void;
  setAttributeCardTarget: (target: AttributeCardTarget) => void;
  setAttributeCardDensity: (density: AttributeCardDensity) => void;
};

export const createAttributeCardSlice: StateCreator<AppState, [], [], AttributeCardSlice> = (set, get) => ({
  attributeCardOffsets: {},
  attributeCardDrag: null,
  expandedAttributeCardIds: [],
  hoveredWaypointId: null,
  attributeCardTarget: 'all',
  attributeCardDensity: 'auto',

  setAttributeCardDrag: (attributeCardDrag) => set({ attributeCardDrag }),

  moveAttributeCard: (nodeId, offset) => {
    const { attributeCardOffsets, nodes, pushHistorySnapshot } = get();
    if (!nodes[nodeId] || shallowEqual(attributeCardOffsets[nodeId], offset)) return;
    pushHistorySnapshot();
    set({ attributeCardOffsets: { ...attributeCardOffsets, [nodeId]: offset }, isDirty: true });
  },

  resetAttributeCards: (nodeIds) => {
    const { attributeCardOffsets } = get();
    const moved = nodeIds.filter((id) => id in attributeCardOffsets);
    if (moved.length === 0) return;
    get().pushHistorySnapshot();
    const rest = { ...attributeCardOffsets };
    moved.forEach((id) => delete rest[id]);
    set({ attributeCardOffsets: rest, isDirty: true });
  },

  resetAllAttributeCards: () => get().resetAttributeCards(Object.keys(get().attributeCardOffsets)),

  toggleAttributeCardExpanded: (nodeId) => {
    const ids = get().expandedAttributeCardIds;
    set({ expandedAttributeCardIds: ids.includes(nodeId) ? ids.filter((id) => id !== nodeId) : [...ids, nodeId] });
  },

  setHoveredWaypointId: (hoveredWaypointId) => {
    if (get().hoveredWaypointId !== hoveredWaypointId) set({ hoveredWaypointId });
  },

  setAttributeCardTarget: (attributeCardTarget) => set({ attributeCardTarget }),

  setAttributeCardDensity: (attributeCardDensity) => set({ attributeCardDensity }),
});
