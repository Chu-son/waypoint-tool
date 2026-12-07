/**
 * Places the attribute cards of the waypoints so that none of them overlap.
 *
 * Everything is in screen pixels with Y pointing down. Panning shifts every card alike, so positions only
 * need the zoom applied, not the pan.
 */
export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export interface AttributeCardInput extends Size {
  id: string;
  /** Where the waypoint is. */
  anchor: Point;
  /** Where the user dragged the card to (its top-left corner, from the waypoint); absent: placed automatically. */
  preferred?: Point;
}

type Rect = Size & { left: number; top: number };
/** A leader line from a waypoint to its card, with the rectangle around it. */
type Leader = Rect & { from: Point; to: Point };

/** Space kept between cards. */
const CARD_GAP = 4;
/** Half the side of the square a marker takes up. */
const MARKER_RADIUS = 9;
/** Lengths of the leader line to try, the shortest first. */
const LEADER_LENGTHS = [20, 45, 80, 125, 180];
/** How much longer a leader line may get to avoid one covered marker or one crossing. */
const CLUTTER_COST = 60;
/** Places with more clutter than this count as equally bad, which keeps dense routes fast. */
const MAX_CLUTTER = 4;

/** Directions around a waypoint, the upper right first: it wins when several places are equally good. */
const DIRECTIONS: Point[] = [1, -1, 3, -3, 0, 4, 2, -2, 0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5].map((eighths) => {
  const angle = (eighths * Math.PI) / 4;
  return { x: Math.cos(angle), y: -Math.sin(angle) };
});

/** Combines the column and the row of a grid cell into one key; more rows than any zoom level reaches. */
const CELL_KEY_STRIDE = 2 ** 26;

const overlaps = (a: Rect, b: Rect, gap: number) =>
  a.left < b.left + b.width + gap &&
  a.left + a.width + gap > b.left &&
  a.top < b.top + b.height + gap &&
  a.top + a.height + gap > b.top;

/** Which side of the line through `a` and `b` the point `p` is on (0: on the line). */
const sideOf = (a: Point, b: Point, p: Point) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));

const leadersCross = (a: Leader, b: Leader) =>
  sideOf(a.from, a.to, b.from) * sideOf(a.from, a.to, b.to) < 0 &&
  sideOf(b.from, b.to, a.from) * sideOf(b.from, b.to, a.to) < 0;

/** Whether a leader runs through a rectangle. Merely touching its edge does not count. */
function leaderEnters(leader: Leader, rect: Rect): boolean {
  if (!overlaps(leader, rect, 0)) return false;
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  const sides = [
    { x: rect.left, y: rect.top },
    { x: right, y: rect.top },
    { x: right, y: bottom },
    { x: rect.left, y: bottom },
  ].map((corner) => sideOf(leader.from, leader.to, corner));
  return sides.includes(1) && sides.includes(-1);
}

/** Rectangles by the grid cells they touch, so that a lookup does not go through all of them. */
class RectIndex<T extends Rect> {
  private cells = new Map<number, T[]>();
  constructor(private readonly cellSize: number) {}

  /** Calls `visit` with the key of each cell `rect` touches, until it returns true. */
  private someCell(rect: Rect, gap: number, visit: (key: number) => boolean): boolean {
    const size = this.cellSize;
    const right = Math.floor((rect.left + rect.width + gap) / size);
    const bottom = Math.floor((rect.top + rect.height + gap) / size);
    for (let x = Math.floor((rect.left - gap) / size); x <= right; x++) {
      for (let y = Math.floor((rect.top - gap) / size); y <= bottom; y++) {
        if (visit(x * CELL_KEY_STRIDE + y)) return true;
      }
    }
    return false;
  }

  add(rect: T) {
    this.someCell(rect, 0, (key) => {
      const cell = this.cells.get(key);
      if (cell) cell.push(rect);
      else this.cells.set(key, [rect]);
      return false;
    });
  }

  findOverlap(rect: Rect, gap: number): T | undefined {
    let hit: T | undefined;
    this.someCell(rect, gap, (key) => {
      hit = this.cells.get(key)?.find((other) => overlaps(rect, other, gap));
      return hit !== undefined;
    });
    return hit;
  }

  /** How many of the rectangles around `rect` pass `test`, counting no further than `limit`. */
  count(rect: Rect, limit: number, test: (other: T) => boolean): number {
    if (limit <= 0) return 0;
    const found = new Set<T>();
    this.someCell(
      rect,
      0,
      (key) =>
        this.cells.get(key)?.some((other) => {
          if (!found.has(other) && test(other)) found.add(other);
          return found.size >= limit;
        }) ?? false,
    );
    return found.size;
  }
}

/** How far `rect` must go along `direction` to leave `obstacle` behind. */
function distanceToClear(rect: Rect, obstacle: Rect, direction: Point): number {
  const along = (position: number, size: number, from: number, length: number, step: number) => {
    // Cosines that should be 0 come out as tiny numbers.
    if (Math.abs(step) < 1e-9) return Infinity;
    return step > 0 ? (from + length + CARD_GAP - position) / step : (position + size + CARD_GAP - from) / -step;
  };
  return Math.min(
    along(rect.left, rect.width, obstacle.left, obstacle.width, direction.x),
    along(rect.top, rect.height, obstacle.top, obstacle.height, direction.y),
  );
}

/**
 * The place nearest to `start`, in any of the directions, that is free of `placed` cards. Each step leaves one
 * card behind for good, so there always is one.
 */
