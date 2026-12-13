import { Code2, Maximize2 } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import { PluginDataViewer } from '../common/PluginDataViewer';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';

interface InternalPropertiesSectionProps {
  /** The element's read-only `plugin_data`. */
  data: Record<string, unknown> | undefined | null;
  /** Title shown on the inline viewer. */
  viewerTitle: string;
  /** Title and subtitle of the full-screen plugin data dialog. */
  modalTitle: string;
  modalSubtitle: string;
  /** Hide the whole section when there is no data, instead of showing an empty message. */
  hideWhenEmpty?: boolean;
}

/** Read-only "内部プロパティ" section shared by the inspectors of plugin-generated elements. */
export function InternalPropertiesSection({
  data,
  viewerTitle,
  modalTitle,
  modalSubtitle,
  hideWhenEmpty = false,
}: InternalPropertiesSectionProps) {
  const t = useT();
  const openPluginDataModal = useAppStore((state) => state.openPluginDataModal);
  const hasData = !!data && Object.keys(data).length > 0;
  if (!hasData && hideWhenEmpty) return null;

  return (
    <InspectorGroup
      id="internalProperties"
      title={
        <>
          <Code2 className="size-icon-sm shrink-0 text-accent-automation" />
          {t('inspector.internal.title')}
        </>
      }
      actions={
        <span className="shrink-0 text-caption px-1.5 py-0.2 rounded-control bg-surface-hover text-text-muted border border-border-base font-mono">
          {t('pluginData.readOnly')}
        </span>
      }
    >
      {hasData ? (
        <div className="space-y-1.5">
          <PluginDataViewer data={data} title={viewerTitle} defaultExpanded={true} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openPluginDataModal(modalTitle, data, modalSubtitle)}
            className="w-full text-caption text-accent-automation hover:bg-accent-automation/10 gap-1 h-6"
          >
            <Maximize2 className="size-icon-sm" />
            <span>{t('inspector.internal.openFull')}</span>
          </Button>
        </div>
      ) : (
        <p className="text-caption text-text-muted/60 bg-surface-group p-2 rounded-group border border-border-group italic">
          {t('inspector.internal.empty')}
        </p>
      )}
    </InspectorGroup>
  );
}
