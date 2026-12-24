import { useId } from 'react';
import {
  ConditionCollection,
  ConditionGroup,
  ConditionNode,
  ConditionOperator,
  ConditionQuantifier,
  ConditionRule,
  OptionsSchema,
} from '../../../types/store';
import type { TypeSpec } from '../../../types/options';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';
import {
  findOptionSpecAtPath,
  findSpecAtPath,
  getElementSpec,
  listCollectionPaths,
  listElementPropertyPaths,
  listPropertyPaths,
  listValueCandidates,
} from '../../../utils/optionSchema';

/**
 * 条件のプロパティが指す先。`root` は waypoint / annotation 本体（`options.*` は実効スキーマから補完）、
 * `element` は要素条件（`ConditionCollection`）の中で、list の要素 / map の値からの相対パスを指す。
 */
export type ConditionScope =
  { kind: 'root'; schema: OptionsSchema | null } | { kind: 'element'; spec: TypeSpec | undefined };

const ROOT_PROPERTIES = ['name', 'type', 'index', 'transform.x', 'transform.y', 'transform.yaw'];

function listScopePropertyPaths(scope: ConditionScope): string[] {
  if (scope.kind === 'element') return listElementPropertyPaths(scope.spec);
  return [...ROOT_PROPERTIES, ...(scope.schema ? listPropertyPaths(scope.schema) : [])];
}

function findScopeSpec(scope: ConditionScope, property: string): TypeSpec | undefined {
  if (scope.kind === 'root') return findOptionSpecAtPath(scope.schema, property);
  return scope.spec ? findSpecAtPath(scope.spec, property ? property.split('.') : []) : undefined;
}

function listScopeCollectionPaths(scope: ConditionScope): string[] {
  if (scope.kind === 'root') return scope.schema ? listCollectionPaths(scope.schema) : [];
  return listScopePropertyPaths(scope).filter((p) => getElementSpec(findScopeSpec(scope, p)));
}

const OPERATORS: readonly ConditionOperator[] = [
  'equals',
  'not_equals',
  'greater_than',
  'greater_than_or_equal',
  'less_than',
  'less_than_or_equal',
  'between',
  'contains',
  'in',
  'is_empty',
  'is_not_empty',
];

const QUANTIFIERS: readonly ConditionQuantifier[] = ['any', 'all', 'none'];

const newId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

interface ConditionItemEditorProps {
  item: ConditionNode;
  onChange: (updated: ConditionNode) => void;
  onDelete: () => void;
  scope: ConditionScope;
  propertyListId: string;
  depth?: number;
}

function ConditionItemEditor({ item, onChange, onDelete, scope, propertyListId, depth = 0 }: ConditionItemEditorProps) {
  if (item.type === 'group') {
    return <ConditionGroupEditor group={item} onChange={onChange} onDelete={onDelete} scope={scope} depth={depth} />;
  }
  if (item.type === 'collection') {
    return (
      <ConditionCollectionEditor node={item} onChange={onChange} onDelete={onDelete} scope={scope} depth={depth} />
    );
  }
  return (
    <ConditionRuleEditor
      rule={item}
      onChange={onChange}
      onDelete={onDelete}
      scope={scope}
      propertyListId={propertyListId}
    />
  );
}

interface ConditionRuleEditorProps {
  rule: ConditionRule;
  onChange: (updated: ConditionRule) => void;
  onDelete: () => void;
  scope: ConditionScope;
  propertyListId: string;
}

