import { describe, it, expect } from 'vitest';
import { clampFillValue, isMapEditSubTool, normalizeMapEditPalette } from './mapEditTools';

describe('normalizeMapEditPalette', () => {
  it.each([
    ['a file without a palette', undefined, [null, null]],
    ['not a list', { 0: 10 }, [null, null]],
    ['two values', [0, 128], [0, 128]],
    ['an empty slot', [null, 64], [null, 64]],
    ['values out of range or fractional', [300, 12.6], [255, 13]],
    ['things that are not numbers', ['12', NaN], [null, null]],
    ['a short list', [7], [7, null]],
    ['extra entries', [1, 2, 3], [1, 2]],
  ])('reads %s', (_, raw, expected) => {
    expect(normalizeMapEditPalette(raw)).toEqual(expected);
  });
});

describe('clampFillValue', () => {
  it.each([
    [-1, 0],
    [0, 0],
    [127.5, 128],
    [255, 255],
    [256, 255],
  ])('stores %d as %d', (value, stored) => {
    expect(clampFillValue(value)).toBe(stored);
  });
});

describe('isMapEditSubTool', () => {
  it.each([
    ['select', true],
    ['freehand', true],
    ['brush', false],
    [undefined, false],
  ])('%s → %s', (value, expected) => {
    expect(isMapEditSubTool(value)).toBe(expected);
  });
});
