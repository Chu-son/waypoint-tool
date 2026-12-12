import type { MessageKey } from './ja';

/** English interface text. `satisfies` makes a missing or unknown key a type error. */
export const en = {
  // Shared words
  'common.cancel': 'Cancel',
  'common.none': 'None',

  // Settings modal
  'settings.title': 'User Settings',
  'settings.sections': 'Settings sections',
  'settings.group.immediate': 'Applies immediately',
  'settings.group.onApply': 'Needs Apply',
  'settings.tab.general': 'General',
  'settings.tab.appearance': 'Appearance',
  'settings.tab.conditionalStyles': 'Conditional Styles',
  'settings.tab.exportTemplates': 'Export Templates',
  'settings.tab.plugins': 'Plugins',
  'settings.tab.optionSchema': 'Option Schema',
  'settings.tab.robotFootprint': 'Robot Footprint',
  'settings.unapplied.badge': 'Unapplied changes',
  'settings.unapplied.inNav': '(unapplied changes)',
  'settings.unapplied.discard': 'Discard Changes',
  'settings.unapplied.discardTitle': 'Discard the edits that are not applied',
  'settings.unapplied.title': 'Unapplied Changes',
  'settings.unapplied.message': '"{tab}" has changes that are not applied.\n\nApply them, or discard them?',
  'settings.unapplied.applyAndSwitch': 'Apply and Switch',
  'settings.unapplied.discardAndSwitch': 'Discard and Switch',
  'settings.unapplied.applyAndClose': 'Apply and Close',
  'settings.unapplied.discardAndClose': 'Discard and Close',

  // Settings › General
  'settings.general.title': 'General Settings',
  'settings.general.subtitle':
    'Configure waypoint indexing conventions, numerical precision, and environment execution paths.',
  'settings.general.language': 'Language',
  'settings.general.languageDescription': 'The language of menus, panels and settings. Changes immediately.',
  'settings.general.languageSystem': 'Follow system ({language})',
  'settings.general.conventions': 'System & Coordinate Conventions',
  'settings.general.conventionsDescription': 'General application behaviors and coordinate display rules.',
  'settings.general.indexStart': 'Waypoint Index Start',
  'settings.general.indexStartDescription':
    'Determines whether Waypoint numbers start from 0 or 1 on the Canvas and Exports.',
  'settings.general.indexStart0': '0 (0-indexed: 0, 1, 2...)',
  'settings.general.indexStart1': '1 (1-indexed: 1, 2, 3...)',
  'settings.general.decimalPrecision': 'Decimal Precision',
  'settings.general.decimalPrecisionDescription':
    'Number of decimal places displayed in coordinates and numeric fields.',
  'settings.general.integersAsFloat': 'Export Integers as Float',
  'settings.general.integersAsFloatDescription':
    'Writes whole numbers as floats (e.g. 0 as 0.0) in exported files. Waypoint index and integer-typed options stay integers.',
  'settings.general.lastDirectory': 'Last Used Directory',
  'settings.general.lastDirectoryDescription': 'Remembered file system location for Open/Save dialogs across sessions.',
  'settings.general.performance': 'Performance',
  'settings.general.performanceDescription': 'Trade memory for speed when the blended map is regenerated.',
  'settings.general.blendCache': 'Cache Blend Preview Data',
  'settings.general.blendCacheDescription':
    'Keeps decoded map layers and rasterized custom layers in memory, so the export preview and the occupancy highlight update faster after an edit. Uses more memory while the preview is shown; turn it off on low-memory machines.',
  'settings.general.python': 'Python Environment',
  'settings.general.pythonDescription': 'Execution command or virtual environment path for Generator plugins.',
  'settings.general.pythonPath': 'Global Python Interpreter Path',
  'settings.general.pythonPathDescription':
    'The default command or absolute path used to execute Python plugins (e.g. `python`, `python3` or `/path/to/venv/bin/python`).',
  'settings.general.pythonPathPlaceholder': 'e.g. python, python3, /usr/bin/python3.10',
} as const satisfies Record<MessageKey, string>;
