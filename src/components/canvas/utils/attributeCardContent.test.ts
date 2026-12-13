import { describe, expect, it } from 'vitest';
import raw from '../../../../docs/sample/option_schemas/mg_robot_v2.schema.json';
import { normalizeOptionsSchema, resolveOptionsSchema } from '../../../utils/optionSchema';
import type { OptionValue, OptionsSchema } from '../../../types/options';
import type { Transform } from '../../../types/geometry';
import {
  buildAttributeCardContent,
  MAX_ROWS,
  type AttributeCardContent,
  type CardContentInput,
} from './attributeCardContent';
import { translate } from '../../../utils/i18n/translate';

const robotSchema = resolveOptionsSchema(normalizeOptionsSchema(raw));
const AT_ORIGIN: Transform = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 };
const NO_HEADER = { number: null, name: null, group: null };

/** Each row as one line of text: indent, number, [preset], title, key, then the values. */
function lines(content: AttributeCardContent | null): string[] {
  return (content?.rows ?? []).map((row) => {
    const parts = [
      row.index !== undefined ? `${row.index}.` : null,
      row.preset !== undefined ? `[${row.preset}]` : null,
      row.title ?? null,
      row.key !== undefined ? `${row.key}:` : null,
      ...row.values.map((v) => v.text),
    ].filter((p) => p !== null);
    return '  '.repeat(row.depth) + parts.join(' ');
  });
}

function card(input: Partial<CardContentInput> & { options?: Record<string, OptionValue | undefined> }) {
  return buildAttributeCardContent({
    transform: AT_ORIGIN,
    options: {},
    visibleAttributes: [],
    schema: robotSchema,
    header: NO_HEADER,
    expanded: false,
    t: (key, params) => translate('ja', key, params),
    ...input,
  });
}

const ACTIONS = 'options.on_reached_actions';

