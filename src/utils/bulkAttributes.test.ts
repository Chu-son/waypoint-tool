import { describe, expect, it } from 'vitest';
import {
  annotationAttributeSnapshot,
  annotationAttributeTargets,
  commonValue,
  mergeAppearance,
  mergeOptions,
  snapshotAttributeKeys,
  snapshotPatch,
  waypointAttributeSnapshot,
  waypointAttributeTargets,
} from './bulkAttributes';
import {
  makeAnnotationGroup,
  makeGenerator,
  makeGroup,
  makeLineAnnotation,
  makePointAnnotation,
  makeWaypoint,
  waypointTree,
} from '../test/fixtures';
import type { PipelineMetadata } from '../types/store';

const pipeline: PipelineMetadata = {
  pipeline_id: 'p',
  pipeline_execution_id: 'pe',
  step_id: 's',
  step_execution_id: 'se',
};

describe('waypointAttributeTargets', () => {
  const a = makeWaypoint('a');
  const b = makeWaypoint('b');
  const c = makeWaypoint('c');
  const d = makeWaypoint('d', { pipeline_metadata: pipeline });
  const { nodes } = waypointTree([
    a,
    makeGroup('g', ['b', 'inner']),
    b,
    makeGroup('inner', ['c']),
    c,
    makeGenerator('gen', [d]),
    d,
  ]);

  it.each([
    { selected: ['a'], targets: ['a'], skipped: [] },
    { selected: ['g'], targets: ['b', 'c'], skipped: [] },
    { selected: ['g', 'b', 'inner', 'c'], targets: ['b', 'c'], skipped: [] },
    { selected: ['gen'], targets: [], skipped: ['d'] },
    { selected: ['a', 'missing'], targets: ['a'], skipped: [] },
  ])('$selected → $targets', ({ selected, targets, skipped }) => {
    expect(waypointAttributeTargets(selected, nodes)).toEqual({ targetIds: targets, skippedIds: skipped });
  });

  it('takes the children of a generator', () => {
    const child = makeWaypoint('child');
    const tree = waypointTree([makeGenerator('gen', [child]), child]);
    expect(waypointAttributeTargets(['gen'], tree.nodes).targetIds).toEqual(['child']);
  });
});

describe('annotationAttributeTargets', () => {
  const objects = {
    p: makePointAnnotation('p'),
    q: makePointAnnotation('q', { group_id: 'grp' }),
    r: makePointAnnotation('r', { group_id: 'sub' }),
    made: makePointAnnotation('made', { group_id: 'gen' }),
  };
  const groups = {
    grp: makeAnnotationGroup('grp', ['q', 'sub']),
    sub: makeAnnotationGroup('sub', ['r'], { parent_id: 'grp' }),
    gen: makeAnnotationGroup('gen', ['made'], { type: 'generator', pipeline_metadata: pipeline }),
  };

  it.each([
    { selected: ['p'], targets: ['p'], skipped: [] },
    { selected: ['grp'], targets: ['q', 'r'], skipped: [] },
    { selected: ['p', 'gen'], targets: ['p'], skipped: ['made'] },
    { selected: ['made'], targets: [], skipped: ['made'] },
  ])('$selected → $targets', ({ selected, targets, skipped }) => {
    expect(annotationAttributeTargets(selected, objects, groups)).toEqual({ targetIds: targets, skippedIds: skipped });
  });
});

describe('commonValue', () => {
  it.each([
    { values: [], expected: { mixed: false, value: undefined } },
    { values: [1, 1], expected: { mixed: false, value: 1 } },
    { values: [undefined, undefined], expected: { mixed: false, value: undefined } },
    { values: [1, undefined], expected: { mixed: true } },
    { values: [{ a: [1, 2] }, { a: [1, 2] }], expected: { mixed: false, value: { a: [1, 2] } } },
    { values: [{ a: [1, 2] }, { a: [2, 1] }], expected: { mixed: true } },
  ])('$values', ({ values, expected }) => {
    expect(commonValue<unknown>(values)).toEqual(expected);
  });
});

