import React, { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Kbd } from '../common/Kbd';
import { useT } from '../../../hooks/useT';
import { SHORTCUTS, SHORTCUT_KEY_WORDS } from './shortcutList';

type KeyboardShortcutsModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

function ShortcutRow({ action, keys }: { action: string; keys: readonly string[] }) {
  const t = useT();
  return (
    <div className="flex justify-between items-center py-2.5 border-b border-border-base last:border-0 hover:bg-surface-hover px-3 rounded-group transition-colors">
      <span className="text-text-base font-medium text-title">{action}</span>
      <div className="flex items-center gap-1.5">
        {keys.map((key, keyIdx) => {
          const word = SHORTCUT_KEY_WORDS[key];
          const label = word ? t(word) : key;
          return (
            <React.Fragment key={keyIdx}>
              {key === 'or' || key === '+' ? (
                <span className="text-text-muted text-label font-medium">{label}</span>
              ) : (
                <Kbd>{label}</Kbd>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  const t = useT();
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="3xl" className="h-[85vh]">
      <ModalHeader
        onClose={onClose}
        icon={<Keyboard className="size-icon-lg text-primary-text" />}
        title={t('shortcuts.title')}
      />

      <ModalContent className="p-0">
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SHORTCUTS.map((shortcut) => (
              <ShortcutRow
                key={shortcut.action}
                action={t(`shortcuts.action.${shortcut.action}`)}
                keys={shortcut.keys}
              />
            ))}
          </div>
        </div>
      </ModalContent>

      <ModalFooter>
        <Button onClick={onClose} className="px-8">
          {t('common.close')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
