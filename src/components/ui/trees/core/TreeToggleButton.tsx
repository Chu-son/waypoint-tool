import type { ReactNode } from 'react';
import { Button } from '../../common/Button';
import { cn } from '../../../../utils/cn';

/** Colour of a toggle that is in its normal state, or whose state comes from a container above. */
export const TREE_TOGGLE_MUTED = 'text-text-muted/50 hover:text-text-muted';

interface TreeToggleButtonProps {
  /** `aria-pressed`. */
  pressed: boolean;
  icon: ReactNode;
  label: string;
  title: string;
  /** Text colour of the icon, e.g. `TREE_TOGGLE_MUTED`. */
  toneClassName: string;
  /** Keep the button out of sight until the row is hovered or the button is focused. */
  revealOnHover?: boolean;
  onToggle: () => void;
}

/** A small on/off button at the right end of a tree row (the eye, the waypoint suppress switch). */
export function TreeToggleButton({
  pressed,
  icon,
  label,
  title,
  toneClassName,
  revealOnHover,
  onToggle,
}: TreeToggleButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      className={cn(
        'w-5 h-5 p-0 hover:bg-surface-hover',
        toneClassName,
        revealOnHover && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity',
      )}
    >
      {icon}
    </Button>
  );
}
