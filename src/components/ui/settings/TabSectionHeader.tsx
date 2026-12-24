import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface TabSectionHeaderProps {
  title: string;
  subtitle: string;
  icon?: LucideIcon;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function TabSectionHeader({ title, subtitle, icon: Icon, badge, actions, className }: TabSectionHeaderProps) {
  return (
    <div
      className={cn(
        // Wraps by its own content rather than a viewport breakpoint, so it also holds up at a large UI size:
        // the actions move below the title once both no longer fit on one line.
        'flex flex-wrap items-center justify-between gap-3 bg-surface-group p-4 rounded-group border border-border-group shadow-group',
        className,
      )}
    >
      <div className="flex items-center gap-3 min-w-[min(100%,16rem)] flex-1 basis-64">
        {Icon && (
          <div className="w-9 h-9 rounded-control bg-primary-base/10 border border-primary-base/25 flex items-center justify-center text-primary-text shrink-0">
            <Icon className="size-icon-lg" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-page font-bold text-text-base truncate">{title}</h3>
            {badge}
          </div>
          <p className="text-label text-text-muted mt-0.5 leading-relaxed">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">{actions}</div>}
    </div>
  );
}