describe('mergeOptions', () => {
  it('sets the named options and keeps the others', () => {
    expect(mergeOptions({ a: 1, b: 'x' }, { a: 2, c: true })).toEqual({ a: 2, b: 'x', c: true });
  });

  it('unsets an option given as undefined', () => {
    expect(mergeOptions({ a: 1, b: 'x' }, { a: undefined })).toEqual({ b: 'x' });
  });

  it.each([
    { options: { a: 1 }, patch: { a: 1 } },
    { options: { a: [1, { b: 2 }] }, patch: { a: [1, { b: 2 }] } },
    { options: { a: 1 }, patch: { b: undefined } },
    { options: undefined, patch: {} },
  ])('changes nothing: $patch on $options', ({ options, patch }) => {
    expect(mergeOptions(options, patch)).toBeUndefined();
  });

  it('does not change the options it is given', () => {
    const options = { a: 1 };
    mergeOptions(options, { a: 2 });
    expect(options).toEqual({ a: 1 });
  });
});

describe('mergeAppearance', () => {
  it('returns the fields that change', () => {
    const obj = makePointAnnotation('p', { color: '#111111', visible: true });
    expect(mergeAppearance(obj, { color: '#222222', visible: true, labelVisible: false })).toEqual({
      color: '#222222',
      labelVisible: false,
    });
  });

  it('gives the length display to lines only', () => {
    expect(mergeAppearance(makePointAnnotation('p'), { showLength: true })).toBeUndefined();
    expect(mergeAppearance(makeLineAnnotation('l'), { showLength: true })).toEqual({ showLength: true });
  });
});

describe('snapshots', () => {
  it('copies the options set on a waypoint, without sharing them', () => {
    const node = makeWaypoint('a', { options: { speed: 1, tags: ['x'] } });
    const snapshot = waypointAttributeSnapshot(node);
    expect(snapshot.options).toEqual({ speed: 1, tags: ['x'] });
    expect(snapshot.options.tags).not.toBe(node.options!.tags);
    expect(snapshot.appearance).toBeUndefined();
  });

  it('copies how an annotation looks', () => {
    const line = makeLineAnnotation('l', {
      color: '#ff0000',
      labelVisible: false,
      showLength: true,
      options: { speed: 2 },
    });
    expect(annotationAttributeSnapshot(line)).toMatchObject({
      options: { speed: 2 },
      appearance: { color: '#ff0000', visible: true, labelVisible: false, showLength: true },
    });
  });

  it('lists the attributes it sets in schema order, then the appearance', () => {
    const snapshot = annotationAttributeSnapshot(makePointAnnotation('p', { options: { b: 1, z: 2, a: 3 } }));
    expect(snapshotAttributeKeys(snapshot, ['a', 'b'])).toEqual([
      'options.a',
      'options.b',
      'options.z',
      'appearance.visible',
      'appearance.labelVisible',
    ]);
  });

  it('pastes every attribute, or only the chosen ones', () => {
    const snapshot = annotationAttributeSnapshot(
      makePointAnnotation('p', { color: '#00ff00', options: { a: 1, b: 2 } }),
    );
    expect(snapshotPatch(snapshot)).toEqual({
      options: { a: 1, b: 2 },
      appearance: { color: '#00ff00', visible: true, labelVisible: true },
    });
    expect(snapshotPatch(snapshot, { keys: ['options.b', 'appearance.color'] })).toEqual({
      options: { b: 2 },
      appearance: { color: '#00ff00' },
    });
    expect(snapshotPatch(snapshot, { keys: [] })).toEqual({});
  });

  it('leaves out options the schema does not know', () => {
    const snapshot = waypointAttributeSnapshot(makeWaypoint('a', { options: { a: 1, gone: 2 } }));
    expect(snapshotPatch(snapshot, { knownOptions: ['a'] })).toEqual({ options: { a: 1 } });
  });
});
