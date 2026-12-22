import { useT } from '../../../hooks/useT';

/** Says, above fields edited on many elements, how many take the change and how many are left out. */
export function BulkTargetsNote({ targets, skippedCount }: { targets: string; skippedCount: number }) {
  const t = useT();
  return (
    <div className="mb-2 space-y-0.5 text-caption text-text-muted">
      <p>{targets}</p>
      {skippedCount > 0 && (
        <p className="text-status-warning">{t('inspector.bulk.skipped', { count: skippedCount })}</p>
      )}
    </div>
  );
}
