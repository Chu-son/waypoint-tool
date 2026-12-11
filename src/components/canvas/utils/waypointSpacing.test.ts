import { describe, expect, it } from 'vitest';
import { medianNearestNeighbourDistance } from './waypointSpacing';

describe('medianNearestNeighbourDistance', () => {
  it('is infinite with fewer than two waypoints', () => {
    expect(medianNearestNeighbourDistance([])).toBe(Infinity);
    expect(medianNearestNeighbourDistance([{ x: 1, y: 2 }])).toBe(Infinity);
  });

  it('is the distance between two waypoints', () => {
    expect(
      medianNearestNeighbourDistance([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
      ]),
    ).toBe(5);
  });

  it('is the spacing of a row, whatever its direction and order', () => {
    const row = [3, 0, 4, 1, 2].map((i) => ({ x: 7, y: i * 2 }));
    expect(medianNearestNeighbourDistance(row)).toBe(2);
  });

  it('is not swayed by a few waypoints far off', () => {
    const row = [0, 1, 2, 3, 4].map((i) => ({ x: i, y: 0 }));
    const far = [
      { x: 100, y: 100 },
      { x: -100, y: 50 },
    ];
    expect(medianNearestNeighbourDistance([...row, ...far])).toBe(1);
  });

  it('finds the nearest neighbour even when it is far along x', () => {
    // b is nearer to a in x than c, but c is the nearest.
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 10 },
      { x: 2, y: 0 },
    ];
    expect(medianNearestNeighbourDistance(points)).toBe(2);
  });
});
