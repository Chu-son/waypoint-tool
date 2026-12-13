import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import type { DiffLine } from '../../../utils/diff/lineDiff';
import type { ItemDiffStatus } from '../../../utils/diff/itemDiff';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { EmptyState } from './EmptyState';
import { TextDiffView } from './TextDiffView';

export interface ItemDiffRow {
  id: string;
  label: string;
  /** ラベルの下に出す補足（種類・要約など）。 */
  description?: string;
  status: ItemDiffStatus;
  /** 展開したときに見せる、現在 → 取り込み元の行差分。 */
  lines?: DiffLine[];
  /** チェックボックスの操作名。省略時は `Import <label>`。 */
  actionLabel?: string;
}

interface ItemDiffListProps {
  rows: ItemDiffRow[];
  /** チェックが入っている（取り込む）行の ID。 */
  accepted: ReadonlySet<string>;
  onChange: (accepted: Set<string>) => void;
  /** 状態バッジの文言。省略した状態は既定の文言。 */
  statusLabels?: Partial<Record<ItemDiffStatus, string>>;
  className?: string;
}

const DEFAULT_STATUS_LABELS: Record<ItemDiffStatus, MessageKey> = {
  added: 'itemDiff.status.added',
  changed: 'itemDiff.status.changed',
  removed: 'itemDiff.status.removed',
  unchanged: 'itemDiff.status.unchanged',
};

const STATUS_STYLES: Record<ItemDiffStatus, string> = {
  added: 'bg-status-success/15 text-status-success border-status-success/30',
  changed: 'bg-status-warning/15 text-status-warning border-status-warning/30',
  removed: 'bg-danger-base/10 text-danger-base border-danger-base/30',
  unchanged: 'bg-surface-hover text-text-muted border-border-base',
};

/**
 * 項目ごとに差分を一覧し、取り込む項目をチェックボックスで選ぶ汎用リスト。
 * 変更のある行は展開すると行単位の差分が見られる。変更の無い行は既定では隠し、チェックもできない。
 */
export function ItemDiffList({ rows, accepted, onChange, statusLabels, className }: ItemDiffListProps) {
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const t = useT();
  const labelOf = (status: ItemDiffStatus) => statusLabels?.[status] ?? t(DEFAULT_STATUS_LABELS[status]);

  const selectable = rows.filter((r) => r.status !== 'unchanged');
  const unchangedCount = rows.length - selectable.length;
  const visible = showUnchanged ? rows : selectable;

  const toggle = (id: string, checked: boolean) => {
    const next = new Set(accepted);
    if (checked) next.add(id);
    else next.delete(id);
    onChange(next);
  };
  const toggleExpanded = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  };

  if (rows.length === 0) return <EmptyState message={t('itemDiff.nothingToCompare')} />;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between gap-2 text-caption text-text-muted">
        <span>
          {t('itemDiff.selectedCount', {
            selected: selectable.filter((r) => accepted.has(r.id)).length,
            total: selectable.length,
          })}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => onChange(new Set(selectable.map((r) => r.id)))}
            disabled={selectable.length === 0}
          >
            {t('common.selectAll')}
          </Button>
          <Button variant="ghost" size="xs" onClick={() => onChange(new Set())} disabled={accepted.size === 0}>
            {t('common.clear')}
          </Button>
          {unchangedCount > 0 && (
            <Button variant="ghost" size="xs" onClick={() => setShowUnchanged(!showUnchanged)}>
              {t(showUnchanged ? 'itemDiff.hideUnchanged' : 'itemDiff.showUnchanged', { count: unchangedCount })}
            </Button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState message={t('itemDiff.noDifferences')} />
      ) : (
        <ul className="space-y-1.5">
          {visible.map((row) => {
            const isOpen = expanded.has(row.id);
            const canExpand = !!row.lines && row.lines.length > 0;
            return (
              <li key={row.id} className="rounded-group border border-border-group bg-surface-group">
                <div className="flex items-center gap-3 px-3 py-2">
                  <Checkbox
                    checked={accepted.has(row.id)}
                    disabled={row.status === 'unchanged'}
                    onChange={(e) => toggle(row.id, e.target.checked)}
                    aria-label={row.actionLabel ?? t('itemDiff.import', { label: row.label })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-semibold text-text-base">{row.label}</p>
                    {row.description && <p className="truncate text-caption text-text-muted">{row.description}</p>}
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-control border px-1.5 py-0.5 text-caption font-bold',
                      STATUS_STYLES[row.status],
                    )}
                  >
                    {labelOf(row.status)}
                  </span>
                  {canExpand && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => toggleExpanded(row.id)}
                      aria-expanded={isOpen}
                      aria-label={t(isOpen ? 'itemDiff.hideChangesOf' : 'itemDiff.showChangesOf', {
                        label: row.label,
                      })}
                      title={t(isOpen ? 'itemDiff.hideChanges' : 'itemDiff.showChanges')}
                    >
                      {isOpen ? <ChevronDown className="size-icon-sm" /> : <ChevronRight className="size-icon-sm" />}
                    </Button>
                  )}
                </div>
                {isOpen && canExpand && (
                  <div className="border-t border-border-base p-2">
                    <TextDiffView lines={row.lines!} aria-label={t('itemDiff.changesOf', { label: row.label })} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
