import { useAppStore } from '../../../stores/appStore';
import { historyEditTransactions } from '../../../stores/history/historyEditHandlers';
import { AnnotationObject, OptionDef, OptionValue } from '../../../types/store';
import { InspectorGroup } from './InspectorGroup';
import { Label } from '../common/Label';
import { OptionValueEditor, ValueEditTransactionContext } from './OptionValueEditor';
import { resolveOptionsSchema } from '../../../utils/optionSchema';
import { useT } from '../../../hooks/useT';

export function AnnotationCustomOptionsGroup({ obj }: { obj: AnnotationObject }) {
  const t = useT();
  const rawOptionsSchema = useAppStore((state) => state.optionsSchema);
  const optionsSchema = resolveOptionsSchema(rawOptionsSchema);
  const updateAnnotationObject = useAppStore((state) => state.updateAnnotationObject);

  if (!optionsSchema || !optionsSchema.options || optionsSchema.options.length === 0) {
    return null;
  }

  return (
    <InspectorGroup id="annotation.options" title={t('inspector.customOptions')}>
      <ValueEditTransactionContext.Provider value={historyEditTransactions}>
        <div className="space-y-2">
          {optionsSchema.options.map((opt: OptionDef) => (
            <div key={`${obj.id}:${opt.name}`} className="space-y-1">
              <Label className="text-caption flex items-center justify-between">
                <span>
                  {opt.label || opt.name}
                  {opt.required && (
                    <span className="text-danger-base ml-0.5" title={t('inspector.required')}>
                      *
                    </span>
                  )}
                </span>
                <span className="opacity-50 text-caption uppercase font-normal">({opt.type})</span>
              </Label>
              <OptionValueEditor
                spec={opt}
                value={obj.options?.[opt.name]}
                defaultValue={opt.default}
                defaultGlobal={opt.default_global}
                onChange={(v: OptionValue | undefined) => {
                  const current = useAppStore.getState().annotationObjects[obj.id];
                  const next = { ...(current?.options || {}) };
                  if (v === undefined) delete next[opt.name];
                  else next[opt.name] = v;
                  updateAnnotationObject(obj.id, { options: next });
                }}
                name={opt.name}
              />
            </div>
          ))}
        </div>
      </ValueEditTransactionContext.Provider>
    </InspectorGroup>
  );
}
