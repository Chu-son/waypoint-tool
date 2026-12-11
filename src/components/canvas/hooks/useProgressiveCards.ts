import { useLayoutEffect, useRef, useState } from 'react';
import { advanceShownCards } from '../utils/progressiveCards';

/**
 * What of `target` to draw now. Drawing a card for the first time (its texts and its texture) is slow, so a
 * thousand at once would hold up the canvas for seconds: cards come in `perFrame` at a time, one batch per
 * frame, `first` before the others. The first batch after `target` changes comes before the next paint, so a
 * few cards show at once.
 */
export function useProgressiveCards<T>(
  target: ReadonlyMap<string, T>,
  first: ReadonlySet<string>,
  perFrame: number,
): ReadonlyMap<string, T> {
  const [shown, setShown] = useState<ReadonlyMap<string, T>>(() => new Map());
  const syncedFor = useRef<ReadonlyMap<string, T> | null>(null);

  useLayoutEffect(() => {
    const { next } = advanceShownCards(shown, target, first, perFrame);
    if (next === shown) return;
    if (syncedFor.current !== target) {
      syncedFor.current = target;
      setShown(next);
      return;
    }
    const frame = requestAnimationFrame(() => setShown(next));
    return () => cancelAnimationFrame(frame);
  }, [shown, target, first, perFrame]);

  return shown;
}
