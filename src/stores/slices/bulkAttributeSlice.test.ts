import { describe, it, expect, beforeEach } from 'vitest';
import { getAppState, resetAppStore } from '../../test/store';
import {
  makeAnnotationGroup,
  makeGenerator,
  makeGroup,
  makeLineAnnotation,
  makePointAnnotation,
  makeWaypoint,
  waypointTree,
} from '../../test/fixtures';
import type { AnnotationObject, OptionsSchema, PipelineMetadata } from '../../types/store';

const pipeline: PipelineMetadata = {
  pipeline_id: 'p',
  pipeline_execution_id: 'pe',
  step_id: 's',
  step_execution_id: 'se',
};

const schema: OptionsSchema = {
  options: [
    { name: 'speed', label: 'Speed', type: 'float' },
    { name: 'mode', label: 'Mode', type: 'string' },
  ],
  globals: [],
};

const options = (id: string) => getAppState().nodes[id].options;
const annotation = (id: string) => getAppState().annotationObjects[id];

function annotationState(objects: AnnotationObject[], groups = [] as ReturnType<typeof makeAnnotationGroup>[]) {
  const inGroup = new Set(groups.flatMap((g) => g.children_ids));
  return {
    annotationObjects: Object.fromEntries(objects.map((o) => [o.id, o])),
    annotationGroups: Object.fromEntries(groups.map((g) => [g.id, g])),
    rootAnnotationIds: [
      ...groups.filter((g) => !g.parent_id).map((g) => g.id),
      ...objects.filter((o) => !inGroup.has(o.id)).map((o) => o.id),
    ],
    annotationOrder: objects.map((o) => o.id),
  };
}

describe('setNodesOptions', () => {
  beforeEach(() => {
    const child = makeWaypoint('child', { options: { speed: 9 } });
    resetAppStore({
      optionsSchema: schema,
      ...waypointTree([
        makeWaypoint('a', { options: { speed: 1, mode: 'x' } }),
        makeWaypoint('b', { options: { speed: 2 } }),
        makeGroup('g', ['c']),
        makeWaypoint('c'),
        makeGenerator('gen', [child]),
        child,
        makeWaypoint('made', { pipeline_metadata: pipeline }),
      ]),
    });
  });

  it('sets an option on every selected waypoint and keeps their other options', () => {
    getAppState().setNodesOptions(['a', 'b'], { speed: 5 });
    expect(options('a')).toEqual({ speed: 5, mode: 'x' });
    expect(options('b')).toEqual({ speed: 5 });
  });

  it('unsets an option on every selected waypoint, even where it differed', () => {
    getAppState().setNodesOptions(['a', 'b'], { speed: undefined });
    expect(options('a')).toEqual({ mode: 'x' });
    expect(options('b')).toEqual({});
  });

  it('reaches the waypoints inside groups and generators, but not the ones a pipeline made', () => {
    getAppState().setNodesOptions(['g', 'gen', 'made'], { mode: 'y' });
    expect(options('c')).toEqual({ mode: 'y' });
    expect(options('child')).toEqual({ speed: 9, mode: 'y' });
    expect(options('made')).toEqual({});
    expect(getAppState().nodes['g'].options).toBeUndefined();
  });

  it('undoes the change on every waypoint in one step, and redoes it', () => {
    getAppState().setNodesOptions(['a', 'b'], { speed: 5 });
    getAppState().undo();
    expect([options('a'), options('b')]).toEqual([{ speed: 1, mode: 'x' }, { speed: 2 }]);
    getAppState().redo();
    expect([options('a'), options('b')]).toEqual([{ speed: 5, mode: 'x' }, { speed: 5 }]);
  });

  it('leaves no undo step when nothing changes', () => {
    const before = getAppState().historyPast.length;
    expect(getAppState().setNodesOptions(['a'], { speed: 1 })).toBe(0);
    expect(getAppState().historyPast.length).toBe(before);
  });
});

describe('setAnnotationsAttributes', () => {
  beforeEach(() => {
    resetAppStore({
      optionsSchema: schema,
      ...annotationState(
        [
          makePointAnnotation('p', { color: '#111111', options: { speed: 1 } }),
          makeLineAnnotation('l', { group_id: 'grp' }),
          makePointAnnotation('made', { group_id: 'gen' }),
        ],
        [
          makeAnnotationGroup('grp', ['l']),
          makeAnnotationGroup('gen', ['made'], { type: 'generator', pipeline_metadata: pipeline }),
        ],
      ),
    });
  });

  it('sets how the selected annotations look, and their options, in one undo step', () => {
    getAppState().setAnnotationsAttributes(['p', 'grp'], {
      options: { mode: 'z' },
      appearance: { color: '#222222', labelVisible: false, showLength: true },
    });
    expect(annotation('p')).toMatchObject({ color: '#222222', labelVisible: false, options: { speed: 1, mode: 'z' } });
    expect(annotation('p')).not.toHaveProperty('showLength');
    expect(annotation('l')).toMatchObject({
      color: '#222222',
      labelVisible: false,
      showLength: true,
      options: { mode: 'z' },
    });

    getAppState().undo();
    expect(annotation('p')).toMatchObject({ color: '#111111', labelVisible: true, options: { speed: 1 } });
    expect(annotation('l').color).toBeUndefined();
  });

  it('leaves annotations made by a pipeline as they are', () => {
    getAppState().setAnnotationsAttributes(['gen'], { appearance: { visible: false } });
    expect(annotation('made').visible).toBe(true);
  });

  it('leaves no undo step when nothing changes', () => {
    const before = getAppState().historyPast.length;
    expect(getAppState().setAnnotationsAttributes(['p'], { appearance: { color: '#111111' } })).toBe(0);
    expect(getAppState().historyPast.length).toBe(before);
  });
});

