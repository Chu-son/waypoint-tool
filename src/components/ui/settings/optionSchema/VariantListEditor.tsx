import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../../common/Button';
import { Input } from '../../common/Input';
import { FieldLabel } from '../../common/FieldLabel';
import { cn } from '../../../../utils/cn';
import { FieldListEditor } from './FieldListEditor';
import { useT } from '../../../../hooks/useT';
import type { VariantDef } from '../../../../types/options';

/** union の discriminator（判別キー）に対する値ごとの、バリアント一覧を編集する。 */
export function VariantListEditor({
  variants,
  onChange,
  definitionNames,
  parentScope,
  isAppliedAndUnchanged,
}: {
  variants: VariantDef[];
  onChange: (variants: VariantDef[]) => void;
  definitionNames: string[];
  /** 親（union）のスコープ。各バリアントのフィールドは `${parentScope}.variants.${value}.fields.${name}` になる。 */
  parentScope: string;
  isAppliedAndUnchanged: boolean;
}) {
  const t = useT();
  const handleAdd = () => {
    onChange([...variants, { value: `variant_${variants.length + 1}`, fields: [] }]);
  };

  const handleUpdate = (index: number, updates: Partial<VariantDef>) => {
    onChange(variants.map((v, i) => (i === index ? { ...v, ...updates } : v)));
  };

  const handleRemove = (index: number) => {
    onChange(variants.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      {variants.map((variant, i) => {
        const isDuplicate = variants.filter((v) => v.value === variant.value).length > 1;
        return (
          <div key={i} className="bg-surface-group border border-border-group rounded-group p-3 space-y-2">
            <div className="flex gap-2 items-center">
              <div className="flex-1 space-y-1">
                <FieldLabel>{t('optionSchema.variantValue')}</FieldLabel>
                <Input
                  type="text"
                  aria-label={t('optionSchema.aria.variantValue')}
                  value={variant.value}
                  onChange={(e) => handleUpdate(i, { value: e.target.value.trim() })}
                  className={cn(
                    'h-7 text-label font-mono',
                    isDuplicate || variant.value.trim() === '' ? 'border-danger-base ring-danger-base/20' : '',
                  )}
                  placeholder={t('optionSchema.variantPlaceholder')}
                />
              </div>
              <div className="flex-1 space-y-1">
                <FieldLabel>{t('optionSchema.labelOptional')}</FieldLabel>
                <Input
                  type="text"
                  aria-label={t('optionSchema.aria.label', { field: variant.value })}
                  value={variant.label || ''}
                  onChange={(e) => handleUpdate(i, { label: e.target.value })}
                  className="h-7 text-label"
                  placeholder={t('optionSchema.variantLabelPlaceholder')}
                />
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('optionSchema.aria.removeVariant', { value: variant.value })}
                onClick={() => handleRemove(i)}
                className="mt-4 text-text-muted hover:text-danger-base hover:bg-danger-base/10"
              >
                <Trash2 className="size-icon-sm" />
              </Button>
            </div>
            <FieldListEditor
              fields={variant.fields}
              onChange={(fields) => handleUpdate(i, { fields })}
              definitionNames={definitionNames}
              parentScope={`${parentScope}.variants.${variant.value}`}
              isAppliedAndUnchanged={isAppliedAndUnchanged}
              addLabel={t('optionSchema.addFieldToVariant')}
            />
          </div>
        );
      })}
      <Button variant="secondary" size="xs" onClick={handleAdd}>
        <Plus className="size-icon-sm mr-1" /> {t('optionSchema.addVariant')}
      </Button>
    </div>
  );
}
