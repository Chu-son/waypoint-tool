import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../../stores/appStore';
import type { WaypointNode } from '../../../types/store';
import { WAYPOINT_FALLBACK_NAME } from '../../../utils/waypointName';
import { useT } from '../../../hooks/useT';
import { Input } from '../common/Input';
import { InspectorGroup } from './InspectorGroup';
import { CanvasVisibilityToggle } from './PropertySectionHeader';

/**
 * The selected waypoint's name. Typing edits a draft; Enter or leaving the field renames the waypoint (one undo
 * step), Escape puts the draft back. An empty name removes it, and the point is shown as 'Waypoint' again.
 */
export function WaypointNameGroup({ node }: { node: WaypointNode }) {
  const t = useT();
  const renameNode = useAppStore((state) => state.renameNode);
  const visibleAttributes = useAppStore((state) => state.visibleAttributes);
  const toggleAttributeVisibility = useAppStore((state) => state.toggleAttributeVisibility);

  const [draft, setDraft] = useState(node.name ?? '');
  // Escape blurs the field; the blur must then not commit the draft it just put back.
  const skipCommit = useRef(false);

  useEffect(() => {
    setDraft(node.name ?? '');
  }, [node.id, node.name]);

  const commit = () => {
    if (skipCommit.current) {
      skipCommit.current = false;
      return;
    }
    renameNode(node.id, draft);
  };

  return (
    <InspectorGroup
      id="waypoint.name"
      title={t('inspector.name')}
      actions={
        <CanvasVisibilityToggle
          isVisible={visibleAttributes.includes('name')}
          onToggle={() => toggleAttributeVisibility('name')}
          title={t('inspector.toggleOnCanvas', { name: t('inspector.name') })}
        />
      }
    >
      <Input
        aria-label={t('inspector.name')}
        value={draft}
        placeholder={WAYPOINT_FALLBACK_NAME}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.stopPropagation();
            skipCommit.current = true;
            setDraft(node.name ?? '');
            e.currentTarget.blur();
          }
        }}
        className="h-8 text-label"
      />
    </InspectorGroup>
  );
}
