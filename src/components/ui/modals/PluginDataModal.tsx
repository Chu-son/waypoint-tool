import { useState } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { X, Code2, Copy, Check, FileJson, Info } from 'lucide-react';
import { Button } from '../common/Button';
import { PluginDataViewer } from '../common/PluginDataViewer';
import { useT } from '../../../hooks/useT';

export function PluginDataModal() {
  const t = useT();
  const pluginDataModalState = useAppStore((state) => state.pluginDataModalState);
  const closePluginDataModal = useAppStore((state) => state.closePluginDataModal);
  const [copied, setCopied] = useState(false);

  if (!pluginDataModalState?.isOpen) return null;

  const { title, subtitle, data } = pluginDataModalState;
  const hasData = data && typeof data === 'object' && Object.keys(data).length > 0;

  const handleCopyAll = async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Failed to copy json', e);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-surface-base/80 backdrop-blur-xs">
      <div className="bg-surface-panel border border-border-base rounded-group shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-base flex items-center justify-between bg-surface-group-head">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-control bg-accent-automation/10 text-accent-automation border border-accent-automation/20">
              <Code2 className="size-icon-lg" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-title font-bold text-text-base">{title || t('pluginData.title')}</h3>
                <span className="text-caption px-1.5 py-0.5 rounded-control bg-surface-hover text-text-muted border border-border-base font-mono">
                  {t('pluginData.readOnly')}
                </span>
              </div>
              {subtitle && <p className="text-label text-text-muted mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={closePluginDataModal}
            aria-label={t('common.close')}
            className="h-8 w-8 text-text-muted hover:text-text-base rounded-group"
          >
            <X className="size-icon-md" />
          </Button>
        </div>

        {/* Info Banner */}
        <div className="px-5 py-2.5 bg-accent-automation/5 border-b border-accent-automation/15 flex items-center gap-2 text-label text-accent-automation">
          <Info className="size-icon-sm shrink-0 text-accent-automation" />
          <span>{t('pluginData.info')}</span>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {hasData ? (
            <div className="bg-surface-group rounded-group p-3 border border-border-group">
              <PluginDataViewer data={data} title={t('pluginData.structured')} defaultExpanded={true} />
            </div>
          ) : (
            <div className="text-center py-12 flex flex-col items-center justify-center space-y-3 bg-surface-group rounded-group border border-dashed border-border-group">
              <div className="p-3 rounded-full bg-surface-hover text-text-muted">
                <FileJson className="size-7" />
              </div>
              <div>
                <p className="text-label font-semibold text-text-base">{t('pluginData.empty')}</p>
                <p className="text-caption text-text-muted mt-1 max-w-sm">{t('pluginData.emptyBody')}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border-base flex items-center justify-between bg-surface-group-head">
          <div>
            {hasData && (
              <Button variant="secondary" size="sm" onClick={handleCopyAll} className="gap-1.5 text-label shadow-xs">
                {copied ? <Check className="size-icon-sm text-status-success" /> : <Copy className="size-icon-sm" />}
                <span>{copied ? t('common.copied') : t('pluginData.copyJson')}</span>
              </Button>
            )}
          </div>
          <Button variant="primary" size="sm" onClick={closePluginDataModal} className="px-5 text-label font-semibold">
            {t('common.close')}
          </Button>
        </div>
      </div>
    </div>
  );
}
