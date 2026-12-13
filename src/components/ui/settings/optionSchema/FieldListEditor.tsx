import { Plus } from 'lucide-react';
import { Button } from '../../common/Button';
import { FieldEditor } from './FieldEditor';
import { useT } from '../../../../hooks/useT';
import type { FieldDef } from '../../../../types/options';

/** Returns a `base`, `base_1`, `base_2`... key that no field in `fields` uses yet. */
function uniqueFieldName(base: string, fields: { name: string }[]) {
  let name = base;
  let counter = 1;
  while (fields.some((f) => f.name === name)) {
    name = `${base}_${counter}`;
    counter++;
  }
  return name;
}

/** object のフィールド一覧 / union の1バリアント分のフィールド一覧を編集する。 */
export function FieldListEditor({
  fields,
  onChange,
  definitionNames,
  parentScope,
  isAppliedAndUnchanged,
  addLabel,
}: {
  fields: FieldDef[];
  onChange: (fields: FieldDef[]) => void;
  definitionNames: string[];
  /** 親（object/union のバリアント）のスコープ。各フィールドは `${parentScope}.fields.${name}` になる。 */
  parentScope: string;
  isAppliedAndUnchanged: boolean;
  /** Text of the add button; defaults to "Add Nested Field". */
  addLabel?: string;
}) {
  const t = useT();
  const handleAdd = () => {
    onChange([...fields, { name: uniqueFieldName('field', fields), label: 'New Field', type: 'string' }]);
  };

  const handleUpdate = (index: number, updates: Partial<FieldDef>) => {
    onChange(fields.map((f, i) => (i === index ? { ...f, ...updates } : f)));
  };

  const handleRemove = (index: number) => {
    onChange(fields.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-1.5">
      {fields.map((f, i) => (
        <FieldEditor
          key={i}
          field={f}
          kind="field"
          value={f.default}
          definitionNames={definitionNames}
          scope={`${parentScope}.fields.${f.name}`}
          isAppliedAndUnchanged={isAppliedAndUnchanged}
          isDuplicateName={fields.filter((o) => o.name === f.name).length > 1}
          onChangeField={(updates) => handleUpdate(i, updates)}
          onChangeValue={(value) => handleUpdate(i, { default: value })}
          onRemove={() => handleRemove(i)}
        />
      ))}
      <Button variant="ghost" size="xs" onClick={handleAdd} className="text-primary-text hover:bg-primary-base/10">
        <Plus className="size-icon-sm mr-1" /> {addLabel ?? t('optionSchema.addNestedField')}
      </Button>
    </div>
  );
}
