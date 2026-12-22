/**
 * "Copy attributes / paste attributes" as the menus, the Inspector and the keyboard shortcuts run them: the
 * store does the work; this adds the report shown when a paste left something out.
 */
import { useAppStore, type AppState } from '../stores/appStore';
import {
  selectedAttributeElements,
  type AttributeElements,
  type AttributePasteResult,
} from '../stores/slices/bulkAttributeSlice';
import type { AttributeKey } from '../utils/bulkAttributes';
import { t } from '../utils/i18n/translate';
import { notify } from './notify';

/** Whether the attributes of `from` (or else the selection) can be copied: one waypoint or annotation object. */
export function canCopyAttributes(
  from?: AttributeElements,
  state: Pick<AppState, 'selection' | 'nodes' | 'annotationObjects'> = useAppStore.getState(),
): boolean {
  const elements = from ?? selectedAttributeElements(state);
  if (!elements || elements.ids.length !== 1) return false;
  const [id] = elements.ids;
  return elements.kind === 'nodes' ? state.nodes[id]?.type === 'manual' : !!state.annotationObjects[id];
}

/** Whether there is a copy, and elements (`onto`, or else the selection) to paste it onto. */
export function canPasteAttributes(onto?: AttributeElements): boolean {
  const state = useAppStore.getState();
  return !!state.attributeClipboard && !!(onto ?? selectedAttributeElements(state));
}

export function copyAttributes(from?: AttributeElements): boolean {
  return useAppStore.getState().copyAttributes(from);
}

/**
 * Pastes the copy (all of it, or `keys`) onto `onto` (or else the selection). Says what was left out, when
 * anything was; a paste that went through whole needs no message (the change shows, and can be undone).
 */
export async function pasteAttributes(
  options: { onto?: AttributeElements; keys?: AttributeKey[] } = {},
): Promise<AttributePasteResult | null> {
  const result = useAppStore.getState().pasteAttributes(options);
  if (!result) return null;
  const report = pasteReport(result);
  if (report) await notify(report, { title: t('attributes.report.title'), kind: 'info' });
  return result;
}

export function openAttributePasteDialog(onto?: AttributeElements): void {
  useAppStore.getState().openAttributePasteDialog(onto);
}

/** The message after a paste, or null when everything named was pasted. */
export function pasteReport(result: AttributePasteResult): string | null {
  if (result.targetCount === 0) {
    return [t('attributes.report.noTargets'), skippedLine(result)].filter(Boolean).join('\n');
  }
  if (result.skippedCount === 0 && result.unknownOptions.length === 0) return null;
  return [
    t('attributes.report.changed', { count: result.changedCount }),
    skippedLine(result),
    result.unknownOptions.length > 0
      ? t('attributes.report.unknown', { names: result.unknownOptions.join(t('common.listSeparator')) })
      : null,
  ]
    .filter(Boolean)
    .join('\n');
}

function skippedLine(result: AttributePasteResult): string | null {
  return result.skippedCount > 0 ? t('attributes.report.skipped', { count: result.skippedCount }) : null;
}
