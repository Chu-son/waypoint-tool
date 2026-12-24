import { useAppStore } from '../../../stores/appStore';
import { InspectorGroup } from './InspectorGroup';
import { CanvasVisibilityToggle } from './PropertySectionHeader';
import { useT } from '../../../hooks/useT';

interface IndexGroupProps {
  isMultiSelection: boolean;
  nodeIndex: number;
}

export function IndexGroup({ isMultiSelection, nodeIndex }: IndexGroupProps) {
  const t = useT();
  const visibleAttributes = useAppStore((state) => state.visibleAttributes);
  const toggleAttributeVisibility = useAppStore((state) => state.toggleAttributeVisibility);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);

  return (
    <InspectorGroup
      id="waypoint.index"
      title={t('inspector.index')}
      actions={
        <CanvasVisibilityToggle
          isVisible={visibleAttributes.includes('index')}
          onToggle={() => toggleAttributeVisibility('index')}
          title={t('inspector.toggleOnCanvas', { name: t('inspector.index') })}
        />
      }
    >
      <div className="bg-surface-field border border-border-base rounded-control px-2 py-1 text-title text-text-base font-mono">
        {isMultiSelection ? t('inspector.mixed') : nodeIndex >= 0 ? String(nodeIndex + indexStartIndex) : '-'}
      </div>
    </InspectorGroup>
  );
}
