/**
 * Keys shown at the right of the tree context menus. They must match the keyboard shortcuts of the same actions
 * (ShortcutManager and the list in KeyboardShortcutsModal, docs/RULES.md §1.2).
 */
export const TREE_MENU_SHORTCUT = {
  group: 'Ctrl+G',
  ungroup: 'Ctrl+Shift+G',
  rename: 'F2',
  cut: 'Ctrl+X',
  copy: 'Ctrl+C',
  paste: 'Ctrl+V',
  pasteAsGroup: 'Ctrl+Shift+V',
  duplicate: 'Ctrl+D',
  copyAttributes: 'Ctrl+Alt+C',
  pasteAttributes: 'Ctrl+Alt+V',
  delete: 'Del',
} as const;
