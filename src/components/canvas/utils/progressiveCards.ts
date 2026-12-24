/**
 * Brings what is shown a step closer to what should be shown, changing at most `budget` entries.
 *
 * Entries that should no longer be shown go at once: taking one away costs nothing. An entry that should be
 * shown differently keeps its old value until its turn comes. The ids in `first` take their turn before the
 * others, which go in the order of `target`.
 *
 * Returns `shown` itself when nothing changes, and whether entries are still left for later steps.
 */
export function advanceShownCards<T>(
  shown: ReadonlyMap<string, T>,
  target: ReadonlyMap<string, T>,
  first: Iterable<string>,
  budget: number,
): { next: ReadonlyMap<string, T>; pending: boolean } {
  const next = new Map<string, T>();
  let changed = false;
  let pending = false;
  let left = budget;
  const visit = (id: string) => {
    if (next.has(id) || !target.has(id)) return;
    const wanted = target.get(id) as T;
    const current = shown.get(id);
    if (current === wanted && shown.has(id)) {
      next.set(id, wanted);
    } else if (left > 0) {
      next.set(id, wanted);
      left--;
      changed = true;
    } else {
      pending = true;
      if (shown.has(id)) next.set(id, current as T);
    }
  };
  for (const id of first) visit(id);
  for (const id of target.keys()) visit(id);
  if (!changed && next.size !== shown.size) changed = true;
  return { next: changed ? next : shown, pending };
}
