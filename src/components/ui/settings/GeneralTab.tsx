import { useAppStore } from '../../../stores/appStore';
import { Select } from '../common/Select';
import { FormField } from '../common/FormField';
import { Slider } from '../common/Slider';
import { BrowseInput } from '../common/BrowseInput';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { Sliders, Terminal, Settings2, Zap } from 'lucide-react';
import { TabSectionHeader } from './TabSectionHeader';
import { SettingsSection } from './SettingsSection';
import { SettingsPage } from './SettingsPage';
import { useT } from '../../../hooks/useT';
import {
  LANGUAGES,
  LANGUAGE_NATIVE_NAMES,
  normalizeLanguageSetting,
  resolveLanguage,
  systemLocale,
} from '../../../utils/i18n/language';

export function GeneralTab() {
  const lastDirectory = useAppStore((state) => state.lastDirectory);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const globalPythonPath = useAppStore((state) => state.globalPythonPath);

  const exportIntegersAsFloat = useAppStore((state) => state.exportIntegersAsFloat);
  const enableBlendCache = useAppStore((state) => state.enableBlendCache);

  const setIndexStartIndex = useAppStore((state) => state.setIndexStartIndex);
  const setExportIntegersAsFloat = useAppStore((state) => state.setExportIntegersAsFloat);
  const setEnableBlendCache = useAppStore((state) => state.setEnableBlendCache);
  const setGlobalPythonPath = useAppStore((state) => state.setGlobalPythonPath);
  const language = useAppStore((state) => state.language);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const t = useT();

  return (
    <SettingsPage
      header={
        <TabSectionHeader
          title={t('settings.general.title')}
          subtitle={t('settings.general.subtitle')}
          icon={Sliders}
        />
      }
    >
      {/* 1. System & Coordinate Conventions */}
      <SettingsSection
        title={t('settings.general.conventions')}
        description={t('settings.general.conventionsDescription')}
        icon={Settings2}
      >
        <FormField label={t('settings.general.language')} description={t('settings.general.languageDescription')}>
          <Select
            aria-label={t('settings.general.language')}
            value={language}
            onChange={(e) => setLanguage(normalizeLanguageSetting(e.target.value))}
            className="w-full"
          >
            <option value="system">
              {t('settings.general.languageSystem', {
                language: LANGUAGE_NATIVE_NAMES[resolveLanguage('system', systemLocale())],
              })}
            </option>
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_NATIVE_NAMES[lang]}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField label={t('settings.general.indexStart')} description={t('settings.general.indexStartDescription')}>
            <Select
              value={indexStartIndex}
              onChange={(e) => setIndexStartIndex(parseInt(e.target.value) as 0 | 1)}
              className="w-full"
            >
              <option value={0}>{t('settings.general.indexStart0')}</option>
              <option value={1}>{t('settings.general.indexStart1')}</option>
            </Select>
          </FormField>

          <FormField
            label={t('settings.general.decimalPrecision')}
            labelRight={String(decimalPrecision)}
            description={t('settings.general.decimalPrecisionDescription')}
          >
            <Slider
              min={0}
              max={12}
              step={1}
              value={decimalPrecision}
              onChange={(e) =>
                useAppStore.setState({
                  decimalPrecision: parseInt(e.target.value),
                  isDirty: true,
                })
              }
            />
          </FormField>
        </div>

        <FormField
          label={t('settings.general.integersAsFloat')}
          description={t('settings.general.integersAsFloatDescription')}
        >
          <ToggleSwitch
            checked={exportIntegersAsFloat}
            onChange={setExportIntegersAsFloat}
            title={t('settings.general.integersAsFloat')}
          />
        </FormField>

        <FormField
          label={t('settings.general.lastDirectory')}
          description={t('settings.general.lastDirectoryDescription')}
        >
          <div className="p-3 bg-surface-group border border-border-group rounded-group text-label text-text-muted font-mono break-all line-clamp-2 shadow-inner">
            {lastDirectory || t('common.none')}
          </div>
        </FormField>
      </SettingsSection>

      {/* 2. Performance */}
      <SettingsSection
        title={t('settings.general.performance')}
        description={t('settings.general.performanceDescription')}
        icon={Zap}
      >
        <FormField label={t('settings.general.blendCache')} description={t('settings.general.blendCacheDescription')}>
          <ToggleSwitch
            checked={enableBlendCache}
            onChange={setEnableBlendCache}
            title={t('settings.general.blendCache')}
          />
        </FormField>
      </SettingsSection>

      {/* 3. Python Environment */}
      <SettingsSection
        title={t('settings.general.python')}
        description={t('settings.general.pythonDescription')}
        icon={Terminal}
      >
        <FormField label={t('settings.general.pythonPath')} description={t('settings.general.pythonPathDescription')}>
          <BrowseInput
            value={globalPythonPath}
            onChange={setGlobalPythonPath}
            placeholder={t('settings.general.pythonPathPlaceholder')}
            list="python-envs"
          />
        </FormField>
      </SettingsSection>
    </SettingsPage>
  );
}
