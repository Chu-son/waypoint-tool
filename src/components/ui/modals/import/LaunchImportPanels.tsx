import { useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { useAppStore } from '../../../../stores/appStore';
import { ModalContent, ModalFooter } from '../../common/Modal';
import { Button } from '../../common/Button';
import { importPluginFolders } from '../../../../services/pluginImport';
import { importMapFromDialog } from '../../../../services/mapImport';
import { useT } from '../../../../hooks/useT';
import type { ImportPanelProps } from './types';

interface LaunchImportPanelProps extends ImportPanelProps {
  description: string;
  actionLabel: string;
  /** ファイル（フォルダ）選択から取り込みまでを行う。取り込めたら true を返すと、モーダルを閉じる。 */
  onLaunch: () => Promise<boolean | void>;
}

/** ファイル選択と取り込みを既存の流れに任せる種類（マップ、プラグイン）の入口。 */
function LaunchImportPanel({ description, actionLabel, onLaunch, onClose }: LaunchImportPanelProps) {
  const [isBusy, setIsBusy] = useState(false);
  const t = useT();

  const handleLaunch = async () => {
    setIsBusy(true);
    try {
      if ((await onLaunch()) !== false) onClose();
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <ModalContent className="space-y-4 p-6">
        <p className="text-body leading-relaxed text-text-muted">{description}</p>
        <Button onClick={handleLaunch} disabled={isBusy}>
          <FolderOpen className="size-icon-sm mr-1.5" />
          {actionLabel}
        </Button>
      </ModalContent>
      <ModalFooter>
        <Button variant="ghost" onClick={onClose} className="px-6 text-text-muted font-bold">
          {t('common.cancel')}
        </Button>
      </ModalFooter>
    </>
  );
}

export function MapImportPanel({ onClose }: ImportPanelProps) {
  const t = useT();
  return (
    <LaunchImportPanel
      onClose={onClose}
      description={t('import.map.desc')}
      actionLabel={t('import.map.action')}
      onLaunch={() => importMapFromDialog({ fitToMaps: true })}
    />
  );
}

export function PluginImportPanel({ onClose }: ImportPanelProps) {
  const lastDirectory = useAppStore((state) => state.lastDirectory);
  const t = useT();
  return (
    <LaunchImportPanel
      onClose={onClose}
      description={t('import.plugins.desc')}
      actionLabel={t('import.plugins.action')}
      onLaunch={() => importPluginFolders(lastDirectory)}
    />
  );
}
