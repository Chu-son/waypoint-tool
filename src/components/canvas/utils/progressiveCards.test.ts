import { describe, expect, it } from 'vitest';
import { advanceShownCards } from './progressiveCards';

const map = (entries: Record<string, string>) => new Map(Object.entries(entries));

describe('advanceShownCards', () => {
  it('shows new cards a few at a time, in order, until all are shown', () => {
    const target = map({ a: 'A', b: 'B', c: 'C' });

    const first = advanceShownCards(new Map(), target, [], 2);
    expect([...first.next.keys()]).toEqual(['a', 'b']);
    expect(first.pending).toBe(true);

    const second = advanceShownCards(first.next, target, [], 2);
    expect(second.next).toEqual(target);
    expect(second.pending).toBe(false);
  });

  it('shows the cards asked for first before the others', () => {
    const { next } = advanceShownCards(new Map(), map({ a: 'A', b: 'B', c: 'C' }), ['c'], 1);
    expect([...next.keys()]).toEqual(['c']);
  });

  it('keeps showing the old card until the new one gets its turn', () => {
    const { next, pending } = advanceShownCards(map({ a: 'A1', b: 'B1' }), map({ a: 'A2', b: 'B2' }), [], 1);
    expect(next).toEqual(map({ a: 'A2', b: 'B1' }));
    expect(pending).toBe(true);
  });

  it('takes away cards no longer wanted at once, whatever the budget', () => {
    const { next, pending } = advanceShownCards(map({ a: 'A', b: 'B', c: 'C' }), map({ b: 'B' }), [], 0);
    expect(next).toEqual(map({ b: 'B' }));
    expect(pending).toBe(false);
  });

  it('returns what is shown, unchanged, when it is already what should be shown', () => {
    const shown = map({ a: 'A' });
    expect(advanceShownCards(shown, map({ a: 'A' }), ['a'], 5).next).toBe(shown);
  });
});
