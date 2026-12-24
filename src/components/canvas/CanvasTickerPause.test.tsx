import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from '@testing-library/react';
import { useState } from 'react';
import { renderWithStore } from '../../test/render';
import { PAST_WELCOME } from '../../test/store';
import { Modal } from '../ui/common/Modal';
import { CanvasTickerPause } from './CanvasTickerPause';

vi.mock('@pixi/react', () => import('../../test/mocks/pixi').then((m) => m.pixiReactMock));

const { mockTicker } = await import('../../test/mocks/pixi');

let setOpen: { outer: (open: boolean) => void; inner: (open: boolean) => void };

function Harness() {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  setOpen = { outer: setOuter, inner: setInner };
  return (
    <>
      <CanvasTickerPause />
      <Modal isOpen={outer} onClose={() => setOuter(false)}>
        outer
      </Modal>
      <Modal isOpen={inner} onClose={() => setInner(false)}>
        inner
      </Modal>
    </>
  );
}

describe('CanvasTickerPause', () => {
  beforeEach(() => {
    mockTicker.start();
  });

  it('stops the canvas from drawing while a dialog is open and resumes when it closes', () => {
    renderWithStore(<Harness />, PAST_WELCOME);
    expect(mockTicker.started).toBe(true);

    act(() => setOpen.outer(true));
    expect(mockTicker.started).toBe(false);

    act(() => setOpen.outer(false));
    expect(mockTicker.started).toBe(true);
  });

  it('keeps the canvas stopped until the last of stacked dialogs closes', () => {
    renderWithStore(<Harness />, PAST_WELCOME);

    act(() => setOpen.outer(true));
    act(() => setOpen.inner(true));
    act(() => setOpen.inner(false));
    expect(mockTicker.started).toBe(false);

    act(() => setOpen.outer(false));
    expect(mockTicker.started).toBe(true);
  });

  it('resumes drawing when the canvas is unmounted while a dialog is open', () => {
    const { unmount } = renderWithStore(<Harness />, PAST_WELCOME);
    act(() => setOpen.outer(true));

    unmount();

    expect(mockTicker.started).toBe(true);
  });
});
