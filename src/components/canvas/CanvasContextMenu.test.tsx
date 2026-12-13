import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CanvasContextMenu, CanvasContextMenuTarget } from './CanvasContextMenu';
import { useAppStore } from '../../stores/appStore';
import { getVisibleTabs } from '../../test/store';

describe('CanvasContextMenu', () => {
  const mockOnClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    useAppStore.setState({
      selectedNodeIds: [],
      selectedAnnotationIds: [],
      treeRevealTarget: null,
      language: 'system',
    });
  });

  it('renders target name and trigger locate action', () => {
    const target: CanvasContextMenuTarget = {
      type: 'node',
      id: 'wp-1',
      name: 'WP-01',
      parentContainerId: 'grp-1',
      parentContainerKind: 'group',
      parentContainerName: 'Group Alpha',
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    expect(screen.getByText('WP-01')).toBeInTheDocument();
    expect(screen.getByText('Show in Tree')).toBeInTheDocument();
    expect(screen.getByText('Select Whole Group')).toBeInTheDocument();
    expect(screen.getByText('(Group Alpha)')).toBeInTheDocument();

    // Show it in the tree
    fireEvent.click(screen.getByText('Show in Tree'));
    expect(useAppStore.getState().treeRevealTarget).toEqual(expect.objectContaining({ type: 'node', id: 'wp-1' }));
    expect(useAppStore.getState().isLeftPanelOpen).toBe(true);
    expect(getVisibleTabs()).toContain('waypoints');
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('selects parent group when clicking parent selection button', () => {
    const selectNodesSpy = vi.fn();
    useAppStore.setState({ selectNodes: selectNodesSpy } as any);

    const target: CanvasContextMenuTarget = {
      type: 'node',
      id: 'wp-1',
      parentContainerId: 'grp-1',
      parentContainerKind: 'group',
      parentContainerName: 'Group Alpha',
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    fireEvent.click(screen.getByText('Select Whole Group'));
    expect(selectNodesSpy).toHaveBeenCalledWith(['grp-1']);
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('disables parent selection button when target has no parent', () => {
    const target: CanvasContextMenuTarget = {
      type: 'node',
      id: 'wp-root',
      parentContainerId: null,
      parentContainerKind: null,
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    const selectBtn = screen.getByText('Select Whole Group').closest('button');
    expect(selectBtn).toBeDisabled();
    expect(screen.getByText('(Not in a group)')).toBeInTheDocument();
    // No name: the type stands in for it.
    expect(screen.getByText('Waypoint')).toBeInTheDocument();
  });

  it('displays generator label when parent is generator', () => {
    const target: CanvasContextMenuTarget = {
      type: 'node',
      id: 'wp-gen-child',
      parentContainerId: 'gen-1',
      parentContainerKind: 'generator',
      parentContainerName: 'Circle Generator',
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    expect(screen.getByText('Select Whole Generator')).toBeInTheDocument();
    expect(screen.getByText('(Circle Generator)')).toBeInTheDocument();
  });

  it('is shown in Japanese when the language is Japanese', () => {
    useAppStore.setState({ language: 'ja' });
    const target: CanvasContextMenuTarget = {
      type: 'annotation',
      id: 'annot-1',
      parentContainerId: 'gen-1',
      parentContainerKind: 'generator',
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    expect(screen.getByText('アノテーション')).toBeInTheDocument();
    expect(screen.getByText('ツリーで位置を表示')).toBeInTheDocument();
    expect(screen.getByText('所属ジェネレーター全体を選択')).toBeInTheDocument();
  });

  it('handles annotation target correctly', () => {
    const selectAnnotationSpy = vi.fn();
    useAppStore.setState({ selectAnnotationObjects: selectAnnotationSpy } as any);

    const target: CanvasContextMenuTarget = {
      type: 'annotation',
      id: 'annot-1',
      parentContainerId: 'grp-roi',
      parentContainerKind: 'group',
      parentContainerName: 'ROI Group',
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    fireEvent.click(screen.getByText('Select Whole Group'));
    expect(selectAnnotationSpy).toHaveBeenCalledWith(['grp-roi']);
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('closes on Escape key and outside click after activation delay', () => {
    vi.useFakeTimers();

    const target: CanvasContextMenuTarget = {
      type: 'node',
      id: 'wp-1',
      parentContainerId: null,
      parentContainerKind: null,
    };

    render(<CanvasContextMenu x={100} y={150} target={target} onClose={mockOnClose} />);

    // Escape key works immediately
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    // Outside click immediately after mount (same tick) is ignored to prevent accidental close on right click
    fireEvent.mouseDown(document.body);
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    // After activation delay (50ms), outside click closes menu
    vi.advanceTimersByTime(60);
    fireEvent.mouseDown(document.body);
    expect(mockOnClose).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });
});
