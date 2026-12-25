import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore } from '../../../stores/appStore';
import { Loader2 } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

interface LoadingOverlayProps {
  className?: string;
}

/** Elapsed time is only shown once a task has been running this long, so quick tasks do not flicker. */
const ELAPSED_VISIBLE_AFTER_SECONDS = 3;

const ElapsedTime: React.FC<{ since: number }> = ({ since }) => {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.floor((now - since) / 1000);
  if (seconds < ELAPSED_VISIBLE_AFTER_SECONDS) return null;
  return <div className="text-caption text-text-muted tabular-nums">{t('loading.elapsed', { seconds })}</div>;
};

/**
 * Full-screen overlay for the most recent blocking loading task. It is rendered into `document.body`
 * above the modals (which are portaled there too), so work started from inside a modal is visible.
 */
/** Stops the generator / pipeline runs in progress. Shown while there are any. */
const CancelPluginRunsButton: React.FC = () => {
  const t = useT();
  const hasRuns = useAppStore((state) => state.runningPluginRunIds.length > 0);
  const cancelRunningPlugins = useAppStore((state) => state.cancelRunningPlugins);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (!hasRuns) setRequested(false);
  }, [hasRuns]);

  if (!hasRuns) return null;
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={requested}
      onClick={() => {
        setRequested(true);
        cancelRunningPlugins();
      }}
    >
      {requested ? t('loading.cancellingPlugin') : t('loading.cancelPlugin')}
    </Button>
  );
};

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ className }) => {
  const activeLoadingTasks = useAppStore((state) => state.activeLoadingTasks);

  const blockingTasks = Object.values(activeLoadingTasks).filter((t) => t.blocking !== false);

  if (blockingTasks.length === 0) {
    return null;
  }

  // Get the most recent blocking task
  const currentTask = blockingTasks.sort((a, b) => b.createdAt - a.createdAt)[0];

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-label={currentTask.message}
      className={cn(
        'fixed inset-0 bg-surface-base/60 backdrop-blur-sm z-[60] flex items-center justify-center select-none pointer-events-auto animate-in fade-in duration-150',
        className,
      )}
    >
      <div className="bg-surface-group border border-border-group rounded-group p-6 shadow-2xl flex flex-col items-center gap-3 min-w-[280px] max-w-sm text-center">
        <Loader2 className="size-8 animate-spin text-primary-text" />
        <div className="space-y-1">
          <div className="text-title font-semibold text-text-base">{currentTask.message}</div>
          {currentTask.detail && (
            <div className="text-label text-text-muted whitespace-pre-line">{currentTask.detail}</div>
          )}
          <ElapsedTime key={currentTask.id} since={currentTask.createdAt} />
        </div>
        <CancelPluginRunsButton />
      </div>
    </div>,
    document.body,
  );
};
