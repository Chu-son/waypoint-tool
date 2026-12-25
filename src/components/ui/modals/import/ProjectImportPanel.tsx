import { useState } from 'react';
import { useAppStore } from '../../../../stores/appStore';
import { ModalContent, ModalFooter } from '../../common/Modal';
import { Button } from '../../common/Button';
import { FieldLabel } from '../../common/FieldLabel';
import { BrowseInput } from '../../common/BrowseInput';
import { AlertBox } from '../../common/AlertBox';
import {
  IMPORT_FILE_FILTERS,
  ImportFileError,
  pickImportFile,
  readProjectFile,
} from '../../../../services/importFiles';
import { notify, notifyError } from '../../../../services/notify';
import { applyProjectImportPlan } from '../../../../services/projectImport';
import { PROJECT_IMPORT_CATEGORIES, type ProjectImportCategoryId } from '../../../../utils/import/projectImportPlan';
import { useT } from '../../../../hooks/useT';
import { ProjectImportCategoryRow } from './ProjectImportCategoryRow';
import { useProjectImport } from './useProjectImport';
import type { ImportPanelProps } from './types';
import { fileNameOf } from '../../../../utils/pathString';

const GROUPS = ['settings', 'data'] as const;

/** Categories whose import Undo takes back (`importSlice.applyProjectImport`, step 2). */
const UNDOABLE_CATEGORIES: ProjectImportCategoryId[] = ['waypoints', 'annotations', 'maps', 'exportRegions', 'geoMap'];

/**
 * 他のプロジェクト（.wptroj）から、必要な設定やデータだけを選んで取り込む。
 * 設定は今のプロジェクトとの差分を見て採否を決め、データは新しい ID で追加する。
 */
export function ProjectImportPanel({ onClose }: ImportPanelProps) {
  const t = useT();
  const runWithLoading = useAppStore((state) => state.runWithLoading);
  const state = useProjectImport();
  const [filePath, setFilePath] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { loaded, plan, schemaErrors } = state;

  const handleSelectFile = async () => {
    const path = await pickImportFile(IMPORT_FILE_FILTERS.project);
    if (!path) return;
    setFilePath(path);
    try {
      const data = await runWithLoading(
        { message: t('import.project.loading'), detail: fileNameOf(path), blocking: true },
        () => readProjectFile(path),
      );
      state.load(data);
    } catch (err) {
      void notifyError(err instanceof ImportFileError ? err.message : t('import.readFailed', { error: String(err) }));
    }
  };

  const handleImport = async () => {
    if (!plan) return;
    setIsBusy(true);
    try {
      const applied = await applyProjectImportPlan(plan);
      if (!applied) return;
      void notify(t('import.project.imported'));
      onClose();
    } finally {
      setIsBusy(false);
    }
  };

  const hasUndoableData = UNDOABLE_CATEGORIES.some((id) => state.categories.has(id));

  return (
    <>
      <ModalContent className="space-y-6 p-6">
        <div className="space-y-3">
          <FieldLabel>{t('import.project.file')}</FieldLabel>
          <BrowseInput value={filePath ?? ''} placeholder={t('import.noFile')} onBrowseClick={handleSelectFile} />
        </div>

        {loaded &&
          GROUPS.map((kind) => (
            <div key={kind} className="space-y-2">
              <div>
                <FieldLabel>{t(`import.project.${kind}`)}</FieldLabel>
                <p className="mt-0.5 text-caption text-text-muted">{t(`import.project.${kind}Hint`)}</p>
              </div>
              <ul className="space-y-1.5">
                {PROJECT_IMPORT_CATEGORIES.filter((c) => c.kind === kind).map((c) => (
                  <ProjectImportCategoryRow key={c.id} id={c.id} state={state} />
                ))}
              </ul>
            </div>
          ))}

        {schemaErrors.length > 0 && (
          <AlertBox variant="danger" title={t('import.project.schemaInvalid')}>
            <ul className="list-disc list-inside space-y-0.5 mt-1">
              {schemaErrors.slice(0, 5).map((e, i) => (
                <li key={i}>{`${e.message} (${e.path})`}</li>
              ))}
            </ul>
            {t('import.schema.invalidHelp')}
          </AlertBox>
        )}

        {plan && plan.warnings.length > 0 && (
          <AlertBox variant="warning" title={t('import.project.warnings')}>
            <ul className="list-disc list-inside space-y-0.5 mt-1">
              {plan.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </AlertBox>
        )}

        {hasUndoableData && (
          <AlertBox variant="info" title={t('import.project.undo')}>
            {t('import.project.undoBody')}
          </AlertBox>
        )}
      </ModalContent>

      <ModalFooter>
        <Button variant="ghost" onClick={onClose} className="px-6 text-text-muted font-bold">
          {t('common.cancel')}
        </Button>
        <Button onClick={handleImport} disabled={!state.canImport || isBusy}>
          {t('common.import')}
        </Button>
      </ModalFooter>
    </>
  );
}
