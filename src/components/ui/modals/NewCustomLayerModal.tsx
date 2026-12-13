import { useState } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { Modal, ModalHeader, ModalContent } from '../common/Modal';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Checkbox } from '../common/Checkbox';
import { FieldLabel } from '../common/FieldLabel';
import { Pencil, Sparkles, Plus, Bookmark } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

interface NewCustomLayerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NewCustomLayerModal({ isOpen, onClose }: NewCustomLayerModalProps) {
  const t = useT();
  const customLayers = useAppStore((state) => state.customLayers) || [];
  const plugins = useAppStore((state) => state.plugins) || {};
  const addManualCustomLayer = useAppStore((state) => state.addManualCustomLayer);
  const setActiveCustomLayerId = useAppStore((state) => state.setActiveCustomLayerId);
  const setActivePlugin = useAppStore((state) => state.setActivePlugin);
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const setMapEditMode = useAppStore((state) => state.setMapEditMode);
  const activateTab = useAppStore((state) => state.activateTab);
  const selectNodes = useAppStore((state) => state.selectNodes);

  const [manualLayerName, setManualLayerName] = useState('');
  const [isReferenceManual, setIsReferenceManual] = useState(false);

  const layerPlugins = Object.values(plugins).filter(
    (p) => p && p.manifest && p.manifest.category === 'map_layer_generator',
  );

  const defaultManualName = `Custom Layer ${customLayers.length + 1}`;

  const handleCreateManual = () => {
    const name = manualLayerName.trim() || defaultManualName;
    // Placed where the user is working in the layer tree; adding selects the new layer (and clears others).
    const newLayer = addManualCustomLayer(name, isReferenceManual, { atSelection: true });
    setActiveCustomLayerId(newLayer.id);
    setMapEditMode(true);
    activateTab('inspector');
    setManualLayerName('');
    setIsReferenceManual(false);
    onClose();
  };

  const handleSelectPlugin = (pluginId: string) => {
    selectNodes([]);
    setActiveCustomLayerId('new');
    setActivePlugin(pluginId);
    setActiveTool('add_generator');
    activateTab('inspector');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <ModalHeader title={t('newCustomLayer.title')} onClose={onClose} />
      <ModalContent className="space-y-6">
        {/* Option 1: Manual Vector Layer */}
        <div className="space-y-3">
          <FieldLabel className="text-label">{t('newCustomLayer.manualHeading')}</FieldLabel>
          <div className="p-4 rounded-group border border-border-group bg-surface-group hover:border-primary-base/50 transition-all space-y-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-control bg-primary-base/10 text-primary-text">
                <Pencil className="size-icon-lg" />
              </div>
              <div className="flex-1 space-y-1">
                <h4 className="text-title font-bold text-text-base">{t('newCustomLayer.manualTitle')}</h4>
                <p className="text-label text-text-muted">{t('newCustomLayer.manualDesc')}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Input
                value={manualLayerName}
                onChange={(e) => setManualLayerName(e.target.value)}
                placeholder={defaultManualName}
                className="h-8 text-label bg-surface-base flex-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateManual();
                }}
              />
              <Button
                variant="primary"
                onClick={handleCreateManual}
                className="h-8 text-label font-medium gap-1.5 shrink-0"
              >
                <Plus className="size-icon-sm" />
                <span>{t('newCustomLayer.create')}</span>
              </Button>
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-label text-text-muted hover:text-text-base select-none pt-1">
              <Checkbox checked={isReferenceManual} onChange={(e) => setIsReferenceManual(e.target.checked)} />
              <span className="flex items-center gap-1.5">
                <Bookmark
                  className={`size-icon-sm ${isReferenceManual ? 'text-accent-reference fill-accent-reference' : ''}`}
                />
                {t('newCustomLayer.reference')}
              </span>
            </label>
          </div>
        </div>

        {/* Option 2: Generator Plugins */}
        <div className="space-y-3">
          <FieldLabel className="text-label">{t('newCustomLayer.pluginHeading')}</FieldLabel>
          {layerPlugins.length === 0 ? (
            <div className="p-4 rounded-group border border-border-group bg-surface-group text-center text-label text-text-muted">
              {t('newCustomLayer.noPlugins', { category: 'map_layer_generator' })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 max-h-64 overflow-y-auto pr-1">
              {layerPlugins.map((plugin) => (
                <div
                  key={plugin.id}
                  onClick={() => handleSelectPlugin(plugin.id)}
                  className={cn(
                    'p-3 rounded-group border border-border-group bg-surface-group',
                    'hover:border-accent-automation/50 hover:bg-accent-automation/5 transition-colors cursor-pointer',
                    'flex items-center justify-between gap-3 group',
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-control bg-accent-automation/10 text-accent-automation">
                      <Sparkles className="size-icon-md" />
                    </div>
                    <div>
                      <h4 className="text-label font-bold text-text-base group-hover:text-accent-automation transition-colors">
                        {plugin.manifest.name}
                      </h4>
                      {plugin.manifest.description && (
                        <p className="text-caption text-text-muted line-clamp-1">{plugin.manifest.description}</p>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-7 text-label font-semibold group-hover:border-accent-automation/40 text-accent-automation shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectPlugin(plugin.id);
                    }}
                  >
                    {t('newCustomLayer.select')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
}
