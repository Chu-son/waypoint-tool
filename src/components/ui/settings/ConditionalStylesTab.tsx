import { useState, useMemo } from 'react';
import { useAppStore } from '../../../stores/appStore';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import { ConditionalStyleRule, TargetElementType } from '../../../types/store';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { FieldLabel } from '../common/FieldLabel';
import { Label } from '../common/Label';
import { TabSectionHeader } from './TabSectionHeader';
import { SettingsPage } from './SettingsPage';
import { Plus, Trash2, Copy, ChevronUp, ChevronDown, Upload, Layers, Sparkles, Info, Check } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { notify } from '../../../services/notify';
import { ConditionGroupEditor, type ConditionScope } from './ConditionEditor';
import { StyleOverrideEditor } from './StyleOverrideEditor';
import { listPropertyPaths, resolveOptionsSchema } from '../../../utils/optionSchema';

const TARGET_LABELS: Record<TargetElementType, MessageKey> = {
  waypoint: 'settings.conditionalStyles.target.waypoint',
  path: 'settings.conditionalStyles.target.path',
  footprint: 'settings.conditionalStyles.target.footprint',
  annotation: 'settings.conditionalStyles.target.annotation',
};

const ADD_BUTTONS: { target: TargetElementType; className: string }[] = [
  { target: 'waypoint', className: 'text-primary-text hover:bg-primary-base/10' },
  { target: 'path', className: 'text-accent-generator hover:bg-accent-generator/10' },
  { target: 'footprint', className: 'text-accent-anchor hover:bg-accent-anchor/10' },
  { target: 'annotation', className: 'text-accent-reference hover:bg-accent-reference/10' },
];

