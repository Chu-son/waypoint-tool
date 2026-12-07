import { describe, it, expect } from 'vitest';
import { layoutAttributeCards, leaderEnd, type AttributeCardInput, type Point } from './attributeCardLayout';

const card = (id: string, x: number, y: number, overrides: Partial<AttributeCardInput> = {}): AttributeCardInput => ({
  id,
  anchor: { x, y },
  width: 100,
  height: 40,
  ...overrides,
});

const layout = (cards: AttributeCardInput[], markers: Point[] = cards.map((c) => c.anchor)) => {
  const offsets = layoutAttributeCards(cards, markers);
  const rects = cards.map((c) => {
    const offset = offsets.get(c.id)!;
    return { left: c.anchor.x + offset.x, top: c.anchor.y + offset.y, width: c.width, height: c.height };
  });
  return { offsets, rects };
};

type Rect = ReturnType<typeof layout>['rects'][number];

const intersects = (a: Rect, b: Rect) =>
  a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;

const overlappingPairs = (rects: Rect[]) =>
  rects.flatMap((a, i) => rects.slice(i + 1).filter((b) => intersects(a, b))).length;

const covers = (rect: Rect, p: Point) =>
  p.x > rect.left && p.x < rect.left + rect.width && p.y > rect.top && p.y < rect.top + rect.height;

describe('layoutAttributeCards', () => {
  it('puts a lone card next to its waypoint, to the upper right', () => {
    const { offsets } = layout([card('a', 500, 300)]);

    const { x, y } = offsets.get('a')!;
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(30);
    expect(y + 40).toBeLessThan(0);
    expect(y + 40).toBeGreaterThan(-30);
  });

  it('keeps cards of close waypoints apart', () => {
    const { rects } = layout([card('a', 0, 0), card('b', 5, 3), card('c', 30, -20, { height: 90 })]);

    expect(overlappingPairs(rects)).toBe(0);
  });

  it('never overlaps cards, even with many waypoints on the same spot', () => {
    const { rects } = layout(Array.from({ length: 150 }, (_, i) => card(`n${i}`, 10, 10)));

    expect(overlappingPairs(rects)).toBe(0);
  });

  it('keeps the markers uncovered where there is room', () => {
    // A vertical route and a horizontal one.
    const cards = [
      ...Array.from({ length: 6 }, (_, i) => card(`v${i}`, 0, i * -50)),
      ...Array.from({ length: 6 }, (_, i) => card(`h${i}`, 400 + i * 120, 0)),
    ];
    const { rects } = layout(cards);

    expect(overlappingPairs(rects)).toBe(0);
    expect(rects.filter((rect) => cards.some((c) => covers(rect, c.anchor)))).toEqual([]);
  });

  it('leaves a card where the user put it and moves the others out of its way', () => {
    const free = layout([card('a', 0, 0), card('b', 200, 0)]).offsets.get('a')!;
    const overA = { x: free.x - 200, y: free.y };

    const { offsets, rects } = layout([card('a', 0, 0), card('b', 200, 0, { preferred: overA })]);

    expect(offsets.get('b')).toEqual(overA);
    expect(overlappingPairs(rects)).toBe(0);
  });

  it('separates two cards the user put on the same place', () => {
    const { offsets, rects } = layout([
      card('a', 0, 0, { preferred: { x: 50, y: 50 } }),
      card('b', 10, 0, { preferred: { x: 45, y: 50 } }),
    ]);

    expect(offsets.get('a')).toEqual({ x: 50, y: 50 });
    expect(overlappingPairs(rects)).toBe(0);
  });
});

describe('leaderEnd', () => {
  const size = { width: 100, height: 40 };

  it('is the nearest point of the card', () => {
    expect(leaderEnd({ x: 20, y: -60 }, size)).toEqual({ x: 20, y: -20 });
    expect(leaderEnd({ x: -150, y: -10 }, size)).toEqual({ x: -50, y: 0 });
  });

  it('is the waypoint itself when the card covers it', () => {
    expect(leaderEnd({ x: -10, y: -10 }, size)).toEqual({ x: 0, y: 0 });
  });
});