function nearestFreePlace(start: Rect, placed: RectIndex<Rect>): Rect {
  let best = start;
  let bestDistance = Infinity;
  for (const direction of DIRECTIONS) {
    let distance = 0;
    while (distance < bestDistance) {
      const rect = { ...start, left: start.left + direction.x * distance, top: start.top + direction.y * distance };
      const obstacle = placed.findOverlap(rect, CARD_GAP);
      if (!obstacle) {
        best = rect;
        bestDistance = distance;
        break;
      }
      // The extra bit keeps rounding from leaving the two in touch.
      distance += distanceToClear(rect, obstacle, direction) + 0.01;
    }
  }
  return best;
}

/** The card at the end of a leader line of `length` that leaves the waypoint in `direction`. */
function cardAt({ anchor, width, height }: AttributeCardInput, direction: Point, length: number): Rect {
  const start = (from: number, step: number, size: number) => {
    const end = from + step * length;
    if (Math.abs(step) < 1e-9) return end - size / 2;
    return step > 0 ? end : end - size;
  };
  return {
    left: start(anchor.x, direction.x, width),
    top: start(anchor.y, direction.y, height),
    width,
    height,
  };
}

function leaderOf(anchor: Point, card: Rect): Leader {
  const end = leaderEnd({ x: card.left - anchor.x, y: card.top - anchor.y }, card);
  return {
    from: anchor,
    to: { x: anchor.x + end.x, y: anchor.y + end.y },
    left: anchor.x + Math.min(0, end.x),
    top: anchor.y + Math.min(0, end.y),
    width: Math.abs(end.x),
    height: Math.abs(end.y),
  };
}

/**
 * The top-left corner of each card, from its waypoint. Cards the user dragged go first and stay where they were
 * put unless two of them collide. The others take a free place near their waypoint, preferring those where the
 * card covers no marker and its leader line keeps clear of other markers, lines and cards.
 */
export function layoutAttributeCards(cards: AttributeCardInput[], markers: Point[]): Map<string, Point> {
  const placed = new RectIndex<Rect>(128);
  const leaders = new RectIndex<Leader>(128);
  const markerIndex = new RectIndex<Rect & { at: Point }>(64);
  const markerSize = MARKER_RADIUS * 2;
  markers.forEach((at) =>
    markerIndex.add({
      at,
      left: at.x - MARKER_RADIUS,
      top: at.y - MARKER_RADIUS,
      width: markerSize,
      height: markerSize,
    }),
  );

  /** Markers and lines the card would cover, and what its leader line would run through. */
  const countClutter = (anchor: Point, rect: Rect) => {
    const leader = leaderOf(anchor, rect);
    let clutter = markerIndex.count(rect, MAX_CLUTTER, (marker) => overlaps(rect, marker, 0));
    clutter += placed.count(leader, MAX_CLUTTER - clutter, (other) => leaderEnters(leader, other));
    clutter += leaders.count(leader, MAX_CLUTTER - clutter, (other) => leadersCross(leader, other));
    clutter += leaders.count(rect, MAX_CLUTTER - clutter, (other) => leaderEnters(other, rect));
    clutter += markerIndex.count(
      leader,
      MAX_CLUTTER - clutter,
      // A marker this close to the waypoint is in the way of every line.
      (marker) =>
        Math.hypot(marker.at.x - anchor.x, marker.at.y - anchor.y) > markerSize && leaderEnters(leader, marker),
    );
    return clutter;
  };

  const findPlace = (card: AttributeCardInput): Rect => {
    if (card.preferred) {
      const { anchor, preferred, width, height } = card;
      return nearestFreePlace({ left: anchor.x + preferred.x, top: anchor.y + preferred.y, width, height }, placed);
    }
    let best: Rect | null = null;
    let bestCost = Infinity;
    for (const length of LEADER_LENGTHS) {
      if (length >= bestCost) break;
      for (const direction of DIRECTIONS) {
        const rect = cardAt(card, direction, length);
        if (placed.findOverlap(rect, CARD_GAP)) continue;
        const cost = length + countClutter(card.anchor, rect) * CLUTTER_COST;
        if (cost < bestCost) {
          best = rect;
          bestCost = cost;
        }
        if (cost === length) break;
      }
    }
    return best ?? nearestFreePlace(cardAt(card, DIRECTIONS[0], LEADER_LENGTHS[0]), placed);
  };

  const result = new Map<string, Point>();
  const place = (card: AttributeCardInput) => {
    const { anchor } = card;
    const found = findPlace(card);
    // Whole pixels; the gap between cards is wide enough for the rounding.
    const offset = { x: Math.round(found.left - anchor.x), y: Math.round(found.top - anchor.y) };
    const rect = { ...found, left: anchor.x + offset.x, top: anchor.y + offset.y };
    placed.add(rect);
    leaders.add(leaderOf(anchor, rect));
    result.set(card.id, offset);
  };
  cards.filter((card) => card.preferred).forEach(place);
  cards.filter((card) => !card.preferred).forEach(place);
  return result;
}

/** The point of a card closest to its waypoint, where the leader line ends. `offset` is the card's top-left corner. */
export function leaderEnd(offset: Point, { width, height }: Size): Point {
  return {
    x: Math.min(Math.max(0, offset.x), offset.x + width),
    y: Math.min(Math.max(0, offset.y), offset.y + height),
  };
}
