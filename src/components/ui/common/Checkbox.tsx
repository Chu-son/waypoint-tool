import * as React from 'react';
import { cn } from '../../../utils/cn';

export type CheckboxProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(({ className, ...props }, ref) => {
  return (
    <input
      type="checkbox"
      className={cn(
        'size-icon-md cursor-pointer rounded-chip border-border-strong bg-surface-field accent-primary-base focus:ring-2 focus:ring-primary-base/30',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Checkbox.displayName = 'Checkbox';
