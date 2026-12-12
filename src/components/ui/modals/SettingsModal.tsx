import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAppStore } from '../../../stores/appStore';

import { GeneralTab } from '../settings/GeneralTab';
import { AppearanceTab } from '../settings/AppearanceTab';
import { OptionSchemaTab } from '../settings/OptionSchemaTab';
import { RobotFootprintTab } from '../settings/RobotFootprintTab';
import { ExportTemplatesTab } from '../settings/ExportTemplatesTab';
import { PluginsTab } from '../settings/PluginsTab';
import { ConditionalStylesTab } from '../settings/ConditionalStylesTab';
import type { ReportSettingsDraft, SettingsDraft } from '../settings/SettingsPage';
import { Modal, ModalHeader, ModalContent } from '../common/Modal';
import { Button } from '../common/Button';
import { cn } from '../../../utils/cn';
import { chooseAction } from '../../../services/notify';
import { Sliders, Palette, Database, Sparkles, Bot, FileCode, Puzzle, LucideIcon } from 'lucide-react';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/translate';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabType = 'general' | 'appearance' | 'options' | 'conditional_styles' | 'robot' | 'export' | 'plugins';

interface TabEntry {
  id: TabType;
  label: MessageKey;
  icon: LucideIcon;
}

/**
 * The sidebar, split by how a tab's edits take effect: most tabs write to the settings as you edit, while the
 * Apply tabs keep a draft until Apply is pressed. Labels are message keys, translated when drawn.
 */
const TAB_GROUPS: { id: string; label: MessageKey; tabs: TabEntry[] }[] = [
  {
    id: 'immediate',
    label: 'settings.group.immediate',
    tabs: [
      { id: 'general', label: 'settings.tab.general', icon: Sliders },
      { id: 'appearance', label: 'settings.tab.appearance', icon: Palette },
      { id: 'conditional_styles', label: 'settings.tab.conditionalStyles', icon: Sparkles },
      { id: 'export', label: 'settings.tab.exportTemplates', icon: FileCode },
      { id: 'plugins', label: 'settings.tab.plugins', icon: Puzzle },
    ],
  },
  {
    id: 'on-apply',
    label: 'settings.group.onApply',
    tabs: [
      { id: 'options', label: 'settings.tab.optionSchema', icon: Database },
      { id: 'robot', label: 'settings.tab.robotFootprint', icon: Bot },
    ],
  },
];

const TAB_LABELS = Object.fromEntries(TAB_GROUPS.flatMap((g) => g.tabs).map((tab) => [tab.id, tab.label])) as Record<
  TabType,
  MessageKey
>;

