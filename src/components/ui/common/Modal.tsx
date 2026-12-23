import * as React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { Panel } from './Panel';
import { modalStack } from './modalStack';

export interface ModalProps extends React.HTMLAttributes<HTMLDivElement> {
  isOpen: boolean;
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | 'full';
}

const sizeVariants = {
  sm: 'max-w-sm w-full',
  md: 'max-w-md w-full',
  lg: 'max-w-lg w-full',
  xl: 'max-w-2xl w-[90vw]',
  '2xl': 'max-w-4xl w-[90vw]',
  '3xl': 'max-w-6xl w-[94vw]',
  '4xl': 'max-w-7xl w-[96vw]',
  full: 'max-w-[95vw] w-full',
};

export function Modal({ isOpen, onClose, size = 'md', children, className, ...props }: ModalProps) {
  const instanceId = React.useId();
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!isOpen) return;

    modalStack.push(instanceId);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!modalStack.isFrontmost(instanceId)) return;
      // Work started from a modal (e.g. an export) keeps it open until the loading overlay is gone.
      const isBlocked = Object.values(useAppStore.getState().activeLoadingTasks).some((t) => t.blocking !== false);
      if (isBlocked) return;
      onCloseRef.current();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      modalStack.remove(instanceId);
    };
  }, [isOpen, instanceId]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-surface-base/80 animate-in fade-in duration-200" onClick={onClose} />

      {/* Content */}
      <Panel
        className={cn(
          'relative w-full flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200 shadow-modal rounded-modal border border-border-strong',
          sizeVariants[size],
          className,
        )}
        variant="overlay"
        role="dialog"
        aria-modal="true"
        {...props}
      >
        {children}
      </Panel>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}

export interface ModalHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  onClose?: () => void;
  icon?: React.ReactNode;
  title?: string;
}

export function ModalHeader({ className, onClose, icon, title, children, ...props }: ModalHeaderProps) {
  const t = useT();
  return (
    <div
      className={cn(
        'px-4 sm:px-6 py-3 sm:py-4 border-b border-border-strong flex items-center justify-between bg-surface-panel shrink-0',
        className,
      )}
      {...props}
    >
      <div className="text-page font-bold text-text-base flex items-center gap-2 min-w-0">
        {icon && <span className="flex items-center shrink-0">{icon}</span>}
        {title ? <span className="truncate">{title}</span> : children}
      </div>
      {onClose && (
        <button
          onClick={onClose}
          className="text-text-muted hover:text-text-base hover:bg-surface-hover p-1.5 rounded-button transition-all shrink-0 ml-2"
          aria-label={t('common.close')}
        >
          <X className="size-icon-lg" />
        </button>
      )}
    </div>
  );
}

export function ModalContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-4 sm:px-6 py-3 sm:py-4 overflow-y-auto flex-1', className)} {...props} />;
}

export function ModalFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('px-6 py-4 border-t border-border-strong flex justify-end gap-3 bg-surface-panel', className)}
      {...props}
    />
  );
}
