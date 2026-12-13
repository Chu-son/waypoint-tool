/**
 * UI size: a factor on the root font size. Text, icons, controls and spacing are all rem-based tokens, so scaling
 * the root scales the whole interface. The PixiJS canvas draws in pixels and is not affected.
 */
export const UI_SCALES = [0.9, 1, 1.125, 1.25, 1.5] as const;

export const DEFAULT_UI_SCALE = 1;

/** One of `UI_SCALES` for `value`: the nearest one for a number, the default for anything else. */
export function normalizeUiScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_UI_SCALE;
  return UI_SCALES.reduce((best, scale) => (Math.abs(scale - value) < Math.abs(best - value) ? scale : best));
}

/** The next larger (`1`) or smaller (`-1`) UI size, staying at the largest / smallest one. */
export function stepUiScale(current: number, direction: 1 | -1): number {
  const index = UI_SCALES.indexOf(normalizeUiScale(current) as (typeof UI_SCALES)[number]);
  const next = Math.min(UI_SCALES.length - 1, Math.max(0, index + direction));
  return UI_SCALES[next];
}

/** `1.125` → `112.5%`. */
export function formatUiScale(scale: number): string {
  return `${Math.round(scale * 1000) / 10}%`;
}
