import type { CustomUiTheme } from '../../types/customUi';
import { applyThemeColorOverrides, themeColorVariables } from '../themePresets';
import { readableTextOn } from './accent';
import { CARBON_STYLE } from './styles/carbon';
import { FLUENT_STYLE } from './styles/fluent';
import { LINEAR_STYLE } from './styles/linear';
import { MATERIAL_STYLE } from './styles/material';
import {
  DEFAULT_DESIGN_STYLE,
  DESIGN_STYLE_IDS,
  type ColorScheme,
  type DesignPalette,
  type DesignShape,
  type DesignStyleDefinition,
  type DesignStyleId,
} from './types';

export const DESIGN_STYLES: Record<DesignStyleId, DesignStyleDefinition> = {
  carbon: CARBON_STYLE,
  linear: LINEAR_STYLE,
  fluent: FLUENT_STYLE,
  material: MATERIAL_STYLE,
};

export function isDesignStyleId(value: unknown): value is DesignStyleId {
  return typeof value === 'string' && (DESIGN_STYLE_IDS as readonly string[]).includes(value);
}

/** The CSS custom properties of the roles a DesignPalette adds to the Linear color set. */
function designColorVariables(p: DesignPalette): Record<string, string> {
  return {
    '--color-surface-group': p.surfaceGroup,
    '--color-surface-group-head': p.surfaceGroupHead,
    '--color-surface-field': p.surfaceField,
    '--color-surface-raised': p.surfaceRaised,
    '--color-surface-selected': p.surfaceSelected,
    '--color-border-strong': p.borderStrong,
    '--color-border-group': p.borderGroup,
    '--color-border-field': p.borderField,
    '--color-border-field-bottom': p.borderFieldBottom,
    '--color-selection-bar': p.selectionBar,
    '--color-border-selected': p.borderSelected,
    '--color-primary-text': p.primaryText,
    '--color-text-on-danger': readableTextOn(p.dangerBase),
    '--shadow-group': p.shadowGroup,
    '--shadow-modal': p.shadowModal,
  };
}

/** The CSS custom properties of a style's shape. The names match the @theme defaults in App.css. */
function shapeVariables(s: DesignShape): Record<string, string> {
  return {
    '--font-sans': s.fontSans,
    '--radius-control': s.radius.control,
    '--radius-button': s.radius.button,
    '--radius-group': s.radius.group,
    '--radius-modal': s.radius.modal,
    '--radius-row': s.radius.row,
    '--radius-chip': s.radius.chip,
    '--spacing-control': s.size.control,
    '--spacing-control-sm': s.size.controlSm,
    '--spacing-control-xs': s.size.controlXs,
    '--spacing-row': s.size.row,
    '--spacing-icon-sm': s.size.iconSm,
    '--spacing-icon-md': s.size.iconMd,
    '--spacing-icon-lg': s.size.iconLg,
    '--text-caption': s.text.caption,
    '--text-label': s.text.label,
    '--text-body': s.text.body,
    '--text-title': s.text.title,
    '--text-page': s.text.page,
    '--heading-weight': s.heading.weight,
    '--heading-transform': s.heading.transform,
    '--heading-tracking': s.heading.tracking,
    '--field-border-width': s.field.borderWidth,
    '--field-border-bottom-width': s.field.bottomBorderWidth,
  };
}

export interface ResolvedDesign {
  style: DesignStyleId;
  colorScheme: ColorScheme;
  variables: Record<string, string>;
}

/**
 * Resolves the CSS custom properties for a design style, color scheme and accent preset.
 * A custom UI theme can pin the style (`theme.style`); otherwise the app setting `style` is used.
 * Priority: theme.cssVariables > theme.colors > accent preset > the style's own values.
 */
export function resolveDesignVariables(style: string | undefined, theme?: CustomUiTheme): ResolvedDesign {
  const styleId: DesignStyleId = isDesignStyleId(theme?.style)
    ? theme.style
    : isDesignStyleId(style)
      ? style
      : DEFAULT_DESIGN_STYLE;
  const definition = DESIGN_STYLES[styleId];
  const presetKey = theme?.preset || 'default';
  const colorScheme: ColorScheme = theme?.colorScheme || (presetKey === 'light' ? 'light' : 'dark');

  const palette = definition.palette(colorScheme, presetKey);
  const merged = applyThemeColorOverrides(palette, theme?.colors);
  // A custom accent recolors the accent text too, unless the theme sets it separately.
  if (theme?.colors?.primaryBase) merged.primaryText = theme.colors.primaryBase;

  const variables = {
    ...themeColorVariables(merged),
    ...designColorVariables(merged),
    ...shapeVariables(definition.shape),
  };
  if (theme?.cssVariables) Object.assign(variables, theme.cssVariables);

  return { style: styleId, colorScheme, variables };
}
