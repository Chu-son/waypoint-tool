import { THEME_PRESETS, LIGHT_ACCENT_HOVERS, darkenHex, resolveAccentKey } from '../themePresets';
import type { ColorScheme, DesignPalette } from './types';

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h =
    m[1].length === 3
      ? m[1]
          .split('')
          .map((c) => c + c)
          .join('')
      : m[1];
  const n = parseInt(h, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** `#rrggbb` with an alpha, as an rgba() string. Returns the input unchanged if it is not a hex color. */
export function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = parseHex(hex);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})` : hex;
}

function luminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two hex colors (1 if either is not a hex color). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return 1;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Of a light and a dark text color, the one that reads better on `background`. */
export function readableTextOn(background: string, light = '#ffffff', dark = '#0a0a0a'): string {
  return contrastRatio(background, light) >= contrastRatio(background, dark) ? light : dark;
}

/**
 * Swaps a style's own accent for one of the shared accent presets. Surfaces stay as they are; roles that used the
 * style's accent (the focus outline, the selection bar) follow the new one, and text on the accent stays readable.
 */
export function withAccent(palette: DesignPalette, scheme: ColorScheme, accentKey: string): DesignPalette {
  // 'default' and its aliases ('dark', 'light') keep the style's own accent.
  const key = resolveAccentKey(accentKey);
  const preset = THEME_PRESETS[key];
  if (key === 'default' || !preset) return palette;

  const primaryBase = preset.primaryBase;
  const lightHover = LIGHT_ACCENT_HOVERS[key] || darkenHex(primaryBase);
  const primaryHover = scheme === 'light' ? lightHover : preset.primaryHover;
  // On dark surfaces the lighter hover shade reads better as text; on light ones the darker one does.
  const primaryText = scheme === 'light' ? lightHover : preset.primaryHover;

  const follow = (value: string) =>
    value === palette.primaryBase ? primaryBase : value === palette.primaryText ? primaryText : value;

  return {
    ...palette,
    primaryBase,
    primaryHover,
    primaryText,
    borderFocus: follow(palette.borderFocus),
    selectionBar: follow(palette.selectionBar),
    textInverse: readableTextOn(primaryBase),
  };
}
