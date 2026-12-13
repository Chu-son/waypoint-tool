// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Only the store records undo steps; UI code opens and closes transactions (docs/ARCHITECTURE.md).
const noHistoryRecordingInUi = {
  selector: ":matches(MemberExpression[property.name='pushHistorySnapshot'], Property[key.name='pushHistorySnapshot'])",
  message: 'Record undo steps in store actions. UI code only marks operations, e.g. with historyEditHandlers.',
};

// Sizes, accent text and borders come from the design style's tokens (docs/DESIGN_SYSTEM.md), so that
// switching the style or the UI size reaches every screen.
const classPattern = (pattern) => [`Literal[value=${pattern}]`, `TemplateElement[value.raw=${pattern}]`];
const designTokenRules = [
  {
    selector: classPattern(String.raw`/(^|[\s:])text-\[\d+(\.\d+)?px\]/`).join(', '),
    message:
      'Use a text role token (text-caption / text-label / text-body / text-title / text-page) instead of a pixel size.',
  },
  {
    selector: classPattern(String.raw`/(^|[\s:])text-primary-base(?![\w-])/`).join(', '),
    message: 'Use text-primary-text for accent-colored text and icons; primary-base is for fills.',
  },
  {
    selector: classPattern(String.raw`/(^|[\s:])(border|divide)(-[trblxy])?-border-base\/\d/`).join(', '),
    message: 'Do not fade border-base with an alpha; pick border-border-base / -group / -strong instead.',
  },
  {
    selector: "JSXAttribute[name.name='size'] > JSXExpressionContainer > Literal[raw=/^\\d+$/]",
    message: 'Size icons with className="size-icon-sm | size-icon-md | size-icon-lg" so they follow the UI size.',
  },
];

// Interface text comes from the dictionaries in utils/i18n (docs/RULES.md §3), so switching the language reaches it.
// Enforced only where the text has been moved there; add each file or directory as it is migrated.
const TEXT_ATTRIBUTES =
  'title|subtitle|label|labelRight|description|placeholder|aria-label|alt|tooltip|heading|message|emptyText|fallbackTitle';
const LETTER = String.raw`/[A-Za-z぀-ヿ一-鿿]/`;
const untranslatedTextRules = [
  {
    selector: `JSXText[value=${LETTER}]`,
    message: "Put interface text in utils/i18n/messages and show it with useT(): t('area.key').",
  },
  {
    // PixiJS elements' `label` is a name for debugging, not shown.
    selector: `JSXOpeningElement:not([name.name=/^pixi/]) > JSXAttribute[name.name=/^(${TEXT_ATTRIBUTES})$/] > Literal[value=${LETTER}]`,
    message: "Put interface text in utils/i18n/messages and pass t('area.key').",
  },
];
const TRANSLATED_FILES = [
  'src/App.tsx',
  'src/components/ui/shell/**/*.tsx',
  'src/components/ui/common/**/*.tsx',
  'src/components/ui/layers/**/*.tsx',
  'src/components/ui/trees/**/*.tsx',
  'src/components/ui/properties/**/*.tsx',
  'src/components/ui/plugins/**/*.tsx',
  'src/components/ui/pipeline/**/*.tsx',
  'src/components/ui/overlays/**/*.tsx',
  'src/components/ui/workflow/**/*.tsx',
  'src/components/ui/modals/SettingsModal.tsx',
  'src/components/ui/modals/Export*.tsx',
  'src/components/ui/modals/import/**/*.tsx',
  'src/components/ui/modals/WelcomeModal.tsx',
  'src/components/ui/modals/KeyboardShortcutsModal.tsx',
  'src/components/ui/modals/NewCustomLayerModal.tsx',
  'src/components/ui/modals/PluginDataModal.tsx',
  'src/components/ui/modals/GeneratorRegenerateConflictModal.tsx',
  'src/components/ui/settings/GeneralTab.tsx',
  'src/components/ui/settings/AppearanceTab.tsx',
  'src/components/ui/settings/RobotFootprintTab.tsx',
  'src/components/ui/settings/PluginsTab.tsx',
  'src/components/ui/settings/PluginCard.tsx',
  'src/components/ui/settings/VenvSetupModal.tsx',
  'src/components/ui/settings/ExportTemplatesTab.tsx',
  'src/components/ui/settings/TemplateSnapshotNotice.tsx',
  'src/components/ui/settings/ConditionalStylesTab.tsx',
  'src/components/ui/settings/ConditionEditor.tsx',
  'src/components/ui/settings/StyleOverrideEditor.tsx',
  'src/components/ui/settings/OptionSchemaTab.tsx',
  'src/components/ui/settings/optionSchema/**/*.tsx',
  'src/components/ui/settings/SettingsPage.tsx',
  'src/components/canvas/**/*.tsx',
  'src/components/common/**/*.tsx',
];

