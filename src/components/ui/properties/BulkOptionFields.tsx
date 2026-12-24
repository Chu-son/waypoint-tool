import type { ReactNode } from 'react';
import { historyEditTransactions } from '../../../stores/history/historyEditHandlers';
import type { OptionDef, OptionValue, WaypointOptions } from '../../../types/store';
import type { OptionsSchema } from '../../../types/options';
import { commonValue } from '../../../utils/bulkAttributes';
import { OptionValueEditor, ValueEditTransactionContext } from './OptionValueEditor';

interface BulkOptionFieldsProps {
  /** The effective schema (refs resolved). */
  schema: OptionsSchema;
  /** The options of every element edited (one element for a single selection). */
  values: readonly (WaypointOptions | undefined)[];
  /** Sets (or, with `undefined`, unsets) an option on every element edited. */
  onChange: (name: string, value: OptionValue | undefined) => void;
  /** The header above each field. */
  renderTitle: (opt: OptionDef) => ReactNode;
  /** Changes when other elements are edited, so that half-typed values do not carry over to them. */
  editKey: string;
}

/**
 * The custom option fields of one or many waypoints or annotations. A value the elements share is shown and
 * edited as it is; one that differs shows as "Mixed", and whatever is entered (or reset) applies to all.
 */
export function BulkOptionFields({ schema, values, onChange, renderTitle, editKey }: BulkOptionFieldsProps) {
  return (
    <ValueEditTransactionContext.Provider value={historyEditTransactions}>
      <div className="space-y-2">
        {schema.options.map((opt) => {
          const shared = commonValue<OptionValue>(values.map((options) => options?.[opt.name]));
          return (
            <div key={`${editKey}:${opt.name}`}>
              {renderTitle(opt)}
              <OptionValueEditor
                spec={opt}
                value={shared.mixed ? undefined : shared.value}
                defaultValue={opt.default}
                defaultGlobal={opt.default_global}
                mixed={shared.mixed}
                onChange={(value) => onChange(opt.name, value)}
                name={opt.name}
              />
            </div>
          );
        })}
      </div>
    </ValueEditTransactionContext.Provider>
  );
}
