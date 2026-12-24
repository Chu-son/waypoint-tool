import { AlertTriangle } from 'lucide-react';
import type { DefaultExportFormat, ExportTargetItem, ExportTemplate } from '../../../types/store';
import { isTemplateMissing } from '../../../utils/exportPackage';
import { TemplateSnapshotNotice } from '../settings/TemplateSnapshotNotice';
import { useT } from '../../../hooks/useT';

interface ExportWaypointSourceFieldProps {
  item: ExportTargetItem;
  defaultExportFormats: DefaultExportFormat[];
  exportTemplates: ExportTemplate[];
  onChange: (updates: Pick<ExportTargetItem, 'type' | 'sourceId'>) => void;
}

/**
 * Chooses the format of a waypoint item: a default format or a custom template. A template the item names
 * but that does not exist (a global template of another PC) stays selected as a missing entry, with an
 * error, instead of the drop-down showing the first format as if it were chosen.
 */
export function ExportWaypointSourceField({
  item,
  defaultExportFormats,
  exportTemplates,
  onChange,
}: ExportWaypointSourceFieldProps) {
  const t = useT();
  const missing = isTemplateMissing(item, exportTemplates);
  const template =
    item.type === 'waypoint_template' ? exportTemplates.find((tpl) => tpl.id === item.sourceId) : undefined;

  return (
    <>
      <select
        aria-label={t('export.item.sourceAria')}
        value={item.type === 'waypoint_template' ? `tmpl:${item.sourceId}` : `def:${item.sourceId}`}
        onChange={(e) => {
          const val = e.target.value;
          if (val.startsWith('tmpl:')) {
            onChange({ type: 'waypoint_template', sourceId: val.replace('tmpl:', '') });
          } else {
            onChange({ type: 'waypoint_default', sourceId: val.replace('def:', '') });
          }
        }}
        className="h-8 text-label rounded-control bg-surface-base border border-border-base text-text-base px-2"
      >
        <optgroup label={t('export.item.standardFormats')}>
          {defaultExportFormats.map((f) => (
            <option key={f.id} value={`def:${f.id}`}>
              {`${f.name} (.${f.extension})`}
            </option>
          ))}
        </optgroup>
        {(exportTemplates.length > 0 || missing) && (
          <optgroup label={t('export.item.customTemplates')}>
            {exportTemplates.map((tpl) => (
              <option key={tpl.id} value={`tmpl:${tpl.id}`}>
                {`${tpl.name} (.${tpl.extension})`}
                {tpl.scope === 'snapshot' ? ` ${t('template.scope.snapshot')}` : ''}
              </option>
            ))}
            {missing && <option value={`tmpl:${item.sourceId}`}>{t('export.item.missingTemplateOption')}</option>}
          </optgroup>
        )}
      </select>
      {missing && (
        <p role="alert" className="flex items-start gap-1 text-caption text-text-danger">
          <AlertTriangle className="size-icon-sm shrink-0 mt-0.5" />
          {t('export.item.missingTemplate')}
        </p>
      )}
      {template && <TemplateSnapshotNotice template={template} />}
    </>
  );
}
