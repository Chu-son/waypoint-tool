import type { AttributeCardContent, CardTextKind } from './attributeCardContent';
import type { Size } from './attributeCardLayout';

/** Every style of text on a card. */
export type CardTextStyleName =
  | CardTextKind
  /** Name of the kind of a union value. */
  | 'title'
  /** Text on a preset tag. */
  | 'preset'
  /** Number of a list element. */
  | 'index'
  /** Route number in the header. */
  | 'badge'
  | 'name'
  | 'group';

/** Size of `text` in `style`, wrapped at `wrapWidth` when given. */
export type MeasureCardText = (text: string, style: CardTextStyleName, wrapWidth: number | null) => Size;

export interface CardText {
  x: number;
  y: number;
  text: string;
  style: CardTextStyleName;
  wrapWidth: number | null;
}

export interface CardBox {
  x: number;
  y: number;
  width: number;
  height: number;
  role: 'preset' | 'index' | 'badge';
}

/** Vertical line that ties nested rows to the row above them. */
export interface CardGuide {
  x: number;
  y1: number;
  y2: number;
}

export interface CardArrangement extends Size {
  /** 0 when the card has no header. */
  headerHeight: number;
  texts: CardText[];
  boxes: CardBox[];
  guides: CardGuide[];
}

export const CARD_MAX_WIDTH = 320;
export const EXPANDED_CARD_MAX_WIDTH = 480;
/** Strip on the left edge of a card without header, in the color of the waypoint. */
export const CARD_STRIP_WIDTH = 3;
const MIN_WIDTH = 48;
const PAD_X = 9;
const PAD_TOP = 6;
const PAD_BOTTOM = 7;
const ROW_GAP = 3;
const LINE_HEIGHT = 16;
const INDENT = 14;
const BOX_HEIGHT = 16;
const INDEX_WIDTH = 16;
const INDEX_GAP = 6;
const KEY_MAX_WIDTH = 120;
const KEY_GAP = 10;
const SPAN_GAP = 5;
const TAG_PAD = 5;
const TAG_GAP = 6;
const TITLE_GAP = 8;
const HEADER_HEIGHT = 22;
const HEADER_GAP = 7;

/** `text` cut and ended with "…" so that it is at most `width` wide. */
function fit(text: string, style: CardTextStyleName, width: number, measure: MeasureCardText): string {
  if (measure(text, style, null).width <= width) return text;
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(chars.slice(0, mid).join('') + '…', style, null).width <= width) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('') + '…';
}

/** Width of the key column of each row: the widest key among the rows at the same depth under the same parent. */
function keyColumns(content: AttributeCardContent, measure: MeasureCardText): number[] {
  const runOfRow: number[] = [];
  const runWidth: number[] = [];
  /** Run open at each depth. */
  const open: number[] = [];
  content.rows.forEach((row, i) => {
    open.length = Math.min(open.length, row.depth + 1);
    if (open[row.depth] === undefined) {
      open[row.depth] = runWidth.length;
      runWidth.push(0);
    }
    const run = open[row.depth];
    runOfRow[i] = run;
    if (row.key !== undefined) {
      runWidth[run] = Math.max(runWidth[run], Math.min(KEY_MAX_WIDTH, measure(row.key, 'key', null).width));
    }
  });
  return runOfRow.map((run) => runWidth[run]);
}

