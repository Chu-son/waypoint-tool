import type { MessageKey } from '../../../utils/i18n/translate';

/**
 * ショートカット一覧（KeyboardShortcutsModal）とマニュアルの表（docs/manual/18-shortcuts）に並べるショートカット。操作名は辞書の `shortcuts.action.<action>`。
 * キーは表示する文字のままで、`SHORTCUT_KEY_WORDS` にあるもの（マウス操作や「or」）だけ表示言語に合わせて訳す。
 */
type ActionOf<K> = K extends `shortcuts.action.${infer A}` ? A : never;
export type ShortcutAction = ActionOf<MessageKey>;

export const SHORTCUTS: readonly { action: ShortcutAction; keys: readonly string[] }[] = [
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
export const SHORTCUT_KEY_WORDS: Readonly<Record<string, MessageKey>> = {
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
