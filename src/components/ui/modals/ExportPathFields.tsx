import { useRef, type SyntheticEvent } from 'react';
import { Input } from '../common/Input';
import { Label } from '../common/Label';
import { Checkbox } from '../common/Checkbox';
import type { ExportTargetItem } from '../../../types/store';
import { itemPathFields, pathPartsOf, type ExportPathParts } from '../../../utils/exportPathParts';

/** The variables offered as chips under the path fields. */
const PATTERN_VARIABLES = [
  { var: '{{YYYYMMDD}}', label: '年月日' },
  { var: '{{HHmmss}}', label: '時分秒' },
  { var: '{{YYYYMMDD_HHmmss}}', label: '日時一括' },
  { var: '{{YYYY}}', label: '年' },
  { var: '{{MM}}', label: '月' },
  { var: '{{dd}}', label: '日' },
  { var: '{{HH}}', label: '時' },
  { var: '{{mm}}', label: '分' },
  { var: '{{ss}}', label: '秒' },
  { var: '{{project_name}}', label: 'プロジェクト' },
  { var: '{{name}}', label: '名称' },
  { var: '{{set}}', label: 'セット名' },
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
      <Label className="text-label font-bold text-text-muted">出力パス (出力ルートからの相対パス)</Label>
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
        {textField('directory', 'フォルダ', 'waypoints/{{YYYYMMDD}}')}
        {textField('fileName', 'ファイル名', '{{project_name}}_waypoints')}
        <div className="flex flex-col gap-1">
          <span className="text-caption text-text-muted">拡張子</span>
          {isMap ? (
            <span className="h-8 flex items-center text-label font-mono text-text-muted px-2">
              {item.mapFormat === 'png_only' ? '.png' : '.pgm + .yaml'}
            </span>
          ) : (
            <div className="flex items-center gap-1">
              <span className="text-label font-mono text-text-muted">.</span>
              <Input
                aria-label="拡張子"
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
          拡張子をエクスポート形式に合わせる
        </label>
      )}

      <div className="space-y-1.5">
        <span className="text-caption text-text-muted block">
          クリックしてフォルダかファイル名に変数を挿入 (大文字MM=月, 小文字mm=分):
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PATTERN_VARIABLES.map((chip) => (
            <button
              key={chip.var}
              type="button"
              onClick={() => insertVariable(chip.var)}
              title={`${chip.var} (${chip.label})`}
              className="text-caption font-mono px-2 py-0.5 rounded-row bg-surface-panel hover:bg-primary-base/20 border border-border-base hover:border-primary-base/40 text-text-muted hover:text-primary-text transition-colors flex items-center gap-1"
            >
              <span>{chip.var}</span>
              <span className="text-caption opacity-60 font-sans">({chip.label})</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
