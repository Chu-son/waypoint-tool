import { useRef, type SyntheticEvent } from 'react';
import { Input } from '../common/Input';
import { Label } from '../common/Label';
import { Checkbox } from '../common/Checkbox';
import type { ExportTargetItem } from '../../../types/store';
import { itemPathFields, pathPartsOf, type ExportPathParts } from '../../../utils/exportPathParts';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';

/** The variables offered as chips under the path fields. */
const PATTERN_VARIABLES: readonly { var: string; label: MessageKey }[] = [
  { var: '{{YYYYMMDD}}', label: 'export.var.date' },
  { var: '{{HHmmss}}', label: 'export.var.time' },
  { var: '{{YYYYMMDD_HHmmss}}', label: 'export.var.datetime' },
  { var: '{{YYYY}}', label: 'export.var.year' },
  { var: '{{MM}}', label: 'export.var.month' },
  { var: '{{dd}}', label: 'export.var.day' },
  { var: '{{HH}}', label: 'export.var.hour' },
  { var: '{{mm}}', label: 'export.var.minute' },
  { var: '{{ss}}', label: 'export.var.second' },
  { var: '{{project_name}}', label: 'export.var.project' },
  { var: '{{name}}', label: 'export.var.name' },
  { var: '{{set}}', label: 'export.var.set' },
];

type TextField = 'directory' | 'fileName';

interface ExportPathFieldsProps {
  item: ExportTargetItem;
  /** The extension the item's format writes (`formatExtensionOf`). */
  formatExtension: string;
  onChange: (updates: Pick<ExportTargetItem, 'relativePathPattern' | 'extensionMode' | 'customExtension'>) => void;
}

/**
 * The output path of an export item in three parts: folder, file name and extension. Variable chips go into
 * the folder or file name field that had the caret last (the file name at first). A map's extension follows
 * its map format and cannot be changed; a waypoint file's follows its format unless unlinked.
 */
export function ExportPathFields({ item, formatExtension, onChange }: ExportPathFieldsProps) {
  const t = useT();
  const parts = pathPartsOf(item, formatExtension);
  const isMap = item.type.startsWith('map');

  const inputs = { directory: useRef<HTMLInputElement>(null), fileName: useRef<HTMLInputElement>(null) };
  // Where the chips insert: the field and the selection it had when it was left (chip clicks blur it).
  const caret = useRef<{ field: TextField; start: number; end: number } | null>(null);

  const update = (changes: Partial<ExportPathParts>) => onChange(itemPathFields({ ...parts, ...changes }));

  const rememberCaret = (field: TextField) => (e: SyntheticEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd } = e.currentTarget;
    if (selectionStart !== null && selectionEnd !== null) {
      caret.current = { field, start: selectionStart, end: selectionEnd };
    }
  };

  const insertVariable = (variable: string) => {
    const field = caret.current?.field ?? 'fileName';
    const value = parts[field];
    const start = Math.min(caret.current?.start ?? value.length, value.length);
    const end = Math.min(caret.current?.end ?? start, value.length);
    update({ [field]: value.substring(0, start) + variable + value.substring(end) });
    const next = start + variable.length;
    caret.current = { field, start: next, end: next };
    const input = inputs[field].current;
    setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(next, next);
    }, 0);
  };

  const textField = (field: TextField, label: string, placeholder: string) => (
    <div className="flex flex-col gap-1 min-w-0">
      <span className="text-caption text-text-muted">{label}</span>
      <Input
        ref={inputs[field]}
        aria-label={label}
        value={parts[field]}
        onChange={(e) => update({ [field]: e.target.value })}
        onSelect={rememberCaret(field)}
        placeholder={placeholder}
        className="h-8 text-label font-mono"
      />
    </div>
  );

  return (
    <div className="space-y-2">
      <Label className="text-label font-bold text-text-muted">{t('export.path.label')}</Label>
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
        {textField('directory', t('export.path.folder'), 'waypoints/{{YYYYMMDD}}')}
        {textField('fileName', t('export.path.fileName'), '{{project_name}}_waypoints')}
        <div className="flex flex-col gap-1">
          <span className="text-caption text-text-muted">{t('export.path.extension')}</span>
          {isMap ? (
            <span className="h-8 flex items-center text-label font-mono text-text-muted px-2">
              {item.mapFormat === 'png_only' ? '.png' : '.pgm + .yaml'}
            </span>
          ) : (
            <div className="flex items-center gap-1">
              <span className="text-label font-mono text-text-muted">.</span>
              <Input
                aria-label={t('export.path.extension')}
                value={parts.extensionMode === 'format' ? formatExtension : parts.customExtension}
                disabled={parts.extensionMode === 'format'}
                onChange={(e) => update({ customExtension: e.target.value })}
                className="h-8 w-20 text-label font-mono"
              />
            </div>
          )}
        </div>
      </div>

      {!isMap && (
        <label className="flex items-center gap-2 cursor-pointer text-caption text-text-base">
          <Checkbox
            checked={parts.extensionMode === 'format'}
            onChange={(e) =>
              // Unlinking starts from the extension written so far, so the file name does not change.
              update(
                e.target.checked
                  ? { extensionMode: 'format' }
                  : { extensionMode: 'custom', customExtension: formatExtension },
              )
            }
          />
          {t('export.path.followFormat')}
        </label>
      )}

      <div className="space-y-1.5">
        <span className="text-caption text-text-muted block">{t('export.path.varsHelp')}</span>
        <div className="flex flex-wrap gap-1.5">
          {PATTERN_VARIABLES.map((chip) => (
            <button
              key={chip.var}
              type="button"
              onClick={() => insertVariable(chip.var)}
              title={`${chip.var} (${t(chip.label)})`}
              className="text-caption font-mono px-2 py-0.5 rounded-row bg-surface-panel hover:bg-primary-base/20 border border-border-base hover:border-primary-base/40 text-text-muted hover:text-primary-text transition-colors flex items-center gap-1"
            >
              <span>{chip.var}</span>
              <span className="text-caption opacity-60 font-sans">({t(chip.label)})</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
