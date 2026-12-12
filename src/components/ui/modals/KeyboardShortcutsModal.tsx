import React, { useEffect } from 'react';
import { Keyboard } from 'lucide-react';
import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { Kbd } from '../common/Kbd';

type KeyboardShortcutsModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

const shortcuts = [
  { action: 'New Project', keys: ['Ctrl', 'N'] },
  { action: 'Open Project', keys: ['Ctrl', 'O'] },
  { action: 'Save Project', keys: ['Ctrl', 'S'] },
  { action: 'Save Project As', keys: ['Ctrl', 'Shift', 'S'] },
  { action: 'Export Project / Waypoints', keys: ['Ctrl', 'E'] },
  { action: 'Toggle Occupancy Highlight', keys: ['Ctrl', 'H'] },
  { action: 'Larger UI Size', keys: ['Ctrl', '=', 'or', 'Ctrl', 'Num +'] },
  { action: 'Smaller UI Size', keys: ['Ctrl', '-'] },
  { action: 'Reset UI Size (100%)', keys: ['Ctrl', '0'] },
  { action: 'Select All Nodes', keys: ['Ctrl', 'A'] },
  { action: 'Undo', keys: ['Ctrl', 'Z'] },
  { action: 'Redo', keys: ['Ctrl', 'Y'] },
  { action: 'Cut Map Element', keys: ['Ctrl', 'X'] },
  { action: 'Copy Map Element', keys: ['Ctrl', 'C'] },
  { action: 'Paste Map Element', keys: ['Ctrl', 'V'] },
  { action: 'Paste as Group', keys: ['Ctrl', 'Shift', 'V'] },
  { action: 'Duplicate Map Element / Layer', keys: ['Ctrl', 'D'] },
  { action: 'Delete Selected', keys: ['Delete', 'or', 'Backspace'] },
  { action: 'Group Selected Layers / Annotations', keys: ['Ctrl', 'G'] },
  { action: 'Ungroup Selected Groups', keys: ['Ctrl', 'Shift', 'G'] },
  { action: 'Rename (Tree focused)', keys: ['F2'] },
  { action: 'Move Up / Down among Siblings (Tree focused)', keys: ['Alt', '+', '↑', 'or', '↓'] },
  { action: 'Select in Tree: Add / Range', keys: ['Ctrl', 'or', 'Shift', '+', 'Left Click'] },
  { action: 'Deselect / Cancel', keys: ['Esc'] },
  { action: 'Select Tool', keys: ['V'] },
  { action: 'Add Waypoint Tool', keys: ['P'] },
  { action: 'Measure Distance Tool', keys: ['M'] },
  { action: 'Snap to Object (Measure Tool)', keys: ['Alt', '+', 'Left Click'] },
  { action: 'Cycle Snap Base Node (Add Mode)', keys: ['Tab'] },
  { action: 'Distance Input (Add Mode)', keys: ['0', '-', '9', '.', '-'] },
  { action: 'Confirm Snapped Waypoint (Add Mode)', keys: ['Enter'] },
  { action: 'Force Axis Snap X/Y (Add Mode)', keys: ['↑', '↓', '←', '→'] },
  { action: 'Add Point (Polyline Tool)', keys: ['Left Click'] },
  { action: 'Finish Polyline', keys: ['Enter', 'or', 'Double Click'] },
  { action: 'Remove Last Point (Polyline Tool)', keys: ['Backspace'] },
  { action: 'Discard Polyline Being Drawn', keys: ['Esc'] },
  { action: 'Nudge Layer Pose (Pose Adjuster focused)', keys: ['↑', '↓', '←', '→'] },
  { action: 'Rotate Layer Pose (Pose Adjuster focused)', keys: ['Q', 'or', 'E'] },
  { action: 'Nudge Step ×10 / ×0.1 (Pose Adjuster, Number Field)', keys: ['Shift', 'or', 'Alt'] },
  { action: 'Step Number Field Value', keys: ['↑', 'or', '↓'] },
  { action: 'Pan Map', keys: ['Left Mouse Drag'] },
  { action: 'Zoom Map', keys: ['Scroll Wheel'] },
  { action: 'Fit Map to Screen', keys: ['Middle Double Click'] },
  { action: 'Select Node', keys: ['Left Click'] },
  { action: 'Select Multiple', keys: ['Shift', '+', 'Left Click'] },
  { action: 'Box / Marquee Selection', keys: ['Shift', '+', 'Left Mouse Drag'] },
  { action: 'Set / Clear Anchor', keys: ['Right Click Node'] },
  { action: 'Copy Transform Element', keys: ['Right Click Label'] },
];

function ShortcutRow({ action, keys }: { action: string; keys: string[] }) {
  return (
    <div className="flex justify-between items-center py-2.5 border-b border-border-base last:border-0 hover:bg-surface-hover px-3 rounded-group transition-colors">
      <span className="text-text-base font-medium text-title">{action}</span>
      <div className="flex items-center gap-1.5">
        {keys.map((key, keyIdx) => (
          <React.Fragment key={keyIdx}>
            {key === 'or' || key === '+' ? (
              <span className="text-text-muted text-label font-medium">{key}</span>
            ) : (
              <Kbd>{key}</Kbd>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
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
        title="Keyboard Shortcuts"
      />

      <ModalContent className="p-0">
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shortcuts.map((shortcut, idx) => (
              <ShortcutRow key={idx} action={shortcut.action} keys={shortcut.keys} />
            ))}
          </div>
        </div>
      </ModalContent>

      <ModalFooter>
        <Button onClick={onClose} className="px-8">
          Close
        </Button>
      </ModalFooter>
    </Modal>
  );
}
