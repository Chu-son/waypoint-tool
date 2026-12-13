import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { LoadingOverlay } from './LoadingOverlay';
import { Modal, ModalContent } from './Modal';
import { BackgroundLoadingBadge } from './BackgroundLoadingBadge';
import { useAppStore } from '../../../stores/appStore';

describe('LoadingOverlay & BackgroundLoadingBadge', () => {
  beforeEach(() => {
    useAppStore.setState({ activeLoadingTasks: {}, language: 'system' });
  });

  it('LoadingOverlay renders nothing when activeLoadingTasks is empty', () => {
    const { container } = render(<LoadingOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('LoadingOverlay renders message and detail for blocking tasks', () => {
    useAppStore.setState({
      activeLoadingTasks: {
        'task-1': {
          id: 'task-1',
          message: 'プラグインを実行中...',
          detail: 'Waypoints Generator',
          blocking: true,
          createdAt: Date.now(),
        },
      },
    });

    render(<LoadingOverlay />);
    expect(screen.getByText('プラグインを実行中...')).toBeInTheDocument();
    expect(screen.getByText('Waypoints Generator')).toBeInTheDocument();
  });

  it('LoadingOverlay is drawn after an open modal so that it covers it', () => {
    useAppStore.setState({
      activeLoadingTasks: {
        'task-1': { id: 'task-1', message: 'エクスポートを実行中...', blocking: true, createdAt: Date.now() },
      },
    });

    render(
      <>
        <Modal isOpen onClose={() => {}}>
          <ModalContent>Export settings</ModalContent>
        </Modal>
        <LoadingOverlay />
      </>,
    );

    const modalBody = screen.getByText('Export settings');
    const overlay = screen.getByRole('status');
    expect(modalBody.compareDocumentPosition(overlay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(overlay.contains(modalBody)).toBe(false);
  });

  describe('elapsed time', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('is hidden at first and shown once the task has taken a few seconds', () => {
      vi.useFakeTimers();
      useAppStore.setState({
        activeLoadingTasks: {
          'task-1': { id: 'task-1', message: 'エクスポートを実行中...', blocking: true, createdAt: Date.now() },
        },
      });
      render(<LoadingOverlay />);

      expect(screen.queryByText(/elapsed/)).not.toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(screen.getByText('5s elapsed')).toBeInTheDocument();
    });

    it('is shown in Japanese when the interface language is Japanese', () => {
      vi.useFakeTimers();
      useAppStore.setState({
        language: 'ja',
        activeLoadingTasks: {
          'task-1': { id: 'task-1', message: 'エクスポートを実行中...', blocking: true, createdAt: Date.now() },
        },
      });
      render(<LoadingOverlay />);

      act(() => {
        vi.advanceTimersByTime(5000);
      });

      expect(screen.getByText('5 秒経過')).toBeInTheDocument();
    });
  });

  it('LoadingOverlay does not render when only non-blocking tasks exist', () => {
    useAppStore.setState({
      activeLoadingTasks: {
        'bg-1': {
          id: 'bg-1',
          message: '経路を計算中...',
          blocking: false,
          createdAt: Date.now(),
        },
      },
    });

    const { container } = render(<LoadingOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('BackgroundLoadingBadge renders when non-blocking task exists', () => {
    useAppStore.setState({
      activeLoadingTasks: {
        'bg-1': {
          id: 'bg-1',
          message: '経路を計算中...',
          blocking: false,
          createdAt: Date.now(),
        },
      },
    });

    render(<BackgroundLoadingBadge />);
    expect(screen.getByText('経路を計算中...')).toBeInTheDocument();
  });

  it('BackgroundLoadingBadge hides when a blocking task is also active', () => {
    useAppStore.setState({
      activeLoadingTasks: {
        'bg-1': {
          id: 'bg-1',
          message: '経路を計算中...',
          blocking: false,
          createdAt: Date.now(),
        },
        'task-1': {
          id: 'task-1',
          message: 'エクスポート中...',
          blocking: true,
          createdAt: Date.now(),
        },
      },
    });

    const { container } = render(<BackgroundLoadingBadge />);
    expect(container.firstChild).toBeNull();
  });
});
