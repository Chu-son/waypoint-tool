import { StateCreator } from 'zustand';
import type { AppState } from '../appStore';
import type { AttributeCardOffset } from '../../types/waypoint';
import { shallowEqual } from '../../utils/shallowChanges';

export type AttributeCardSlice = {
  /**
   * Where the user dragged attribute cards to, by waypoint id. Cards without an entry are placed automatically.
   * Kept apart from the waypoints: this is how the canvas shows them, not data to export.
   */
  attributeCardOffsets: Record<string, AttributeCardOffset>;
  /** The card being dragged. The other cards stay put until it is dropped. */
  attributeCardDrag: { nodeId: string; offset: AttributeCardOffset } | null;

  setAttributeCardDrag: (drag: { nodeId: string; offset: AttributeCardOffset } | null) => void;
  /** Keeps the card of a waypoint at `offset`. One undo step. */
  moveAttributeCard: (nodeId: string, offset: AttributeCardOffset) => void;
  /** Lets the card of a waypoint be placed automatically again. One undo step. */
  resetAttributeCard: (nodeId: string) => void;
};

export const createAttributeCardSlice: StateCreator<AppState, [], [], AttributeCardSlice> = (set, get) => ({
  attributeCardOffsets: {},
  attributeCardDrag: null,

  setAttributeCardDrag: (attributeCardDrag) => set({ attributeCardDrag }),

  moveAttributeCard: (nodeId, offset) => {
    const { attributeCardOffsets, nodes, pushHistorySnapshot } = get();
    if (!nodes[nodeId] || shallowEqual(attributeCardOffsets[nodeId], offset)) return;
    pushHistorySnapshot();
    set({ attributeCardOffsets: { ...attributeCardOffsets, [nodeId]: offset }, isDirty: true });
  },

  resetAttributeCard: (nodeId) => {
    const { [nodeId]: previous, ...rest } = get().attributeCardOffsets;
    if (!previous) return;
    get().pushHistorySnapshot();
    set({ attributeCardOffsets: rest, isDirty: true });
  },
});
