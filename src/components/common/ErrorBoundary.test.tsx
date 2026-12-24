import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';
import { useAppStore } from '../../stores/appStore';

const ProblemChild = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test explosive crash');
  }
  return <div>Safe Child Content</div>;
};

describe('ErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Safe Child Content')).toBeInTheDocument();
  });

  it('renders fallback UI when child component throws', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary fallbackTitle="Custom error title">
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Custom error title')).toBeInTheDocument();
    expect(screen.getByText(/Test explosive crash/)).toBeInTheDocument();
    expect(screen.getByText('Retry')).toBeInTheDocument();
    expect(screen.getByText('Reload')).toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });

  it('shows the fallback in Japanese, with the default title, when the language is Japanese', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    useAppStore.setState({ language: 'ja' });
    try {
      render(
        <ErrorBoundary>
          <ProblemChild shouldThrow={true} />
        </ErrorBoundary>,
      );

      expect(screen.getByText('画面の描画中にエラーが発生しました')).toBeInTheDocument();
      expect(screen.getByText('再試行')).toBeInTheDocument();
      expect(screen.getByText('再読み込み')).toBeInTheDocument();
    } finally {
      useAppStore.setState({ language: 'system' });
      consoleErrorSpy.mockRestore();
    }
  });
});
