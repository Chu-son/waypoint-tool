import type { ExportTargetItem, ExportTemplate } from '../../../types/store';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import { isTemplateMissing } from '../../../utils/exportPackage';

/** Something the user should know about an export item, shown on its rows in the output tree. */
export interface ExportItemAlert {
  /** `error`: the export does not run while the item is enabled. `warning`: it runs. */
  level: 'error' | 'warning';
  /** The text, translated where it is shown. */
  message: MessageKey;
}

/** The alerts of the items that have one, by item id. */
export function buildExportItemAlerts(
  items: ExportTargetItem[],
  templates: readonly ExportTemplate[],
): Map<string, ExportItemAlert> {
  const alerts = new Map<string, ExportItemAlert>();
  for (const item of items) {
    if (isTemplateMissing(item, templates)) {
      alerts.set(item.id, { level: 'error', message: 'export.alert.templateMissing' });
    } else if (
      item.type === 'waypoint_template' &&
      templates.find((t) => t.id === item.sourceId)?.scope === 'snapshot'
    ) {
      alerts.set(item.id, { level: 'warning', message: 'export.alert.snapshot' });
    }
  }
  return alerts;
}
