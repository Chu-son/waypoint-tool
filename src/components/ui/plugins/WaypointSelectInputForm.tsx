import { useT } from '../../../hooks/useT';
import { Select } from '../common/Select';
import { Input } from '../common/Input';

interface WaypointSelectFormProps {
  value: any;
  onChange: (val: any) => void;
  rootNodeIds: string[];
  nodes: Record<string, any>;
  indexStartIndex: number;
  showDirectInput?: boolean;
}

export function WaypointSelectForm({
  value,
  onChange,
  rootNodeIds,
  nodes,
  indexStartIndex,
  showDirectInput = false,
}: WaypointSelectFormProps) {
  const t = useT();
  return (
    <>
      <Select
        value={value ?? ''}
        onChange={(e) => {
          const val = e.target.value === '' ? null : parseInt(e.target.value);
          onChange(val);
        }}
        className="h-8 text-caption mb-2"
      >
        <option value="">{t('plugin.waypoint.select')}</option>
        {rootNodeIds.map((id, idx) => {
          const n = nodes[id];
          if (n && n.type === 'manual') {
            return (
              <option key={id} value={idx}>
                {t('plugin.waypoint.option', { index: idx + indexStartIndex })}
              </option>
            );
          }
          return null;
        })}
      </Select>
      {showDirectInput && (
        <div className="flex items-center gap-2">
          <label className="text-caption text-text-muted shrink-0">{t('plugin.waypoint.index')}</label>
          <Input
            type="number"
            min={indexStartIndex}
            max={rootNodeIds.length - 1 + indexStartIndex}
            value={value !== null ? value + indexStartIndex : ''}
            onChange={(e) => {
              const val = parseInt(e.target.value);
              if (!isNaN(val)) {
                const idx = val - indexStartIndex;
                if (idx >= 0 && idx < rootNodeIds.length) {
                  onChange(idx);
                }
              } else {
                onChange(null);
              }
            }}
            className="h-7 text-caption"
            placeholder={t('plugin.waypoint.direct')}
          />
        </div>
      )}
    </>
  );
}

// ----------------------------------------------------------------------
// PointsListForm
// ----------------------------------------------------------------------
