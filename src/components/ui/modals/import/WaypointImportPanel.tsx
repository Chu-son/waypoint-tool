import { Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppStore } from '../../../../stores/appStore';
import { BackendAPI } from '../../../../api';
import { ModalContent, ModalFooter } from '../../common/Modal';
import { Button } from '../../common/Button';
import { Label } from '../../common/Label';
import { Input } from '../../common/Input';
import { Select } from '../../common/Select';
import { OptionCard } from '../../common/OptionCard';
import { FieldLabel } from '../../common/FieldLabel';
import { BrowseInput } from '../../common/BrowseInput';
import { AlertBox } from '../../common/AlertBox';
import { ExportTemplate, ImportFieldMapping } from '../../../../types/store';
import { buildWaypointsFromImport, DEFAULT_IMPORT_MAPPING } from '../../../../utils/importUtils';
import { resolveOptionsSchema } from '../../../../utils/optionSchema';
import { IMPORT_FILE_FILTERS, pickImportFile } from '../../../../services/importFiles';
import { notify } from '../../../../services/notify';
import { useT } from '../../../../hooks/useT';
import type { Translate } from '../../../../utils/i18n/translate';
import type { ImportPanelProps } from './types';
import { templateScopeLabel } from '../../../../utils/exportTemplateScope';
import { fileNameOf } from '../../../../utils/pathString';

type PreviewState = {
  count: number;
  errors: string[];
} | null;

const MAPPING_FIELDS = [
  'itemsPath',
  'x',
  'y',
  'z',
  'yaw',
  'qx',
  'qy',
  'qz',
  'qw',
  'optionsPath',
] as const satisfies readonly (keyof ImportFieldMapping)[];

type MappingField = (typeof MAPPING_FIELDS)[number];

/** 対応づけの欄に出す入力例。 */
const mappingHint = (key: MappingField, t: Translate): string => {
  switch (key) {
    case 'itemsPath':
      return t('import.wp.hint.itemsPath');
    case 'x':
    case 'y':
    case 'z':
      return t('import.wp.hint.axis', { axis: key });
    case 'yaw':
      return t('import.wp.hint.yaw');
    case 'optionsPath':
      return t('import.wp.hint.optionsPath');
    default:
      return t('import.wp.hint.quaternion');
  }
};