/** What happens after the unapplied-changes question is answered: the buttons name it. */
const LEAVE_LABELS = {
  switch: { yes: 'settings.unapplied.applyAndSwitch', no: 'settings.unapplied.discardAndSwitch' },
  close: { yes: 'settings.unapplied.applyAndClose', no: 'settings.unapplied.discardAndClose' },
} as const satisfies Record<string, { yes: MessageKey; no: MessageKey }>;

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const t = useT();
  const [activeTab, setActiveTab] = useState<TabType>('general');
  const modalTabFromStore = useAppStore((state) => state.settingsModalTab);
  const globalPythonPath = useAppStore((state) => state.globalPythonPath);

  const [pythonEnvs, setPythonEnvs] = useState<string[]>([]);
  const [bundledSdkVersion, setBundledSdkVersion] = useState<string | null>(null);

  // Only the open tab is mounted, so at most one tab holds a draft at a time.
  const draftRef = useRef<{ tab: TabType; draft: SettingsDraft } | null>(null);
  const [dirtyTab, setDirtyTab] = useState<TabType | null>(null);
  const isAskingRef = useRef(false);

  const draftReporters = useMemo(() => {
    const reporterFor =
      (tab: TabType): ReportSettingsDraft =>
      (draft) => {
        if (draft) {
          draftRef.current = { tab, draft };
          setDirtyTab(tab);
        } else if (draftRef.current?.tab === tab) {
          draftRef.current = null;
          setDirtyTab(null);
        }
      };
    return { options: reporterFor('options'), robot: reporterFor('robot') };
  }, []);

  /**
   * Resolves to `true` when the open tab may be left: it has no draft, or the user applied or discarded it.
   * `action` is what happens next (switching tabs or closing), named in the dialog's buttons.
   */
  const confirmLeave = useCallback(
    async (action: keyof typeof LEAVE_LABELS) => {
      const entry = draftRef.current;
      if (!entry) return true;
      if (isAskingRef.current) return false;
      isAskingRef.current = true;
      try {
        const answer = await chooseAction(t('settings.unapplied.message', { tab: t(TAB_LABELS[entry.tab]) }), {
          title: t('settings.unapplied.title'),
          kind: 'warning',
          labels: {
            yes: t(LEAVE_LABELS[action].yes),
            no: t(LEAVE_LABELS[action].no),
            cancel: t('common.cancel'),
          },
        });
        if (answer === 'cancel') return false;
        if (answer === 'yes') {
          if (!(await entry.draft.apply())) return false;
        } else {
          entry.draft.discard();
        }
        // Clear the mark together with leaving, rather than waiting for the tab to report from its unmount.
        draftRef.current = null;
        setDirtyTab(null);
        return true;
      } finally {
        isAskingRef.current = false;
      }
    },
    [t],
  );

  // Without a draft these act at once; only a draft makes them wait for the user's answer.
  const selectTab = async (tab: TabType) => {
    if (tab === activeTab) return;
    if (!draftRef.current || (await confirmLeave('switch'))) setActiveTab(tab);
  };

  const requestClose = useCallback(async () => {
    if (!draftRef.current || (await confirmLeave('close'))) onClose();
  }, [confirmLeave, onClose]);

  // Sync when opened
  useEffect(() => {
    if (isOpen) {
      setActiveTab(modalTabFromStore);
      import('../../../api').then(({ BackendAPI }) => {
        BackendAPI.getPythonEnvironments()
          .then((envs) => setPythonEnvs(envs))
          .catch(console.error);
        BackendAPI.checkSdkVersion()
          .then((v) => setBundledSdkVersion(v))
          .catch(() => setBundledSdkVersion(null));
      });
    }
  }, [isOpen, modalTabFromStore]);

  return (
    <Modal isOpen={isOpen} onClose={() => void requestClose()} size="4xl" className="h-[85vh]">
      <datalist id="python-envs">
        {pythonEnvs.map((env, i) => (
          <option key={i} value={env} />
        ))}
      </datalist>

      <ModalHeader onClose={() => void requestClose()}>
        <div className="flex items-center gap-3">
          <span>{t('settings.title')}</span>
        </div>
      </ModalHeader>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <nav
          aria-label={t('settings.sections')}
          className="w-40 sm:w-48 md:w-60 bg-surface-group border-r border-border-base p-2 sm:p-2.5 shrink-0 space-y-3 overflow-y-auto"
        >
          {TAB_GROUPS.map((group) => (
            <div key={group.id} role="group" aria-label={t(group.label)} className="space-y-1">
              <div className="px-2.5 pt-1 pb-0.5 text-caption group-heading text-text-muted" aria-hidden="true">
                {t(group.label)}
              </div>
              {group.tabs.map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                const isDirty = dirtyTab === tab.id;
                return (
                  <Button
                    key={tab.id}
                    variant={isSelected ? 'secondary' : 'ghost'}
                    onClick={() => void selectTab(tab.id)}
                    aria-current={isSelected ? 'page' : undefined}
                    className={cn(
                      'w-full justify-start font-medium text-body h-8.5 px-2.5 transition-colors truncate rounded-control group flex items-center gap-2.5',
                      isSelected
                        ? 'bg-primary-base/10 text-primary-text border border-primary-base/20 shadow-xs font-semibold'
                        : 'text-text-muted hover:text-text-base hover:bg-surface-hover border border-transparent',
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-4 h-4 shrink-0 transition-colors',
                        isSelected ? 'text-primary-text' : 'text-text-muted/80 group-hover:text-text-base',
                      )}
                    />
                    <span className="truncate" title={t(tab.label)}>
                      {t(tab.label)}
                    </span>
                    {isDirty && (
                      <>
                        <span className="ml-auto size-2 shrink-0 rounded-full bg-status-warning" aria-hidden="true" />
                        <span className="sr-only">{t('settings.unapplied.inNav')}</span>
                      </>
                    )}
                  </Button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Content Area: each tab lays out its own fixed header and scrolling body (SettingsPage). */}
        <ModalContent className="p-0 sm:p-0 min-h-0 overflow-hidden flex flex-col">
          {activeTab === 'general' && <GeneralTab />}
          {activeTab === 'appearance' && <AppearanceTab />}
          {activeTab === 'options' && <OptionSchemaTab onDraftChange={draftReporters.options} />}
          {activeTab === 'conditional_styles' && <ConditionalStylesTab />}
          {activeTab === 'robot' && <RobotFootprintTab onDraftChange={draftReporters.robot} />}
          {activeTab === 'export' && <ExportTemplatesTab />}
          {activeTab === 'plugins' && (
            <PluginsTab bundledSdkVersion={bundledSdkVersion} globalPythonPath={globalPythonPath} />
          )}
        </ModalContent>
      </div>
    </Modal>
  );
}
