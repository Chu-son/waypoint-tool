import { memo } from 'react';
import { FileText, Map as MapIcon, Trash2 } from 'lucide-react';
import { Button } from '../common/Button';
import { Checkbox } from '../common/Checkbox';
import { Label } from '../common/Label';
import type { DefaultExportFormat, ExportRegion, ExportTargetItem, ExportTemplate } from '../../../types/store';
import { ExportSetField } from './ExportSetField';
import { ExportMapListField } from './ExportMapListField';
import { ExportPathFields } from './ExportPathFields';
import { formatExtensionOf, itemPathFields, pathPartsOf } from '../../../utils/exportPathParts';
import { ExportWaypointSourceField } from './ExportWaypointSourceField';
import { useT } from '../../../hooks/useT';

interface ExportItemInspectorProps {
  item: ExportTargetItem;
  exportRegions: ExportRegion[];
  defaultExportFormats: DefaultExportFormat[];
  exportTemplates: ExportTemplate[];
  layerVisibilitySets: { id: string; name: string }[];
  waypointSuppressionSets: { id: string; name: string }[];
  onUpdateItem: (itemId: string, updates: Partial<ExportTargetItem>) => void;
  onDeleteItem: (itemId: string) => void;
}

/** The right pane of the export dialog: the settings of the selected item. */
export const ExportItemInspector = memo(function ExportItemInspector({
  item,
  exportRegions,
  defaultExportFormats,
  exportTemplates,
  layerVisibilitySets,
  waypointSuppressionSets,
  onUpdateItem,
  onDeleteItem,
}: ExportItemInspectorProps) {
  const t = useT();
  const isMap = item.type.startsWith('map');
  const formatExtension = formatExtensionOf(item, exportTemplates, defaultExportFormats);
  const update = (updates: Partial<ExportTargetItem>) => onUpdateItem(item.id, updates);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-border-base">
        <div className="flex items-center gap-2">
          {isMap ? (
            <MapIcon className="size-icon-md text-accent-generator" />
          ) : (
            <FileText className="size-icon-md text-primary-text" />
          )}
          <span className="font-bold text-title text-text-base">
            {isMap ? t('export.item.mapTitle') : t('export.item.waypointTitle')}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDeleteItem(item.id)}
          className="h-7 text-label text-text-danger hover:bg-status-danger/10 px-2"
        >
          <Trash2 className="size-icon-sm mr-1" />
          {t('export.item.delete')}
        </Button>
      </div>

      {/* Source Selection */}
      <div className="space-y-1.5">
        <Label className="text-label font-bold text-text-muted">{t('export.item.source')}</Label>
        {isMap ? (
          <div className="flex flex-col gap-2">
            <select
              value={item.type === 'map_all_regions' ? '__all__' : item.sourceId}
              onChange={(e) => {
                if (e.target.value === '__all__') {
                  update({ type: 'map_all_regions', sourceId: 'all' });
                } else {
                  update({ type: 'map_region', sourceId: e.target.value });
                }
              }}
              className="h-8 text-label rounded-control bg-surface-base border border-border-base text-text-base px-2"
            >
              <option value="__all__">{t('export.item.allRegions')}</option>
              {exportRegions.map((r) => (
                <option key={r.id} value={r.id}>
                  {t('export.item.region', { region: r.name })}
                </option>
              ))}
            </select>
            {exportRegions.length === 0 && (
              <p className="text-caption text-accent-generator/80">
                {t('export.item.noRegions', { tool: t('tools.addExportRegion') })}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <ExportWaypointSourceField
              item={item}
              defaultExportFormats={defaultExportFormats}
              exportTemplates={exportTemplates}
              // An item saved before the path split is stored in parts first, read with the format it had,
              // so that an extension that followed the old format follows the new one.
              onChange={(source) => update({ ...itemPathFields(pathPartsOf(item, formatExtension)), ...source })}
            />
          </div>
        )}
      </div>

      <ExportPathFields key={item.id} item={item} formatExtension={formatExtension} onChange={update} />

      {isMap && (
        <ExportSetField
          label={t('export.item.visibilitySet')}
          currentOptionLabel={t('export.item.visibilityCurrent')}
          missingMessage={t('export.item.visibilityMissing')}
          help={t('export.item.visibilityHelp')}
          value={item.visibilitySetId}
          sets={layerVisibilitySets}
          onChange={(visibilitySetId) => update({ visibilitySetId })}
        />
      )}

      {/* Map Format Options */}
      {isMap && (
        <div className="space-y-1.5 pt-2 border-t border-border-base">
          <Label className="text-label font-bold text-text-muted">{t('export.item.mapFormat')}</Label>
          <div className="flex gap-4 text-label">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`mapFormat-${item.id}`}
                checked={(item.mapFormat || 'ros_standard') === 'ros_standard'}
                onChange={() => update({ mapFormat: 'ros_standard' })}
                className="accent-primary-base"
              />
              {'ROS Standard (.pgm + .yaml)'}
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name={`mapFormat-${item.id}`}
                checked={item.mapFormat === 'png_only'}
                onChange={() => update({ mapFormat: 'png_only' })}
                className="accent-primary-base"
              />
              {'Image Only (.png)'}
            </label>
          </div>
        </div>
      )}

      {isMap && <ExportMapListField value={item.mapList} onChange={(mapList) => update({ mapList })} />}

      {!isMap && (
        <ExportSetField
          label={t('export.item.suppressionSet')}
          currentOptionLabel={t('export.item.suppressionCurrent')}
          missingMessage={t('export.item.suppressionMissing')}
          help={t('export.item.suppressionHelp')}
          value={item.suppressionSetId}
          sets={waypointSuppressionSets}
          onChange={(suppressionSetId) => update({ suppressionSetId })}
        />
      )}

      {/* Waypoint High-Res Image Option */}
      {!isMap && (
        <div className="pt-2 border-t border-border-base">
          <label className="flex items-center gap-2 cursor-pointer text-label">
            <Checkbox
              checked={item.includeMapImage || false}
              onChange={(e) => update({ includeMapImage: e.target.checked })}
            />
            <span className="font-semibold text-text-base">{t('export.item.mapShot')}</span>
          </label>
          <p className="text-caption text-text-muted mt-1 ml-6">{t('export.item.mapShotHelp')}</p>
        </div>
      )}
    </div>
  );
});
