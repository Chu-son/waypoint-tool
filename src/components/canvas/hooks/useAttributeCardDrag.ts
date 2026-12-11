import { useEffect, useMemo, useRef } from 'react';
import { useAppStore } from '../../../stores/appStore';
import type { AttributeCardOffset } from '../../../types/waypoint';

type ScreenPoint = { x: number; y: number };

/** A press that moves less than this is a click: it must not pin the card where it happens to be. */
const DRAG_THRESHOLD_PX = 4;

/**
 * Dragging an attribute card. Until it is dropped the card only follows the pointer (`attributeCardDrag`), so
 * the other cards stay put and an aborted drag leaves nothing to put back. Points are in screen pixels.
 */
export function useAttributeCardDrag() {
  const drag = useRef<{ nodeId: string; from: ScreenPoint; offset: AttributeCardOffset } | null>(null);

  const actions = useMemo(() => {
    const clear = () => {
      drag.current = null;
      if (useAppStore.getState().attributeCardDrag) useAppStore.getState().setAttributeCardDrag(null);
    };
    return {
      /** `offset` is where the card is shown when it is grabbed. */
      start: (nodeId: string, offset: AttributeCardOffset, at: ScreenPoint) => {
        drag.current = { nodeId, offset, from: at };
      },
      update: (at: ScreenPoint) => {
        if (!drag.current) return;
        const { nodeId, from, offset } = drag.current;
        const dx = at.x - from.x;
        const dy = at.y - from.y;
        const { attributeCardDrag, setAttributeCardDrag } = useAppStore.getState();
        if (!attributeCardDrag && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        setAttributeCardDrag({ nodeId, offset: { x: offset.x + dx, y: offset.y + dy } });
      },
      /** Drops the card. Returns the waypoint of the card when it was clicked rather than dragged. */
      end: (): string | null => {
        const { attributeCardDrag, moveAttributeCard } = useAppStore.getState();
        const clicked = drag.current && !attributeCardDrag ? drag.current.nodeId : null;
        if (attributeCardDrag) moveAttributeCard(attributeCardDrag.nodeId, attributeCardDrag.offset);
        clear();
        return clicked;
      },
      abort: clear,
    };
  }, []);

  useEffect(() => actions.abort, [actions]);

  return actions;
}
