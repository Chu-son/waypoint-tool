import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../common/Button';
import { Input } from '../../common/Input';
import { cn } from '../../../../utils/cn';
import { useT } from '../../../../hooks/useT';
import { SchemaFieldCell } from './SchemaFieldCell';
import { TypeSpecEditor } from './TypeSpecEditor';
import type { DefinitionDef } from '../../../../types/options';

/** Returns a `base`, `base_1`, `base_2`... key that no definition uses yet. */
function uniqueDefinitionName(base: string, definitions: { name: string }[]) {
  let name = base;
  let counter = 1;
  while (definitions.some((d) => d.name === name)) {
    name = `${base}_${counter}`;
    counter++;
  }
  return name;
}

/**
 * `OptionsSchema.definitions`（名前付き型定義）の一覧を編集する。定義した型は、
 * option/global/object のフィールド・union のバリアントフィールドから
 * `{ type: 'ref', ref: <name> }` で参照でき、同じ構造を複数箇所で使い回せる。
 */
export function DefinitionListEditor({
  definitions,
  onChange,
  isAppliedAndUnchanged,
}: {
  definitions: DefinitionDef[];
  onChange: (definitions: DefinitionDef[]) => void;
  isAppliedAndUnchanged: boolean;
}) {
  const t = useT();
  const allNames = definitions.map((d) => d.name).filter((n) => n.trim() !== '');

  const handleAdd = () => {
    onChange([...definitions, { name: uniqueDefinitionName('definition', definitions), type: 'string' }]);
  };
  const handleUpdate = (index: number, updates: Partial<DefinitionDef>) => {
    onChange(definitions.map((d, i) => (i === index ? { ...d, ...updates } : d)));
  };
  const handleRemove = (index: number) => {
    onChange(definitions.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      {definitions.map((d, i) => {
        const isDuplicateName = definitions.filter((x) => x.name === d.name).length > 1;
        // 直接の自己参照は明らかな誤りなので候補から外す（間接的な循環は validateSchema が検出する）。
        const definitionNamesForThis = allNames.filter((n) => n !== d.name);
        return (
          <div key={i} className="bg-surface-group p-4 rounded-group border border-border-group space-y-3">
            <div className="flex gap-3 items-start">
              <SchemaFieldCell label={t('optionSchema.typeName')} className="flex-1">
                <Input
                  type="text"
                  aria-label={t('optionSchema.aria.definitionName')}
                  value={d.name}
                  onChange={(e) =>
                    handleUpdate(i, { name: e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase() })
                  }
                  className={cn(
                    'h-8 text-body font-mono',
                    isDuplicateName || d.name.trim() === ''
                      ? 'border-danger-base focus:border-danger-base ring-danger-base/20'
                      : '',
                  )}
                  placeholder={t('optionSchema.typeNamePlaceholder')}
                />
              </SchemaFieldCell>
              <SchemaFieldCell label={t('optionSchema.labelOptional')} className="flex-1">
                <Input
                  type="text"
                  aria-label={t('optionSchema.aria.definitionLabel', { name: d.name })}
                  value={d.label || ''}
                  onChange={(e) => handleUpdate(i, { label: e.target.value || undefined })}
                  className="h-8 text-body"
                  placeholder={t('optionSchema.typeLabelPlaceholder')}
                />
              </SchemaFieldCell>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('optionSchema.aria.removeDefinition', { name: d.name })}
                onClick={() => handleRemove(i)}
                className="mt-6 text-text-muted hover:text-danger-base hover:bg-danger-base/10"
              >
                <Trash2 className="size-icon-md" />
              </Button>
            </div>
            <SchemaFieldCell label={t('optionSchema.descriptionOptional')}>
              <Input
                type="text"
                aria-label={t('optionSchema.aria.definitionDescription', { name: d.name })}
                value={d.description || ''}
                onChange={(e) => handleUpdate(i, { description: e.target.value || undefined })}
                className="h-8 text-body"
                placeholder={t('optionSchema.typeDescriptionPlaceholder')}
              />
            </SchemaFieldCell>
            <TypeSpecEditor
              spec={d}
              onChange={(spec) => handleUpdate(i, spec)}
              definitionNames={definitionNamesForThis}
              fieldName={d.name}
              scope={`definitions.${d.name}`}
              isAppliedAndUnchanged={isAppliedAndUnchanged}
            />
          </div>
        );
      })}
      <Button variant="secondary" size="sm" onClick={handleAdd}>
        <Plus className="size-icon-sm mr-1" /> {t('optionSchema.addDefinition')}
      </Button>
    </div>
  );
}
