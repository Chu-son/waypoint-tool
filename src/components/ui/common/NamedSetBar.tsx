import { useState, type ReactNode } from 'react';
import { Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { confirmAction } from '../../../services/notify';
import { useT } from '../../../hooks/useT';
import { AlertBox } from './AlertBox';
import { Button } from './Button';
import { InlineNameInput } from './InlineNameInput';
import { Select } from './Select';

type Editing = 'new' | 'rename' | null;

interface NamedSet {
  id: string;
  name: string;
}

/** Words of one kind of set; the buttons' accessible names are built from them. */
export interface NamedSetBarTexts {
  /** Accessible name of the drop-down, e.g. "Layer visibility set". */
  selectLabel: string;
  /** What a set stores, already translated, e.g. "display" or "suppression". Goes into the buttons' names. */
  stateNoun: string;
  /** Asked before deleting, e.g. `Delete the visibility set "Night"?`. */
  confirmDelete: (name: string) => string;
}

export interface NamedSetBarProps<T extends NamedSet> {
  sets: T[];
  activeId: string | null;
  texts: NamedSetBarTexts;
  /** The text of a set in the drop-down, e.g. with "(modified)". */
  labelOf: (set: T) => string;
  onApply: (id: string) => void;
  onSave: (name: string) => void;
  onOverwrite: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  /** Shown under the bar while the active set does not cover everything; its action updates the set. */
  undecidedWarning?: { title: string; body: ReactNode } | null;
}

/**
 * Chooses among named saved states (layer visibility sets, waypoint suppression sets). Picking a set
 * applies it; the buttons save the current state as a new set, update, rename and delete the chosen one.
 */
export function NamedSetBar<T extends NamedSet>({
  sets,
  activeId,
  texts,
  labelOf,
  onApply,
  onSave,
  onOverwrite,
  onRename,
  onDelete,
  undecidedWarning,
}: NamedSetBarProps<T>) {
  const [editing, setEditing] = useState<Editing>(null);
  const active = sets.find((s) => s.id === activeId) ?? null;
  const { stateNoun } = texts;
  const t = useT();

  const handleDelete = async () => {
    if (active && (await confirmAction(texts.confirmDelete(active.name)))) onDelete(active.id);
  };

  return (
    <div className="p-2.5 space-y-2 bg-surface-group border border-border-group rounded-group">
      <div className="flex items-center gap-1.5">
        <Select
          aria-label={texts.selectLabel}
          value={active?.id ?? ''}
          disabled={sets.length === 0}
          onChange={(e) => onApply(e.target.value)}
        >
          <option value="" disabled>
            {t(sets.length === 0 ? 'namedSet.none' : 'namedSet.placeholder')}
          </option>
          {sets.map((s) => (
            <option key={s.id} value={s.id}>
              {labelOf(s)}
            </option>
          ))}
        </Select>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t('namedSet.saveNew', { noun: stateNoun })}
          aria-label={t('namedSet.saveNewShort', { noun: stateNoun })}
          onClick={() => setEditing('new')}
        >
          <Plus className="size-icon-sm" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t('namedSet.overwrite', { noun: stateNoun })}
          aria-label={t('namedSet.overwriteShort', { noun: stateNoun })}
          disabled={!active}
          onClick={() => active && onOverwrite(active.id)}
        >
          <Save className="size-icon-sm" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t('namedSet.rename')}
          aria-label={t('namedSet.renameShort')}
          disabled={!active}
          onClick={() => setEditing('rename')}
        >
          <Pencil className="size-icon-sm" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title={t('namedSet.delete')}
          aria-label={t('namedSet.deleteShort')}
          disabled={!active}
          onClick={handleDelete}
        >
          <Trash2 className="size-icon-sm" />
        </Button>
      </div>

      {editing && (
        <div className="flex items-center gap-1.5">
          <InlineNameInput
            name={editing === 'rename' ? (active?.name ?? '') : ''}
            onRename={(name) => {
              if (editing === 'rename' && active) onRename(active.id, name);
              if (editing === 'new') onSave(name);
              setEditing(null);
            }}
            onCancel={() => setEditing(null)}
            className="h-7"
          />
        </div>
      )}

      {active && undecidedWarning && (
        <AlertBox
          variant="warning"
          title={undecidedWarning.title}
          action={
            <Button size="xs" variant="secondary" onClick={() => onOverwrite(active.id)}>
              {t('common.update')}
            </Button>
          }
        >
          {undecidedWarning.body}
        </AlertBox>
      )}
    </div>
  );
}
