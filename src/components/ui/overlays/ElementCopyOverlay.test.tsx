import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ElementCopyOverlay } from './ElementCopyOverlay';
import { renderWithStore } from '../../../test/render';
import { getAppState } from '../../../test/store';
import { makeGroup, makeTransform, makeWaypoint, waypointTree } from '../../../test/fixtures';
import { quaternionToYaw } from '../../../utils/transformUtils';

const renderOverlay = () =>
  renderWithStore(<ElementCopyOverlay />, {
    ...waypointTree([makeWaypoint('node-1'), makeWaypoint('node-2', { transform: makeTransform(10, 20, 0) })]),
    selectedNodeIds: ['node-2'],
    elementCopyState: { field: 'yaw', value: 1.57, coordSystem: 'world', previewNodeId: 'node-2' },
  });

describe('ElementCopyOverlay', () => {
  it('shows Japanese text when the language is Japanese', () => {
    renderWithStore(<ElementCopyOverlay />, {
      ...waypointTree([makeWaypoint('node-1')]),
      selectedNodeIds: ['node-1'],
      elementCopyState: { field: 'yaw', value: 1.57, coordSystem: 'world', previewNodeId: 'node-1' },
      language: 'ja',
    });

    expect(screen.getByText(/YAW コピー中/)).toBeInTheDocument();
  });

  it('shows which field is being copied and the waypoint it applies to', () => {
    renderOverlay();

    expect(screen.getByText(/Copying YAW/)).toBeInTheDocument();
    expect(screen.getByText(/Applying to waypoint \[1\]/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Paste/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Done/ })).toBeInTheDocument();
  });

  it('numbers a waypoint inside a group as the tree does', () => {
    renderWithStore(<ElementCopyOverlay />, {
      ...waypointTree([makeWaypoint('w1'), makeGroup('g', ['w2', 'w3']), makeWaypoint('w2'), makeWaypoint('w3')]),
      selectedNodeIds: ['w3'],
      elementCopyState: { field: 'x', value: 1, coordSystem: 'world', previewNodeId: 'w3' },
    });

    expect(screen.getByText(/Applying to waypoint \[2\]/)).toBeInTheDocument();
  });

  it('applies the copied value to the previewed waypoint on confirm', () => {
    renderOverlay();

    fireEvent.click(screen.getByRole('button', { name: /Paste/ }));

    const pasted = getAppState().nodes['node-2'].transform!;
    expect(quaternionToYaw(pasted)).toBeCloseTo(1.57, 5);
    expect(pasted).toMatchObject({ x: 10, y: 20 });
    expect(getAppState().elementCopyState?.previewNodeId).toBeNull();
  });

  it('ends copy mode without changing the waypoint', () => {
    renderOverlay();

    fireEvent.click(screen.getByRole('button', { name: /Done/ }));

    expect(getAppState().elementCopyState).toBeNull();
    expect(quaternionToYaw(getAppState().nodes['node-2'].transform!)).toBe(0);
  });
});
