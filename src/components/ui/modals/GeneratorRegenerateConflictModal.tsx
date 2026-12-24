import { Modal, ModalHeader, ModalContent, ModalFooter } from '../common/Modal';
import { Button } from '../common/Button';
import { AlertBox } from '../common/AlertBox';
import { AlertTriangle, Undo2, Trash2, ArrowRight, ShieldCheck } from 'lucide-react';
import { GeneratorModificationSummary } from '../../../types/store';
import { useT } from '../../../hooks/useT';

export interface GeneratorRegenerateConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: GeneratorModificationSummary;
  generatorName?: string;
  onDiscardAndRegenerate: () => void;
  onStashAndRegenerate: () => void;
}

export function GeneratorRegenerateConflictModal({
  isOpen,
  onClose,
  summary,
  generatorName,
  onDiscardAndRegenerate,
  onStashAndRegenerate,
}: GeneratorRegenerateConflictModalProps) {
  const t = useT();
  if (!isOpen) return null;

  const signed = (value: number, digits: number) => `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <ModalHeader
        title={t('regenerate.title')}
        icon={<AlertTriangle className="size-icon-lg text-status-warning" />}
        onClose={onClose}
      />

      <ModalContent className="space-y-4">
        <AlertBox variant="warning" title={t('regenerate.alertTitle')}>
          {t('regenerate.body', {
            generator: generatorName || t('regenerate.defaultGenerator'),
            count: summary.modifiedCount,
          })}
          {summary.hasCountChanged && (
            <span className="block mt-1 text-label text-status-warning/90">
              {t('regenerate.countChanged', { current: summary.totalCurrent, baseline: summary.totalBaseline })}
            </span>
          )}
        </AlertBox>

        <p className="text-label text-text-muted">{t('regenerate.help')}</p>

        {/* 差分テーブル */}
        <div className="border border-border-group rounded-group overflow-hidden bg-surface-group max-h-52 overflow-y-auto">
          <table className="w-full text-left text-label">
            <thead className="bg-surface-hover text-text-muted sticky top-0 border-b border-border-base select-none">
              <tr>
                <th className="py-2 px-3 font-semibold w-14">#</th>
                <th className="py-2 px-3 font-semibold">{t('regenerate.col.position')}</th>
                <th className="py-2 px-3 font-semibold">{t('regenerate.col.yaw')}</th>
                <th className="py-2 px-3 font-semibold">{t('regenerate.col.other')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-base font-mono text-caption">
              {summary.diffs.map((diff) => {
                const deltaYawDeg = (diff.deltaYaw * 180) / Math.PI;
                const hasPosDiff = Math.abs(diff.deltaX) > 1e-4 || Math.abs(diff.deltaY) > 1e-4;
                const hasYawDiff = Math.abs(diff.deltaYaw) > 1e-3;

                return (
                  <tr key={diff.index} className="hover:bg-surface-hover">
                    <td className="py-1.5 px-3 font-bold text-accent-generator">{`#${diff.index + 1}`}</td>
                    <td className="py-1.5 px-3">
                      {hasPosDiff ? (
                        <span className="text-text-base">
                          {`${signed(diff.deltaX, 3)}m, ${signed(diff.deltaY, 3)}m`}
                        </span>
                      ) : (
                        <span className="text-text-muted/60">-</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3">
                      {hasYawDiff ? (
                        <span className="text-text-base">{`${signed(deltaYawDeg, 1)}°`}</span>
                      ) : (
                        <span className="text-text-muted/60">-</span>
                      )}
                    </td>
                    <td className="py-1.5 px-3">
                      {diff.customName ? (
                        <span className="text-accent-anchor mr-2">
                          {t('regenerate.name', { name: diff.customName })}
                        </span>
                      ) : null}
                      {diff.modifiedOptions && Object.keys(diff.modifiedOptions).length > 0 ? (
                        <span className="text-accent-automation">
                          {t('regenerate.options', { count: Object.keys(diff.modifiedOptions).length })}
                        </span>
                      ) : null}
                      {!diff.customName &&
                        (!diff.modifiedOptions || Object.keys(diff.modifiedOptions).length === 0) && (
                          <span className="text-text-muted/60">-</span>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ModalContent>

      <ModalFooter className="flex-col sm:flex-row gap-2 sm:gap-3 justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="order-3 sm:order-1 text-text-muted hover:text-text-base whitespace-nowrap"
        >
          <Undo2 className="size-icon-sm mr-1.5" />
          {t('regenerate.cancel')}
        </Button>

        <div className="flex items-center gap-2 order-1 sm:order-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onDiscardAndRegenerate}
            className="text-danger-base hover:bg-danger-base/10 hover:text-danger-base border-danger-base/30 whitespace-nowrap"
          >
            <Trash2 className="size-icon-sm mr-1.5" />
            {t('regenerate.discard')}
          </Button>

          <Button variant="primary" size="sm" onClick={onStashAndRegenerate} className="gap-1.5 whitespace-nowrap">
            <ShieldCheck className="size-icon-sm" />
            {t('regenerate.stash')}
            <ArrowRight className="size-icon-sm" />
          </Button>
        </div>
      </ModalFooter>
    </Modal>
  );
}
