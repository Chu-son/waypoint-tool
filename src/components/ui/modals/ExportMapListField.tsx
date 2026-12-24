import type { ExportMapList, MapListExisting } from '../../../types/store';
import { useT } from '../../../hooks/useT';
import { Checkbox } from '../common/Checkbox';
import { Input } from '../common/Input';
import { Label } from '../common/Label';

interface ExportMapListFieldProps {
  /** The list settings of the map item; undefined means no list is written. */
  value: ExportMapList | undefined;
  onChange: (mapList: ExportMapList | undefined) => void;
}

const DEFAULT_MAP_LIST_FILE_NAME = 'map_list.txt';

const EXISTING_OPTIONS: readonly MapListExisting[] = ['append', 'conflict_setting'];

/** Chooses whether a map export item also lists its maps in a text file, and what happens to an existing list. */
export function ExportMapListField({ value, onChange }: ExportMapListFieldProps) {
  const t = useT();
  return (
    <div className="space-y-1.5 pt-2 border-t border-border-base">
      <label className="flex items-center gap-2 cursor-pointer text-label">
        <Checkbox
          aria-label={t('export.mapList.enable')}
          checked={value !== undefined}
          onChange={(e) =>
            onChange(e.target.checked ? { fileName: DEFAULT_MAP_LIST_FILE_NAME, existing: 'append' } : undefined)
          }
        />
        <span className="font-semibold text-text-base">{t('export.mapList.enableLabel')}</span>
      </label>
      <p className="text-caption text-text-muted ml-6">{t('export.mapList.help')}</p>

      {value && (
        <div className="ml-6 space-y-2">
          <div className="space-y-1">
            <Label className="text-label font-bold text-text-muted">{t('export.path.fileName')}</Label>
            <Input
              aria-label={t('export.mapList.fileNameAria')}
              value={value.fileName}
              onChange={(e) => onChange({ ...value, fileName: e.target.value })}
              placeholder={DEFAULT_MAP_LIST_FILE_NAME}
              className="h-8 text-label font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-label font-bold text-text-muted">{t('export.mapList.existing')}</Label>
            <div className="flex gap-4 text-label">
              {EXISTING_OPTIONS.map((option) => (
                <label key={option} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="mapListExisting"
                    checked={value.existing === option}
                    onChange={() => onChange({ ...value, existing: option })}
                    className="accent-primary-base"
                  />
                  {t(`export.mapList.${option}`)}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
