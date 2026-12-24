/**
 * Typical distance between waypoints: the median of the distance from each waypoint to its nearest neighbour.
 * The median, not the mean, so that a few far-off or stacked waypoints do not decide it.
 *
 * Returns Infinity with fewer than two points: a lone waypoint has room for anything.
 */
export function medianNearestNeighbourDistance(points: ReadonlyArray<{ x: number; y: number }>): number {
  if (points.length < 2) return Infinity;
  // Sorted by x, the search for a neighbour stops once the gap in x alone is larger than the nearest so far.
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const nearest = sorted.map((p, i) => {
    let best = Infinity;
    for (let j = i + 1; j < sorted.length && sorted[j].x - p.x < best; j++) {
      best = Math.min(best, Math.hypot(sorted[j].x - p.x, sorted[j].y - p.y));
    }
    for (let j = i - 1; j >= 0 && p.x - sorted[j].x < best; j--) {
      best = Math.min(best, Math.hypot(sorted[j].x - p.x, sorted[j].y - p.y));
    }
    return best;
  });
  nearest.sort((a, b) => a - b);
  const mid = nearest.length >> 1;
  return nearest.length % 2 === 1 ? nearest[mid] : (nearest[mid - 1] + nearest[mid]) / 2;
}
