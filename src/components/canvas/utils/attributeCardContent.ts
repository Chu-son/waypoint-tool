import type { FieldDef, OptionValue, OptionsSchema, TypeSpec } from '../../../types/options';
import type { Transform } from '../../../types/geometry';
import { findPresetByName, isActivePresetRef, isPlainObject } from '../../../utils/optionValues';
import { quaternionToYaw } from '../../../utils/transformUtils';
import type { Translate } from '../../../utils/i18n/translate';

/** How a piece of text on a card is styled. */
export type CardTextKind =
  /** A number. */
  | 'number'
  /** A string value. */
  | 'string'
  | 'true'
  | 'false'
  /** No value, an empty list, or `null`. */
  | 'unset'
  /** A label inside a value, such as `x` in the position. */
  | 'key'
  /** A count, "N more", or "default". */
  | 'note';

export interface CardSpan {
  text: string;
  kind: CardTextKind;
}

/** One line of a card (it may wrap). Rows deeper than 0 belong to the nearest shallower row above them. */
export interface CardRow {
  depth: number;
  /** Label in the key column. */
  key?: string;
  /** 1-based number of a list element. */
  index?: number;
  /** Name of a preset the value refers to. */
  preset?: string;
  /** Name of the kind of a union value. */
  title?: string;
  values: CardSpan[];
}

export interface CardHeader {
  /** Number on the route, already offset by the start index; null to leave it out. */
  number: string | null;
  name: string | null;
  /** Name of the group or generator the waypoint is in. */
  group: string | null;
}

export interface AttributeCardContent {
  header: CardHeader | null;
  rows: CardRow[];
}

/** Elements of a list shown before "N more". */
export const LIST_PREVIEW = 3;
/** Rows below this depth are summed up in one line. */
export const MAX_DEPTH = 4;
/** Most rows on a card, the "N more" row included. */
export const MAX_ROWS = 18;
/** Depth that even an expanded card stops at, against values that nest without end. */
const EXPANDED_MAX_DEPTH = 12;
/** A list of plain values this long or shorter stays on one line. */
const INLINE_LIST_CHARS = 36;

const UNSET: CardSpan = { text: '—', kind: 'unset' };

interface Limits {
  listPreview: number;
  maxDepth: number;
  t: Translate;
  /** The "default" note; one object per card, so a row can tell it from other notes by identity. */
  defaultNote: CardSpan;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
}

function isScalar(value: OptionValue | undefined): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function scalarSpan(value: OptionValue | undefined): CardSpan {
  if (value === undefined || value === null) return UNSET;
  if (typeof value === 'number') return { text: formatNumber(value), kind: 'number' };
  if (typeof value === 'boolean') return value ? { text: '✓ true', kind: 'true' } : { text: '✗ false', kind: 'false' };
  if (typeof value === 'string') return value === '' ? UNSET : { text: value, kind: 'string' };
  return { text: JSON.stringify(value), kind: 'string' };
}

/** The values of a list joined on one line, or null when they do not fit there. */
function inlineList(values: OptionValue[]): CardSpan[] | null {
  if (!values.every(isScalar)) return null;
  const spans = values.map(scalarSpan);
  const length = spans.reduce((sum, s) => sum + s.text.length + 2, 0);
  if (length > INLINE_LIST_CHARS) return null;
  return spans.flatMap((span, i) => (i === 0 ? [span] : [{ text: ',', kind: 'key' as const }, span]));
}

/** Keys of a value too deep to show, on one line. */
function summarize(spec: TypeSpec, value: OptionValue, t: Translate): CardSpan[] {
  if (Array.isArray(value)) return [{ text: t('canvas.card.count', { count: value.length }), kind: 'note' }];
  if (!isPlainObject(value)) return [scalarSpan(value)];
  const keys = spec.type === 'object' && spec.fields ? spec.fields.map((f) => f.name) : Object.keys(value);
  return [{ text: `{ ${keys.filter((k) => value[k] !== undefined).join(', ')} }`, kind: 'note' }];
}

interface Place {
  depth: number;
  key?: string;
  index?: number;
  isDefault?: boolean;
}

/** The kind a value of `spec` is shown as; `any` and unknown types follow the value. */
function shapeOf(spec: TypeSpec, value: OptionValue): 'list' | 'object' | 'map' | 'union' | 'scalar' {
  switch (spec.type) {
    case 'list':
    case 'object':
    case 'map':
    case 'union':
      return spec.type;
    default:
      if (Array.isArray(value)) return 'list';
      return isPlainObject(value) ? 'map' : 'scalar';
  }
}

