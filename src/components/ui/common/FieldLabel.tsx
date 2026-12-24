import React from 'react';
import { cn } from '../../../utils/cn';

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  children: React.ReactNode;
  className?: string;
}

export function FieldLabel({ children, className, ...props }: FieldLabelProps) {
  return (
    <label className={cn('block text-caption font-semibold text-text-muted select-none', className)} {...props}>
      {children}
    </label>
  );
}
