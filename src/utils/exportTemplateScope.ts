import type { ExportProfile, ExportTemplate } from '../types/export';
import { t as currentLanguageT, type Translate } from './i18n/translate';

/** Whether the template is kept in this PC's app settings (templates without a scope are global). */
export function isGlobalTemplate(template: Pick<ExportTemplate, 'scope'>): boolean {
  return template.scope === undefined || template.scope === 'global';
}

/** The badge that tells where a template is kept. Components pass the `t` of `useT()` so it follows the language. */
export function templateScopeLabel(template: Pick<ExportTemplate, 'scope'>, t: Translate = currentLanguageT): string {
  if (template.scope === 'local') return t('template.scope.local');
  if (template.scope === 'snapshot') return t('template.scope.snapshot');
  return t('template.scope.global');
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
 * and the project's snapshots of templates this PC does not have. Ids stay unique: a project template with
 * the id of one of this PC's global templates (a snapshot another PC kept for the project only) gives way to
 * the global one, like a snapshot does.
 *
 * @returns also the ids of the project's templates that gave way to a global template whose output
 *   differs, so that the export dialog can say the project was saved with another version of it.
 */
export function mergeOpenedProjectTemplates(
  current: readonly ExportTemplate[],
  projectTemplates: readonly ExportTemplate[],
  snapshots: readonly ExportTemplate[],
): { templates: ExportTemplate[]; mismatchedSnapshotIds: string[] } {
  const globals = current.filter(isGlobalTemplate);
  const known = new Map<string, ExportTemplate>(globals.map((t) => [t.id, t]));
  const mismatchedSnapshotIds: string[] = [];

  const add = (template: ExportTemplate, scope: 'local' | 'snapshot', into: ExportTemplate[]) => {
    const existing = known.get(template.id);
    if (!existing) {
      const copy = { ...template, scope };
      into.push(copy);
      known.set(copy.id, copy);
    } else if (
      isGlobalTemplate(existing) &&
      !sameOutput(existing, template) &&
      !mismatchedSnapshotIds.includes(template.id)
    ) {
      mismatchedSnapshotIds.push(template.id);
    }
  };

  const locals: ExportTemplate[] = [];
  projectTemplates.forEach((t) => add(t, 'local', locals));
  const restored: ExportTemplate[] = [];
  snapshots.forEach((t) => add(t, 'snapshot', restored));
  return { templates: [...globals, ...locals, ...restored], mismatchedSnapshotIds };
}
