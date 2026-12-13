import React, { useEffect, useRef } from 'react';
import { Undo2 } from 'lucide-react';
import { Button } from '../common/Button';
import { useT } from '../../../hooks/useT';

/**
 * A settings tab's edits that are not applied yet. Tabs that keep a local draft (Option Schema, Robot Footprint)
 * report it to the settings modal, which asks before the draft would be lost (switching tabs, closing).
 */
export interface SettingsDraft {
  /** Applies the draft. Resolves to `false` when it was not applied (cancelled or invalid). */
  apply: () => Promise<boolean> | boolean;
  /** Throws the draft away and goes back to the applied values. */
  discard: () => void;
}

/** Called with the tab's draft while it has unapplied edits, and with `null` once it has none. */
export type ReportSettingsDraft = (draft: SettingsDraft | null) => void;

/**
 * Reports `isDirty` and the latest `apply` / `discard` to the settings modal. The callbacks are read through a ref,
 * so the modal always runs the current ones without the tab re-reporting on every render. Unmounting reports `null`.
 */
export function useReportSettingsDraft(
  report: ReportSettingsDraft | undefined,
  isDirty: boolean,
  apply: SettingsDraft['apply'],
  discard: SettingsDraft['discard'],
) {
  const latest = useRef({ apply, discard });
  useEffect(() => {
    latest.current = { apply, discard };
  });

  useEffect(() => {
    if (!report) return;
    report(isDirty ? { apply: () => latest.current.apply(), discard: () => latest.current.discard() } : null);
  }, [report, isDirty]);

  useEffect(() => {
    if (!report) return;
    return () => report(null);
  }, [report]);
}

interface SettingsPageProps {
  /** The page's title card. It stays in view while the page scrolls, so its Apply button is always reachable. */
  header: React.ReactNode;
  children: React.ReactNode;
}

/** Lays out a settings tab: a fixed header above a scrolling body. */
export function SettingsPage({ header, children }: SettingsPageProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="shrink-0 px-4 sm:px-6 md:px-8 py-3 sm:py-4 border-b border-border-base">{header}</div>
      {/* The vertical padding is inside the scroll area's content, not on it: a section heading (`PageSection`)
          then sticks flush with the top edge instead of leaving a gap the contents show through. */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 md:px-8">
        <div className="py-4 sm:py-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">{children}</div>
      </div>
    </div>
  );
}

/** Shown next to a page title while the page has edits that need Apply. */
export function UnappliedBadge() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0 rounded-chip border border-status-warning px-1.5 py-0.5 text-caption font-semibold text-text-base">
      <span className="size-1.5 rounded-full bg-status-warning" aria-hidden="true" />
      {t('settings.unapplied.badge')}
    </span>
  );
}

/** Throws away the page's unapplied edits. Disabled while there are none. */
export function DiscardChangesButton({ isDirty, onDiscard }: { isDirty: boolean; onDiscard: () => void }) {
  const t = useT();
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={onDiscard}
      disabled={!isDirty}
      title={t('settings.unapplied.discardTitle')}
    >
      <Undo2 className="size-icon-sm mr-1" /> {t('settings.unapplied.discard')}
    </Button>
  );
}
