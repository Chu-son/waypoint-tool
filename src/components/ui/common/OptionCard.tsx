import React from 'react';
import { cn } from '../../../utils/cn';
import { Checkbox } from './Checkbox';

interface OptionCardProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}

export function OptionCard({ checked, onChange, title, description, children, className }: OptionCardProps) {
  return (
    <label
      className={cn(
        'flex items-start gap-3.5 p-3.5 rounded-group cursor-pointer group',
        'bg-surface-group border border-border-group shadow-group',
        'hover:border-primary-base/40 hover:bg-surface-hover transition-colors',
        className,
      )}
    >
      <div className="pt-1">
        <Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </div>
      <div className="space-y-1 w-full">
        <p className="text-title font-bold text-text-base group-hover:text-primary-text transition-colors">{title}</p>
        {description && <p className="text-caption text-text-muted leading-relaxed">{description}</p>}
        {children}
      </div>
    </label>
  );
}
