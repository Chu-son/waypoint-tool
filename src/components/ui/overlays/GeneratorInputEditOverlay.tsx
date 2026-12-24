import { Check, MousePointer2, X } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { generatorInputEditTarget } from '../../../stores/generatorInputEdit';
import { interactionKeyOf } from '../../../utils/pluginInputTransform';
import { FloatingActionBanner } from '../common/FloatingActionBanner';
import { useT } from '../../../hooks/useT';

/** Whether two input values are the same, as they would be stored. */
const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The banner over the canvas while the inputs of a generator are edited on it (`generator_input_edit`): which
 * input a press places, whether the edits still wait for a regeneration, and the buttons to keep them (Done)
 * or put the inputs back as they were when editing began (Cancel).
 */
export function GeneratorInputEditOverlay() {
  const t = useT();
  /** The input a press on empty canvas places, by its label; null while the editor is closed. */
  const inputLabel = useAppStore((state) => {
    const edit = generatorInputEditTarget(state);
    if (!edit) return null;
    return edit.inputs.find((i) => interactionKeyOf(i) === edit.inputKey)?.label || edit.inputKey;
  });
  const unapplied = useAppStore((state) => {
    const edit = generatorInputEditTarget(state);
    if (!edit) return false;
    const saved = state.nodes[edit.nodeId]?.generator_params?.interaction_data;
    return edit.inputs.some((input) => {
      const key = interactionKeyOf(input);
      return !sameValue(state.pluginInteractionData[key], saved?.[key]);
    });
  });

  if (inputLabel === null) return null;

  const finish = () => useAppStore.getState().transitionToMode({ mode: 'select' });
  const cancel = () => useAppStore.getState().cancelGeneratorInputEdit();

  return (
    <FloatingActionBanner
      icon={<MousePointer2 className="size-icon-md" />}
      title={t('mode.generatorInputEdit')}
      subtitle={inputLabel}
      statusText={
        unapplied ? (
          <span className="text-status-warning">{t('plugin.input.unapplied')}</span>
        ) : (
          <span className="italic">{t('generatorInputEdit.hint')}</span>
        )
      }
      actions={[
        {
          label: t('common.cancel'),
          icon: <X className="size-icon-sm" />,
          variant: 'secondary',
          onClick: cancel,
          title: t('generatorInputEdit.cancelTitle'),
        },
        {
          label: t('common.done'),
          icon: <Check className="size-icon-sm" />,
          variant: 'primary',
          onClick: finish,
          title: t('generatorInputEdit.doneTitle'),
        },
      ]}
    />
  );
}
