import * as React from 'react';
import { cn } from '../../../utils/cn';

export interface KbdProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  className?: string;
}

export function Kbd({ children, className, ...props }: KbdProps) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center px-1.5 py-0.5 text-caption font-mono font-medium rounded-chip border border-border-strong border-b-2 bg-surface-field text-text-base select-none tracking-tight leading-none',
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
