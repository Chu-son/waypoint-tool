import type { ExportProfile, ExportTemplate } from '../types/export';

/** Whether the template is kept in this PC's app settings (templates without a scope are global). */
export function isGlobalTemplate(template: Pick<ExportTemplate, 'scope'>): boolean {
  return template.scope === undefined || template.scope === 'global';
}

/** The badge that tells where a template is kept. */
export function templateScopeLabel(template: Pick<ExportTemplate, 'scope'>): string {
  if (template.scope === 'local') return '[Local]';
  if (template.scope === 'snapshot') return '[写し]';
  return '[Global]';
}

/** The parts of a template that decide what an export writes. */
const outputOf = (t: ExportTemplate) => ({
  content: t.content,
  extension: t.extension,
  engine: t.engine ?? 'handlebars',
});

const sameOutput = (a: ExportTemplate, b: ExportTemplate) =>
  JSON.stringify(outputOf(a)) === JSON.stringify(outputOf(b));

/**
 * The templates a project saves as snapshots: those its export profiles use that are not saved with it
 * otherwise (global templates, and snapshots it was opened with). Saved without a scope.
 */
export function collectTemplateSnapshots(
  profiles: readonly ExportProfile[],
  templates: readonly ExportTemplate[],
): ExportTemplate[] {
  const usedIds = new Set(
    profiles
      .flatMap((p) => (Array.isArray(p.items) ? p.items : []))
      .filter((item) => item.type === 'waypoint_template')
      .map((item) => item.sourceId),
  );
  return templates.filter((t) => usedIds.has(t.id) && t.scope !== 'local').map(({ scope: _scope, ...rest }) => rest);
}

/**
 * The templates after opening a project: this PC's global templates, the project's own (local) templates,
 * and the project's snapshots of templates this PC does not have.
 *
 * @returns also the ids of the snapshots that this PC has a global template for whose output differs, so
 *   that the export dialog can say the project was saved with another version of it.
 */
export function mergeOpenedProjectTemplates(
  current: readonly ExportTemplate[],
  projectTemplates: readonly ExportTemplate[],
  snapshots: readonly ExportTemplate[],
): { templates: ExportTemplate[]; mismatchedSnapshotIds: string[] } {
  const globals = current.filter(isGlobalTemplate);
  const locals = projectTemplates.map((t) => ({ ...t, scope: 'local' as const }));
  const known = new Map([...globals, ...locals].map((t) => [t.id, t]));

  const restored: ExportTemplate[] = [];
  const mismatchedSnapshotIds: string[] = [];
  for (const snapshot of snapshots) {
    const existing = known.get(snapshot.id);
    if (!existing) {
      const copy = { ...snapshot, scope: 'snapshot' as const };
      restored.push(copy);
      known.set(copy.id, copy);
    } else if (isGlobalTemplate(existing) && !sameOutput(existing, snapshot)) {
      mismatchedSnapshotIds.push(snapshot.id);
    }
  }
  return { templates: [...globals, ...locals, ...restored], mismatchedSnapshotIds };
}
