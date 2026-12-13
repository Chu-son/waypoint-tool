import { Trash2 } from 'lucide-react';
import { Button } from '../../common/Button';
import { Input } from '../../common/Input';
import { Checkbox } from '../../common/Checkbox';
import { FieldLabel } from '../../common/FieldLabel';
import { cn } from '../../../../utils/cn';
import { useT } from '../../../../hooks/useT';
import { OptionValueEditor } from '../../properties/OptionValueEditor';
import { SchemaFieldCell } from './SchemaFieldCell';
import { TypeSpecEditor } from './TypeSpecEditor';
import { useSchemaGlobals } from './SchemaGlobalsContext';
import { Select } from '../../common/Select';
import { resolvePresets, summarizeValue } from '../../../../utils/optionValues';
import type { FieldDef, OptionValue } from '../../../../types/options';

/** Which list a field row belongs to: a waypoint option, a global field, or a nested (object / variant) field. */
export type FieldEditorKind = 'option' | 'global' | 'field';

export interface FieldEditorProps {
  field: FieldDef;
  /**
   * Which list the row belongs to. It names the key input for assistive tech, and decides the value column:
   * `Value` for global fields (their current value), `Default` for options and nested fields.
   */
  kind: FieldEditorKind;
  /** The default (options/nested fields) or current (globals) value being edited. */
  value: OptionValue | undefined;
  /** `ref` の選択肢に出す、定義済みの型名一覧。 */
  definitionNames: string[];
  /** このフィールド自身のスコープ（`optionPresets.ts` の走査と同じ形式）。プリセットの使用件数集計に使う。 */
  scope: string;
  isAppliedAndUnchanged: boolean;
  /** True when another field in the same list uses this key name. */
  isDuplicateName: boolean;
  onChangeField: (updates: Partial<FieldDef>) => void;
  onChangeValue: (value: OptionValue | undefined) => void;
  onRemove: () => void;
}

/**
 * スキーマの1フィールド分（Key/Label/Required/Description + 型仕様 + 既定値/値）を編集する。
 * トップレベルの Option・Global Field、object のフィールド、union のバリアントフィールドの
 * いずれでも共用する。型仕様の編集自体は再帰的な `TypeSpecEditor` に委譲するため、
 * ネストの深さに制限は無い。
 */
export function FieldEditor({
  field,
  kind,
  value,
  definitionNames,
  scope,
  isAppliedAndUnchanged,
  isDuplicateName,
  onChangeField,
  onChangeValue,
  onRemove,
}: FieldEditorProps) {
  const t = useT();
  const { globals, linkedFields } = useSchemaGlobals();
  const isGlobal = kind === 'global';
  const linkedGlobal = field.default_global ? globals.find((g) => g.name === field.default_global) : undefined;
  const linkedValue = linkedGlobal?.value === undefined ? undefined : resolvePresets(linkedGlobal, linkedGlobal.value);
  const linkedBy = isGlobal ? (linkedFields.get(field.name) ?? []) : [];
  const fieldParam = { field: field.name };

  return (
    <div className="flex gap-3 items-start bg-surface-group p-4 rounded-group border border-border-group shadow-subtle hover:border-border-base transition-all">
      <div className="flex-1 space-y-3">
        <div className="grid grid-cols-12 gap-3">
          <SchemaFieldCell label={t('optionSchema.keyName')} className="col-span-4">
            <Input
              type="text"
              aria-label={t('optionSchema.aria.keyName', { group: t(`optionSchema.group.${kind}`) })}
              value={field.name}
              onChange={(e) => {
                const sanitized = e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
                onChangeField({ name: sanitized });
              }}
              className={cn(
                'h-8 text-body font-mono',
                isDuplicateName || field.name.trim() === ''
                  ? 'border-danger-base focus:border-danger-base ring-danger-base/20'
                  : '',
              )}
              placeholder={t('optionSchema.keyPlaceholder')}
            />
          </SchemaFieldCell>
          <SchemaFieldCell label={t('optionSchema.label')} className="col-span-5">
            <Input
              type="text"
              aria-label={t('optionSchema.aria.label', fieldParam)}
              value={field.label}
              onChange={(e) => onChangeField({ label: e.target.value })}
              className="h-8 text-body"
              placeholder={t('optionSchema.labelPlaceholder')}
            />
          </SchemaFieldCell>
          <div className="col-span-3 flex items-center gap-1.5 pt-5">
            <Checkbox
              aria-label={t('optionSchema.aria.required', fieldParam)}
              checked={!!field.required}
              onChange={(e) => onChangeField({ required: e.target.checked || undefined })}
            />
            <FieldLabel className="normal-case">{t('optionSchema.required')}</FieldLabel>
          </div>
        </div>

        <SchemaFieldCell label={t('optionSchema.descriptionOptional')}>
          <Input
            type="text"
            aria-label={t('optionSchema.aria.description', fieldParam)}
            value={field.description || ''}
            onChange={(e) => onChangeField({ description: e.target.value || undefined })}
            className="h-8 text-body"
            placeholder={t('optionSchema.descriptionPlaceholder')}
          />
        </SchemaFieldCell>

        <TypeSpecEditor
          spec={field}
          onChange={(spec) => onChangeField(spec)}
          definitionNames={definitionNames}
          fieldName={field.name}
          scope={scope}
          isAppliedAndUnchanged={isAppliedAndUnchanged}
        />

        <SchemaFieldCell label={isGlobal ? t('optionSchema.value') : t('optionSchema.default')}>
          {!isGlobal && (
            <Select
              aria-label={t('optionSchema.aria.defaultSource', fieldParam)}
              value={field.default_global !== undefined ? 'global' : 'fixed'}
              onChange={(e) =>
                onChangeField(
                  e.target.value === 'global'
                    ? { default_global: globals[0]?.name ?? '' }
                    : { default_global: undefined },
                )
              }
              className="h-8 text-label mb-1.5"
            >
              <option value="fixed">{t('optionSchema.defaultSource.fixed')}</option>
              <option value="global">{t('optionSchema.defaultSource.global')}</option>
            </Select>
          )}
          {field.default_global !== undefined ? (
            <div className="space-y-1">
              <Select
                aria-label={t('optionSchema.aria.defaultGlobal', fieldParam)}
                value={field.default_global}
                onChange={(e) => onChangeField({ default_global: e.target.value })}
                className="h-8 text-label"
              >
                <option value="">{t('optionSchema.selectPlaceholder')}</option>
                {globals.map((g) => (
                  <option key={g.name} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </Select>
              <p className="text-caption text-text-muted">
                {linkedGlobal
                  ? t('optionSchema.linkedDefault', {
                      value: linkedValue === undefined ? t('optionSchema.unset') : summarizeValue(field, linkedValue),
                    })
                  : t('optionSchema.selectGlobal')}
              </p>
            </div>
          ) : (
            <OptionValueEditor
              spec={field}
              value={value}
              onChange={onChangeValue}
              name={isGlobal ? t('optionSchema.aria.value', fieldParam) : t('optionSchema.aria.default', fieldParam)}
              showResetControl={false}
            />
          )}
          {linkedBy.length > 0 && (
            <p className="text-caption text-text-muted mt-1">
              {t('optionSchema.linkedBy', { fields: linkedBy.join(', ') })}
            </p>
          )}
        </SchemaFieldCell>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('optionSchema.aria.remove', fieldParam)}
        onClick={onRemove}
        className="mt-1 text-text-muted hover:text-danger-base hover:bg-danger-base/10"
      >
        <Trash2 className="size-icon-md" />
      </Button>
    </div>
  );
}
