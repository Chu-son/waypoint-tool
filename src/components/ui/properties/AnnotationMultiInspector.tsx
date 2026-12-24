import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Eye, Ruler, Tag, Trash2 } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import type { LineAnnotation } from '../../../types/store';
import { Button } from '../common/Button';
import { Label } from '../common/Label';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { InspectorGroup } from './InspectorGroup';
import { AnnotationColorPicker } from './AnnotationColorPicker';
import { BulkOptionFields } from './BulkOptionFields';
import { BulkTargetsNote } from './BulkTargetsNote';
import { AttributeClipboardBar } from './AttributeClipboardBar';
import { annotationAttributeTargets, commonValue, type AttributesPatch } from '../../../utils/bulkAttributes';
import { DEFAULT_ANNOTATION_COLOR } from '../../../utils/colorPresets';
import { resolveOptionsSchema } from '../../../utils/optionSchema';
import { useT } from '../../../hooks/useT';

/**
 * Several annotations selected: how they look and their custom options, edited on all of them at once (groups
 * give the annotations inside). A value they share is shown; one that differs shows as mixed.
 */
export function AnnotationMultiInspector() {
  const t = useT();
  const { selectedAnnotationIds, annotationObjects, annotationGroups, rawOptionsSchema } = useAppStore(
    useShallow((state) => ({
      selectedAnnotationIds: state.selectedAnnotationIds,
      annotationObjects: state.annotationObjects,
      annotationGroups: state.annotationGroups,
      rawOptionsSchema: state.optionsSchema,
    })),
  );
  const optionsSchema = resolveOptionsSchema(rawOptionsSchema);

  const { targetIds, skippedIds } = useMemo(
    () => annotationAttributeTargets(selectedAnnotationIds, annotationObjects, annotationGroups),
    [selectedAnnotationIds, annotationObjects, annotationGroups],
  );
  const targets = targetIds.map((id) => annotationObjects[id]);
  const lines = targets.filter((obj): obj is LineAnnotation => obj.type === 'line');

  const color = commonValue(targets.map((obj) => (obj.color ?? DEFAULT_ANNOTATION_COLOR).toUpperCase()));
  const visible = commonValue(targets.map((obj) => obj.visible));
  const labelVisible = commonValue(targets.map((obj) => obj.labelVisible));
  const showLength = commonValue(lines.map((obj) => obj.showLength ?? false));

  const apply = (patch: AttributesPatch) =>
    useAppStore.getState().setAnnotationsAttributes(selectedAnnotationIds, patch);

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-title font-bold text-text-base">{t('inspector.ann.multiTitle')}</span>
        <Button
          variant="danger"
          size="sm"
          onClick={() => useAppStore.getState().removeAnnotationObjects(selectedAnnotationIds)}
          className="gap-1 text-label"
        >
          <Trash2 className="size-icon-sm" />
          <span>{t('inspector.ann.deleteAll', { count: selectedAnnotationIds.length })}</span>
        </Button>
      </div>
      <BulkTargetsNote
        targets={t('inspector.bulk.annotationTargets', { count: targets.length })}
        skippedCount={skippedIds.length}
      />
      <AttributeClipboardBar />

      {targets.length > 0 && (
        <InspectorGroup id="annotation.general" title={t('inspector.general')} bodyClassName="space-y-3">
          <div className="bg-surface-group p-3 rounded-group border border-border-group space-y-2.5">
            <MixedToggleRow
              icon={<Eye className="size-icon-sm" />}
              label={t('inspector.ann.showShape')}
              value={visible}
              onChange={(checked) => apply({ appearance: { visible: checked } })}
            />
            <MixedToggleRow
              icon={<Tag className="size-icon-sm" />}
              label={t('inspector.ann.showLabel')}
              value={labelVisible}
              onChange={(checked) => apply({ appearance: { labelVisible: checked } })}
            />
            {lines.length > 0 && (
              <MixedToggleRow
                icon={<Ruler className="size-icon-sm" />}
                label={t('inspector.ann.showLengthOfLines', { count: lines.length })}
                value={showLength}
                onChange={(checked) => apply({ appearance: { showLength: checked } })}
              />
            )}
          </div>
          <AnnotationColorPicker
            value={color.mixed ? null : (color.value ?? DEFAULT_ANNOTATION_COLOR)}
            onChange={(hex) => apply({ appearance: { color: hex } })}
          />
        </InspectorGroup>
      )}

      {targets.length > 0 && optionsSchema && optionsSchema.options.length > 0 && (
        <InspectorGroup id="annotation.options" title={t('inspector.customOptions')}>
          <BulkOptionFields
            schema={optionsSchema}
            values={targets.map((obj) => obj.options)}
            onChange={(name, value) => apply({ options: { [name]: value } })}
            editKey={selectedAnnotationIds.join(',')}
            renderTitle={(opt) => (
              <Label className="text-caption flex items-center justify-between mb-1">
                <span>
                  {opt.label || opt.name}
                  {opt.required && (
                    <span className="text-danger-base ml-0.5" title={t('inspector.required')}>
                      *
                    </span>
                  )}
                </span>
                <span className="opacity-50 text-caption uppercase font-normal">({opt.type})</span>
              </Label>
            )}
          />
        </InspectorGroup>
      )}
    </div>
  );
}

function MixedToggleRow({
  icon,
  label,
  value,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: ReturnType<typeof commonValue<boolean>>;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-label text-text-muted flex items-center gap-1.5">
        {icon}
        <span>{label}</span>
      </span>
      <ToggleSwitch
        aria-label={label}
        checked={!value.mixed && value.value === true}
        mixed={value.mixed}
        onChange={onChange}
      />
    </div>
  );
}
