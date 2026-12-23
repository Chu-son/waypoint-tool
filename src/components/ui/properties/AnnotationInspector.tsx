import { useAppStore } from '../../../stores/appStore';
import {
  PointAnnotation,
  OrientedPointAnnotation,
  LineAnnotation,
  RectAnnotation,
  CircleAnnotation,
} from '../../../types/store';
import { Label } from '../common/Label';
import { Input } from '../common/Input';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { Button } from '../common/Button';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { PipelineInspector } from './PipelineInspector';
import { Trash2, CircleDot, Navigation, Minus, Square, Circle, Eye, Tag } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { DEFAULT_ANNOTATION_COLOR } from '../../../utils/colorPresets';
import { AnnotationGroupPanel } from './AnnotationGroupPanel';
import { AnnotationCustomOptionsGroup } from './AnnotationCustomOptionsGroup';
import { AnnotationColorPicker } from './AnnotationColorPicker';
import { AttributeClipboardBar } from './AttributeClipboardBar';
import { AnnotationMultiInspector } from './AnnotationMultiInspector';
import { InternalPropertiesSection } from './InternalPropertiesSection';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/translate';
import type { AnnotationType } from '../../../types/store';

/** The names of the shapes, as the annotation tools call them. */
const TYPE_NAMES = {
  point: 'mode.annotationTool.point',
  oriented_point: 'mode.annotationTool.oriented_point',
  line: 'mode.annotationTool.line',
  rect: 'mode.annotationTool.rect',
  circle: 'mode.annotationTool.circle',
} as const satisfies Record<AnnotationType, MessageKey>;

