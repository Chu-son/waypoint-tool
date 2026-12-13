import React from 'react';
import * as LucideIcons from 'lucide-react';
import { cn } from '../../utils/cn';

interface DynamicIconProps {
  name?: string;
  className?: string;
  fallback?: React.ReactNode;
}

export const DynamicIcon: React.FC<DynamicIconProps> = ({ name, className, fallback = null }) => {
  if (!name) return <>{fallback}</>;

  // Try exact match
  const IconComponent = (LucideIcons as Record<string, any>)[name];

  if (!IconComponent || (typeof IconComponent !== 'object' && typeof IconComponent !== 'function')) {
    return <>{fallback}</>;
  }

  const Component = IconComponent as React.ComponentType<{ className?: string }>;
  return <Component className={cn('size-icon-md', className)} />;
};
