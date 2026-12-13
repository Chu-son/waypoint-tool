import type { ReactNode } from 'react';
import { Label } from '../common/Label';
import { Select } from '../common/Select';
import { useT } from '../../../hooks/useT';

interface ExportSetFieldProps {
  /** The set the item exports with; undefined means the current state. */
  value: string | undefined;
  sets: { id: string; name: string }[];
  onChange: (setId: string | undefined) => void;
  /** Field label, also the drop-down's accessible name. */
  label: string;
  /** The option for "no set": export the current state. */
  currentOptionLabel: string;
  /** Shown while the chosen set has been deleted. */
  missingMessage: string;
  /** Shown otherwise. */
  help: ReactNode;
}

/** Chooses which named set (layer visibility set, waypoint suppression set) an export item uses. */
export function ExportSetField({
  value,
  sets,
  onChange,
  label,
  currentOptionLabel,
  missingMessage,
  help,
}: ExportSetFieldProps) {
  const t = useT();
  const isMissing = value !== undefined && !sets.some((s) => s.id === value);

  return (
    <div className="space-y-1.5 pt-2 border-t border-border-base">
      <Label className="text-label font-bold text-text-muted">{label}</Label>
      <Select
        aria-label={label}
        className="h-8 text-label"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
      >
        <option value="">{currentOptionLabel}</option>
        {isMissing && <option value={value}>{t('export.set.deleted')}</option>}
        {sets.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      {isMissing ? (
        <p className="text-caption text-status-warning">{missingMessage}</p>
      ) : (
        <p className="text-caption text-text-muted">{help}</p>
      )}
    </div>
  );
}
