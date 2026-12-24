import React from 'react';
import { useT } from '../../../hooks/useT';
import { Label } from '../common/Label';
import { cn } from '../../../utils/cn';
import { Check, MousePointer2 } from 'lucide-react';
import { Button } from '../common/Button';
import { useAppStore } from '../../../stores/appStore';
import { PointForm } from './PointInputForm';
import { RectangleForm } from './RectangleInputForm';
import { WaypointSelectForm } from './WaypointSelectInputForm';
import { PointsListForm } from './PointsListInputForm';
import { AnnotationSelectForm } from './AnnotationSelectInputForm';
import { CustomLayerSelectForm } from './CustomLayerSelectInputForm';

export interface PluginInput {
  id: string;
  name?: string;
  label?: string;
  type: string;
  object_type?: 'point' | 'oriented_point' | 'line' | 'rect' | 'circle' | 'any';
  multiple?: boolean;
  required?: boolean;
  description?: string;
  min_points?: number;
  max_points?: number;
  allow_yaw?: boolean;
}

interface PluginInputEditorProps {
  input: PluginInput;
  interactionData: any;
  onUpdate: (data: any) => void;
  mode: 'creation' | 'edit';
  index?: number;
  totalSteps?: number;
  isActive?: boolean;
  hasData?: boolean;
  decimalPrecision?: number;
  onSelect?: () => void;
  /** Edit mode: a button that starts (or, while `active`, ends) editing this input on the canvas. */
  canvasEdit?: { active: boolean; onToggle: () => void };
  /** Edit mode: the value differs from the one the output was made with, until it is regenerated. */
  unapplied?: boolean;
}

