import type { ThemeColorSet } from '../themePresets';

/** The design styles a user can pick. The first is the default. */
export const DESIGN_STYLE_IDS = ['carbon', 'linear', 'fluent', 'material'] as const;
export type DesignStyleId = (typeof DESIGN_STYLE_IDS)[number];
export const DEFAULT_DESIGN_STYLE: DesignStyleId = 'carbon';

export type ColorScheme = 'dark' | 'light';

/**
 * Every color of a style for one color scheme. Extends the Linear color set with the roles that tell groups,
 * fields and selections apart; how a style draws those (a border, a step in the surface, a bar) is up to its values.
 */
export interface DesignPalette extends ThemeColorSet {
  /** Background of a group card (an inspector section, a settings section). */
  surfaceGroup: string;
  /** Background of a group's heading band. */
  surfaceGroupHead: string;
  /** Background of an input field. */
  surfaceField: string;
  /** Background of things that float over a panel: menus, popovers, floating toolbars. */
  surfaceRaised: string;
  /** Background of a selected row or tab. */
  surfaceSelected: string;
  /** A clearly visible line, for outlines that must read at a glance. */
  borderStrong: string;
  /** Outline of a group card. May be transparent when the style separates groups by surface alone. */
  borderGroup: string;
  /** Outline of an input field (all sides). */
  borderField: string;
  /** Bottom edge of an input field, so underline styles can stress it. */
  borderFieldBottom: string;
  /** Bar on the leading edge of a selected row. May be transparent. */
  selectionBar: string;
  /** Outline of a selected row. May be transparent. */
  borderSelected: string;
  /** The accent used for text, icons and thin lines, readable on the panel surface. */
  primaryText: string;
  shadowGroup: string;
  shadowModal: string;
}

/** Shape, density and type of a style. Lengths are in rem so the UI size setting can scale them. */
export interface DesignShape {
  fontSans: string;
  radius: { control: string; button: string; group: string; modal: string; row: string; chip: string };
  size: {
    control: string;
    controlSm: string;
    controlXs: string;
    row: string;
    iconSm: string;
    iconMd: string;
    iconLg: string;
  };
  text: { caption: string; label: string; body: string; title: string; page: string };
  heading: { weight: string; transform: 'none' | 'uppercase'; tracking: string };
  /** Border widths of an input field: all sides, and the bottom edge. */
  field: { borderWidth: string; bottomBorderWidth: string };
}

export interface DesignStyleDefinition {
  id: DesignStyleId;
  label: string;
  shape: DesignShape;
  /**
   * The colors for a scheme and accent preset ('default' = the style's own accent).
   * Most styles keep their surfaces and only swap the accent; Linear also tints its dark surfaces per preset.
   */
  palette: (scheme: ColorScheme, accentKey: string) => DesignPalette;
}
