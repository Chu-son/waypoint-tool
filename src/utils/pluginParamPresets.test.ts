import { describe, it, expect } from 'vitest';
import {
  defaultPluginParams,
  normalizePluginParamPresets,
  presetFromParams,
  resolvePluginParams,
} from './pluginParamPresets';
import { makePluginManifest } from '../test/fixtures';
import type { OptionDef } from '../types/options';

const prop = (name: string, type: string, extra: Record<string, unknown> = {}) =>
  ({ name, label: name, type, ...extra }) as unknown as OptionDef;

const manifest = makePluginManifest({
  inputs: [{ id: 'in-1', name: 'start', label: 'Start', type: 'point' }],
  properties: [
    prop('count', 'integer', { default: 5 }),
    prop('spacing', 'float', { default: 0.5 }),
    prop('closed', 'boolean', { default: false }),
    prop('label', 'string', { default: 'wp' }),
    prop('color', 'color', { default: '#22c55e' }),
    prop('pattern', 'string', { default: 'zigzag', options: ['zigzag', { value: 'spiral', label: 'Spiral' }] }),
    prop('extra', 'list', { default: [] }),
  ],
});

describe('defaultPluginParams', () => {
  it('starts every input and property at its manifest default', () => {
    expect(defaultPluginParams(manifest)).toEqual({
      start: '',
      count: 5,
      spacing: 0.5,
      closed: false,
      label: 'wp',
      color: '#22c55e',
      pattern: 'zigzag',
      extra: [],
    });
  });
});

describe('resolvePluginParams', () => {
  it('uses the defaults when nothing was remembered', () => {
    expect(resolvePluginParams(manifest, undefined)).toEqual(defaultPluginParams(manifest));
  });

  it('puts the remembered properties over the defaults', () => {
    const params = resolvePluginParams(manifest, {
      properties: {
        count: 8,
        spacing: 1.25,
        closed: true,
        label: 'a',
        color: '#000000',
        pattern: 'spiral',
        extra: [1],
      },
    });
    expect(params).toEqual({
      start: '',
      count: 8,
      spacing: 1.25,
      closed: true,
      label: 'a',
      color: '#000000',
      pattern: 'spiral',
      extra: [1],
    });
  });

  it.each([
    ['an integer property holding a fraction', 'count', 2.5],
    ['a number property holding text', 'spacing', 'wide'],
    ['a boolean property holding text', 'closed', 'yes'],
    ['a text property holding a number', 'label', 3],
    ['a choice the plugin no longer offers', 'pattern', 'circle'],
    ['an emptied field', 'count', ''],
  ])('falls back to the default for %s', (_, key, value) => {
    expect(resolvePluginParams(manifest, { properties: { [key]: value } })[key]).toEqual(
      defaultPluginParams(manifest)[key],
    );
  });

  it('ignores remembered properties the plugin no longer has', () => {
    expect(resolvePluginParams(manifest, { properties: { removed: 1 } })).not.toHaveProperty('removed');
  });

  it('never fills the canvas inputs from what was remembered', () => {
    expect(resolvePluginParams(manifest, { properties: { start: { x: 1, y: 2 } } }).start).toBe('');
  });
});

describe('presetFromParams', () => {
  it('keeps the properties and leaves out the canvas inputs and unknown keys', () => {
    const preset = presetFromParams(manifest, { ...defaultPluginParams(manifest), start: { x: 1 }, stray: 1 });
    expect(Object.keys(preset.properties).sort()).toEqual(
      ['closed', 'color', 'count', 'extra', 'label', 'pattern', 'spacing'].sort(),
    );
  });
});

describe('normalizePluginParamPresets', () => {
  it.each([undefined, null, 'x', [], 3])('reads %j as no presets', (raw) => {
    expect(normalizePluginParamPresets(raw)).toEqual({});
  });

  it('keeps well-formed presets and drops malformed entries', () => {
    expect(
      normalizePluginParamPresets({
        good: { properties: { count: 3 } },
        noProps: {},
        badProps: { properties: [1] },
        nullEntry: null,
      }),
    ).toEqual({ good: { properties: { count: 3 } } });
  });
});
