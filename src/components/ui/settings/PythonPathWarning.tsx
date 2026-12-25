import { AlertBox } from '../common/AlertBox';
import { useT } from '../../../hooks/useT';
import { isStorePythonAlias } from '../../../utils/pythonPath';

/** A warning under a Python interpreter field when the path is a Microsoft Store app execution alias. */
export function PythonPathWarning({ path }: { path: string | null | undefined }) {
  const t = useT();
  if (!isStorePythonAlias(path)) return null;
  return (
    <AlertBox variant="warning" className="mt-2" title={t('settings.python.storeAliasTitle')}>
      {t('settings.python.storeAliasWarning')}
    </AlertBox>
  );
}
