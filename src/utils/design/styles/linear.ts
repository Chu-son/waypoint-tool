import { resolveLinearBaseColors } from '../../themePresets';
import { hexWithAlpha, readableTextOn } from '../accent';
import type { DesignStyleDefinition } from '../types';

/**
 * Linear: dense, hairline separators on near-black surfaces. Group outlines use a stronger line than the hairline
 * so sections read at a glance. Each accent preset also tints the dark surfaces (themePresets.ts).
 */
export const LINEAR_STYLE: DesignStyleDefinition = {
  id: 'linear',
  label: 'Linear',
  shape: {
    fontSans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    radius: {
      control: '0.375rem',
      button: '0.375rem',
      group: '0.5rem',
      modal: '0.75rem',
      row: '0.375rem',
      chip: '0.25rem',
    },
    size: {
      control: '2rem',
      controlSm: '1.75rem',
      controlXs: '1.5rem',
      row: '1.75rem',
      iconSm: '0.875rem',
      iconMd: '1rem',
      iconLg: '1.25rem',
    },
    text: { caption: '0.6875rem', label: '0.75rem', body: '0.8125rem', title: '0.875rem', page: '1rem' },
    heading: { weight: '600', transform: 'none', tracking: '0' },
    field: { borderWidth: '1px', bottomBorderWidth: '1px' },
  },
  palette: (scheme, accentKey) => {
    const linear = resolveLinearBaseColors(accentKey, scheme);
    // Light accents (Emerald, Amber, Midnight) need dark text on them to stay readable.
    const base = { ...linear, textInverse: readableTextOn(linear.primaryBase) };
    if (scheme === 'light') {
      return {
        ...base,
        surfaceGroup: '#ffffff',
        surfaceGroupHead: '#f7f8f9',
        surfaceField: '#ffffff',
        surfaceRaised: '#ffffff',
        surfaceSelected: hexWithAlpha(base.primaryBase, 0.12),
        borderStrong: '#cdd0d6',
        borderGroup: '#cdd0d6',
        borderField: '#cdd0d6',
        borderFieldBottom: '#cdd0d6',
        selectionBar: 'transparent',
        borderSelected: hexWithAlpha(base.primaryBase, 0.4),
        primaryText: base.primaryHover,
        shadowGroup: 'none',
        shadowModal: '0 16px 40px rgba(0, 0, 0, 0.18)',
      };
    }
    return {
      ...base,
      surfaceGroup: base.surfaceBase,
      surfaceGroupHead: 'rgba(255, 255, 255, 0.03)',
      surfaceField: base.surfaceBase,
      surfaceRaised: base.surfacePanel,
      surfaceSelected: hexWithAlpha(base.primaryBase, 0.15),
      borderStrong: 'rgba(255, 255, 255, 0.14)',
      borderGroup: 'rgba(255, 255, 255, 0.14)',
      borderField: 'rgba(255, 255, 255, 0.14)',
      borderFieldBottom: 'rgba(255, 255, 255, 0.14)',
      selectionBar: 'transparent',
      borderSelected: hexWithAlpha(base.primaryBase, 0.5),
      primaryText: base.primaryBase,
      shadowGroup: 'none',
      shadowModal: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
    };
  },
};