export const PluginInputEditor: React.FC<PluginInputEditorProps> = ({
  input,
  interactionData,
  onUpdate,
  mode,
  index = 0,
  totalSteps = 1,
  isActive = false,
  hasData = false,
  decimalPrecision = 2,
  onSelect,
  canvasEdit,
  unapplied = false,
}) => {
  const t = useT();
  const rootNodeIds = useAppStore((state) => state.rootNodeIds);
  const nodes = useAppStore((state) => state.nodes);
  const indexStartIndex = useAppStore((state) => state.indexStartIndex);

  const key = input.name || input.id;
  const label = input.label || key;
  const isPointsType = input.type === 'points' || input.type === 'point_list';

  if (mode === 'creation') {
    return (
      <div
        onClick={onSelect}
        className={cn(
          'space-y-2 rounded-group p-2.5 transition-all border',
          onSelect && 'cursor-pointer',
          isActive
            ? 'bg-primary-base/10 border-primary-base ring-2 ring-primary-base/30 shadow-sm'
            : 'bg-surface-group border-border-group hover:bg-surface-hover',
        )}
      >
        <Label className="text-body font-semibold text-text-base flex items-center gap-2 cursor-pointer">
          {totalSteps > 1 && (
            <span
              className={cn(
                'w-5 h-5 rounded-full text-caption flex items-center justify-center font-bold shrink-0',
                isActive
                  ? 'bg-primary-base text-text-inverse shadow-sm'
                  : hasData
                    ? 'bg-status-success text-text-inverse'
                    : 'bg-surface-hover text-text-muted',
              )}
            >
              {index + 1}
            </span>
          )}
          {label} {input.required && <span className="text-danger-base">*</span>}
        </Label>

        {isActive && !hasData && (
          <p className="text-caption text-primary-text font-medium opacity-80">
            {input.type === 'rectangle'
              ? t('plugin.input.hint.rectangle')
              : isPointsType
                ? t('plugin.input.hint.points')
                : input.type === 'point'
                  ? t('plugin.input.hint.point')
                  : input.type === 'waypoint'
                    ? t('plugin.input.hint.waypoint')
                    : input.type === 'annotation'
                      ? t('plugin.input.hint.annotation')
                      : ''}
          </p>
        )}

        {input.description && <p className="text-caption text-text-muted/70 leading-tight mb-1">{input.description}</p>}

        {input.type === 'point' && (
          <div className="bg-surface-base p-2 rounded-control border border-border-base">
            {interactionData ? (
              <PointForm data={interactionData} onChange={onUpdate} precision={decimalPrecision} />
            ) : (
              <div className="py-1 text-center text-text-muted/50 italic text-caption">
                {t('plugin.input.clickToDefine')}
              </div>
            )}
          </div>
        )}

        {isPointsType && (
          <div className="bg-surface-base p-2 rounded-control border border-border-base">
            <PointsListForm
              data={Array.isArray(interactionData) ? interactionData : []}
              onChange={onUpdate}
              precision={decimalPrecision}
              allowYaw={input.allow_yaw}
              maxPoints={input.max_points}
              minPoints={input.min_points}
            />
          </div>
        )}

        {input.type === 'rectangle' && (
          <div className="bg-surface-base p-2 rounded-control border border-border-base">
            {interactionData?.center ? (
              <RectangleForm data={interactionData} onChange={onUpdate} precision={decimalPrecision} showFooterHint />
            ) : (
              <div className="py-1 text-center text-text-muted/50 italic text-caption">
                {t('plugin.input.dragToDraw')}
              </div>
            )}
          </div>
        )}

        {input.type === 'waypoint' && (
          <div className="bg-surface-base border border-border-base rounded-control p-2">
            <WaypointSelectForm
              value={interactionData}
              onChange={onUpdate}
              rootNodeIds={rootNodeIds}
              nodes={nodes}
              indexStartIndex={indexStartIndex}
              showDirectInput
            />
          </div>
        )}

        {input.type === 'annotation' && (
          <div className="bg-surface-base border border-border-base rounded-control p-2">
            <AnnotationSelectForm input={input} value={interactionData} onChange={onUpdate} />
          </div>
        )}

        {input.type === 'custom_layer' && (
          <div className="bg-surface-base border border-border-base rounded-control p-2">
            <CustomLayerSelectForm input={input} value={interactionData} onChange={onUpdate} />
          </div>
        )}
      </div>
    );
  }

  // Edit Mode (PropertiesPanel)
  return (
    <div
      className={cn(
        'space-y-2 pt-3 border-t border-border-base',
        canvasEdit?.active && 'rounded-group ring-2 ring-primary-base/40 bg-primary-base/5 px-2 pb-2',
      )}
    >
      {canvasEdit && (
        <div className="flex items-center justify-end gap-2">
          {unapplied && <span className="mr-auto text-caption text-status-warning">{t('plugin.input.unapplied')}</span>}
          <Button
            type="button"
            size="xs"
            variant={canvasEdit.active ? 'primary' : 'secondary'}
            className="gap-1"
            onClick={canvasEdit.onToggle}
            title={canvasEdit.active ? undefined : t('plugin.input.editOnCanvasHint')}
            aria-pressed={canvasEdit.active}
          >
            {canvasEdit.active ? <Check className="size-icon-sm" /> : <MousePointer2 className="size-icon-sm" />}
            {canvasEdit.active ? t('plugin.input.finishEditing') : t('plugin.input.editOnCanvas')}
          </Button>
        </div>
      )}
      <Label className="text-body font-bold text-primary-text flex items-center justify-between uppercase tracking-tight">
        <span>{label}</span>
        <span className="text-caption text-text-muted font-normal opacity-70 normal-case">
          (
          {t(
            input.type === 'point'
              ? 'plugin.input.type.point'
              : isPointsType
                ? 'plugin.input.type.points'
                : input.type === 'waypoint'
                  ? 'plugin.input.type.waypoint'
                  : input.type === 'annotation'
                    ? 'plugin.input.type.annotation'
                    : input.type === 'custom_layer'
                      ? 'plugin.input.type.customLayer'
                      : 'plugin.input.type.rectangle',
          )}
          )
        </span>
      </Label>

      {input.type === 'waypoint' && (
        <div className="space-y-2">
          <WaypointSelectForm
            value={interactionData}
            onChange={onUpdate}
            rootNodeIds={rootNodeIds}
            nodes={nodes}
            indexStartIndex={indexStartIndex}
          />
        </div>
      )}

      {input.type === 'annotation' && (
        <div className="space-y-2">
          <AnnotationSelectForm input={input} value={interactionData} onChange={onUpdate} />
        </div>
      )}

      {input.type === 'custom_layer' && (
        <div className="space-y-2">
          <CustomLayerSelectForm input={input} value={interactionData} onChange={onUpdate} />
        </div>
      )}

      {input.type === 'point' && interactionData && (
        <PointForm
          data={interactionData}
          onChange={onUpdate}
          precision={decimalPrecision}
          includeYaw
          columns={3}
          inputSize="md"
        />
      )}

      {isPointsType && (
        <PointsListForm
          data={Array.isArray(interactionData) ? interactionData : []}
          onChange={onUpdate}
          precision={decimalPrecision}
          allowYaw={input.allow_yaw}
          maxPoints={input.max_points}
          minPoints={input.min_points}
          inputSize="md"
        />
      )}

      {input.type === 'rectangle' && (interactionData?.center || interactionData?.origin) && (
        <RectangleForm data={interactionData} onChange={onUpdate} precision={decimalPrecision} inputSize="md" />
      )}
    </div>
  );
};

// ----------------------------------------------------------------------
// Sub-components
// ----------------------------------------------------------------------