describe('copy and paste attributes', () => {
  beforeEach(() => {
    resetAppStore({
      optionsSchema: schema,
      ...waypointTree([
        makeWaypoint('src', { options: { speed: 3 } }),
        makeWaypoint('a', { options: { speed: 1, mode: 'keep' } }),
        makeWaypoint('b'),
        makeWaypoint('made', { pipeline_metadata: pipeline }),
      ]),
      ...annotationState([
        makeLineAnnotation('line', { color: '#ff0000', labelVisible: false, showLength: true, options: { mode: 'm' } }),
        makePointAnnotation('pt'),
      ]),
    });
  });

  const copyFrom = (kind: 'nodes' | 'annotations', id: string) => {
    if (kind === 'nodes') getAppState().selectNodes([id]);
    else getAppState().selectAnnotationObjects([id]);
    expect(getAppState().copyAttributes()).toBe(true);
  };

  it('merges the copied options into every selected waypoint, in one undo step', () => {
    copyFrom('nodes', 'src');
    getAppState().selectNodes(['a', 'b', 'made']);

    const result = getAppState().pasteAttributes();

    expect(result).toEqual({ changedCount: 2, targetCount: 2, skippedCount: 1, unknownOptions: [] });
    expect(options('a')).toEqual({ speed: 3, mode: 'keep' });
    expect(options('b')).toEqual({ speed: 3 });
    getAppState().undo();
    expect([options('a'), options('b')]).toEqual([{ speed: 1, mode: 'keep' }, {}]);
  });

  it('pastes how an annotation looks onto other annotations', () => {
    copyFrom('annotations', 'line');
    getAppState().selectAnnotationObjects(['pt']);

    getAppState().pasteAttributes();

    expect(annotation('pt')).toMatchObject({ color: '#ff0000', labelVisible: false, options: { mode: 'm' } });
    expect(annotation('pt')).not.toHaveProperty('showLength');
  });

  it('pastes only the options of an annotation onto waypoints', () => {
    copyFrom('annotations', 'line');
    getAppState().selectNodes(['b']);

    getAppState().pasteAttributes();

    expect(getAppState().nodes['b']).toMatchObject({ options: { mode: 'm' } });
    expect(getAppState().nodes['b']).not.toHaveProperty('color');
  });

  it('pastes only the chosen attributes', () => {
    copyFrom('annotations', 'line');
    getAppState().selectAnnotationObjects(['pt']);

    getAppState().pasteAttributes({ keys: ['appearance.color'] });

    expect(annotation('pt')).toMatchObject({ color: '#ff0000', labelVisible: true });
    expect(annotation('pt').options).toBeUndefined();
  });

  it('keeps the copy as it was when the source changes later', () => {
    copyFrom('nodes', 'src');
    getAppState().setNodesOptions(['src'], { speed: 100 });
    getAppState().selectNodes(['b']);

    getAppState().pasteAttributes();

    expect(options('b')).toEqual({ speed: 3 });
  });

  it('leaves out options the schema no longer has, and reports them', () => {
    copyFrom('nodes', 'src');
    getAppState().setOptionsSchema({ options: [{ name: 'mode', label: 'Mode', type: 'string' }], globals: [] });
    getAppState().selectNodes(['b']);

    expect(getAppState().pasteAttributes()).toMatchObject({ changedCount: 0, unknownOptions: ['speed'] });
    expect(options('b')).toEqual({});
  });

  it('copies only from one waypoint or annotation', () => {
    getAppState().selectNodes(['a', 'b']);
    expect(getAppState().copyAttributes()).toBe(false);
    expect(getAppState().attributeClipboard).toBeNull();
  });

  it('has nothing to paste before a copy, or onto nothing', () => {
    getAppState().selectNodes(['a']);
    expect(getAppState().pasteAttributes()).toBeNull();
    getAppState().copyAttributes();
    getAppState().deselectAllNodes();
    expect(getAppState().pasteAttributes()).toBeNull();
  });

  it('forgets the copy when another project starts', () => {
    copyFrom('nodes', 'src');
    getAppState().resetProject();
    expect(getAppState().attributeClipboard).toBeNull();
  });
});