export function ConditionalStylesTab() {
  const t = useT();
  const conditionalStyles = useAppStore((state) => state.conditionalStyles) || [];
  const conditionalStylesEnabled = useAppStore((state) => state.conditionalStylesEnabled);
  const setConditionalStyles = useAppStore((state) => state.setConditionalStyles);
  const setConditionalStylesEnabled = useAppStore((state) => state.setConditionalStylesEnabled);
  const addConditionalStyleRule = useAppStore((state) => state.addConditionalStyleRule);
  const updateConditionalStyleRule = useAppStore((state) => state.updateConditionalStyleRule);
  const removeConditionalStyleRule = useAppStore((state) => state.removeConditionalStyleRule);
  const reorderConditionalStyleRules = useAppStore((state) => state.reorderConditionalStyleRules);
  const optionsSchema = useAppStore((state) => state.optionsSchema);

  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(
    conditionalStyles.length > 0 ? conditionalStyles[0].id : null,
  );
  const [copySuccess, setCopySuccess] = useState(false);

  const selectedRule = useMemo(() => {
    return conditionalStyles.find((r) => r.id === selectedRuleId) || null;
  }, [conditionalStyles, selectedRuleId]);

  // StyleOverrideEditor（パス幅・フットプリント寸法をオプション値から直接参照する箇所）は
  // スカラー値の直接参照のみを想定しているため、こちらはトップレベルのキー名一覧のままにする。
  const optionsList = useMemo(() => {
    return optionsSchema?.options.map((o) => o.name) || [];
  }, [optionsSchema]);

  // 条件式の対象プロパティは object フィールドまで入れ子で指定できるようにするため、
  // スキーマ上でアドレス可能なパス一覧（例: "options.navigation.is_through_point"）を使う。
  // 要素条件が list / map の要素型を辿れるよう、ref を展開した実効スキーマをエディタに渡す。
  const conditionScope = useMemo<ConditionScope>(
    () => ({ kind: 'root', schema: resolveOptionsSchema(optionsSchema) }),
    [optionsSchema],
  );
  const conditionPropertyPaths = useMemo(() => {
    return optionsSchema ? listPropertyPaths(optionsSchema) : [];
  }, [optionsSchema]);

  const handleAddRule = (target: TargetElementType = 'waypoint') => {
    const newRule: ConditionalStyleRule = {
      id: `rule_${Date.now()}`,
      name: `新規ルール (${target})`,
      enabled: true,
      targetElement: target,
      condition: {
        id: `group_${Date.now()}`,
        type: 'group',
        logicalOperator: 'and',
        children: [
          {
            id: `rule_${Date.now()}_child`,
            type: 'rule',
            property: conditionPropertyPaths.length > 0 ? conditionPropertyPaths[0] : 'options.type',
            operator: 'equals',
            value: '',
          },
        ],
      },
      style: {
        waypoint: target === 'waypoint' ? { color: '#ef4444', shape: 'diamond' } : undefined,
        path: target === 'path' ? { color: '#f59e0b', dashPattern: 'dashed' } : undefined,
        footprint: target === 'footprint' ? { visibleMode: 'force_show', strokeColor: '#10b981' } : undefined,
        annotation: target === 'annotation' ? { strokeColor: '#8b5cf6' } : undefined,
      },
      stopIfMatched: false,
    };
    addConditionalStyleRule(newRule);
    setSelectedRuleId(newRule.id);
  };

  const handleDuplicateRule = (rule: ConditionalStyleRule) => {
    const cloned: ConditionalStyleRule = {
      ...JSON.parse(JSON.stringify(rule)),
      id: `rule_${Date.now()}`,
      name: `${rule.name} (コピー)`,
    };
    addConditionalStyleRule(cloned);
    setSelectedRuleId(cloned.id);
  };

  const handleMoveRule = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= conditionalStyles.length) return;
    reorderConditionalStyleRules(index, targetIdx);
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(conditionalStyles, null, 2);
    navigator.clipboard.writeText(jsonStr);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleImportJson = () => {
    const input = prompt(t('settings.conditionalStyles.importPrompt'));
    if (!input) return;
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) {
        setConditionalStyles(parsed);
        if (parsed.length > 0) setSelectedRuleId(parsed[0].id);
        void notify(t('settings.conditionalStyles.imported', { count: parsed.length }));
      } else {
        void notify(t('settings.conditionalStyles.importNotArray'));
      }
    } catch (e: any) {
      void notify(t('settings.conditionalStyles.importFailed', { error: e.message }));
    }
  };

  return (
    <SettingsPage
      header={
        <TabSectionHeader
          title={t('settings.conditionalStyles.title')}
          subtitle={t('settings.conditionalStyles.subtitle')}
          icon={Sparkles}
        />
      }
    >
      {/* Global Master Controls */}
      <div className="pb-4 border-b border-border-base">
        {/* Master Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-surface-group rounded-group border border-border-group">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-label font-semibold text-text-base">{t('settings.conditionalStyles.enabled')}</span>
            <ToggleSwitch
              checked={conditionalStylesEnabled}
              onChange={(checked) => setConditionalStylesEnabled(checked)}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportJson}
              className="gap-1 text-label h-8"
              title={t('settings.conditionalStyles.exportJsonHelp')}
            >
              {copySuccess ? <Check className="size-icon-sm text-success-base" /> : <Copy className="size-icon-sm" />}
              <span>{copySuccess ? t('common.copied') : t('settings.conditionalStyles.exportJson')}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleImportJson}
              className="gap-1 text-label h-8"
              title={t('settings.conditionalStyles.importHelp')}
            >
              <Upload className="size-icon-sm" />
              <span>{t('common.import')}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Rule List (4 cols on lg) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <FieldLabel>{t('settings.conditionalStyles.ruleList', { count: conditionalStyles.length })}</FieldLabel>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {ADD_BUTTONS.map(({ target, className }) => (
                <Button
                  key={target}
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddRule(target)}
                  className={cn('text-caption h-7 px-2 border-border-base gap-1 justify-start', className)}
                  title={t('settings.conditionalStyles.addRule', { target: t(TARGET_LABELS[target]) })}
                >
                  <Plus className="size-icon-sm shrink-0" />
                  <span className="truncate">{t(TARGET_LABELS[target])}</span>
                </Button>
              ))}
            </div>
          </div>

          {conditionalStyles.length === 0 ? (
            <div className="text-center py-8 bg-surface-group border border-dashed border-border-group rounded-group space-y-2">
              <Sparkles className="size-6 mx-auto text-primary-text opacity-40" />
              <p className="text-label text-text-muted">{t('settings.conditionalStyles.empty')}</p>
              <p className="text-caption text-text-muted/70">{t('settings.conditionalStyles.emptyHelp')}</p>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
              {conditionalStyles.map((rule, idx) => {
                const isSelected = rule.id === selectedRuleId;

                const targetBadgeColor: Record<TargetElementType, string> = {
                  waypoint: 'bg-primary-base/15 text-primary-text border-primary-base/30',
                  path: 'bg-accent-generator/15 text-accent-generator border-accent-generator/30',
                  footprint: 'bg-accent-anchor/15 text-accent-anchor border-accent-anchor/30',
                  annotation: 'bg-accent-reference/15 text-accent-reference border-accent-reference/30',
                };

                return (
                  <div
                    key={rule.id}
                    onClick={() => setSelectedRuleId(rule.id)}
                    className={cn(
                      'flex items-center justify-between gap-2 p-2.5 rounded-group border transition-all cursor-pointer text-label select-none',
                      isSelected
                        ? 'bg-surface-panel border-primary-base/50 shadow-xs'
                        : 'bg-surface-group border-border-group hover:bg-surface-hover',
                    )}
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => {
                          e.stopPropagation();
                          updateConditionalStyleRule(rule.id, { enabled: e.target.checked });
                        }}
                        className="rounded-control border-border-base text-primary-text focus:ring-0 cursor-pointer shrink-0"
                      />

                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className={cn(
                            'text-caption uppercase px-1.5 py-0.5 rounded-control font-mono font-bold border shrink-0',
                            targetBadgeColor[rule.targetElement],
                          )}
                        >
                          {rule.targetElement}
                        </span>
                        <span
                          className={cn(
                            'font-medium truncate',
                            rule.enabled ? 'text-text-base' : 'text-text-muted line-through',
                          )}
                          title={rule.name}
                        >
                          {rule.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveRule(idx, 'up');
                        }}
                        className="h-6 w-6 p-0 text-text-muted hover:text-text-base disabled:opacity-20"
                        title={t('common.moveUp')}
                      >
                        <ChevronUp className="size-icon-sm" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={idx === conditionalStyles.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMoveRule(idx, 'down');
                        }}
                        className="h-6 w-6 p-0 text-text-muted hover:text-text-base disabled:opacity-20"
                        title={t('common.moveDown')}
                      >
                        <ChevronDown className="size-icon-sm" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateRule(rule);
                        }}
                        className="h-6 w-6 p-0 text-text-muted hover:text-text-base"
                        title={t('common.duplicate')}
                      >
                        <Copy className="size-icon-sm" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeConditionalStyleRule(rule.id);
                          if (selectedRuleId === rule.id) {
                            setSelectedRuleId(conditionalStyles[0]?.id || null);
                          }
                        }}
                        className="h-6 w-6 p-0 text-text-muted hover:text-danger-base"
                        title={t('common.delete')}
                      >
                        <Trash2 className="size-icon-sm" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="p-3 bg-surface-group rounded-group border border-border-group text-caption text-text-muted space-y-1">
            <div className="flex items-center gap-1 text-text-base font-semibold">
              <Info className="size-icon-sm text-primary-text shrink-0" />
              <span>{t('settings.conditionalStyles.orderTitle')}</span>
            </div>
            <p>{t('settings.conditionalStyles.orderHelp')}</p>
          </div>
        </div>

        {/* Right Column: Rule Editor (8 cols on lg) */}
        <div className="lg:col-span-8">
          {selectedRule ? (
            <div className="space-y-4 bg-surface-group p-4 rounded-group border border-border-group">
              {/* Rule Basic Settings */}
              <div className="space-y-3 pb-3 border-b border-border-base">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-label font-bold text-text-base">
                    {t('settings.conditionalStyles.ruleDetails')}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-label text-text-muted">{t('settings.conditionalStyles.stopIfMatched')}</span>
                    <ToggleSwitch
                      checked={selectedRule.stopIfMatched || false}
                      onChange={(checked) => updateConditionalStyleRule(selectedRule.id, { stopIfMatched: checked })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-label mb-1">{t('settings.conditionalStyles.ruleName')}</Label>
                    <Input
                      type="text"
                      value={selectedRule.name}
                      onChange={(e) => updateConditionalStyleRule(selectedRule.id, { name: e.target.value })}
                      className="h-8 text-label font-medium"
                    />
                  </div>

                  <div>
                    <Label className="text-label mb-1">{t('settings.conditionalStyles.targetElement')}</Label>
                    <Select
                      value={selectedRule.targetElement}
                      onChange={(e) => {
                        const newTarget = e.target.value as TargetElementType;
                        updateConditionalStyleRule(selectedRule.id, {
                          targetElement: newTarget,
                          style: {
                            waypoint: newTarget === 'waypoint' ? { color: '#ef4444', shape: 'diamond' } : undefined,
                            path: newTarget === 'path' ? { color: '#f59e0b', dashPattern: 'dashed' } : undefined,
                            footprint:
                              newTarget === 'footprint'
                                ? { visibleMode: 'force_show', strokeColor: '#10b981' }
                                : undefined,
                            annotation: newTarget === 'annotation' ? { strokeColor: '#8b5cf6' } : undefined,
                          },
                        });
                      }}
                      className="h-8 text-label"
                    >
                      {ADD_BUTTONS.map(({ target }) => (
                        <option key={target} value={target}>
                          {t(TARGET_LABELS[target])}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </div>

              {/* Condition Group Editor */}
              <div className="space-y-2">
                <FieldLabel>{t('settings.conditionalStyles.conditions')}</FieldLabel>
                <ConditionGroupEditor
                  group={selectedRule.condition}
                  onChange={(updatedGroup) => updateConditionalStyleRule(selectedRule.id, { condition: updatedGroup })}
                  scope={conditionScope}
                />
              </div>

              {/* Style Overrides Editor */}
              <div className="space-y-2 pt-2 border-t border-border-base">
                <FieldLabel>{t('settings.conditionalStyles.styleOverrides')}</FieldLabel>
                <StyleOverrideEditor
                  rule={selectedRule}
                  onChange={(upd) => updateConditionalStyleRule(selectedRule.id, upd)}
                  optionsList={optionsList}
                />
              </div>
            </div>
          ) : (
            <div className="text-center py-16 bg-surface-group border border-dashed border-border-group rounded-group space-y-2">
              <Layers className="size-7 mx-auto text-text-muted opacity-30" />
              <p className="text-label text-text-muted">{t('settings.conditionalStyles.selectRule')}</p>
            </div>
          )}
        </div>
      </div>
    </SettingsPage>
  );
}
