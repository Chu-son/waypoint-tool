import { DialogAPI } from '../api';
import { useAppStore } from '../stores/appStore';
import { t } from '../utils/i18n/translate';

/**
 * Checks whether there are unsaved changes in the project.
 * If dirty, displays a confirmation dialog asking the user whether to discard changes.
 * Returns true if the user confirmed discard or if the project was not dirty.
 */
export async function confirmDiscardChanges(): Promise<boolean> {
  if (!useAppStore.getState().isDirty) return true;
  return await DialogAPI.ask(t('project.unsavedConfirm'), {
    title: t('project.unsavedTitle'),
    kind: 'warning',
  });
}
