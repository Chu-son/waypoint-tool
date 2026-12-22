import React, { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Kbd } from '../common/Kbd';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/translate';

type KeyboardShortcutsModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * 一覧に並べるショートカット。操作名は辞書の `shortcuts.action.<action>`。
 * キーは表示する文字のままで、`KEY_WORDS` にあるもの（マウス操作や「or」）だけ表示言語に合わせて訳す。
 */
type ActionOf<K> = K extends `shortcuts.action.${infer A}` ? A : never;
type ShortcutAction = ActionOf<MessageKey>;

const shortcuts: { action: ShortcutAction; keys: string[] }[] = [
  { action: 'newProject', keys: ['Ctrl', 'N'] },
  { action: 'openProject', keys: ['Ctrl', 'O'] },
  { action: 'saveProject', keys: ['Ctrl', 'S'] },
  { action: 'saveProjectAs', keys: ['Ctrl', 'Shift', 'S'] },
  { action: 'export', keys: ['Ctrl', 'E'] },
  { action: 'occupancy', keys: ['Ctrl', 'H'] },
  { action: 'uiLarger', keys: ['Ctrl', '=', 'or', 'Ctrl', 'Num +'] },
  { action: 'uiSmaller', keys: ['Ctrl', '-'] },
  { action: 'uiReset', keys: ['Ctrl', '0'] },
  { action: 'selectAll', keys: ['Ctrl', 'A'] },
  { action: 'undo', keys: ['Ctrl', 'Z'] },
  { action: 'redo', keys: ['Ctrl', 'Y'] },
  { action: 'cut', keys: ['Ctrl', 'X'] },
  { action: 'copy', keys: ['Ctrl', 'C'] },
  { action: 'paste', keys: ['Ctrl', 'V'] },
  { action: 'pasteAsGroup', keys: ['Ctrl', 'Shift', 'V'] },
  { action: 'copyAttributes', keys: ['Ctrl', 'Alt', 'C'] },
  { action: 'pasteAttributes', keys: ['Ctrl', 'Alt', 'V'] },
  { action: 'duplicate', keys: ['Ctrl', 'D'] },
  { action: 'delete', keys: ['Delete', 'or', 'Backspace'] },
  { action: 'group', keys: ['Ctrl', 'G'] },
  { action: 'ungroup', keys: ['Ctrl', 'Shift', 'G'] },
  { action: 'rename', keys: ['F2'] },
  { action: 'moveSibling', keys: ['Alt', '+', '↑', 'or', '↓'] },
  { action: 'treeSelect', keys: ['Ctrl', 'or', 'Shift', '+', 'Left Click'] },
  { action: 'escape', keys: ['Esc'] },
  { action: 'selectTool', keys: ['V'] },
  { action: 'addWaypointTool', keys: ['P'] },
  { action: 'measureTool', keys: ['M'] },
  { action: 'measureSnap', keys: ['Alt', '+', 'Left Click'] },
  { action: 'cycleSnapBase', keys: ['Tab'] },
  { action: 'distanceInput', keys: ['0', '-', '9', '.', '-'] },
  { action: 'confirmSnapped', keys: ['Enter'] },
  { action: 'axisSnap', keys: ['↑', '↓', '←', '→'] },
  { action: 'polylineAdd', keys: ['Left Click'] },
  { action: 'polylineFinish', keys: ['Enter', 'or', 'Double Click'] },
  { action: 'polylineRemoveLast', keys: ['Backspace'] },
  { action: 'polylineDiscard', keys: ['Esc'] },
  { action: 'poseNudge', keys: ['↑', '↓', '←', '→'] },
  { action: 'poseRotate', keys: ['Q', 'or', 'E'] },
  { action: 'nudgeStep', keys: ['Shift', 'or', 'Alt'] },
  { action: 'numberStep', keys: ['↑', 'or', '↓'] },
  { action: 'pan', keys: ['Left Mouse Drag'] },
  { action: 'zoom', keys: ['Scroll Wheel'] },
  { action: 'fit', keys: ['Middle Double Click'] },
  { action: 'selectNode', keys: ['Left Click'] },
  { action: 'selectMultiple', keys: ['Shift', '+', 'Left Click'] },
  { action: 'marquee', keys: ['Shift', '+', 'Left Mouse Drag'] },
  { action: 'anchor', keys: ['Right Click Node'] },
  { action: 'copyTransform', keys: ['Right Click Label'] },
];

/** キーの欄で訳す語。 */
const KEY_WORDS: Record<string, MessageKey> = {
  or: 'shortcuts.key.or',
  'Left Click': 'shortcuts.key.leftClick',
  'Double Click': 'shortcuts.key.doubleClick',
  'Left Mouse Drag': 'shortcuts.key.leftDrag',
  'Scroll Wheel': 'shortcuts.key.wheel',
  'Middle Double Click': 'shortcuts.key.middleDoubleClick',
  'Right Click Node': 'shortcuts.key.rightClickNode',
  'Right Click Label': 'shortcuts.key.rightClickLabel',
  'Num +': 'shortcuts.key.numPlus',
};

function ShortcutRow({ action, keys }: { action: string; keys: string[] }) {
  const t = useT();
  return (
    <div className="flex justify-between items-center py-2.5 border-b border-border-base last:border-0 hover:bg-surface-hover px-3 rounded-group transition-colors">
      <span className="text-text-base font-medium text-title">{action}</span>
      <div className="flex items-center gap-1.5">
        {keys.map((key, keyIdx) => {
          const label = KEY_WORDS[key] ? t(KEY_WORDS[key]) : key;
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
            {shortcuts.map((shortcut) => (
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
