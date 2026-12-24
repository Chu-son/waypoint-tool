import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center font-medium transition-colors focus:outline-none focus:ring-2 disabled:opacity-50 disabled:pointer-events-none select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-primary-base text-text-inverse hover:bg-primary-hover border border-transparent focus:ring-primary-base/40',
        secondary:
          'bg-surface-panel border border-border-strong text-text-base hover:bg-surface-hover focus:ring-border-focus/40',
        outline:
          'border border-border-strong bg-transparent text-text-base hover:bg-surface-hover focus:ring-border-focus/40',
        ghost: 'bg-transparent text-text-muted hover:bg-surface-hover hover:text-text-base',
        danger:
          'bg-danger-base text-text-on-danger hover:bg-danger-hover border border-transparent focus:ring-danger-base/40',
        icon: 'bg-surface-panel text-text-muted border border-border-base hover:bg-surface-hover hover:text-text-base hover:border-border-strong',
      },
      size: {
        default: 'h-control px-3 text-body rounded-button',
        sm: 'h-control-sm px-2.5 text-label rounded-button',
        xs: 'h-control-xs px-2 text-caption rounded-button',
        lg: 'h-control px-4 text-title rounded-button',
        icon: 'size-control rounded-button shrink-0',
        'icon-sm': 'size-control-sm rounded-button shrink-0',
        'icon-xs': 'size-control-xs rounded-button shrink-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';