/** Rows of the fields of an object or a union, deeper than their parent. */
function fieldRows(fields: FieldDef[], value: Record<string, OptionValue>, depth: number, limits: Limits): CardRow[] {
  return fields.flatMap((field) => {
    const raw = value[field.name];
    if (raw === undefined && field.default === undefined) return [];
    return valueRows(
      field,
      raw ?? field.default,
      {
        depth,
        key: field.label || field.name,
        isDefault: raw === undefined,
      },
      limits,
    );
  });
}

/** The row of `value` and, below it, the rows of what it holds. */
function valueRows(spec: TypeSpec, value: OptionValue | undefined, place: Place, limits: Limits): CardRow[] {
  const head: CardRow = { depth: place.depth, key: place.key, index: place.index, values: [] };
  const note = place.isDefault ? [limits.defaultNote] : [];

  if (value === undefined || value === null) return [{ ...head, values: [UNSET] }];

  if (isActivePresetRef(spec, value)) {
    const preset = findPresetByName(spec, value.$preset);
    if (!preset)
      return [
        {
          ...head,
          values: [{ text: limits.t('canvas.card.unresolvedPreset', { name: value.$preset }), kind: 'unset' }],
        },
      ];
    const values = isScalar(preset.value) ? [scalarSpan(preset.value)] : [];
    return [{ ...head, preset: preset.label ?? preset.name, values: [...values, ...note] }];
  }

  const shape = shapeOf(spec, value);
  if (shape === 'scalar') return [{ ...head, values: [scalarSpan(value), ...note] }];

  const tooDeep = place.depth + 1 >= limits.maxDepth;

  if (shape === 'list') {
    if (!Array.isArray(value)) return [{ ...head, values: [scalarSpan(value)] }];
    if (value.length === 0)
      return [{ ...head, values: [{ text: limits.t('canvas.card.none'), kind: 'unset' }, ...note] }];
    const inline = inlineList(value);
    if (inline) return [{ ...head, values: [...inline, ...note] }];
    const count: CardSpan = { text: limits.t('canvas.card.count', { count: value.length }), kind: 'note' };
    if (tooDeep) return [{ ...head, values: [count, ...note] }];
    const itemSpec = spec.type === 'list' ? (spec.item ?? { type: 'string' }) : { type: 'any' as const };
    const shown = value.slice(0, limits.listPreview);
    const rows = shown.flatMap((item, i) =>
      valueRows(itemSpec, item, { depth: place.depth + 1, index: i + 1 }, limits),
    );
    const rest = value.length - shown.length;
    const more: CardRow[] =
      rest > 0
        ? [
            {
              depth: place.depth + 1,
              values: [{ text: limits.t('canvas.card.moreItems', { count: rest }), kind: 'note' }],
            },
          ]
        : [];
    return [{ ...head, values: [count, ...note] }, ...rows, ...more];
  }

  if (!isPlainObject(value)) return [{ ...head, values: [scalarSpan(value)] }];

  if (shape === 'union') {
    const discriminator = spec.discriminator || 'type';
    const variantValue = value[discriminator];
    const variant = (spec.variants ?? []).find((v) => v.value === variantValue);
    const title = variant?.label || String(variantValue ?? '?');
    const fields = variant?.fields ?? [];
    const children = tooDeep ? [] : fieldRows(fields, value, place.depth + 1, limits);
    // A kind with one plain field fits on the line of its name.
    const only = children.length === 1 ? children[0] : null;
    if (
      only &&
      only.preset === undefined &&
      only.title === undefined &&
      only.values.every((s) => s.kind !== 'note' || s === limits.defaultNote)
    ) {
      return [{ ...head, title, values: [{ text: only.key ?? '', kind: 'key' }, ...only.values, ...note] }];
    }
    if (tooDeep && fields.some((f) => value[f.name] !== undefined)) {
      return [{ ...head, title, values: [...summarize({ type: 'object', fields }, value, limits.t), ...note] }];
    }
    return [{ ...head, title, values: note }, ...children];
  }

  if (tooDeep) return [{ ...head, values: [...summarize(spec, value, limits.t), ...note] }];

  if (shape === 'object' && spec.fields) {
    const children = fieldRows(spec.fields, value, place.depth + 1, limits);
    return [{ ...head, values: children.length === 0 ? [UNSET, ...note] : note }, ...children];
  }

  // map, or an object of an `any` value: every key in turn.
  const valueSpec: TypeSpec = spec.type === 'map' ? (spec.value_type ?? { type: 'any' }) : { type: 'any' };
  const keys = Object.keys(value);
  if (keys.length === 0) return [{ ...head, values: [{ text: limits.t('canvas.card.none'), kind: 'unset' }, ...note] }];
  const children = keys.flatMap((k) => valueRows(valueSpec, value[k], { depth: place.depth + 1, key: k }, limits));
  return [{ ...head, values: note }, ...children];
}

