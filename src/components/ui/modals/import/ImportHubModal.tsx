import { useState, type ComponentType } from 'react';
import { ArrowLeft, Upload } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import type { ImportCategory } from '../../../../types/modal';
import { Modal, ModalContent, ModalHeader } from '../../common/Modal';
import { Button } from '../../common/Button';
import { useT } from '../../../../hooks/useT';
import { IMPORT_CATEGORIES } from './importCategories';
import { MapImportPanel, PluginImportPanel } from './LaunchImportPanels';
import { OptionSchemaImportPanel } from './OptionSchemaImportPanel';
import { ProjectImportPanel } from './ProjectImportPanel';
import { TemplateImportPanel } from './TemplateImportPanel';
import { WaypointImportPanel } from './WaypointImportPanel';
import type { ImportPanelProps } from './types';

const PANELS: Record<ImportCategory, ComponentType<ImportPanelProps>> = {
  waypoints: WaypointImportPanel,
  project: ProjectImportPanel,
  optionSchema: OptionSchemaImportPanel,
  template: TemplateImportPanel,
  map: MapImportPanel,
  plugins: PluginImportPanel,
};

interface ImportHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * あらゆるインポートの入口。最初に取り込む対象の種類を選び、その種類の取り込み画面へ進む。
 * 設定画面など別の場所から開くときは、種類を指定して選択を飛ばせる（`setImportModalOpen(true, category)`）。
 */
export function ImportHubModal({ isOpen, onClose }: ImportHubModalProps) {
  if (!isOpen) return null;
  return <ImportHubContent onClose={onClose} />;
}

// 開くたびにマウントし直すことで、選択中の種類が前回の状態を引きずらないようにする。
function ImportHubContent({ onClose }: { onClose: () => void }) {
  const initialCategory = useAppStore((state) => state.importModalCategory);
  const [category, setCategory] = useState<ImportCategory | null>(initialCategory);
  const Panel = category ? PANELS[category] : null;
  const t = useT();

  return (
    <Modal isOpen onClose={onClose} size="3xl" className="h-[85vh]">
      <ModalHeader onClose={onClose}>
        {category && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setCategory(null)}
            aria-label={t('import.back')}
            title={t('import.backShort')}
          >
            <ArrowLeft className="size-icon-md" />
          </Button>
        )}
        <Upload className="size-icon-lg text-primary-text" />
        <span className="truncate">{category ? t(`import.title.${category}`) : t('import.title')}</span>
      </ModalHeader>

      {Panel ? (
        <Panel onClose={onClose} />
      ) : (
        <ModalContent className="p-6">
          <p className="mb-4 text-body text-text-muted">{t('import.question')}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {IMPORT_CATEGORIES.map(({ id, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setCategory(id)}
                  className="flex h-full w-full items-start gap-3 rounded-group border border-border-group bg-surface-group p-4 text-left transition-colors hover:border-primary-base/40 hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-primary-base/40"
                >
                  <Icon className="size-icon-lg mt-0.5 shrink-0 text-primary-text" />
                  <span className="space-y-1">
                    <span className="block text-title font-bold text-text-base">{t(`import.category.${id}`)}</span>
                    <span className="block text-caption leading-relaxed text-text-muted">
                      {t(`import.category.${id}.desc`)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ModalContent>
      )}
    </Modal>
  );
}
