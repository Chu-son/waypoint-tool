import { act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MapEditOverlay } from './MapEditOverlay';
import { dragSlider, renderWithStore, typeInto } from '../../../test/render';
import { getAppState, getEditObjects, PAST_WELCOME } from '../../../test/store';
import { layerStackState, makeManualCustomLayer } from '../../../test/fixtures';
import type { AppState } from '../../../stores/appStore';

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

const fillField = () => screen.getByRole('textbox', { name: 'Fill value (0–255)' });

const shapes = () => getEditObjects('wall');

describe('MapEditOverlay', () => {
  it('shows Japanese text when the language is Japanese', () => {
    renderWithStore(<MapEditOverlay />, {
      ...PAST_WELCOME,
      ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape] })),
      isMapEditMode: true,
      mapEditSubTool: 'select',
      activeCustomLayerId: 'wall',
      language: 'ja',
    });

    expect(screen.getByRole('group', { name: '塗りの値（ブラシ）' })).toBeInTheDocument();
  });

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
    fireEvent.click(screen.getByTitle('Obstacle (black: 0)'));
    expect(getAppState().historyPast).toHaveLength(1);

    fireEvent.click(screen.getByTitle('Obstacle (black: 0)'));

    expect(getAppState().historyPast).toHaveLength(1);
  });

  it('marks the black or white preset as pressed when the fill value matches it', () => {
    renderOverlayWhileDrawing();
    const black = screen.getByTitle('Obstacle (black: 0)');
    const white = screen.getByTitle('Free (white: 255)');
    expect(black).toHaveAttribute('aria-pressed', 'true');
    expect(white).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(white);

    expect(black).toHaveAttribute('aria-pressed', 'false');
    expect(white).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores a deleted shape and its selection with one undo', () => {
    renderOverlay();

    fireEvent.click(screen.getByTitle('Delete the selected object (Delete / Backspace)'));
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
      expect(screen.getByRole('group', { name: 'Fill value (selected shape)' })).toBeInTheDocument();

      typeInto(fillField(), '1', '12', '128');

      expect(shapes()[0].fillValue).toBe(128);
      expect(getAppState().mapEditFillValue).toBe(0);
      expect(getAppState().historyPast).toHaveLength(1);
      act(() => getAppState().undo());
      expect(shapes()[0].fillValue).toBe(10);
    });

    it('sets only the brush while drawing, leaving every shape as it was', () => {
      renderOverlayWhileDrawing();
      expect(screen.getByRole('group', { name: 'Fill value (brush)' })).toBeInTheDocument();

      typeInto(fillField(), '200');
      fireEvent.click(screen.getByTitle('Free (white: 255)'));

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

  describe('palette', () => {
    it('stores the current value in an empty slot, then uses it on the picked shape', () => {
      renderOverlayWhileDrawing();
      typeInto(fillField(), '90');

      fireEvent.click(screen.getByRole('button', { name: 'Store the current value in palette 1 (empty)' }));
      expect(getAppState().mapEditPalette).toEqual([90, null]);
      expect(getAppState().isDirty).toBe(true);

      act(() => {
        getAppState().setMapEditSubTool('select');
        getAppState().setSelectedEditObjectId('s');
      });
      fireEvent.click(screen.getByRole('button', { name: 'Use value 90 from palette 1' }));

      expect(shapes()[0].fillValue).toBe(90);
    });

    it('sets the brush from a slot while drawing', () => {
      renderOverlayWhileDrawing();
      act(() => getAppState().setMapEditPaletteSlot(1, 42));

      fireEvent.click(screen.getByRole('button', { name: 'Use value 42 from palette 2' }));

      expect(getAppState().mapEditFillValue).toBe(42);
      expect(shapes()).toEqual([shape]);
    });

    it('stores over a set slot and empties it from the right-click menu', () => {
      renderOverlayWhileDrawing();
      act(() => getAppState().setMapEditPaletteSlot(0, 42));
      typeInto(fillField(), '200');

      fireEvent.contextMenu(screen.getByRole('button', { name: 'Use value 42 from palette 1' }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Store the current value \(200\)/ }));
      expect(getAppState().mapEditPalette).toEqual([200, null]);

      fireEvent.contextMenu(screen.getByRole('button', { name: 'Use value 200 from palette 1' }));
      fireEvent.click(screen.getByRole('menuitem', { name: /Clear/ }));
      expect(getAppState().mapEditPalette).toEqual([null, null]);
    });

    it('undoes storing a value in one step, and records nothing when the slot already holds it', () => {
      renderOverlayWhileDrawing();
      act(() => getAppState().setMapEditPaletteSlot(0, 42));
      expect(getAppState().historyPast).toHaveLength(1);

      act(() => getAppState().setMapEditPaletteSlot(0, 42));
      expect(getAppState().historyPast).toHaveLength(1);

      act(() => getAppState().undo());
      expect(getAppState().mapEditPalette).toEqual([null, null]);
      act(() => getAppState().redo());
      expect(getAppState().mapEditPalette).toEqual([42, null]);
    });
  });

  describe('line width', () => {
    const line = { id: 'l', type: 'line', x1: 0, y1: 0, x2: 5, y2: 0, fillValue: 0 } as const;
    const renderWith = (state: Partial<AppState>) =>
      renderWithStore(<MapEditOverlay />, {
        ...PAST_WELCOME,
        ...layerStackState(makeManualCustomLayer('wall', { editObjects: [shape, line] })),
        isMapEditMode: true,
        activeCustomLayerId: 'wall',
        mapEditLineWidth: 0.1,
        selection: { type: 'layers', ids: ['wall'], selectedObjectId: null },
        selectedEditObjectId: null,
        ...state,
      });
    const widthField = () => screen.getByRole('textbox', { name: 'Line Width (m)' });

    it('sets the width of the next line while the line tool is on, leaving drawn lines alone', () => {
      renderWith({ mapEditSubTool: 'line' });
      expect(screen.getByRole('group', { name: 'Line width (next line)' })).toBeInTheDocument();

      typeInto(widthField(), '0.3');

      expect(getAppState().mapEditLineWidth).toBe(0.3);
      expect(shapes()).toEqual([shape, line]);
    });

    it('is not offered for tools and shapes without a line', () => {
      renderWith({ mapEditSubTool: 'rect' });
      expect(screen.queryByRole('textbox', { name: 'Line Width (m)' })).not.toBeInTheDocument();

      act(() => {
        getAppState().setMapEditSubTool('select');
        getAppState().setSelectedEditObjectId('s');
      });
      expect(screen.queryByRole('textbox', { name: 'Line Width (m)' })).not.toBeInTheDocument();
    });

    it('changes the width of the picked line in one undo step, showing a line saved without one as 0', () => {
      renderWith({
        mapEditSubTool: 'select',
        selection: { type: 'layers', ids: ['wall'], selectedObjectId: 'l' },
        selectedEditObjectId: 'l',
      });
      expect(widthField()).toHaveValue('0');

      typeInto(widthField(), '0.', '0.5');

      expect(shapes()[1]).toMatchObject({ lineWidth: 0.5 });
      expect(getAppState().mapEditLineWidth).toBe(0.1);
      expect(getAppState().historyPast).toHaveLength(1);
      act(() => getAppState().undo());
      expect(shapes()[1]).toEqual(line);
    });
  });
});