/** Where everything on a card goes, in pixels from its top-left corner. */
export function arrangeAttributeCard(
  content: AttributeCardContent,
  measure: MeasureCardText,
  maxWidth = CARD_MAX_WIDTH,
): CardArrangement {
  const texts: CardText[] = [];
  const boxes: CardBox[] = [];
  const guides: CardGuide[] = [];
  const left = PAD_X + (content.header ? 0 : CARD_STRIP_WIDTH);
  const innerRight = maxWidth - PAD_X;
  const keyWidths = keyColumns(content, measure);
  const headerHeight = content.header ? HEADER_HEIGHT : 0;

  let y = headerHeight + PAD_TOP;
  let right = 0;
  content.rows.forEach((row, i) => {
    const top = y;
    let bottom = top + LINE_HEIGHT;
    let x = left + row.depth * INDENT;
    const place = (text: string, style: CardTextStyleName, at: number, lineTop: number, wrapWidth: number | null) => {
      const size = measure(text, style, wrapWidth);
      texts.push({ x: at, y: lineTop, text, style, wrapWidth });
      bottom = Math.max(bottom, lineTop + size.height);
      right = Math.max(right, at + size.width);
      return size;
    };

    if (row.index !== undefined) {
      boxes.push({ x, y: top, width: INDEX_WIDTH, height: BOX_HEIGHT, role: 'index' });
      const size = measure(String(row.index), 'index', null);
      texts.push({
        x: x + (INDEX_WIDTH - size.width) / 2,
        y: top,
        text: String(row.index),
        style: 'index',
        wrapWidth: null,
      });
      x += INDEX_WIDTH + INDEX_GAP;
    }
    if (row.key !== undefined) {
      const width = keyWidths[i];
      place(row.key, 'key', x, top, width);
      x += width + KEY_GAP;
    }
    if (row.preset !== undefined) {
      const size = measure(row.preset, 'preset', null);
      const width = Math.min(size.width, innerRight - x - TAG_PAD * 2);
      const label = fit(row.preset, 'preset', Math.max(width, 0), measure);
      boxes.push({ x, y: top, width: width + TAG_PAD * 2, height: BOX_HEIGHT, role: 'preset' });
      texts.push({ x: x + TAG_PAD, y: top, text: label, style: 'preset', wrapWidth: null });
      right = Math.max(right, x + width + TAG_PAD * 2);
      x += width + TAG_PAD * 2 + TAG_GAP;
    }
    if (row.title !== undefined) {
      const size = place(row.title, 'title', x, top, Math.max(innerRight - x, 1));
      x += Math.min(size.width, innerRight - x) + TITLE_GAP;
    }

    // Values flow from left to right and go on to the next line when the line is full.
    const start = Math.min(x, innerRight - 24);
    let lineTop = top;
    let lineBottom = top + LINE_HEIGHT;
    x = start;
    row.values.forEach((span) => {
      const isComma = span.text === ',';
      if (isComma) x -= SPAN_GAP - 1;
      const natural = measure(span.text, span.kind, null);
      if (x > start && x + natural.width > innerRight) {
        x = start;
        lineTop = lineBottom;
      }
      const wrap = natural.width > innerRight - x ? innerRight - x : null;
      const size = place(span.text, span.kind, x, lineTop, wrap);
      lineBottom = Math.max(lineBottom, lineTop + size.height);
      x += Math.min(size.width, innerRight - x) + SPAN_GAP;
    });

    if (row.depth > 0) {
      const gx = left + (row.depth - 1) * INDENT + INDEX_WIDTH / 2;
      guides.push({ x: gx, y1: top - ROW_GAP, y2: bottom });
    }
    y = bottom + ROW_GAP;
  });

  let width = Math.max(MIN_WIDTH, right + PAD_X);
  if (content.header) {
    const { number, name, group } = content.header;
    const badge = number !== null ? measure(number, 'badge', null).width + TAG_PAD * 2 : 0;
    const nameWidth = name !== null ? measure(name, 'name', null).width : 0;
    const groupWidth = group !== null ? measure(group, 'group', null).width : 0;
    const natural =
      PAD_X * 2 +
      badge +
      (badge && nameWidth ? HEADER_GAP : 0) +
      nameWidth +
      (groupWidth ? HEADER_GAP * 2 + groupWidth : 0);
    width = Math.min(maxWidth, Math.max(width, natural));

    const textTop = (HEADER_HEIGHT - LINE_HEIGHT) / 2;
    let x = PAD_X;
    if (number !== null) {
      boxes.push({ x, y: textTop, width: badge, height: BOX_HEIGHT, role: 'badge' });
      texts.push({ x: x + TAG_PAD, y: textTop, text: number, style: 'badge', wrapWidth: null });
      x += badge + HEADER_GAP;
    }
    const end = width - PAD_X;
    if (name !== null) {
      // The group gives way to the name: it gets what is left, if anything.
      const shown = fit(name, 'name', end - x, measure);
      texts.push({ x, y: textTop, text: shown, style: 'name', wrapWidth: null });
      x += measure(shown, 'name', null).width + HEADER_GAP * 2;
    }
    if (group !== null && end - x > 24) {
      const shown = fit(group, 'group', end - x, measure);
      const groupShown = measure(shown, 'group', null).width;
      texts.push({ x: end - groupShown, y: textTop, text: shown, style: 'group', wrapWidth: null });
    }
  }

  const height = content.rows.length > 0 ? y - ROW_GAP + PAD_BOTTOM : headerHeight;
  return { width: Math.ceil(width), height: Math.ceil(height), headerHeight, texts, boxes, guides };
}
