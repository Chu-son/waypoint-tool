import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ClipboardPaste } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Modal, ModalContent, ModalFooter, ModalHeader } from '../common/Modal';
import { Button } from '../common/Button';
import { Checkbox } from '../common/Checkbox';
import { FieldLabel } from '../common/FieldLabel';
import { pasteAttributes } from '../../../services/attributeCommands';
import {
  annotationAttributeTargets,
  snapshotAttributeKeys,
  waypointAttributeTargets,
  type AppearanceField,
  type AttributeKey,
  type AttributeSnapshot,
} from '../../../utils/bulkAttributes';
import type { MessageKey } from '../../../utils/i18n/translate';
import { useT } from '../../../hooks/useT';

const APPEARANCE_LABEL: Record<AppearanceField, MessageKey> = {
  color: 'common.color',
  visible: 'inspector.ann.showShape',
  labelVisible: 'inspector.ann.showLabel',
  showLength: 'inspector.ann.showLength',
};

/**
 * "Paste selected attributes": lists what the copy sets, each with a checkbox (all on at first), and pastes the
 * ones left on. Waypoints take the options only; options the schema no longer has cannot be pasted.
 */
export function PasteAttributesModal() {
  const { onto, clipboard, schema, close } = useAppStore(
    useShallow((state) => ({
      onto: state.attributePasteDialog,
      clipboard: state.attributeClipboard,
      schema: state.optionsSchema,
      close: state.closeAttributePasteDialog,
    })),
  );
  if (!onto || !clipboard) return null;
  // Keyed by what it pastes onto, so that the checkboxes start over for each opening.
  return (
    <PasteAttributesDialog key={onto.ids.join(',')} onto={onto} clipboard={clipboard} schema={schema} close={close} />
  );
}

function PasteAttributesDialog({
  onto,
  clipboard,
  schema,
  close,
}: {
  onto: NonNullable<ReturnType<typeof useAppStore.getState>['attributePasteDialog']>;
  clipboard: AttributeSnapshot;
  schema: ReturnType<typeof useAppStore.getState>['optionsSchema'];
  close: () => void;
}) {
  const t = useT();
  const optionDefs = schema?.options ?? [];
  const optionNames = optionDefs.map((opt) => opt.name);
  const keys = snapshotAttributeKeys(clipboard, optionNames);

  const pastable = (key: AttributeKey) =>
    key.startsWith('options.') ? optionNames.includes(key.slice('options.'.length)) : onto.kind === 'annotations';
  const [chosen, setChosen] = useState<Set<AttributeKey>>(() => new Set(keys.filter(pastable)));

  const targetCount = useMemo(() => {
    const state = useAppStore.getState();
    return onto.kind === 'nodes'
      ? waypointAttributeTargets(onto.ids, state.nodes).targetIds.length
      : annotationAttributeTargets(onto.ids, state.annotationObjects, state.annotationGroups).targetIds.length;
  }, [onto]);

  const toggle = (key: AttributeKey, on: boolean) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const handlePaste = async () => {
    const pasteKeys = keys.filter((key) => chosen.has(key));
    close();
    await pasteAttributes({ onto, keys: pasteKeys });
  };

  const optionKeys = keys.filter((key) => key.startsWith('options.'));
  const appearanceKeys = keys.filter((key) => key.startsWith('appearance.'));

  const row = (key: AttributeKey, label: string, value: unknown) => {
    const enabled = pastable(key);
    return (
      <label
        key={key}
        className="flex items-start gap-2 py-1 text-label select-none cursor-pointer has-[:disabled]:cursor-not-allowed"
      >
        <Checkbox
          aria-label={label}
          checked={enabled && chosen.has(key)}
          disabled={!enabled}
          onChange={(e) => toggle(key, e.target.checked)}
          className="mt-0.5"
        />
        <span className="min-w-0 flex-1">
          <span className={enabled ? 'text-text-base' : 'text-text-muted'}>{label}</span>
          <span className="block font-mono text-caption text-text-muted truncate">{formatValue(value)}</span>
          {key.startsWith('options.') && !enabled && (
            <span className="block text-caption text-status-warning">{t('attributes.dialog.notInSchema')}</span>
          )}
        </span>
      </label>
    );
  };

  return (
    <Modal isOpen onClose={close} size="md">
      <ModalHeader
        title={t('attributes.dialog.title')}
        icon={<ClipboardPaste className="size-icon-lg text-primary-text" />}
        onClose={close}
      />
      <ModalContent className="space-y-4">
        <div className="space-y-0.5 text-label text-text-muted">
          <p>{t('attributes.dialog.source', { name: clipboard.source.name || clipboard.source.id })}</p>
          <p>
            {t(onto.kind === 'nodes' ? 'attributes.dialog.targetsNodes' : 'attributes.dialog.targetsAnnotations', {
              count: targetCount,
            })}
          </p>
        </div>

        {keys.length === 0 ? (
          <p className="text-label text-text-muted italic">{t('attributes.dialog.empty')}</p>
        ) : (
          <>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setChosen(new Set(keys.filter(pastable)))}>
                {t('attributes.dialog.selectAll')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setChosen(new Set())}>
                {t('attributes.dialog.selectNone')}
              </Button>
            </div>
            {optionKeys.length > 0 && (
              <div>
                <FieldLabel className="text-label">{t('attributes.dialog.options')}</FieldLabel>
                {optionKeys.map((key) => {
                  const name = key.slice('options.'.length);
                  const def = optionDefs.find((opt) => opt.name === name);
                  return row(key, def?.label || name, clipboard.options[name]);
                })}
              </div>
            )}
            {appearanceKeys.length > 0 && (
              <div>
                <FieldLabel className="text-label">{t('attributes.dialog.appearance')}</FieldLabel>
                {onto.kind === 'nodes' && (
                  <p className="text-caption text-text-muted">{t('attributes.dialog.optionsOnly')}</p>
                )}
                {appearanceKeys.map((key) => {
                  const field = key.slice('appearance.'.length) as AppearanceField;
                  return row(key, t(APPEARANCE_LABEL[field]), clipboard.appearance?.[field]);
                })}
              </div>
            )}
          </>
        )}
      </ModalContent>
      <ModalFooter>
        <Button variant="secondary" onClick={close}>
          {t('common.cancel')}
        </Button>
        <Button variant="primary" disabled={chosen.size === 0 || targetCount === 0} onClick={() => void handlePaste()}>
          {t('attributes.dialog.apply')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function formatValue(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}