function ConditionRuleEditor({ rule, onChange, onDelete, scope, propertyListId }: ConditionRuleEditorProps) {
  const t = useT();
  const valueListId = useId();
  const valueCandidates = listValueCandidates(findScopeSpec(scope, rule.property));
  const isNoValueNeeded = rule.operator === 'is_empty' || rule.operator === 'is_not_empty';

  return (
    <div className="flex flex-wrap items-center gap-2 bg-surface-group p-2.5 rounded-group border border-border-group text-label">
      <div className="flex-1 min-w-[130px]">
        <Input
          type="text"
          list={propertyListId}
          value={rule.property}
          onChange={(e) => onChange({ ...rule, property: e.target.value })}
          placeholder={
            scope.kind === 'element' ? t('condition.elementKeyPlaceholder') : t('condition.propertyPlaceholder')
          }
          aria-label={t('condition.property')}
          className="h-7 text-label font-mono w-full"
        />
      </div>

      <div className="w-36 shrink-0">
        <Select
          value={rule.operator}
          onChange={(e) => onChange({ ...rule, operator: e.target.value as ConditionOperator })}
          aria-label={t('condition.operator')}
          className="h-7 text-label w-full"
        >
          {OPERATORS.map((op) => (
            <option key={op} value={op}>
              {t(`condition.op.${op}`)}
            </option>
          ))}
        </Select>
      </div>

      {!isNoValueNeeded && (
        <div className="flex-1 min-w-[120px]">
          <Input
            type="text"
            list={valueCandidates.length > 0 ? valueListId : undefined}
            value={String(rule.value ?? '')}
            onChange={(e) => onChange({ ...rule, value: e.target.value })}
            placeholder={t('condition.valuePlaceholder')}
            aria-label={t('condition.value')}
            className="h-7 text-label w-full"
          />
          {valueCandidates.length > 0 && (
            <datalist id={valueListId}>
              {valueCandidates.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          )}
        </div>
      )}

      <Button
        variant="ghost"
        size="sm"
        onClick={onDelete}
        className="text-text-muted hover:text-danger-base h-7 w-7 p-0 shrink-0 ml-auto"
        title={t('condition.delete')}
        aria-label={t('condition.delete')}
      >
        <Trash2 className="size-icon-sm" />
      </Button>
    </div>
  );
}

interface ConditionCollectionEditorProps {
  node: ConditionCollection;
  onChange: (updated: ConditionCollection) => void;
  onDelete: () => void;
  scope: ConditionScope;
  depth: number;
}

function ConditionCollectionEditor({ node, onChange, onDelete, scope, depth }: ConditionCollectionEditorProps) {
  const t = useT();
  const collectionListId = useId();
  const elementScope: ConditionScope = {
    kind: 'element',
    spec: getElementSpec(findScopeSpec(scope, node.property)),
  };

  return (
    <div className="rounded-group border border-accent-generator/30 bg-surface-field p-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-label">
        <span className="text-caption font-semibold text-accent-generator shrink-0">{t('condition.element')}</span>
        <div className="flex-1 min-w-[130px]">
          <Input
            type="text"
            list={collectionListId}
            value={node.property}
            onChange={(e) => onChange({ ...node, property: e.target.value })}
            placeholder={t('condition.collectionPlaceholder')}
            aria-label={t('condition.collection')}
            className="h-7 text-label font-mono w-full"
          />
          <datalist id={collectionListId}>
            {listScopeCollectionPaths(scope).map((path) => (
              <option key={path} value={path} />
            ))}
          </datalist>
        </div>
        <div className="w-52 shrink-0">
          <Select
            value={node.quantifier}
            onChange={(e) => onChange({ ...node, quantifier: e.target.value as ConditionQuantifier })}
            aria-label={t('condition.quantifier')}
            className="h-7 text-label w-full"
          >
            {QUANTIFIERS.map((q) => (
              <option key={q} value={q}>
                {t(`condition.quantifier.${q}`)}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="text-text-muted hover:text-danger-base h-7 w-7 p-0 shrink-0 ml-auto"
          title={t('condition.deleteElement')}
          aria-label={t('condition.deleteElement')}
        >
          <Trash2 className="size-icon-sm" />
        </Button>
      </div>
      <ConditionGroupEditor
        group={node.condition}
        onChange={(condition) => onChange({ ...node, condition })}
        scope={elementScope}
        depth={depth}
      />
    </div>
  );
}

interface ConditionGroupEditorProps {
  group: ConditionGroup;
  onChange: (group: ConditionGroup) => void;
  onDelete?: () => void;
  scope: ConditionScope;
  depth?: number;
}

export function ConditionGroupEditor({ group, onChange, onDelete, scope, depth = 0 }: ConditionGroupEditorProps) {
  const t = useT();
  const propertyListId = useId();
  const propertyPaths = listScopePropertyPaths(scope);
  const collectionPaths = listScopeCollectionPaths(scope);

  const handleLogicalChange = (logical: 'and' | 'or') => {
    onChange({ ...group, logicalOperator: logical });
  };

  const handleAddRule = () => {
    // 要素スコープの既定は「要素自身」(空パス)。ルートはスキーマ先頭のパスにする。
    const defaultProp =
      scope.kind === 'element' ? '' : (propertyPaths.find((p) => p.startsWith('options.')) ?? 'options.type');
    const newRule: ConditionRule = {
      id: newId('rule'),
      type: 'rule',
      property: defaultProp,
      operator: 'equals',
      value: '',
    };
    onChange({ ...group, children: [...group.children, newRule] });
  };

  const handleAddCollection = () => {
    const newCollection: ConditionCollection = {
      id: newId('collection'),
      type: 'collection',
      property: collectionPaths[0] ?? '',
      quantifier: 'any',
      condition: { id: newId('group'), type: 'group', logicalOperator: 'and', children: [] },
    };
    onChange({ ...group, children: [...group.children, newCollection] });
  };

  const handleAddSubGroup = () => {
    const newSubGroup: ConditionGroup = {
      id: newId('group'),
      type: 'group',
      logicalOperator: 'and',
      children: [],
    };
    onChange({ ...group, children: [...group.children, newSubGroup] });
  };

  const handleChildChange = (index: number, updated: ConditionNode) => {
    const nextChildren = [...group.children];
    nextChildren[index] = updated;
    onChange({ ...group, children: nextChildren });
  };

  const handleChildDelete = (index: number) => {
    const nextChildren = group.children.filter((_, i) => i !== index);
    onChange({ ...group, children: nextChildren });
  };

  return (
    <div
      className={cn(
        'rounded-group border p-3 space-y-2.5 transition-colors',
        depth === 0 ? 'bg-surface-group border-border-group' : 'bg-surface-field border-primary-base/20',
      )}
    >
      <datalist id={propertyListId}>
        {propertyPaths.map((path) => (
          <option key={path} value={path} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-label font-semibold text-text-muted">{t('condition.match')}</span>
          <div className="flex rounded-control p-0.5 bg-surface-base border border-border-base">
            <button
              type="button"
              onClick={() => handleLogicalChange('and')}
              className={cn(
                'px-2 py-0.5 rounded-control text-caption font-bold transition-colors whitespace-nowrap',
                group.logicalOperator === 'and'
                  ? 'bg-primary-base text-white shadow-xs'
                  : 'text-text-muted hover:text-text-base',
              )}
            >
              {t('condition.and')}
            </button>
            <button
              type="button"
              onClick={() => handleLogicalChange('or')}
              className={cn(
                'px-2 py-0.5 rounded-control text-caption font-bold transition-colors whitespace-nowrap',
                group.logicalOperator === 'or'
                  ? 'bg-primary-base text-white shadow-xs'
                  : 'text-text-muted hover:text-text-base',
              )}
            >
              {t('condition.or')}
            </button>
          </div>
          <span className="text-caption text-text-muted shrink-0">
            {t('condition.count', { count: group.children.length })}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleAddRule}
            className="h-6.5 text-caption px-2 gap-1 text-primary-text hover:bg-primary-base/10 whitespace-nowrap"
          >
            <Plus className="size-icon-sm" />
            <span>{t('condition.add')}</span>
          </Button>
          {depth < 2 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleAddCollection}
              className="h-6.5 text-caption px-2 gap-1 text-accent-generator hover:bg-accent-generator/10 whitespace-nowrap"
            >
              <Plus className="size-icon-sm" />
              <span>{t('condition.addElement')}</span>
            </Button>
          )}
          {depth < 2 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleAddSubGroup}
              className="h-6.5 text-caption px-2 gap-1 text-accent-generator hover:bg-accent-generator/10 whitespace-nowrap"
            >
              <Plus className="size-icon-sm" />
              <span>{t('condition.addGroup')}</span>
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              className="h-6.5 w-6.5 p-0 text-danger-base hover:bg-danger-base/10 shrink-0"
              title={t('condition.deleteGroup')}
              aria-label={t('condition.deleteGroup')}
            >
              <Trash2 className="size-icon-sm" />
            </Button>
          )}
        </div>
      </div>

      {group.children.length === 0 ? (
        <div className="text-center py-3 text-label text-text-muted italic border border-dashed border-border-base rounded-group">
          {t('condition.empty')}
        </div>
      ) : (
        <div className="space-y-2">
          {group.children.map((child, idx) => (
            <ConditionItemEditor
              key={idx}
              item={child}
              onChange={(upd) => handleChildChange(idx, upd)}
              onDelete={() => handleChildDelete(idx)}
              scope={scope}
              propertyListId={propertyListId}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
