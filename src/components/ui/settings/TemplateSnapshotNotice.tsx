import { AlertTriangle, Info } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { Button } from '../common/Button';
import type { ExportTemplate } from '../../../types/store';

interface TemplateSnapshotNoticeProps {
  template: ExportTemplate;
}

/**
 * Says where a template an export uses came from when that matters:
 * - a snapshot (a copy the project saved of another PC's global template): a warning, with the two ways to
 *   keep it on this PC;
 * - a global template whose output differs from the snapshot the project was saved with: a note.
 * Shows nothing otherwise.
 */
export function TemplateSnapshotNotice({ template }: TemplateSnapshotNoticeProps) {
  const isMismatched = useAppStore((state) => state.exportTemplateSnapshotMismatchIds.includes(template.id));
  const setExportTemplateScope = useAppStore((state) => state.setExportTemplateScope);

  if (template.scope === 'snapshot') {
    return (
      <div
        role="status"
        className="flex flex-col gap-2 rounded-control border border-status-warning/30 bg-status-warning/10 p-2 text-caption text-status-warning"
      >
        <p className="flex items-start gap-1">
          <AlertTriangle className="size-icon-sm shrink-0 mt-0.5" />
          テンプレート「{template.name}」はこのPCに登録されていないため、プロジェクトに保存された写しを使っています。
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="xs"
            className="h-6 text-caption"
            onClick={() => setExportTemplateScope(template.id, 'global')}
          >
            このPCのグローバルに登録
          </Button>
          <Button
            variant="outline"
            size="xs"
            className="h-6 text-caption"
            onClick={() => setExportTemplateScope(template.id, 'local')}
          >
            このプロジェクト専用にする
          </Button>
        </div>
      </div>
    );
  }

  if (isMismatched) {
    return (
      <p role="note" className="flex items-start gap-1 text-caption text-text-muted">
        <Info className="size-icon-sm shrink-0 mt-0.5" />
        このPCのテンプレート「{template.name}
        」は、プロジェクトを保存したときの内容と異なります。このPCのテンプレートで出力します。
      </p>
    );
  }

  return null;
}
