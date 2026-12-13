import { describe, expect, it } from 'vitest';
import { arrangeAttributeCard, CARD_MAX_WIDTH, type MeasureCardText } from './attributeCardArrange';
import type { AttributeCardContent, CardRow } from './attributeCardContent';

const CHAR = 7;
const LINE = 16;

/** Every character 7 px wide, lines 16 px high; wrapped text breaks at any character. */
const measure: MeasureCardText = (text, _style, wrapWidth) => {
  const width = Array.from(text).length * CHAR;
  if (wrapWidth === null || width <= wrapWidth) return { width, height: LINE };
  const perLine = Math.max(1, Math.floor(wrapWidth / CHAR));
  return { width: perLine * CHAR, height: Math.ceil(Array.from(text).length / perLine) * LINE };
};

const row = (depth: number, key: string, value: string, extra: Partial<CardRow> = {}): CardRow => ({
  depth,
  key,
  values: [{ text: value, kind: 'string' }],
  ...extra,
});

function textAt(arrangement: ReturnType<typeof arrangeAttributeCard>, text: string) {
  const found = arrangement.texts.find((t) => t.text === text);
  if (!found) throw new Error(`no text "${text}"`);
  return found;
}

describe('arrangeAttributeCard', () => {
  it('lines up the values of rows at the same depth after the longest key', () => {
    const content: AttributeCardContent = { header: null, rows: [row(0, 'a', 'one'), row(0, 'longer', 'two')] };
    const card = arrangeAttributeCard(content, measure);
    expect(textAt(card, 'one').x).toBe(textAt(card, 'two').x);
    expect(textAt(card, 'one').y).toBeLessThan(textAt(card, 'two').y);
  });

  it('indents nested rows and ties them to their parent with a line', () => {
    const content: AttributeCardContent = { header: null, rows: [row(0, 'parent', ''), row(1, 'child', 'v')] };
    const card = arrangeAttributeCard(content, measure);
    expect(textAt(card, 'child').x).toBeGreaterThan(textAt(card, 'parent').x);
    expect(card.guides).toHaveLength(1);
    expect(card.guides[0].x).toBeLessThan(textAt(card, 'child').x);
  });

  it('wraps a long value and a long key inside the card instead of widening it', () => {
    const longKey = 'k'.repeat(40);
    const content: AttributeCardContent = { header: null, rows: [row(0, longKey, 'v'.repeat(80))] };
    const card = arrangeAttributeCard(content, measure);
    expect(card.width).toBeLessThanOrEqual(CARD_MAX_WIDTH);
    expect(textAt(card, longKey).wrapWidth).not.toBeNull();
    expect(textAt(card, 'v'.repeat(80)).wrapWidth).not.toBeNull();
    expect(card.height).toBeGreaterThan(LINE * 3);
  });

  it('lets an expanded card grow wider', () => {
    const content: AttributeCardContent = { header: null, rows: [row(0, 'k', 'v'.repeat(80))] };
    expect(arrangeAttributeCard(content, measure, 480).width).toBeGreaterThan(CARD_MAX_WIDTH);
  });

  it('puts the header above the rows and shortens a name that does not fit', () => {
    const name = 'n'.repeat(60);
    const content: AttributeCardContent = {
      header: { number: '12', name, group: 'route' },
      rows: [row(0, 'k', 'v')],
    };
    const card = arrangeAttributeCard(content, measure);
    expect(card.headerHeight).toBeGreaterThan(0);
    expect(textAt(card, '12').y).toBeLessThan(textAt(card, 'v').y);
    const shown = card.texts.find((t) => t.style === 'name');
    expect(shown?.text.endsWith('…')).toBe(true);
    expect(card.boxes.some((b) => b.role === 'badge')).toBe(true);
  });

  it('keeps the group in the header when there is room for it', () => {
    const content: AttributeCardContent = { header: { number: '3', name: 'A', group: 'route' }, rows: [] };
    const card = arrangeAttributeCard(content, measure);
    expect(textAt(card, 'route').x + 5 * CHAR).toBeLessThanOrEqual(card.width);
    expect(card.height).toBe(card.headerHeight);
  });

  it('draws a numbered box for a list element and a tag for a preset', () => {
    const content: AttributeCardContent = {
      header: null,
      rows: [{ depth: 1, index: 2, preset: 'small', values: [] }],
    };
    const card = arrangeAttributeCard(content, measure);
    expect(card.boxes.map((b) => b.role)).toEqual(['index', 'preset']);
    expect(textAt(card, '2').x).toBeGreaterThan(card.boxes[0].x);
  });
});
