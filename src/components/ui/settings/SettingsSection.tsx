import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface SettingsSectionProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function SettingsSection({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
}: SettingsSectionProps) {
  return (
    <section
      className={cn(
        'bg-surface-group border border-border-group rounded-group shadow-group overflow-hidden',
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-surface-group-head border-b border-border-base">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && <Icon className="size-icon-md text-primary-text shrink-0" />}
          <div>
            <h4 className="text-title group-heading text-text-base">{title}</h4>
            {description && <p className="text-label text-text-muted mt-0.5 leading-normal">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">{actions}</div>}
      </div>
      <div className="p-4 sm:p-5 space-y-4">{children}</div>
    </section>
  );
}
