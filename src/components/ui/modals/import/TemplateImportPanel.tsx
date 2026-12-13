import { useMemo, useState } from 'react';
import { useAppStore } from '../../../../stores/appStore';
import { ModalContent, ModalFooter } from '../../common/Modal';
import { Button } from '../../common/Button';
import { FieldLabel } from '../../common/FieldLabel';
import { BrowseInput } from '../../common/BrowseInput';
import { AlertBox } from '../../common/AlertBox';
import { Input } from '../../common/Input';
import { Select } from '../../common/Select';
import { TextDiffView } from '../../common/TextDiffView';
import {
  IMPORT_FILE_FILTERS,
  ImportFileError,
  pickImportFile,
  readTemplateFile,
  type TemplateFileData,
} from '../../../../services/importFiles';
import { notify, notifyError } from '../../../../services/notify';
import { applyTemplateImport, type TemplateImportAction } from '../../../../services/templateImport';
import { diffLines } from '../../../../utils/diff/lineDiff';
import { diffTemplates } from '../../../../utils/import/projectImportPlan';
import { useT } from '../../../../hooks/useT';
import { templatePropertiesText } from './diffRows';
import type { ImportPanelProps } from './types';

/**
 * エクスポートテンプレートのファイル（.wpt_template）を取り込む。
 * 同じ名前のテンプレートがあれば内容の差分を見せ、上書きするか別のテンプレートとして追加するかを選ばせる。
 */
export function TemplateImportPanel({ onClose }: ImportPanelProps) {
  const t = useT();
  const exportTemplates = useAppStore((state) => state.exportTemplates);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [data, setData] = useState<TemplateFileData | null>(null);
  const [action, setAction] = useState<TemplateImportAction>('add');
  const [name, setName] = useState('');
  const [scope, setScope] = useState<'global' | 'local'>('global');

  const item = useMemo(
    () => (data ? diffTemplates(exportTemplates, [{ ...data, id: 'incoming' }])[0] : null),
    [data, exportTemplates],
  );
  const match = item?.match;
  const matchScope = match?.scope === 'local' ? 'local' : 'global';

  const handleSelectFile = async () => {
    const path = await pickImportFile(IMPORT_FILE_FILTERS.template);
    if (!path) return;
    setFilePath(path);
    try {
      const file = await readTemplateFile(path);
      const existing = exportTemplates.find((tpl) => tpl.name === file.name);
      setData(file);
      setAction(existing ? 'overwrite' : 'add');
      setName(existing ? `${file.name} (Imported)` : file.name);
      setScope('global');
    } catch (err) {
      setData(null);
      void notifyError(err instanceof ImportFileError ? err.message : t('import.readFailed', { error: String(err) }));
    }
  };

  const handleImport = () => {
    if (!data) return;
    if (action === 'overwrite' && match) applyTemplateImport(data, { action: 'overwrite', match });
    else applyTemplateImport(data, { action: 'add', name: name.trim() || data.name, scope });
    void notify(t('import.tpl.imported'));
    onClose();
  };

  const isIdentical = item?.status === 'unchanged';
  // 名前やスコープの入力のたびに差分を作り直さない
  const templateDiff = useMemo(
    () =>
      data && match && !isIdentical
        ? {
            properties: diffLines(templatePropertiesText(match), templatePropertiesText(data)),
            content: diffLines(match.content, data.content),
          }
        : null,
    [data, match, isIdentical],
  );

  return (
    <>
      <ModalContent className="space-y-6 p-6">
        <div className="space-y-3">
          <FieldLabel>{t('import.sourceFile')}</FieldLabel>
          <BrowseInput value={filePath ?? ''} placeholder={t('import.noFile')} onBrowseClick={handleSelectFile} />
        </div>

        {data && item && (
          <div className="space-y-4">
            {!match && (
              <AlertBox variant="info" title={t('import.tpl.new', { name: data.name })}>
                {t('import.tpl.newBody')}
              </AlertBox>
            )}
            {match && isIdentical && (
              <AlertBox variant="success" title={t('import.tpl.upToDate', { name: data.name })}>
                {t(`import.tpl.upToDateBody.${matchScope}`)}
              </AlertBox>
            )}
            {match && !isIdentical && (
              <AlertBox variant="warning" title={t(`import.tpl.exists.${matchScope}`, { name: data.name })}>
                {t('import.tpl.existsBody')}
              </AlertBox>
            )}

            {templateDiff && (
              <div className="space-y-3">
                <FieldLabel>{t('import.tpl.properties')}</FieldLabel>
                <TextDiffView lines={templateDiff.properties} aria-label={t('import.tpl.propertyChanges')} />
                <FieldLabel>{t('import.tpl.content')}</FieldLabel>
                <TextDiffView lines={templateDiff.content} aria-label={t('import.tpl.contentChanges')} />
              </div>
            )}

            {match && !isIdentical && (
              <fieldset className="space-y-1.5">
                <legend className="sr-only">{t('import.tpl.action')}</legend>
                <label className="flex items-center gap-2 cursor-pointer text-body text-text-base">
                  <input
                    type="radio"
                    name="templateImportAction"
                    checked={action === 'overwrite'}
                    onChange={() => setAction('overwrite')}
                  />
                  {t('import.tpl.overwrite')}
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-body text-text-base">
                  <input
                    type="radio"
                    name="templateImportAction"
                    checked={action === 'add'}
                    onChange={() => setAction('add')}
                  />
                  {t('import.tpl.add')}
                </label>
              </fieldset>
            )}

            {action === 'add' && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <FieldLabel htmlFor="template-import-name">{t('import.tpl.name')}</FieldLabel>
                  <Input id="template-import-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="template-import-scope">{t('import.tpl.scope')}</FieldLabel>
                  <Select
                    id="template-import-scope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as 'global' | 'local')}
                  >
                    <option value="global">{t('import.tpl.scope.global')}</option>
                    <option value="local">{t('import.tpl.scope.local')}</option>
                  </Select>
                </div>
              </div>
            )}
          </div>
        )}
      </ModalContent>

      <ModalFooter>
        <Button variant="ghost" onClick={onClose} className="px-6 text-text-muted font-bold">
          {t('common.cancel')}
        </Button>
        <Button onClick={handleImport} disabled={!data || (isIdentical && action === 'overwrite')}>
          {t('common.import')}
        </Button>
      </ModalFooter>
    </>
  );
}
