import React from 'react';
import { useAppStore } from '../../../stores/appStore';
import { FloatingActionBanner } from '../common/FloatingActionBanner';
import { Button } from '../common/Button';
import { CircleDot, Navigation, Minus, Square, Circle, MousePointer, Check, Trash2, Palette } from 'lucide-react';
import type { AnnotationToolType } from '../../../types/ui';
import { useResponsiveContainer } from '../../../hooks/useResponsiveContainer';

import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import { ANNOTATION_COLOR_PRESETS } from '../../../utils/colorPresets';

export function AnnotationEditOverlay() {
  const t = useT();
  const isAnnotationEditMode = useAppStore((state) => state.isAnnotationEditMode);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const setAnnotationEditMode = useAppStore((state) => state.setAnnotationEditMode);
  const activeAnnotationSubTool = useAppStore((state) => state.activeAnnotationSubTool);
  const allowedAnnotationSubTools = useAppStore((state) => state.allowedAnnotationSubTools);
  const setActiveAnnotationSubTool = useAppStore((state) => state.setActiveAnnotationSubTool);
  const defaultAnnotationColor = useAppStore((state) => state.defaultAnnotationColor);
  const setDefaultAnnotationColor = useAppStore((state) => state.setDefaultAnnotationColor);
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds);
  const annotationObjects = useAppStore((state) => state.annotationObjects);
  const removeAnnotationObjects = useAppStore((state) => state.removeAnnotationObjects);
  const updateAnnotationObject = useAppStore((state) => state.updateAnnotationObject);

  const { containerRef, isCompact, isWide } = useResponsiveContainer<HTMLDivElement>({
    compact: 820,
    normal: 1080,
  });

  if (!isAnnotationEditMode) return null;

  const selectedObj = selectedAnnotationIds.length === 1 ? annotationObjects[selectedAnnotationIds[0]] : null;

  const currentColor = selectedObj?.color || defaultAnnotationColor;

  const handleColorChange = (colorHex: string) => {
    setDefaultAnnotationColor(colorHex);
    if (selectedObj) {
      updateAnnotationObject(selectedObj.id, { color: colorHex });
    }
  };

  const handleDeleteSelected = () => {
    if (selectedAnnotationIds.length > 0) {
      removeAnnotationObjects(selectedAnnotationIds);
    }
  };

  const allSubtools: {
    type: AnnotationToolType;
    labelKey: MessageKey;
    shortLabelKey: MessageKey;
    icon: React.ReactNode;
  }[] = [
    {
      type: 'point',
      labelKey: 'annotationEdit.tool.point',
      shortLabelKey: 'annotationEdit.toolShort.point',
      icon: <CircleDot className="size-icon-sm" />,
    },
    {
      type: 'oriented_point',
      labelKey: 'annotationEdit.tool.oriented',
      shortLabelKey: 'annotationEdit.toolShort.oriented',
      icon: <Navigation className="size-icon-sm" />,
    },
    {
      type: 'line',
      labelKey: 'annotationEdit.tool.line',
      shortLabelKey: 'annotationEdit.toolShort.line',
      icon: <Minus className="size-icon-sm" />,
    },
    {
      type: 'rect',
      labelKey: 'annotationEdit.tool.rect',
      shortLabelKey: 'annotationEdit.toolShort.rect',
      icon: <Square className="size-icon-sm" />,
    },
    {
      type: 'circle',
      labelKey: 'annotationEdit.tool.circle',
      shortLabelKey: 'annotationEdit.toolShort.circle',
      icon: <Circle className="size-icon-sm" />,
    },
    {
      type: 'select',
      labelKey: 'annotationEdit.tool.select',
      shortLabelKey: 'annotationEdit.toolShort.select',
      icon: <MousePointer className="size-icon-sm" />,
    },
  ];

  const subtools =
    isCustomUiMode && allowedAnnotationSubTools && allowedAnnotationSubTools.length > 0
      ? allSubtools.filter((st) => st.type === 'select' || allowedAnnotationSubTools.includes(st.type))
      : allSubtools;

  return (
    <FloatingActionBanner
      ref={containerRef}
      icon={<Palette className="size-icon-md animate-pulse text-primary-text" />}
      title={isCompact ? t('annotationEdit.titleCompact') : t('annotationEdit.title')}
      subtitle={
        selectedObj
          ? t('annotationEdit.selected', { name: selectedObj.name, type: selectedObj.type })
          : isCompact
            ? undefined
            : t('annotationEdit.placeHint')
      }
      statusText={
        <div className="flex items-center gap-1.5 sm:gap-2 px-1 flex-nowrap shrink-0">
          {/* Subtool Selector */}
          <div className="flex items-center gap-0.5 bg-surface-group p-0.5 rounded-group border border-border-group flex-shrink-0">
            {subtools.map((st) => (
              <Button
                key={st.type}
                variant={activeAnnotationSubTool === st.type ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setActiveAnnotationSubTool(st.type)}
                className={`h-7 text-label ${isCompact ? 'w-7 p-0 justify-center' : 'px-2 gap-1'}`}
                title={t('annotationEdit.selectTool', { tool: t(st.labelKey) })}
              >
                {st.icon}
                {!isCompact && <span>{t(isWide ? st.labelKey : st.shortLabelKey)}</span>}
              </Button>
            ))}
          </div>

          {/* Color Presets & Picker */}
          <div className="flex items-center gap-1 border-l border-border-base pl-1.5 sm:pl-2 flex-shrink-0">
            {!isCompact && (
              <span className="text-caption font-semibold text-text-muted">{t('annotationEdit.color')}</span>
            )}
            <div className="flex items-center gap-0.5">
              {ANNOTATION_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => handleColorChange(preset.hex)}
                  className={`w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-full border transition-all ${
                    currentColor.toUpperCase() === preset.hex.toUpperCase()
                      ? 'ring-2 ring-border-focus scale-110 border-text-inverse'
                      : 'border-border-base hover:scale-105 opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: preset.hex }}
                  title={preset.name}
                />
              ))}
              <label
                className="w-4 h-4 sm:w-4.5 sm:h-4.5 rounded-full border border-border-base cursor-pointer overflow-hidden relative flex items-center justify-center bg-surface-panel hover:scale-105 transition-all"
                title={t('annotationEdit.customColor')}
              >
                <input
                  type="color"
                  value={currentColor}
                  onChange={(e) => handleColorChange(e.target.value)}
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
                <Palette className="size-icon-sm text-text-muted" />
              </label>
            </div>
          </div>
        </div>
      }
      actions={[
        ...(selectedAnnotationIds.length > 0
          ? [
              {
                label: t('common.delete'),
                icon: <Trash2 className="size-icon-sm" />,
                variant: 'danger' as const,
                onClick: handleDeleteSelected,
                title: t('annotationEdit.deleteTitle'),
              },
            ]
          : []),
        {
          label: t('common.done'),
          icon: <Check className="size-icon-sm" />,
          variant: 'primary' as const,
          onClick: () => setAnnotationEditMode(false),
          title: t('annotationEdit.exit'),
        },
      ]}
    />
  );
}
