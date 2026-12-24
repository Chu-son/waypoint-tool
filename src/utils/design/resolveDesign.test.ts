import { describe, it, expect } from 'vitest';
import { resolveDesignVariables } from './resolveDesign';
import { contrastRatio } from './accent';
import { DESIGN_STYLE_IDS, DEFAULT_DESIGN_STYLE } from './types';
import { resolveThemeVariables, VALID_ACCENT_THEME_PRESET_IDS } from '../themePresets';

const SCHEMES = ['dark', 'light'] as const;
const STYLE_SCHEMES = DESIGN_STYLE_IDS.flatMap((style) => SCHEMES.map((scheme) => [style, scheme] as const));

describe('resolveDesignVariables', () => {
  it.each(STYLE_SCHEMES)('%s / %s defines every token the app uses, each with a value', (style, scheme) => {
    const reference = Object.keys(resolveDesignVariables('linear', { colorScheme: 'dark' }).variables).sort();
    const { variables, colorScheme } = resolveDesignVariables(style, { colorScheme: scheme });

    expect(colorScheme).toBe(scheme);
    expect(Object.keys(variables).sort()).toEqual(reference);
    for (const [name, value] of Object.entries(variables)) {
      expect(value, name).not.toBe('');
      expect(value, name).not.toBeUndefined();
    }
  });

  it.each(SCHEMES.flatMap((scheme) => VALID_ACCENT_THEME_PRESET_IDS.map((preset) => [scheme, preset] as const)))(
    'Linear keeps the existing colors (%s, %s)',
    (scheme, preset) => {
      const legacy = resolveThemeVariables({ preset, colorScheme: scheme }).variables;
      const { variables } = resolveDesignVariables('linear', { preset, colorScheme: scheme });

      for (const [name, value] of Object.entries(legacy)) {
        // Text on the accent is now chosen for contrast; every other color is unchanged.
        if (name === '--color-text-inverse') continue;
        expect(variables[name], name).toBe(value);
      }
    },
  );

  it.each(
    STYLE_SCHEMES.flatMap(([style, scheme]) =>
      ['default', ...VALID_ACCENT_THEME_PRESET_IDS].map((preset) => [style, scheme, preset] as const),
    ),
  )('text on the accent stays readable (%s, %s, %s)', (style, scheme, preset) => {
    const { variables } = resolveDesignVariables(style, { preset, colorScheme: scheme });
    expect(contrastRatio(variables['--color-text-inverse'], variables['--color-primary-base'])).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contrastRatio(variables['--color-text-on-danger'], variables['--color-danger-base'])).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it("an accent preset recolors a style's accent but keeps its surfaces", () => {
    const own = resolveDesignVariables('carbon', { preset: 'default', colorScheme: 'dark' }).variables;
    const emerald = resolveDesignVariables('carbon', { preset: 'emerald', colorScheme: 'dark' }).variables;

    expect(emerald['--color-primary-base']).not.toBe(own['--color-primary-base']);
    expect(emerald['--color-primary-text']).not.toBe(own['--color-primary-text']);
    expect(emerald['--color-surface-panel']).toBe(own['--color-surface-panel']);
    expect(emerald['--color-surface-group']).toBe(own['--color-surface-group']);
  });

  it.each(['carbon', 'fluent', 'material'])(
    "the 'dark' and 'light' preset aliases keep %s's own accent, like 'default'",
    (style) => {
      for (const scheme of ['dark', 'light'] as const) {
        const own = resolveDesignVariables(style, { preset: 'default', colorScheme: scheme }).variables;
        const alias = resolveDesignVariables(style, { preset: scheme, colorScheme: scheme }).variables;
        expect(alias['--color-primary-base']).toBe(own['--color-primary-base']);
      }
    },
  );

  it('styles differ in shape, not only in color', () => {
    const carbon = resolveDesignVariables('carbon').variables;
    const material = resolveDesignVariables('material').variables;

    expect(carbon['--radius-group']).not.toBe(material['--radius-group']);
    expect(carbon['--spacing-control']).not.toBe(material['--spacing-control']);
  });

  it('a custom UI theme can pin the style; otherwise the app setting applies', () => {
    expect(resolveDesignVariables('fluent', { style: 'material' }).style).toBe('material');
    expect(resolveDesignVariables('fluent', {}).style).toBe('fluent');
    expect(resolveDesignVariables('fluent', { style: 'unknown' }).style).toBe('fluent');
  });

  it('falls back to the default style for an unknown setting', () => {
    expect(resolveDesignVariables('bootstrap').style).toBe(DEFAULT_DESIGN_STYLE);
    expect(resolveDesignVariables(undefined).style).toBe(DEFAULT_DESIGN_STYLE);
  });

  it('custom colors and CSS variables still override the style', () => {
    const { variables } = resolveDesignVariables('carbon', {
      colors: { primaryBase: '#e11d48', surfacePanel: '#101010' },
      cssVariables: { '--radius-group': '3px' },
    });

    expect(variables['--color-primary-base']).toBe('#e11d48');
    expect(variables['--color-primary-text']).toBe('#e11d48');
    expect(variables['--color-surface-panel']).toBe('#101010');
    expect(variables['--radius-group']).toBe('3px');
  });
});
