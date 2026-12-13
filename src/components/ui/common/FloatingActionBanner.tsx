import React from 'react';
import { Button } from './Button';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

export interface FloatingBannerAction {
  label: string;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  onClick: () => void;
  title?: string;
}

export interface FloatingActionBannerProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  valueDisplay?: string | number;
  statusText?: React.ReactNode;
  actions: FloatingBannerAction[];
  className?: string;
}

export const FloatingActionBanner = React.forwardRef<HTMLDivElement, FloatingActionBannerProps>(
  ({ icon, title, subtitle, valueDisplay, statusText, actions, className = '' }, ref) => {
    const t = useT();
    return (
      <div
        ref={ref}
        className={cn(
          // Opaque, without backdrop-filter: the banner sits over the canvas, which redraws every frame (docs/PERFORMANCE.md).
          'absolute top-4 left-16 max-w-[calc(100%-5rem)] z-20 flex items-center gap-2 sm:gap-3 bg-surface-raised border border-border-strong shadow-modal rounded-modal px-3 sm:px-4 py-2 text-label text-text-base animate-in fade-in slide-in-from-top-2 duration-200 overflow-x-auto scrollbar-thin flex-nowrap',
          className,
        )}
      >
        <div className="flex items-center gap-2 pr-2 border-r border-border-base flex-shrink-0">
          {icon && <div className="text-primary-text flex-shrink-0">{icon}</div>}
          <div className="min-w-0 max-w-[120px] sm:max-w-[180px]">
            <div className="font-medium text-text-base truncate" title={title}>
              {title}
            </div>
            {subtitle && (
              <div className="font-normal text-text-muted text-caption truncate" title={subtitle}>
                ({subtitle})
              </div>
            )}
            {valueDisplay !== undefined && (
              <div className="font-mono text-text-base font-bold truncate">
                {t('common.value', {
                  value: typeof valueDisplay === 'number' ? valueDisplay.toFixed(4) : valueDisplay,
                })}
              </div>
            )}
          </div>
        </div>

        {statusText && <div className="px-1 sm:px-2 text-text-muted flex-shrink-0">{statusText}</div>}

        <div className="flex items-center gap-1.5 sm:gap-2 pl-2 border-l border-border-base flex-shrink-0 ml-auto">
          {actions.map((act, idx) => (
            <Button
              key={idx}
              variant={act.variant || 'secondary'}
              size="sm"
              disabled={act.disabled}
              onClick={act.onClick}
              title={act.title}
              className="gap-1 shrink-0"
            >
              {act.icon}
              <span className="hidden xs:inline sm:inline">{act.label}</span>
            </Button>
          ))}
        </div>
      </div>
    );
  },
);
FloatingActionBanner.displayName = 'FloatingActionBanner';