/** 外部のウェイポイントファイル（yaml / json）を、書式とフィールドの対応づけを指定して取り込む。 */
export function WaypointImportPanel({ onClose }: ImportPanelProps) {
  const t = useT();
  const exportTemplates = useAppStore((state) => state.exportTemplates);
  const defaultExportFormats = useAppStore((state) => state.defaultExportFormats);
  const rawOptionsSchema = useAppStore((state) => state.optionsSchema);
  const optionsSchema = resolveOptionsSchema(rawOptionsSchema);
  const addNode = useAppStore((state) => state.addNode);
  const runWithLoading = useAppStore((state) => state.runWithLoading);

  const [filePath, setFilePath] = useState<string | null>(null);
  const [formatId, setFormatId] = useState<string>('__default_yaml__');
  const [applyOptionsSchema, setApplyOptionsSchema] = useState(true);
  const [mapping, setMapping] = useState<ImportFieldMapping>(DEFAULT_IMPORT_MAPPING);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>(null);
  const [isBusy, setIsBusy] = useState(false);

  const selectedTemplate = useMemo(
    () => exportTemplates.find((tpl) => tpl.id === formatId),
    [exportTemplates, formatId],
  );
  const isCustomTemplate = !!selectedTemplate;

  const autoDetectMapping = async (tpl: ExportTemplate) => {
    setMappingError(null);
    try {
      setIsBusy(true);
      const detected = await BackendAPI.inferImportMapping(tpl.content, tpl.engine);
      setMapping(detected);
    } catch (err) {
      setMappingError(String(err));
      setMapping(DEFAULT_IMPORT_MAPPING);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectFormat = async (id: string) => {
    setFormatId(id);
    setPreview(null);
    setMappingError(null);
    const tpl = exportTemplates.find((x) => x.id === id);
    if (!tpl) return;
    if (tpl.importMapping) {
      setMapping(tpl.importMapping);
    } else {
      await autoDetectMapping(tpl);
    }
  };

  const handleSelectFile = async () => {
    const path = await pickImportFile(IMPORT_FILE_FILTERS.waypoints);
    if (!path) return;
    setFilePath(path);
    setPreview(null);
  };

  const runParse = async () => {
    if (!filePath) {
      void notify(t('import.wp.noFile'));
      return null;
    }
    try {
      setIsBusy(true);
      return await runWithLoading(
        {
          message: t('import.wp.parsing'),
          detail: filePath ? fileNameOf(filePath) : undefined,
          blocking: true,
        },
        async () => {
          const raw = await BackendAPI.importWaypointsRaw(filePath);
          const { nodes, errors } = buildWaypointsFromImport(raw, mapping, applyOptionsSchema ? optionsSchema : null);
          return { nodes, errors };
        },
      );
    } catch (err) {
      void notify(t('import.wp.parseFailed', { error: String(err) }));
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const handlePreview = async () => {
    const result = await runParse();
    if (!result) return;
    setPreview({ count: result.nodes.length, errors: result.errors });
  };

  const handleImport = async () => {
    const result = await runParse();
    if (!result) return;

    useAppStore.getState().runInHistoryTransaction(() => {
      result.nodes.forEach((node) => addNode(node));
    });

    const errorSummary = result.errors.length > 0 ? `\n${t('import.wp.skipped', { count: result.errors.length })}` : '';
    void notify(`${t('import.wp.done', { count: result.nodes.length })}${errorSummary}`);
    onClose();
  };

  return (
    <>
      <ModalContent className="p-0">
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          <div className="space-y-3">
            <FieldLabel>{t('import.sourceFile')}</FieldLabel>
            <BrowseInput value={filePath ?? ''} placeholder={t('import.noFile')} onBrowseClick={handleSelectFile} />
          </div>

          <div className="space-y-3">
            <FieldLabel>{t('import.wp.format')}</FieldLabel>
            <Select value={formatId} onChange={(e) => void handleSelectFormat(e.target.value)}>
              {defaultExportFormats
                .filter((f) => f.enabled)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {`${f.name} (.${f.extension})`}
                  </option>
                ))}
              {exportTemplates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {`${tpl.name} (.${tpl.extension}) ${templateScopeLabel(tpl, t)}`}
                </option>
              ))}
            </Select>
          </div>

          {isCustomTemplate && (
            <div className="space-y-4 bg-surface-group p-4 rounded-group border border-border-group shadow-inner">
              <div className="flex items-center justify-between">
                <FieldLabel>{t('import.wp.mapping')}</FieldLabel>
                <Button
                  variant="ghost"
                  onClick={() => selectedTemplate && autoDetectMapping(selectedTemplate)}
                  disabled={isBusy}
                  className="text-caption px-3 py-1"
                >
                  <Wand2 className="size-icon-sm mr-1.5" />
                  {t('import.wp.autoDetect')}
                </Button>
              </div>
              {mappingError && (
                <AlertBox variant="danger" title={t('import.wp.mappingError')}>
                  {mappingError}
                </AlertBox>
              )}
              <div className="grid grid-cols-2 gap-3">
                {MAPPING_FIELDS.map((key) => (
                  <div key={key} className="space-y-1">
                    <Label className="text-caption text-text-muted">{t(`import.wp.field.${key}`)}</Label>
                    <Input
                      value={mapping[key] ?? ''}
                      placeholder={mappingHint(key, t)}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [key]: e.target.value || undefined }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-border-base">
            <OptionCard
              checked={applyOptionsSchema}
              onChange={setApplyOptionsSchema}
              title={t('import.wp.applySchema')}
              description={t('import.wp.applySchemaHelp')}
            />
          </div>

          {preview && (
            <AlertBox
              variant={preview.errors.length > 0 ? 'warning' : 'info'}
              title={t('import.wp.ready', { count: preview.count })}
            >
              {preview.errors.length > 0 && (
                <ul className="list-disc list-inside space-y-0.5 mt-1">
                  {preview.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </AlertBox>
          )}
        </div>
      </ModalContent>

      <ModalFooter>
        <Button variant="ghost" onClick={onClose} className="px-6 text-text-muted font-bold">
          {t('common.cancel')}
        </Button>
        <Button variant="ghost" onClick={handlePreview} disabled={!filePath || isBusy} className="px-6">
          {t('import.wp.preview')}
        </Button>
        <Button onClick={handleImport} disabled={!filePath || isBusy}>
          {t('common.import')}
        </Button>
      </ModalFooter>
    </>
  );
}
