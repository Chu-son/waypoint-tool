import { cn } from '../../../utils/cn';

interface EmptyStateProps {
  message: string;
  className?: string;
}

export function EmptyState({ message, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'text-center py-8 px-4 text-text-muted text-label bg-surface-group rounded-group border border-dashed border-border-strong',
        className,
      )}
    >
      {message}
    </div>
  );
}
