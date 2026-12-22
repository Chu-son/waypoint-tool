import { screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AnnotationInspector } from './AnnotationInspector';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makeAnnotationGroup, makeLineAnnotation, makePointAnnotation } from '../../../test/fixtures';
import type { AnnotationGroup, AnnotationObject, PipelineMetadata } from '../../../types/store';

const pipeline: PipelineMetadata = {
  pipeline_id: 'p',
  pipeline_execution_id: 'pe',
  step_id: 's',
  step_execution_id: 'se',
};

function annotations(objects: AnnotationObject[], groups: AnnotationGroup[] = []) {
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

const obj = (id: string) => getAppState().annotationObjects[id];

describe('AnnotationInspector with several annotations', () => {
  const render = (objects: AnnotationObject[], selected: string[], extra: object = {}) => {
    const result = renderWithStore(
      <AnnotationInspector />,
      annotations(objects, (extra as { groups?: AnnotationGroup[] }).groups),
    );
    getAppState().selectAnnotationObjects(selected);
    return result;
  };

  it('colours all of them at once, in one undo step', async () => {
    const { user } = render(
      [makePointAnnotation('a', { color: '#3B82F6' }), makePointAnnotation('b', { color: '#10B981' })],
      ['a', 'b'],
    );
    expect(await screen.findByText('(Mixed)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Amber' }));

    expect([obj('a').color, obj('b').color]).toEqual(['#F59E0B', '#F59E0B']);
    expect(screen.getByRole('button', { name: 'Amber' })).toHaveAttribute('aria-pressed', 'true');
    getAppState().undo();
    expect([obj('a').color, obj('b').color]).toEqual(['#3B82F6', '#10B981']);
  });

  it('shows a visibility that differs as mixed, and turns it on for all of them', async () => {
    const { user } = render([makePointAnnotation('a'), makePointAnnotation('b', { labelVisible: false })], ['a', 'b']);
    const label = await screen.findByRole('switch', { name: 'Show Label (Name)' });
    expect(label).toHaveAttribute('aria-checked', 'mixed');
    expect(screen.getByRole('switch', { name: 'Show Shape' })).toHaveAttribute('aria-checked', 'true');

    await user.click(label);

    expect([obj('a').labelVisible, obj('b').labelVisible]).toEqual([true, true]);
    expect(label).toHaveAttribute('aria-checked', 'true');
  });

  it('offers the length labels when lines are among them, and sets them on the lines only', async () => {
    const { user } = render([makeLineAnnotation('l'), makePointAnnotation('p')], ['l', 'p']);

    await user.click(await screen.findByRole('switch', { name: 'Show length labels (1 lines)' }));

    expect(obj('l')).toMatchObject({ showLength: true });
    expect(obj('p')).not.toHaveProperty('showLength');
  });

  it('edits a custom option of all of them, and of the annotations inside a selected group', async () => {
    renderWithStore(<AnnotationInspector />, {
      ...annotations(
        [
          makePointAnnotation('a', { options: { speed: 1 } }),
          makePointAnnotation('b', { group_id: 'g', options: { speed: 2 } }),
        ],
        [makeAnnotationGroup('g', ['b'])],
      ),
      optionsSchema: { options: [{ name: 'speed', label: 'Speed', type: 'float' }], globals: [] },
    });
    getAppState().selectAnnotationObjects(['a', 'g']);

    expect(await screen.findByText(/Sets 2 annotations/)).toBeInTheDocument();
    const field = screen.getByLabelText('speed');
    expect(field).toHaveAttribute('placeholder', 'Mixed');

    fireEvent.change(field, { target: { value: '3' } });

    expect([obj('a').options, obj('b').options]).toEqual([{ speed: 3 }, { speed: 3 }]);
  });

  it('leaves out the annotations a pipeline made, and says so', async () => {
    renderWithStore(<AnnotationInspector />, {
      ...annotations(
        [makePointAnnotation('a'), makePointAnnotation('made', { group_id: 'gen' })],
        [makeAnnotationGroup('gen', ['made'], { type: 'generator', pipeline_metadata: pipeline })],
      ),
    });
    getAppState().selectAnnotationObjects(['a', 'gen']);

    expect(await screen.findByText(/1 made by a pipeline are left out/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Amber' }));
    expect(obj('made').color).toBeUndefined();
    expect(obj('a').color).toBe('#F59E0B');
  });
});
