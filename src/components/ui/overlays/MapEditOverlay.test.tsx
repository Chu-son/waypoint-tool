import { act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MapEditOverlay } from './MapEditOverlay';
import { dragSlider, renderWithStore, typeInto } from '../../../test/render';
import { getAppState, getEditObjects, PAST_WELCOME } from '../../../test/store';
import { layerStackState, makeManualCustomLayer } from '../../../test/fixtures';

const shape = { id: 's', type: 'rect', cx: 0, cy: 0, width: 1, height: 1, angle: 0, fillValue: 10 } as const;

const renderOverlay = () =>
  renderWithStore(<MapEditOverlay />, {
    ...PAST_WELCOME,
    ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape] })),
    isMapEditMode: true,
    mapEditSubTool: 'select',
    mapEditFillValue: 0,
    activeCustomLayerId: 'wall',
    selection: { type: 'layers', ids: ['wall'], selectedObjectId: 's' },
    selectedEditObjectId: 's',
  });

/** Drawing with the rectangle tool: no shape is picked, so the controls set the brush. */
const renderOverlayWhileDrawing = () =>
  renderWithStore(<MapEditOverlay />, {
    ...PAST_WELCOME,
    ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape] })),
    isMapEditMode: true,
    mapEditSubTool: 'rect',
    mapEditFillValue: 0,
    activeCustomLayerId: 'wall',
    selection: { type: 'layers', ids: ['wall'], selectedObjectId: null },
    selectedEditObjectId: null,
  });

const fillField = () => screen.getByRole('textbox', { name: '塗りの値 (0〜255)' });

const shapes = () => getEditObjects('wall');

describe('MapEditOverlay', () => {
  it('undoes a whole drag of the fill value in one step', () => {
    renderOverlay();

    dragSlider(screen.getByRole('slider'), '100', '200');
    expect(shapes()[0].fillValue).toBe(200);
    expect(getAppState().historyPast).toHaveLength(1);
    act(() => getAppState().undo());

    expect(shapes()[0].fillValue).toBe(10);
  });

  it('records nothing when the fill value is set to what it already is', () => {
    renderOverlay();
    fireEvent.click(screen.getByTitle('障害物 (黒: 0)'));
    expect(getAppState().historyPast).toHaveLength(1);

    fireEvent.click(screen.getByTitle('障害物 (黒: 0)'));

    expect(getAppState().historyPast).toHaveLength(1);
  });

  it('restores a deleted shape and its selection with one undo', () => {
    renderOverlay();

    fireEvent.click(screen.getByTitle('選択中のオブジェクトを削除 (Delete / Backspace)'));
    expect(shapes()).toEqual([]);
    expect(getAppState().selectedEditObjectId).toBeNull();
    expect(getAppState().historyPast).toHaveLength(1);
    act(() => getAppState().undo());

    expect(shapes()).toEqual([shape]);
    expect(getAppState().selectedEditObjectId).toBe('s');
  });

  describe('fill value of the picked shape or of the brush', () => {
    it('sets the picked shape to a typed value, leaving the brush alone, and undoes it in one step', () => {
      renderOverlay();
      expect(screen.getByRole('group', { name: '塗りの値（選択中の図形）' })).toBeInTheDocument();

      typeInto(fillField(), '1', '12', '128');

      expect(shapes()[0].fillValue).toBe(128);
      expect(getAppState().mapEditFillValue).toBe(0);
      expect(getAppState().historyPast).toHaveLength(1);
      act(() => getAppState().undo());
      expect(shapes()[0].fillValue).toBe(10);
    });

    it('sets only the brush while drawing, leaving every shape as it was', () => {
      renderOverlayWhileDrawing();
      expect(screen.getByRole('group', { name: '塗りの値（ブラシ）' })).toBeInTheDocument();

      typeInto(fillField(), '200');
      fireEvent.click(screen.getByTitle('自由領域 (白: 255)'));

      expect(getAppState().mapEditFillValue).toBe(255);
      expect(shapes()).toEqual([shape]);
    });

    it.each([
      ['300', 255],
      ['-5', 0],
      ['12.6', 13],
    ])('keeps a typed %s within 0..255 as a whole number (%i)', (typed, stored) => {
      renderOverlayWhileDrawing();

      typeInto(fillField(), typed);

      expect(getAppState().mapEditFillValue).toBe(stored);
      expect(fillField()).toHaveValue(String(stored));
    });

    it('puts back the last value when what was typed is not a number', () => {
      renderOverlay();

      typeInto(fillField(), '');

      expect(shapes()[0].fillValue).toBe(10);
      expect(fillField()).toHaveValue('10');
    });
  });
});
