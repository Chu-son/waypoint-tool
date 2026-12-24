import * as React from 'react';
import { cn } from '../../../utils/cn';

export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'base' | 'overlay';
}

export const Panel = React.forwardRef<HTMLDivElement, PanelProps>(({ className, variant = 'base', ...props }, ref) => {
  return (
    <div
      ref={ref}
      className={cn(
        'bg-surface-panel border border-border-base shadow-lg',
        // Opaque, without backdrop-filter: dialogs sit over the map canvas, which redraws every frame, and a
        // backdrop blur would be recomputed for each of those frames (see docs/PERFORMANCE.md).
        variant === 'overlay' && 'bg-surface-base',
        className,
      )}
      {...props}
    />
  );
});
Panel.displayName = 'Panel';