function transformRows(transform: Transform): CardRow[] {
  const n = (v: number | undefined): CardSpan => ({ text: (v ?? 0).toFixed(3), kind: 'number' });
  const values: CardSpan[] = [{ text: 'x', kind: 'key' }, n(transform.x), { text: 'y', kind: 'key' }, n(transform.y)];
  if ((transform.z ?? 0) !== 0) values.push({ text: 'z', kind: 'key' }, n(transform.z));
  values.push({ text: 'yaw', kind: 'key' }, n(quaternionToYaw(transform)));
  const rows: CardRow[] = [{ depth: 0, key: 'Transform', values }];
  // Roll or pitch: the yaw alone does not tell the orientation.
  if (Math.abs(transform.qx ?? 0) > 1e-9 || Math.abs(transform.qy ?? 0) > 1e-9) {
    rows.push({
      depth: 1,
      key: 'q',
      values: [
        { text: 'x', kind: 'key' },
        n(transform.qx),
        { text: 'y', kind: 'key' },
        n(transform.qy),
        { text: 'z', kind: 'key' },
        n(transform.qz),
        { text: 'w', kind: 'key' },
        n(transform.qw),
      ],
    });
  }
  return rows;
}

export interface CardContentInput {
  transform: Transform;
  options: Record<string, OptionValue | undefined> | undefined;
  /** Attributes picked for display, in order: `name`, `index`, `transform`, `options.<name>`. */
  visibleAttributes: string[];
  /** Schema with its `ref`s resolved. */
  schema: OptionsSchema | null;
  header: CardHeader;
  /** True: show every row, without the limits on lists, depth and rows. */
  expanded: boolean;
  t: Translate;
}

/** What one card shows: a header and rows. Null when no attribute is picked for display. */
export function buildAttributeCardContent({
  transform,
  options,
  visibleAttributes,
  schema,
  header,
  expanded,
  t,
}: CardContentInput): AttributeCardContent | null {
  if (visibleAttributes.length === 0) return null;
  const limits: Limits = expanded
    ? {
        listPreview: Infinity,
        maxDepth: EXPANDED_MAX_DEPTH,
        t,
        defaultNote: { text: t('canvas.card.default'), kind: 'note' },
      }
    : {
        listPreview: LIST_PREVIEW,
        maxDepth: MAX_DEPTH,
        t,
        defaultNote: { text: t('canvas.card.default'), kind: 'note' },
      };

  const rows: CardRow[] = [];
  if (visibleAttributes.includes('transform')) rows.push(...transformRows(transform));
  visibleAttributes.forEach((attr) => {
    if (!attr.startsWith('options.')) return;
    const name = attr.slice('options.'.length);
    const def = schema?.options.find((o) => o.name === name);
    const raw = options?.[name];
    if (!def) {
      rows.push(...valueRows({ type: 'any' }, raw, { depth: 0, key: name }, limits));
      return;
    }
    const isDefault = raw === undefined && def.default !== undefined;
    rows.push(...valueRows(def, raw ?? def.default, { depth: 0, key: def.label || name, isDefault }, limits));
  });

  const shownHeader: CardHeader = {
    number: visibleAttributes.includes('index') ? header.number : null,
    name: visibleAttributes.includes('name') ? header.name || null : null,
    group: header.group || null,
  };
  const hasHeader = shownHeader.number !== null || shownHeader.name !== null;

  if (!expanded && rows.length > MAX_ROWS) {
    const rest = rows.length - (MAX_ROWS - 1);
    rows.splice(MAX_ROWS - 1, rows.length, {
      depth: 0,
      values: [{ text: t('canvas.card.moreRows', { count: rest }), kind: 'note' }],
    });
  }

  if (!hasHeader && rows.length === 0) return null;
  return { header: hasHeader ? shownHeader : null, rows };
}
