import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../../utils/cn';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useClampedMenuPosition } from '../../../hooks/useClampedMenuPosition';

/**
 * Right-click menu shown at a fixed screen position, kept inside the window (it opens on the other side of the
 * pointer, or scrolls, when it would not fit). Closes when the user presses outside it or presses Escape.
 * Build every right-click menu on this component rather than positioning a `fixed` element by hand.
 *
 *   {menu && (
 *     <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
 *       <ContextMenuItem icon={<Copy className="size-icon-sm" />} onSelect={copy}>Copy</ContextMenuItem>
 *       <ContextMenuSeparator />
 *       <ContextMenuItem tone="danger" onSelect={remove}>Delete</ContextMenuItem>
 *     </ContextMenu>
 *   )}
 *
 * Items call `onClose` after their `onSelect` runs.
 */
const ContextMenuCloseContext = React.createContext<() => void>(() => {});

/** Lets `ContextMenuItem`s close a menu built without `ContextMenu` (such as the canvas menu) when chosen. */
export const ContextMenuCloseProvider = ContextMenuCloseContext.Provider;

export interface ContextMenuProps extends React.HTMLAttributes<HTMLDivElement> {
  x: number;
  y: number;
  onClose: () => void;
}

export function ContextMenu({ x, y, onClose, className, children, style, ...props }: ContextMenuProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  useClickOutside(ref, onClose);
  const position = useClampedMenuPosition(ref, x, y);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <ContextMenuCloseContext.Provider value={onClose}>
      <div
        ref={ref}
        role="menu"
        style={{ ...position, ...style }}
        className={cn(
          'fixed z-[9999] bg-surface-raised border border-border-strong rounded-group shadow-modal p-1 min-w-[190px] text-label text-text-base select-none flex flex-col gap-0.5',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </ContextMenuCloseContext.Provider>
  );
}

const itemVariants = cva(
  'flex items-center gap-2 px-3 py-1.5 rounded-row text-left w-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent',
  {
    variants: {
      tone: {
        default: 'hover:bg-surface-hover text-text-base',
        danger: 'hover:bg-danger-base/10 text-danger-base',
      },
      emphasis: {
        normal: '',
        strong: 'font-medium',
      },
    },
    defaultVariants: { tone: 'default', emphasis: 'normal' },
  },
);

export interface ContextMenuItemProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'>, VariantProps<typeof itemVariants> {
  icon?: React.ReactNode;
  onSelect: () => void;
  /** Key names of the shortcut for the same action (`Ctrl+G`), shown at the right end. Not translated. */
  shortcut?: string;
}

export function ContextMenuItem({
  icon,
  onSelect,
  shortcut,
  tone,
  emphasis,
  className,
  children,
  ...props
}: ContextMenuItemProps) {
  const close = React.useContext(ContextMenuCloseContext);
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        onSelect();
        close();
      }}
      className={cn(itemVariants({ tone, emphasis }), className)}
      {...props}
    >
      {icon}
      <span>{children}</span>
      {shortcut && <kbd className="ml-auto pl-4 font-mono text-caption text-text-muted">{shortcut}</kbd>}
    </button>
  );
}

export function ContextMenuSeparator() {
  return <div role="separator" className="h-px bg-border-base my-0.5" />;
}
