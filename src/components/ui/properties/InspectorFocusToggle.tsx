import { useAppStore } from '../../../stores/appStore';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { useT } from '../../../hooks/useT';

/** Chooses whether selecting an item brings the Inspector forward. Shown while nothing is selected. */
export function InspectorFocusToggle() {
  const t = useT();
  const enabled = useAppStore((state) => state.autoFocusInspector);
  const setAutoFocusInspector = useAppStore((state) => state.setAutoFocusInspector);

  return (
    <div className="flex items-center justify-between gap-3 rounded-control border border-border-base px-3 py-2">
      <span className="text-caption text-text-muted" title={t('inspector.focus.hint')}>
        {t('inspector.focus.label')}
      </span>
      <ToggleSwitch
        checked={enabled}
        onChange={setAutoFocusInspector}
        aria-label={t('inspector.focus.label')}
        title={enabled ? t('inspector.focus.turnOff') : t('inspector.focus.label')}
      />
    </div>
  );
}
