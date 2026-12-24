import { describe, it, expect, beforeEach } from 'vitest';
import { getAppState, resetAppStore } from '../../test/store';
import { makeWaypoint, waypointTree } from '../../test/fixtures';
import { buildProjectData } from '../serialization/projectSerializer';
import { createDefaultProjectData } from '../migrations/projectMigration';

const preset = { properties: { spacing: 1.5 } };

describe('remembered plugin parameters', () => {
  beforeEach(() => resetAppStore({ isDirty: false }));

  it('remembers values per plugin and marks the project modified', () => {
    getAppState().savePluginParamPreset('grid', preset);

    expect(getAppState().pluginParamPresets).toEqual({ grid: preset });
    expect(getAppState().isDirty).toBe(true);
  });

  it('leaves the project unmodified when the same values are remembered again', () => {
    getAppState().savePluginParamPreset('grid', preset);
    getAppState().setIsDirty(false);

    getAppState().savePluginParamPreset('grid', { properties: { spacing: 1.5 } });

    expect(getAppState().isDirty).toBe(false);
  });

  it('forgets one plugin and keeps the others', () => {
    getAppState().savePluginParamPreset('grid', preset);
    getAppState().savePluginParamPreset('spiral', preset);
    getAppState().setIsDirty(false);

    getAppState().clearPluginParamPreset('grid');

    expect(getAppState().pluginParamPresets).toEqual({ spiral: preset });
    expect(getAppState().isDirty).toBe(true);
  });

  it('leaves the project unmodified when forgetting a plugin that has nothing remembered', () => {
    getAppState().clearPluginParamPreset('grid');
    expect(getAppState().isDirty).toBe(false);
  });

  it('is saved with the project and restored when it is opened again', () => {
    getAppState().savePluginParamPreset('grid', preset);
    const saved = buildProjectData(getAppState());

    getAppState().resetProject();
    expect(getAppState().pluginParamPresets).toEqual({});

    getAppState().setProjectData(saved);
    expect(getAppState().pluginParamPresets).toEqual({ grid: preset });
  });

  it('opens a project saved before this feature with nothing remembered', () => {
    getAppState().savePluginParamPreset('grid', preset);
    const { plugin_param_presets: _omitted, ...older } = createDefaultProjectData();

    getAppState().setProjectData(older);

    expect(getAppState().pluginParamPresets).toEqual({});
  });

  it('is not undone', () => {
    resetAppStore(waypointTree([makeWaypoint('a')]));
    getAppState().savePluginParamPreset('grid', preset);
    getAppState().updateNode('a', { name: 'renamed' });

    getAppState().undo();

    expect(getAppState().nodes.a.name).toBe('a');
    expect(getAppState().pluginParamPresets).toEqual({ grid: preset });
  });
});
