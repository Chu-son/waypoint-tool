import React, { useId } from 'react';
import { ChevronRight } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { cn } from '../../../utils/cn';

interface InspectorGroupProps {
  /** Stable id under which the collapsed state is saved, e.g. `waypoint.transform`. */
  id: string;
  title: React.ReactNode;
  /** Controls at the right end of the header band, e.g. the canvas visibility toggle. */
  actions?: React.ReactNode;
  /** `anchor` tints the group with the anchor colour (values relative to the anchor waypoint). */
  tone?: 'default' | 'anchor';
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * A titled card in the Inspector. The header band names the group and, when pressed, collapses or expands its body.
 * The collapsed state is a UI preference kept in the app settings, so it survives selection changes and restarts.
 */
export function InspectorGroup({
  id,
  title,
  actions,
  tone = 'default',
  className,
  bodyClassName,
  children,
}: InspectorGroupProps) {
  const isCollapsed = useAppStore((state) => state.collapsedInspectorGroups.includes(id));
  const toggleCollapsed = useAppStore((state) => state.toggleInspectorGroupCollapsed);
  const bodyId = useId();
  // A group whose content is switched off (e.g. Use Area while unused) shows only its header band.
  const hasBody = React.Children.toArray(children).length > 0;
  const isOpen = !isCollapsed && hasBody;
  const headingClass = cn(
    'flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-label group-heading',
    tone === 'anchor' ? 'text-accent-anchor' : 'text-text-base',
  );

  return (
    <section
      className={cn(
        'rounded-group border bg-surface-group shadow-group overflow-hidden',
        tone === 'anchor' ? 'border-accent-anchor/50' : 'border-border-group',
        className,
      )}
    >
      <div
        className={cn('flex items-center gap-1 pr-1.5 bg-surface-group-head', isOpen && 'border-b border-border-base')}
      >
        <h3 className="flex-1 min-w-0">
          {hasBody ? (
            <button
              type="button"
              aria-expanded={!isCollapsed}
              aria-controls={isOpen ? bodyId : undefined}
              onClick={() => toggleCollapsed(id)}
              className={cn(headingClass, 'w-full text-left transition-colors hover:bg-surface-hover')}
            >
              <ChevronRight
                aria-hidden="true"
                className={cn(
                  'size-icon-sm shrink-0 text-text-muted transition-transform',
                  !isCollapsed && 'rotate-90',
                )}
              />
              <span className="flex min-w-0 items-center gap-1.5">{title}</span>
            </button>
          ) : (
            // Nothing to collapse: a plain heading, with a spacer where the chevron would be so titles line up.
            <div className={headingClass}>
              <span aria-hidden="true" className="size-icon-sm shrink-0" />
              <span className="flex min-w-0 items-center gap-1.5">{title}</span>
            </div>
          )}
        </h3>
        {actions}
      </div>
      {isOpen && (
        <div id={bodyId} className={cn('p-2.5 space-y-2', bodyClassName)}>
          {children}
        </div>
      )}
    </section>
  );
}
