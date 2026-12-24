import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface PageSectionProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  /** Buttons at the right end of the heading (Add, Reset, ...). */
  actions?: React.ReactNode;
  /**
   * `card` (default): the section is a card and its contents sit inside it.
   * `plain`: only the heading is a bar; for contents that are cards themselves (a list of field editors).
   */
  variant?: 'card' | 'plain';
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * A section of a scrolling modal page (settings tabs and any other modal body with sections). Its heading stays at
 * the top of the scroll area while the section is in view, and the next section's heading pushes it out, so the
 * heading of what is being read is always visible. Use it for every section heading in a scrolling modal body;
 * the page's own title (`SettingsPage`'s header) stays fixed above it.
 *
 * Sticky works only when no ancestor between the section and the scroll area clips with `overflow: hidden` / `auto`
 * (the card uses `overflow: clip`, which does not).
 */
export function PageSection({
  title,
  description,
  icon: Icon,
  actions,
  variant = 'card',
  className,
  bodyClassName,
  children,
}: PageSectionProps) {
  const isCard = variant === 'card';
  return (
    <section
      aria-label={title}
      className={cn(
        isCard && 'bg-surface-group border border-border-group rounded-group shadow-group overflow-clip',
        className,
      )}
    >
      {/* Opaque underlay: the heading tint may be translucent, and the contents scroll beneath it. */}
      <div
        data-section-heading
        className={cn(
          'sticky top-0 z-10 bg-surface-group',
          // In styles where the group border is invisible (Carbon), the bottom line still parts it from the cards.
          isCard
            ? 'border-b border-border-base'
            : 'border border-border-group border-b-border-base rounded-group shadow-group',
        )}
      >
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-surface-group-head',
            !isCard && 'rounded-group',
          )}
        >
          <div className="flex items-center gap-2.5 min-w-[min(100%,14rem)] flex-1 basis-56">
            {Icon && <Icon className="size-icon-md text-primary-text shrink-0" />}
            <div className="min-w-0">
              <h4 className="text-title group-heading text-text-base">{title}</h4>
              {description && <p className="text-label text-text-muted mt-0.5 leading-normal">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">{actions}</div>}
        </div>
      </div>
      <div className={cn(isCard ? 'p-4 sm:p-5 space-y-4' : 'pt-3 px-1 space-y-3', bodyClassName)}>{children}</div>
    </section>
  );
}
