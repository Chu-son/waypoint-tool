import React from 'react';
import { Button } from '../common/Button';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../../utils/cn';

interface CanvasVisibilityToggleProps {
  isVisible: boolean;
  onToggle: () => void;
  title?: string;
}

/** The eye button that shows or hides an attribute on the canvas. */
export function CanvasVisibilityToggle({ isVisible, onToggle, title }: CanvasVisibilityToggleProps) {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      className="text-text-muted hover:text-text-base shrink-0"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={title}
    >
      {isVisible ? <Eye className="size-icon-sm" /> : <EyeOff className="size-icon-sm" />}
    </Button>
  );
}

interface PropertySectionHeaderProps {
  title: React.ReactNode;
  isVisible?: boolean;
  onToggleVisible?: () => void;
  toggleTitle?: string;
  className?: string;
}

export function PropertySectionHeader({
  title,
  isVisible,
  onToggleVisible,
  toggleTitle,
  className,
}: PropertySectionHeaderProps) {
  const hasToggle = isVisible !== undefined && onToggleVisible !== undefined;

  return (
    <div className={cn('flex justify-between items-center', className)}>
      <h3 className="text-label group-heading text-text-base flex items-center gap-1.5 w-full">{title}</h3>
      {hasToggle && <CanvasVisibilityToggle isVisible={isVisible} onToggle={onToggleVisible} title={toggleTitle} />}
    </div>
  );
}