export default tseslint.config(
  {
    ignores: ['dist/**', 'src-tauri/**', 'rust_plugins/**', 'python_sdk/**', 'node_modules/**', 'coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
    },
    plugins: {
      'react-hooks': reactHooks,
      'import-x': importX,
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'import-x/no-cycle': ['warn', { ignoreExternal: true }],

      // Existing code base still relies on these; tightened incrementally.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': 'warn',
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'prefer-const': 'warn',

      // docs/RULES.md: use the notify/confirm service instead of blocking browser dialogs.
      'no-alert': 'warn',
    },
  },
  {
    // Layering: only src/api may talk to Tauri directly (docs/ARCHITECTURE.md).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/api/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tauri-apps/*'],
              message: 'Access Tauri only through the adapters in src/api.',
            },
          ],
        },
      ],
    },
  },
  {
    // Layering: types and pure utilities sit at the bottom (docs/ARCHITECTURE.md §1.1).
    files: ['src/utils/**/*.ts', 'src/types/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/stores/**', '**/components/**', '**/services/**', '**/hooks/**', '**/api', '@tauri-apps/*'],
              message: 'types/ and utils/ must stay pure: no store, service, API, hook or component imports.',
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  {
    // Layering: services orchestrate stores and APIs but never reach into the UI.
    files: ['src/services/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/components/**', '**/hooks/**'], message: 'services/ must not depend on UI code.' },
            { group: ['@tauri-apps/*'], message: 'Access Tauri only through the adapters in src/api.' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/components/**/*.{ts,tsx}', 'src/hooks/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', noHistoryRecordingInUi, ...designTokenRules],
    },
  },
  {
    // Design system: canvas colors come from canvasConstants.ts (docs/DESIGN_SYSTEM.md).
    // A later block replaces this rule's list instead of extending it, so the UI restriction is repeated.
    files: ['src/components/canvas/**/*.{ts,tsx}'],
    ignores: ['src/components/canvas/canvasConstants.ts', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        noHistoryRecordingInUi,
        ...designTokenRules,
        {
          selector: 'Literal[raw=/^0x[0-9a-fA-F]{6}$/]',
          message: 'Use a named color from canvas/canvasConstants.ts instead of a hex literal.',
        },
      ],
    },
  },
  {
    // Migrated to the dictionaries: no raw interface text. Repeats the UI rules (see the canvas block above).
    files: TRANSLATED_FILES,
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', noHistoryRecordingInUi, ...designTokenRules, ...untranslatedTextRules],
    },
  },
  {
    // Tests: assert behaviour with the real store, not a mocked one (docs/TESTING.md).
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.object.name='vi'][callee.property.name='mock'][arguments.0.value=/stores\\/appStore$/]",
          message: 'Do not mock the app store in tests; reset the real store with resetAppStore() instead.',
        },
        {
          selector: "CallExpression[callee.object.name='vi'][callee.property.name='mock'][arguments.0.value=/\\/api$/]",
          message:
            'Do not replace the whole api module; stub the methods you need with vi.spyOn(BackendAPI | DialogAPI | AppAPI, ...).',
        },
      ],
    },
  },
  {
    // Node scripts (Playwright helpers evaluate code in the page, hence browser globals too).
    files: ['*.{js,ts}', 'scripts/**/*.js', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/no-unused-vars': 'warn',
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  prettier,
);
