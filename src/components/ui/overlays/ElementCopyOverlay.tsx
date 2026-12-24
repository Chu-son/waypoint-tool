import { useMemo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { getActiveWaypointIds } from '../../../utils/treeUtils';
import { FloatingActionBanner } from '../common/FloatingActionBanner';
import { Check, X, Copy, Target } from 'lucide-react';
import { useT } from '../../../hooks/useT';
import { applyElementPaste } from '../../../utils/transformUtils';

export function ElementCopyOverlay() {
  const t = useT();
  const elementCopyState = useAppStore((state) => state.elementCopyState);
  const setElementCopyState = useAppStore((state) => state.setElementCopyState);
  const clearElementCopyState = useAppStore((state) => state.clearElementCopyState);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const anchorNodeId = useAppStore((state) => state.anchorNodeId);
  const updateNode = useAppStore((state) => state.updateNode);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);

  // Determine current target node
  const targetId = elementCopyState?.previewNodeId || (selectedNodeIds.length === 1 ? selectedNodeIds[0] : null);
  const targetNode = targetId ? nodes[targetId] : null;
  // Numbered as in the tree and the Inspector: along the route, inside groups too.
  const routeWaypointIds = useMemo(() => getActiveWaypointIds(rootNodeIds, nodes), [rootNodeIds, nodes]);
  const targetIndex = targetNode ? routeWaypointIds.indexOf(targetNode.id) : -1;

  const handleConfirmPaste = () => {
    if (targetNode && elementCopyState) {
      applyElementPaste(targetNode, elementCopyState, anchorNodeId, nodes, updateNode);
      setElementCopyState({ ...elementCopyState, previewNodeId: null });
    }
  };

  if (!elementCopyState) return null;

  return (
    <FloatingActionBanner
      icon={<Copy className="size-icon-md animate-pulse" />}
      title={t('elementCopy.title', { field: elementCopyState.field.toUpperCase() })}
      subtitle={elementCopyState.coordSystem === 'world' ? t('elementCopy.world') : t('elementCopy.anchor')}
      valueDisplay={elementCopyState.value}
      statusText={
        <div className="truncate min-w-0">
          {targetNode ? (
            <span className="text-accent-generator font-medium flex items-center gap-1.5 truncate">
              <Target className="size-icon-sm shrink-0" />
              {t('elementCopy.applying', { index: targetIndex >= 0 ? targetIndex + indexStartIndex : '?' })}
            </span>
          ) : (
            <span className="italic text-text-muted/70 truncate">{t('elementCopy.clickToSelect')}</span>
          )}
        </div>
      }
      actions={[
        {
          label: t('elementCopy.paste'),
          icon: <Check className="size-icon-sm" />,
          variant: 'primary',
          disabled: !targetNode,
          onClick: handleConfirmPaste,
          title: t('elementCopy.pasteTitle'),
        },
        {
          label: t('common.done'),
          icon: <X className="size-icon-sm" />,
          variant: 'secondary',
          onClick: clearElementCopyState,
          title: t('elementCopy.exit'),
        },
      ]}
    />
  );
}
