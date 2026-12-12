import { describe, expect, it } from 'vitest';
import { DEFAULT_UI_SCALE, formatUiScale, normalizeUiScale, stepUiScale } from './uiScale';

describe('uiScale', () => {
  it('snaps a number to the nearest offered size and falls back to 100% for anything else', () => {
    expect(normalizeUiScale(1.25)).toBe(1.25);
    expect(normalizeUiScale(1.3)).toBe(1.25);
    expect(normalizeUiScale(3)).toBe(1.5);
    expect(normalizeUiScale(0.5)).toBe(0.9);
    expect(normalizeUiScale('1.5')).toBe(DEFAULT_UI_SCALE);
    expect(normalizeUiScale(Number.NaN)).toBe(DEFAULT_UI_SCALE);
    expect(normalizeUiScale(undefined)).toBe(DEFAULT_UI_SCALE);
  });

  it('steps one size up or down and stays at the ends', () => {
    expect(stepUiScale(1, 1)).toBe(1.125);
    expect(stepUiScale(1, -1)).toBe(0.9);
    expect(stepUiScale(1.5, 1)).toBe(1.5);
    expect(stepUiScale(0.9, -1)).toBe(0.9);
  });

  it('shows sizes as percentages', () => {
    expect(formatUiScale(1)).toBe('100%');
    expect(formatUiScale(1.125)).toBe('112.5%');
    expect(formatUiScale(0.9)).toBe('90%');
  });
});
