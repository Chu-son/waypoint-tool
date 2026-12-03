import type { Ref, SyntheticEvent } from 'react';
import { Input } from '../common/Input';
import { Label } from '../common/Label';

/** The variables offered as chips under the path pattern. */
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

interface ExportPathPatternFieldProps {
  value: string;
  inputRef: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onSelect: (e: SyntheticEvent<HTMLInputElement>) => void;
  onInsertVariable: (variable: string) => void;
}

/** The relative output path pattern of an export item, with chips that insert variables at the caret. */
export function ExportPathPatternField({
  value,
  inputRef,
  onChange,
  onSelect,
  onInsertVariable,
}: ExportPathPatternFieldProps) {
  return (
    <div className="space-y-2">
      <Label className="text-xs font-bold text-text-muted">相対出力パスパターン (サブフォルダ/ファイル名)</Label>
      <Input
        ref={inputRef}
        onSelect={onSelect}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="waypoints/{{yyyymmdd}}_waypoints.yaml"
        className="h-8 text-xs font-mono"
      />

      <div className="space-y-1.5">
        <span className="text-[10px] text-text-muted block">クリックして変数を挿入 (大文字MM=月, 小文字mm=分):</span>
        <div className="flex flex-wrap gap-1.5">
          {PATTERN_VARIABLES.map((chip) => (
            <button
              key={chip.var}
              type="button"
              onClick={() => onInsertVariable(chip.var)}
              title={`${chip.var} (${chip.label})`}
              className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-panel hover:bg-primary-base/20 border border-border-base/40 hover:border-primary-base/40 text-text-muted hover:text-primary-base transition-colors flex items-center gap-1"
            >
              <span>{chip.var}</span>
              <span className="text-[9px] opacity-60 font-sans">({chip.label})</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