export function AnnotationInspector() {
  const t = useT();
  const selectedAnnotationIds = useAppStore((state) => state.selectedAnnotationIds) || [];
  const annotationObjects = useAppStore((state) => state.annotationObjects) || {};
  const annotationGroups = useAppStore((state) => state.annotationGroups) || {};
  const updateAnnotationObject = useAppStore((state) => state.updateAnnotationObject);
  const removeAnnotationObjects = useAppStore((state) => state.removeAnnotationObjects);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision) ?? 2;

  if (selectedAnnotationIds.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto w-full p-4">
        <EmptyState message={t('inspector.ann.none')} />
      </div>
    );
  }

  if (selectedAnnotationIds.length > 1) {
    return <AnnotationMultiInspector />;
  }

  const selectedId = selectedAnnotationIds[0];

  const targetGroup = annotationGroups[selectedId];
  const obj = annotationObjects[selectedId];
  const parentGroup = obj?.group_id ? annotationGroups[obj.group_id] : null;
  const pipelineMeta = targetGroup?.pipeline_metadata || obj?.pipeline_metadata || parentGroup?.pipeline_metadata;

  if (pipelineMeta) {
    return (
      <PipelineInspector
        pipelineMetadata={pipelineMeta}
        targetAnnotationGroupId={targetGroup?.id || parentGroup?.id || selectedId}
      />
    );
  }

  // If a group is selected, show group inspector
  if (annotationGroups[selectedId]) {
    return <AnnotationGroupPanel group={annotationGroups[selectedId]} />;
  }

  if (!obj) {
    return (
      <div className="flex-1 overflow-y-auto w-full p-4">
        <EmptyState message={t('inspector.ann.none')} />
      </div>
    );
  }

  const handleNameChange = (name: string) => {
    updateAnnotationObject(obj.id, { name });
  };

  const handleColorChange = (colorHex: string) => {
    updateAnnotationObject(obj.id, { color: colorHex });
  };

  const handleDelete = () => {
    removeAnnotationObjects([obj.id]);
  };

  const currentColor = obj.color || DEFAULT_ANNOTATION_COLOR;

  return (
    <div className="flex-1 overflow-y-auto w-full p-4 space-y-4">
      {/* Header Info */}
      <div className="flex items-center justify-between pb-3 border-b border-border-base">
        <div className="flex items-center gap-2">
          {obj.type === 'point' && <CircleDot className="size-icon-lg text-primary-text" />}
          {obj.type === 'oriented_point' && <Navigation className="size-icon-lg text-accent-generator" />}
          {obj.type === 'line' && <Minus className="size-icon-lg text-accent-anchor" />}
          {obj.type === 'rect' && <Square className="size-icon-lg text-accent-reference" />}
          {obj.type === 'circle' && <Circle className="size-icon-lg text-accent-reference" />}
          <div>
            <span className="text-label font-bold text-text-base block">{t('inspector.ann.title')}</span>
            <span className="text-caption text-text-muted">{t(TYPE_NAMES[obj.type])}</span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleDelete}
          className="text-danger-base hover:bg-danger-base/10 h-7 px-2 text-label gap-1"
          title={t('inspector.ann.delete')}
        >
          <Trash2 className="size-icon-sm" />
          <span>{t('common.delete')}</span>
        </Button>
      </div>

      <AttributeClipboardBar />

      {/* General Settings */}
      <InspectorGroup id="annotation.general" title={t('inspector.general')} bodyClassName="space-y-3">
        <div>
          <Label className="text-caption mb-1">{t('inspector.name')}</Label>
          <Input
            value={obj.name}
            onChange={(e) => handleNameChange(e.target.value)}
            className="h-8 text-label"
            placeholder={t('inspector.ann.namePlaceholder')}
          />
        </div>

        {/* Visibility Toggles */}
        <div className="bg-surface-group p-3 rounded-group border border-border-group space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-label text-text-muted flex items-center gap-1.5">
              <Eye className="size-icon-sm" />
              <span>{t('inspector.ann.showShape')}</span>
            </span>
            <ToggleSwitch
              checked={obj.visible}
              onChange={(checked) => updateAnnotationObject(obj.id, { visible: checked })}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-label text-text-muted flex items-center gap-1.5">
              <Tag className="size-icon-sm" />
              <span>{t('inspector.ann.showLabel')}</span>
            </span>
            <ToggleSwitch
              checked={obj.labelVisible}
              onChange={(checked) => updateAnnotationObject(obj.id, { labelVisible: checked })}
            />
          </div>
        </div>

        <AnnotationColorPicker value={currentColor} onChange={handleColorChange} />
      </InspectorGroup>

      {/* Geometry Settings */}
      <InspectorGroup id="annotation.geometry" title={t('inspector.geometry')} bodyClassName="space-y-3">
        {obj.type === 'point' && (
          <div className="grid grid-cols-2 gap-2">
            <LabeledNumericInput
              label={'X (m)'}
              value={(obj as PointAnnotation).x}
              precision={decimalPrecision}
              onChange={(val) => updateAnnotationObject(obj.id, { x: val })}
            />
            <LabeledNumericInput
              label={'Y (m)'}
              value={(obj as PointAnnotation).y}
              precision={decimalPrecision}
              onChange={(val) => updateAnnotationObject(obj.id, { y: val })}
            />
          </div>
        )}

        {obj.type === 'oriented_point' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={'X (m)'}
                value={(obj as OrientedPointAnnotation).x}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { x: val })}
              />
              <LabeledNumericInput
                label={'Y (m)'}
                value={(obj as OrientedPointAnnotation).y}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { y: val })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={'Yaw (deg)'}
                value={(((obj as OrientedPointAnnotation).yaw || 0) * 180) / Math.PI}
                precision={1}
                step={5}
                onChange={(valDeg) => updateAnnotationObject(obj.id, { yaw: (valDeg * Math.PI) / 180 })}
              />
              <LabeledNumericInput
                label={'Yaw (rad)'}
                value={(obj as OrientedPointAnnotation).yaw || 0}
                precision={decimalPrecision}
                step={0.1}
                onChange={(valRad) => updateAnnotationObject(obj.id, { yaw: valRad })}
              />
            </div>
          </div>
        )}

        {obj.type === 'line' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.startX')}
                value={(obj as LineAnnotation).x1}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { x1: val })}
              />
              <LabeledNumericInput
                label={t('inspector.field.startY')}
                value={(obj as LineAnnotation).y1}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { y1: val })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.endX')}
                value={(obj as LineAnnotation).x2}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { x2: val })}
              />
              <LabeledNumericInput
                label={t('inspector.field.endY')}
                value={(obj as LineAnnotation).y2}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { y2: val })}
              />
            </div>
            {/* Computed Length & Show Length Toggle */}
            {(() => {
              const ln = obj as LineAnnotation;
              const dx = ln.x2 - ln.x1;
              const dy = ln.y2 - ln.y1;
              const len = Math.sqrt(dx * dx + dy * dy);
              return (
                <div className="space-y-2 pt-1 border-t border-border-base">
                  <div className="flex items-center justify-between text-label text-text-muted px-1">
                    <span>{t('inspector.ann.length')}</span>
                    <span className="font-mono text-text-base font-semibold">{`${len.toFixed(decimalPrecision)} m`}</span>
                  </div>
                  <div className="flex items-center justify-between text-label text-text-muted px-1">
                    <span>{t('inspector.ann.showLength')}</span>
                    <ToggleSwitch
                      checked={ln.showLength ?? false}
                      onChange={(checked) => updateAnnotationObject(obj.id, { showLength: checked })}
                      title={t('inspector.ann.showLengthTitle')}
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {obj.type === 'rect' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.centerX')}
                value={(obj as RectAnnotation).cx}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { cx: val })}
              />
              <LabeledNumericInput
                label={t('inspector.field.centerY')}
                value={(obj as RectAnnotation).cy}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { cy: val })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.width')}
                value={(obj as RectAnnotation).width}
                precision={decimalPrecision}
                min={0.01}
                onChange={(val) => updateAnnotationObject(obj.id, { width: Math.max(0.01, val) })}
              />
              <LabeledNumericInput
                label={t('inspector.field.height')}
                value={(obj as RectAnnotation).height}
                precision={decimalPrecision}
                min={0.01}
                onChange={(val) => updateAnnotationObject(obj.id, { height: Math.max(0.01, val) })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.angleDeg')}
                value={(((obj as RectAnnotation).angle || 0) * 180) / Math.PI}
                precision={1}
                step={5}
                onChange={(valDeg) => updateAnnotationObject(obj.id, { angle: (valDeg * Math.PI) / 180 })}
              />
              <LabeledNumericInput
                label={t('inspector.field.angleRad')}
                value={(obj as RectAnnotation).angle || 0}
                precision={decimalPrecision}
                step={0.1}
                onChange={(valRad) => updateAnnotationObject(obj.id, { angle: valRad })}
              />
            </div>
          </div>
        )}

        {obj.type === 'circle' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.centerX')}
                value={(obj as CircleAnnotation).cx}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { cx: val })}
              />
              <LabeledNumericInput
                label={t('inspector.field.centerY')}
                value={(obj as CircleAnnotation).cy}
                precision={decimalPrecision}
                onChange={(val) => updateAnnotationObject(obj.id, { cy: val })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <LabeledNumericInput
                label={t('inspector.field.radius')}
                value={(obj as CircleAnnotation).radius}
                precision={decimalPrecision}
                min={0.01}
                onChange={(val) => updateAnnotationObject(obj.id, { radius: Math.max(0.01, val) })}
              />
              <div className="flex flex-col justify-center text-label text-text-muted px-1">
                <span>{t('inspector.ann.diameter')}</span>
                <span className="font-mono text-text-base">
                  {`${((obj as CircleAnnotation).radius * 2).toFixed(decimalPrecision)} m`}
                </span>
              </div>
            </div>
          </div>
        )}
      </InspectorGroup>

      {/* Custom Options */}
      <AnnotationCustomOptionsGroup obj={obj} />

      {/* Internal Properties (Read-only Metadata) */}
      <InternalPropertiesSection
        data={obj.plugin_data}
        viewerTitle={t('inspector.internal.annotation')}
        modalTitle={t('tree.internal.annotation', { name: obj.name })}
        modalSubtitle={t('tree.internal.byType', { type: obj.type })}
        hideWhenEmpty
      />
    </div>
  );
}
