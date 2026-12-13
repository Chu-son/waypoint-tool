import { useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { BackendAPI, DialogAPI } from '../../../api';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Checkbox } from '../common/Checkbox';
import { Input } from '../common/Input';
import { OptionCard } from '../common/OptionCard';
import { FieldLabel } from '../common/FieldLabel';
import { EmptyState } from '../common/EmptyState';
import { prepareLayersForExport } from '../../../services/mapRasterize';
import { notify } from '../../../services/notify';
import { useT } from '../../../hooks/useT';

export function ExportMapsModal() {
  const t = useT();
  const isOpen = useAppStore((state) => state.isExportMapsModalOpen);
  const onClose = () => useAppStore.getState().setExportMapsModalOpen(false);

  const exportRegions = useAppStore((state) => state.exportRegions);
  const lastDirectory = useAppStore((state) => state.lastDirectory);
  const setLastDirectory = useAppStore((state) => state.setLastDirectory);
  const runWithLoading = useAppStore((state) => state.runWithLoading);

  const [selectedRegions, setSelectedRegions] = useState<Record<string, boolean>>(
    exportRegions.reduce((acc, r) => ({ ...acc, [r.id]: true }), {}),
  );

  const [exportFormat, setExportFormat] = useState<'ros_standard' | 'png_only'>('ros_standard');
  const [mapListFilename, setMapListFilename] = useState('map_list.txt');
  const [outputMapList, setOutputMapList] = useState(true);

  if (!isOpen) return null;

  const handleExport = async () => {
    const selectedRegionIds = Object.keys(selectedRegions).filter((id) => selectedRegions[id]);
    if (selectedRegionIds.length === 0) {
      void notify(t('exportMaps.noneSelected'));
      return;
    }

    try {
      const saveDir = await DialogAPI.open({
        directory: true,
        multiple: false,
        defaultPath: lastDirectory || undefined,
      });

      if (saveDir) {
        const dirPath = typeof saveDir === 'string' ? saveDir : (saveDir as any).path;
        if (!dirPath) return;
        setLastDirectory(dirPath);

        const regionsToExport = exportRegions
          .filter((r) => selectedRegions[r.id])
          .map((r) => ({
            name: r.name,
            rect: r.rect,
            layerVisibility: {},
          }));

        await runWithLoading(
          {
            message: t('exportMaps.running'),
            detail: t('exportMaps.runningDetail', { count: regionsToExport.length }),
            blocking: true,
          },
          async () => {
            const layersToExport = await prepareLayersForExport(useAppStore.getState());

            await BackendAPI.exportMaps({
              saveDir: dirPath,
              format: exportFormat,
              mapListFilename: outputMapList ? mapListFilename : null,
              regions: regionsToExport,
              layers: layersToExport,
            });
          },
        );

        void notify(t('exportMaps.done'));
        onClose();
      }
    } catch (err) {
      console.error('Failed to export maps:', err);
      void notify(t('exportMaps.failed', { error: String(err) }));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="3xl" className="h-[85vh]">
      <ModalHeader
        onClose={onClose}
        icon={<Download className="size-icon-lg text-accent-generator" />}
        title={t('exportMaps.title')}
      />

      <ModalContent className="p-0">
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="space-y-4">
            <FieldLabel>{t('exportMaps.format')}</FieldLabel>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-title">
                <input
                  type="radio"
                  checked={exportFormat === 'ros_standard'}
                  onChange={() => setExportFormat('ros_standard')}
                  className="accent-primary-base"
                />
                {'ROS Standard (.pgm + .yaml)'}
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-title">
                <input
                  type="radio"
                  checked={exportFormat === 'png_only'}
                  onChange={() => setExportFormat('png_only')}
                  className="accent-primary-base"
                />
                {'Image Only (.png)'}
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between ml-1">
              <FieldLabel>{t('exportMaps.regions')}</FieldLabel>
              {exportRegions.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-caption uppercase font-bold text-text-muted hover:text-primary-text hover:bg-primary-base/10 px-2"
                  onClick={() => {
                    const allSelected = exportRegions.every((r) => selectedRegions[r.id]);
                    const newSelected = { ...selectedRegions };
                    exportRegions.forEach((r) => (newSelected[r.id] = !allSelected));
                    setSelectedRegions(newSelected);
                  }}
                >
                  {exportRegions.every((r) => selectedRegions[r.id]) ? t('common.deselectAll') : t('common.selectAll')}
                </Button>
              )}
            </div>
            {exportRegions.length === 0 ? (
              <EmptyState message={t('exportMaps.empty', { tool: t('tools.addExportRegion') })} />
            ) : (
              <div className="space-y-2">
                {exportRegions.map((region) => (
                  <div
                    key={region.id}
                    className="bg-surface-group border border-border-group rounded-group p-3 flex items-center justify-between"
                  >
                    <label className="flex items-center gap-3 cursor-pointer">
                      <Checkbox
                        checked={selectedRegions[region.id] || false}
                        onChange={(e) => setSelectedRegions((prev) => ({ ...prev, [region.id]: e.target.checked }))}
                      />
                      <span className="font-bold text-title text-text-base">{region.name}</span>
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-6 border-t border-border-base">
            <OptionCard
              checked={outputMapList}
              onChange={setOutputMapList}
              title={t('exportMaps.mapList')}
              description={t('exportMaps.mapListHelp')}
            >
              {outputMapList && (
                <Input
                  value={mapListFilename}
                  onChange={(e) => setMapListFilename(e.target.value)}
                  placeholder={'map_list.txt'}
                  className="h-8 text-title mt-2 font-mono"
                  onClick={(e) => e.preventDefault()}
                />
              )}
            </OptionCard>
          </div>
        </div>
      </ModalContent>

      <ModalFooter>
        <Button variant="ghost" onClick={onClose} className="px-6 text-text-muted font-bold">
          {t('common.cancel')}
        </Button>
        <Button
          variant="primary"
          onClick={handleExport}
          disabled={exportRegions.length === 0 || Object.values(selectedRegions).every((v) => !v)}
          className="min-w-40"
        >
          <FolderOpen className="size-icon-md mr-2" />
          {t('exportMaps.selectFolder')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