describe('buildAttributeCardContent', () => {
  it('shows no card while no attribute is picked', () => {
    expect(card({ options: { is_through_point: true } })).toBeNull();
  });

  it('shows the label of an option in full, with its value', () => {
    const content = card({ visibleAttributes: ['options.is_through_point'], options: { is_through_point: false } });
    expect(lines(content)).toEqual(['通過点として扱う (is_through_point): ✗ false']);
  });

  it('marks a value that comes from the default', () => {
    const content = card({ visibleAttributes: ['options.through_tolerance'], options: {} });
    expect(lines(content)).toEqual(['通過判定半径 [m] (through_tolerance): 3 既定']);
  });

  it('shows the preset a value refers to, with the value when it is a plain one', () => {
    const content = card({
      visibleAttributes: ['options.through_tolerance'],
      options: { through_tolerance: { $preset: 'small' } },
    });
    expect(lines(content)).toEqual(['[小 (1.5m)] 通過判定半径 [m] (through_tolerance): 1.5']);
  });

  it('lists the elements of a list of union values, each under its kind', () => {
    const content = card({
      visibleAttributes: [ACTIONS],
      options: {
        on_reached_actions: [
          {
            type: 'service',
            service: '/front_lidar/enable',
            srv_module: 'std_srvs.srv',
            srv_class: 'SetBool',
            request: { data: true },
          },
          { $preset: 'front_lidar_off' },
          { type: 'wait', countdown_ms: 5000 },
        ],
      },
    });
    expect(lines(content)).toEqual([
      '到達時アクション (on_reached_actions): 3 件',
      '  1. サービス呼び出し',
      '    サービスパス: /front_lidar/enable',
      '    Python モジュール: std_srvs.srv',
      '    サービス型クラス名: SetBool',
      '    リクエスト:',
      '      data: ✓ true',
      '  2. [前方LiDAR 無効化]',
      '  3. 待機 待機時間 [ms] 5000',
    ]);
  });

  it('names a kind without fields alone, and shows the default of a field left unset', () => {
    const content = card({
      visibleAttributes: [ACTIONS],
      options: { on_reached_actions: [{ type: 'amcl_reset' }, { type: 'wait' }] },
    });
    expect(lines(content)).toEqual([
      '到達時アクション (on_reached_actions): 2 件',
      '  1. AMCL リセット',
      '  2. 待機 待機時間 [ms] 3000 既定',
    ]);
  });

  it('shows the first elements of a long list and counts the rest', () => {
    const actions = Array.from({ length: 5 }, () => ({ type: 'amcl_reset' }));
    const content = card({ visibleAttributes: [ACTIONS], options: { on_reached_actions: actions } });
    expect(lines(content)).toEqual([
      '到達時アクション (on_reached_actions): 5 件',
      '  1. AMCL リセット',
      '  2. AMCL リセット',
      '  3. AMCL リセット',
      '  ほか 2 件',
    ]);
  });

  it('shows every element of an expanded card', () => {
    const actions = Array.from({ length: 5 }, () => ({ type: 'amcl_reset' }));
    const content = card({ visibleAttributes: [ACTIONS], options: { on_reached_actions: actions }, expanded: true });
    expect(lines(content)).toHaveLength(6);
  });

  it('says so when a list is empty and when an option has no value', () => {
    const schema: OptionsSchema = { options: [{ name: 'note', label: 'Note', type: 'string' }], globals: [] };
    expect(lines(card({ visibleAttributes: [ACTIONS], options: { on_reached_actions: [] } }))).toEqual([
      '到達時アクション (on_reached_actions): なし',
    ]);
    expect(lines(card({ schema, visibleAttributes: ['options.note'], options: {} }))).toEqual(['Note: —']);
  });

  it('keeps a short list of plain values on one line', () => {
    const schema: OptionsSchema = {
      options: [{ name: 'tags', label: 'Tags', type: 'list', item: { type: 'string' } }],
      globals: [],
    };
    const content = card({ schema, visibleAttributes: ['options.tags'], options: { tags: ['dock', 'night'] } });
    expect(lines(content)).toEqual(['Tags: dock , night']);
  });

  it('puts a value nested too deep on one line with its keys', () => {
    const schema: OptionsSchema = { options: [{ name: 'params', label: 'Params', type: 'any' }], globals: [] };
    const content = card({
      schema,
      visibleAttributes: ['options.params'],
      options: { params: { robot: { controller: { pid: { kp: 1, ki: 0, kd: 0.1 } } } } },
    });
    expect(lines(content)).toEqual(['Params:', '  robot:', '    controller:', '      pid: { kp, ki, kd }']);
  });

  it('shows an option missing from the schema as it is', () => {
    const content = card({ visibleAttributes: ['options.extra'], options: { extra: { speed: 0.5 } } });
    expect(lines(content)).toEqual(['extra:', '  speed: 0.5']);
  });

  it('shows the position on one line, and the quaternion only for a roll or a pitch', () => {
    const flat = card({ visibleAttributes: ['transform'], transform: { ...AT_ORIGIN, x: 1.5, y: -2 } });
    expect(lines(flat)).toEqual(['Transform: x 1.500 y -2.000 yaw 0.000']);

    const tilted = card({ visibleAttributes: ['transform'], transform: { ...AT_ORIGIN, z: 1, qx: 0.1, qw: 0.995 } });
    expect(lines(tilted)).toEqual([
      'Transform: x 0.000 y 0.000 z 1.000 yaw 0.000',
      '  q: x 0.100 y 0.000 z 0.000 w 0.995',
    ]);
  });

  it('puts the route number and the name in the header only while each is picked', () => {
    const header = { number: '12', name: '入口前', group: '巡回' };
    expect(card({ visibleAttributes: ['name', 'index'], header })?.header).toEqual(header);
    expect(card({ visibleAttributes: ['index'], header })?.header).toEqual({ ...header, name: null });
    expect(card({ visibleAttributes: ['name', 'transform'], header })?.header).toEqual({ ...header, number: null });
    expect(card({ visibleAttributes: ['transform'], header })?.header).toBeNull();
  });

  it('writes its notes in the current language', () => {
    const schema: OptionsSchema = {
      options: [{ name: 'tags', label: 'Tags', type: 'list', item: { type: 'string' }, default: [] }],
      globals: [],
    };
    const content = card({
      schema,
      visibleAttributes: ['options.tags'],
      t: (key, params) => translate('en', key, params),
    });
    expect(lines(content)).toEqual(['Tags: none default']);
  });

  it('ends a card with too many rows with the count of the rows left out, unless it is expanded', () => {
    const schema: OptionsSchema = { options: [{ name: 'm', label: 'M', type: 'map' }], globals: [] };
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, i]));
    const content = card({ schema, visibleAttributes: ['options.m'], options: { m: many } });
    expect(content?.rows).toHaveLength(MAX_ROWS);
    expect(lines(content)[MAX_ROWS - 1]).toBe(`ほか ${31 - (MAX_ROWS - 1)} 行`);

    const expanded = card({ schema, visibleAttributes: ['options.m'], options: { m: many }, expanded: true });
    expect(expanded?.rows).toHaveLength(31);
  });
});
