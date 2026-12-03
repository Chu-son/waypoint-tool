import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../appStore';
import { buildProjectData } from '../serialization/projectSerializer';
import { resetAppStore, getAppState } from '../../test/store';
import type { ExportProfile, ExportTemplate } from '../../types/store';

const robotJson: ExportTemplate = {
  id: 'tmpl-robot',
  name: 'Robot JSON',
  extension: 'json',
  suffix: '',
  content: '{{ waypoints | tojson }}',
  engine: 'jinja',
  scope: 'global',
};
const unusedGlobal: ExportTemplate = { ...robotJson, id: 'tmpl-unused', name: 'Unused' };
const projectOwn: ExportTemplate = { ...robotJson, id: 'tmpl-local', name: 'Local', scope: 'local' };

const profileUsing = (...templateIds: string[]): ExportProfile => ({
  id: 'prof',
  name: 'P',
  conflictResolution: 'backup_file',
  items: templateIds.map((sourceId, i) => ({
    id: `item-${i}`,
    type: 'waypoint_template',
    sourceId,
    relativePathPattern: `wp/${i}.json`,
    enabled: true,
  })),
});

/** The settings this PC writes to its settings file. */
const persistedSettings = () =>
  useAppStore.persist.getOptions().partialize!(getAppState()) as { exportTemplates: ExportTemplate[] };

/** Saves the project as it is now, then opens it on another PC that has the global templates `pcTemplates`. */
function reopenOnAnotherPc(pcTemplates: ExportTemplate[]) {
  const saved = JSON.parse(JSON.stringify(buildProjectData(getAppState())));
  resetAppStore({ exportTemplates: pcTemplates });
  getAppState().setProjectData(saved);
  return saved;
}

describe('export template snapshots', () => {
  beforeEach(() => {
    resetAppStore({
      exportTemplates: [robotJson, unusedGlobal, projectOwn],
      exportProfiles: [profileUsing('tmpl-robot', 'tmpl-local')],
      activeExportProfileId: 'prof',
    });
  });

  it('saves a copy of each global template the export profiles use, and only those', () => {
    const saved = buildProjectData(getAppState());

    expect(saved.export_template_snapshots).toEqual([
      {
        id: 'tmpl-robot',
        name: 'Robot JSON',
        extension: 'json',
        suffix: '',
        content: '{{ waypoints | tojson }}',
        engine: 'jinja',
      },
    ]);
    expect(saved.export_templates.map((t) => t.id)).toEqual(['tmpl-local']);
  });

  it('uses the saved copy on a PC that does not have the template, without adding it to that PC', () => {
    reopenOnAnotherPc([]);

    const restored = getAppState().exportTemplates.find((t) => t.id === 'tmpl-robot');
    expect(restored).toMatchObject({ scope: 'snapshot', content: '{{ waypoints | tojson }}', engine: 'jinja' });
    expect(persistedSettings().exportTemplates).toEqual([]);
  });

  it("uses the PC's own global template when it has one with the same id, and notes when its output differs", () => {
    const edited = { ...robotJson, content: '{{ waypoints }}' };
    reopenOnAnotherPc([edited]);

    const robot = getAppState().exportTemplates.filter((t) => t.id === 'tmpl-robot');
    expect(robot).toEqual([edited]);
    expect(getAppState().exportTemplateSnapshotMismatchIds).toEqual(['tmpl-robot']);
  });

  it('notes no difference when the global template of the PC has the same output', () => {
    reopenOnAnotherPc([{ ...robotJson, name: 'Renamed here' }]);

    expect(getAppState().exportTemplateSnapshotMismatchIds).toEqual([]);
  });

  it('saves the copy again from the PC that only has the copy, and drops it once no profile uses it', () => {
    reopenOnAnotherPc([]);
    expect(buildProjectData(getAppState()).export_template_snapshots.map((t) => t.id)).toEqual(['tmpl-robot']);

    getAppState().replaceExportProfiles([profileUsing('tmpl-local')], 'prof');

    expect(buildProjectData(getAppState()).export_template_snapshots).toEqual([]);
  });

  it('forgets the copies when a new project is started', () => {
    reopenOnAnotherPc([]);

    getAppState().resetProject();

    expect(getAppState().exportTemplates.some((t) => t.id === 'tmpl-robot')).toBe(false);
  });

  it('keeps one template per id when another PC kept this PC’s global template for the project only', () => {
    // On another PC the copy was made a project template, with the same id.
    const keptForProject = { ...robotJson, content: '{{ waypoints }}', scope: 'local' as const };
    resetAppStore({ exportTemplates: [robotJson] });

    getAppState().setProjectData({
      version: 1,
      export_templates: [keptForProject],
      export_profiles: [profileUsing('tmpl-robot')],
    });

    expect(getAppState().exportTemplates).toEqual([robotJson]);
    expect(getAppState().exportTemplateSnapshotMismatchIds).toEqual(['tmpl-robot']);
    expect(persistedSettings().exportTemplates).toEqual([robotJson]);
  });

  it('opens a project saved before snapshots existed', () => {
    resetAppStore({ exportTemplates: [] });

    getAppState().setProjectData({ version: 1, export_profiles: [profileUsing('tmpl-robot')] });

    expect(getAppState().exportTemplates).toEqual([]);
  });
});
