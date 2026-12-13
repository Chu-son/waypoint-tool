import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import { useWorkflowStepLifecycle } from '../../../hooks/useWorkflowStepLifecycle';
import { SimplifiedControls } from './SimplifiedControls';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { ChevronLeft, ChevronRight, CheckCircle2, Circle, ListOrdered } from 'lucide-react';
import { cn } from '../../../utils/cn';

export function WorkflowPanel() {
  const t = useT();
  const customUiConfig = useAppStore((state) => state.customUiConfig);
  const isCustomUiMode = useAppStore((state) => state.isCustomUiMode);
  const currentStepIndex = useAppStore((state) => state.currentStepIndex);
  const maxReachedStepIndex = useAppStore((state) => state.maxReachedStepIndex);
  const goToStep = useAppStore((state) => state.goToStep);
  const nextStep = useAppStore((state) => state.nextStep);
  const prevStep = useAppStore((state) => state.prevStep);

  const workflow = isCustomUiMode ? customUiConfig?.workflow : undefined;
  const steps = workflow?.steps || [];
  const currentStep = steps[currentStepIndex];

  // Run lifecycle hooks on step changes
  useWorkflowStepLifecycle(currentStep);

  if (!workflow || steps.length === 0) {
    return (
      <div className="p-4 h-full flex flex-col justify-center">
        <EmptyState message={t('workflow.empty')} />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="p-3 border-b border-border-base bg-surface-group-head">
        <div className="flex items-center gap-2">
          <ListOrdered className="size-icon-md text-primary-text" />
          <h2 className="text-title font-bold text-text-base truncate">{workflow.title}</h2>
        </div>
        <div className="text-caption text-text-muted mt-0.5">
          {t('workflow.stepOf', { current: currentStepIndex + 1, total: steps.length })}
        </div>
      </div>

      {/* Steps Progress List */}
      <div className="px-3 py-2 border-b border-border-base max-h-48 overflow-y-auto space-y-1">
        {steps.map((step, idx) => {
          const isActive = idx === currentStepIndex;
          const isPassed = idx <= maxReachedStepIndex;

          return (
            <button
              key={step.id || idx}
              onClick={() => goToStep(idx)}
              className={cn(
                'w-full text-left px-2.5 py-1.5 rounded-group text-label flex items-center gap-2 transition-all cursor-pointer',
                isActive
                  ? 'bg-primary-base text-text-inverse font-bold shadow-sm'
                  : isPassed
                    ? 'text-text-base hover:bg-surface-hover'
                    : 'text-text-muted hover:bg-surface-hover',
              )}
            >
              {isPassed ? (
                <CheckCircle2
                  className={`size-icon-sm ${isActive ? 'text-text-inverse' : 'text-primary-text shrink-0'}`}
                />
              ) : (
                <Circle className={`size-icon-sm ${isActive ? 'text-text-inverse' : 'text-text-muted/60 shrink-0'}`} />
              )}
              <span className="truncate flex-1">{step.title}</span>
            </button>
          );
        })}
      </div>

      {/* Active Step Content Card */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="border-b border-border-base pb-2">
            <h3 className="text-base font-bold text-text-base">{currentStep.title}</h3>
            {currentStep.description && (
              <p className="text-label text-text-muted mt-1 leading-relaxed whitespace-pre-wrap">
                {currentStep.description}
              </p>
            )}
          </div>

          {/* Simplified Controls & Action Button(s) */}
          <SimplifiedControls
            controls={currentStep.controls}
            simplifiedParams={currentStep.simplifiedParams}
            actionButton={currentStep.actionButton}
            actionButtons={currentStep.actionButtons}
            buttonsLayout={currentStep.buttonsLayout}
            pluginTarget={currentStep.pluginTarget}
            showPluginInputs={currentStep.showPluginInputs}
            pluginInputsFilter={currentStep.pluginInputsFilter}
            pluginInputsConfig={currentStep.pluginInputsConfig}
            allowedAnnotationTools={currentStep.allowedAnnotationTools}
          />
        </div>

        {/* Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-border-base mt-auto">
          <Button variant="secondary" size="sm" onClick={prevStep} disabled={currentStepIndex === 0} className="gap-1">
            <ChevronLeft className="size-icon-sm" /> {t('workflow.prev')}
          </Button>

          <span className="text-caption font-mono text-text-muted">
            {t('workflow.position', { current: currentStepIndex + 1, total: steps.length })}
          </span>

          <Button
            variant="secondary"
            size="sm"
            onClick={nextStep}
            disabled={currentStepIndex === steps.length - 1}
            className="gap-1"
          >
            {t('workflow.next')} <ChevronRight className="size-icon-sm" />
          </Button>
        </div>
      </div>
    </div>
  );
}
