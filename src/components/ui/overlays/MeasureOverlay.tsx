import { useState, useEffect } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { FloatingActionBanner, FloatingBannerAction } from '../common/FloatingActionBanner';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { Ruler, BookmarkPlus, RotateCcw, Check } from 'lucide-react';
import { useT } from '../../../hooks/useT';
import { computeDistance } from '../../../stores/slices/measureSlice';
import { useResponsiveContainer } from '../../../hooks/useResponsiveContainer';

export function MeasureOverlay() {
  const t = useT();
  const activeTool = useAppStore((state) => state.activeTool);
  const appMode = useAppStore((state) => state.appMode);
  const transitionToMode = useAppStore((state) => state.transitionToMode);

  const measureStartPoint = useAppStore((state) => state.measureStartPoint);
  const measureEndPoint = useAppStore((state) => state.measureEndPoint);
  const measureHoverPoint = useAppStore((state) => state.measureHoverPoint);
  const autoSaveMeasureAnnotation = useAppStore((state) => state.autoSaveMeasureAnnotation);
  const setAutoSaveMeasureAnnotation = useAppStore((state) => state.setAutoSaveMeasureAnnotation);
  const resetMeasure = useAppStore((state) => state.resetMeasure);
  const saveCurrentMeasureAsAnnotation = useAppStore((state) => state.saveCurrentMeasureAsAnnotation);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision) ?? 2;

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isAltPressed, setIsAltPressed] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        setIsAltPressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        setIsAltPressed(false);
      }
    };
    const handleBlur = () => {
      setIsAltPressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const { containerRef, isCompact } = useResponsiveContainer<HTMLDivElement>({
    compact: 720,
    normal: 960,
  });

  const isMeasureMode = activeTool === 'measure' || appMode.mode === 'measure';
  if (!isMeasureMode) return null;

  const p1 = measureStartPoint;
  const p2 = measureEndPoint || measureHoverPoint;
  const isCommitted = measureEndPoint !== null;

  let distance: number | null = null;
  if (p1 && p2) {
    distance = computeDistance(p1, p2);
  }

  const handleManualSave = () => {
    const id = saveCurrentMeasureAsAnnotation();
    if (id) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    }
  };

  const handleClose = () => {
    resetMeasure();
    transitionToMode({ mode: 'select' });
  };

  // Status subtitle
  let subtitle: string | undefined;
  if (!p1) {
    if (isAltPressed) {
      subtitle = isCompact ? t('measure.snapCompact') : t('measure.snapStart');
    } else {
      subtitle = isCompact ? undefined : t('measure.idle');
    }
  } else if (!isCommitted) {
    if (isAltPressed) {
      subtitle = isCompact ? t('measure.snapCompact') : t('measure.snapEnd');
    } else {
      subtitle = isCompact ? t('measure.secondCompact') : t('measure.second');
    }
  } else {
    const p1Label = p1.objectName ? `${p1.objectName}` : `(${p1.x.toFixed(2)}, ${p1.y.toFixed(2)})`;
    const p2Label = measureEndPoint?.objectName
      ? `${measureEndPoint.objectName}`
      : measureEndPoint
        ? `(${measureEndPoint.x.toFixed(2)}, ${measureEndPoint.y.toFixed(2)})`
        : '';
    subtitle = isCompact ? undefined : t('measure.result', { start: p1Label, end: p2Label });
  }

  const actions: FloatingBannerAction[] = [
    {
      label: savedSuccess ? t('measure.saved') : t('common.save'),
      icon: <BookmarkPlus className="size-icon-sm" />,
      variant: savedSuccess ? 'primary' : 'secondary',
      disabled: !isCommitted,
      onClick: handleManualSave,
      title: t('measure.saveTitle'),
    },
    {
      label: t('common.clear'),
      icon: <RotateCcw className="size-icon-sm" />,
      variant: 'ghost',
      onClick: resetMeasure,
      title: t('measure.clearTitle'),
    },
    {
      label: t('common.done'),
      icon: <Check className="size-icon-sm" />,
      variant: 'primary',
      onClick: handleClose,
      title: t('measure.exitTitle'),
    },
  ];

  return (
    <FloatingActionBanner
      ref={containerRef}
      icon={<Ruler className="size-icon-md text-primary-text animate-pulse" />}
      title={
        isAltPressed
          ? isCompact
            ? t('measure.titleSnapCompact')
            : t('measure.titleSnap')
          : isCompact
            ? t('measure.titleCompact')
            : t('measure.title')
      }
      subtitle={subtitle}
      valueDisplay={distance !== null ? `${distance.toFixed(decimalPrecision)} m` : '--- m'}
      statusText={
        <div className="flex items-center gap-2 border-l border-border-base pl-2">
          {isAltPressed && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-control text-caption font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 animate-pulse whitespace-nowrap">
              {t('measure.altSnapping')}
            </span>
          )}
          <div
            className="flex items-center gap-1.5 cursor-pointer select-none"
            onClick={() => setAutoSaveMeasureAnnotation(!autoSaveMeasureAnnotation)}
          >
            <ToggleSwitch
              checked={autoSaveMeasureAnnotation}
              onChange={setAutoSaveMeasureAnnotation}
              title={t('measure.autoSaveTitle')}
            />
            <span className="text-caption text-text-muted whitespace-nowrap">
              {isCompact ? t('measure.autoSaveCompact') : t('measure.autoSave')}
            </span>
          </div>
        </div>
      }
      actions={actions}
    />
  );
}
