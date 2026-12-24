/**
 * User notifications and confirmations (docs/RULES.md §6.2).
 *
 * Use these instead of `window.alert` / `window.confirm`: they go through the native dialog in
 * the desktop app, don't block the renderer thread, and can be stubbed at the `DialogAPI` boundary
 * in tests.
 */
import { DialogAPI } from '../api';
import type { ChooseDialogOptions, ChooseResult, MessageDialogOptions } from '../api/types';
import { t } from '../utils/i18n/translate';

/** Show a message to the user. Resolves when the dialog is dismissed. */
export function notify(message: string, options?: MessageDialogOptions): Promise<void> {
  return DialogAPI.message(message, options);
}

/** Show an error message to the user. */
export function notifyError(message: string, title?: string): Promise<void> {
  return DialogAPI.message(message, { title: title ?? t('common.error'), kind: 'error' });
}

/** Ask the user to confirm an action. Resolves to `true` if they accept. */
export function confirmAction(message: string, options?: MessageDialogOptions): Promise<boolean> {
  return DialogAPI.ask(message, { kind: 'warning', ...options });
}

/** Ask with three outcomes (yes / no / cancel). Closing the dialog counts as `cancel`. */
export function chooseAction(message: string, options?: ChooseDialogOptions): Promise<ChooseResult> {
  return DialogAPI.choose(message, { kind: 'info', ...options });
}
