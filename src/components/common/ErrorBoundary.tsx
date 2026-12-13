import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useT } from '../../hooks/useT';
import type { MessageKey } from '../../utils/i18n/translate';

// The boundary is a class (hooks are not available there), so its text comes from these small components.
function FallbackHeading({ title }: { title?: string }) {
  const t = useT();
  return (
    <>
      <h3 className="text-page font-semibold text-text-base mb-1">{title || t('errorBoundary.title')}</h3>
      <p className="text-title text-text-muted mb-4">{t('errorBoundary.body')}</p>
    </>
  );
}

function FallbackText({ messageKey }: { messageKey: MessageKey }) {
  const t = useT();
  return <>{t(messageKey)}</>;
}

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[200px] h-full w-full p-6 bg-surface-base text-text-base select-none">
          <div className="max-w-md w-full bg-surface-raised border border-danger-base/40 rounded-modal p-6 shadow-modal flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-full bg-danger-base/10 text-danger-base flex items-center justify-center mb-4">
              <AlertTriangle className="size-6" />
            </div>

            <FallbackHeading title={this.props.fallbackTitle} />

            {this.state.error && (
              <div className="w-full bg-surface-group border border-border-group rounded-group p-3 text-left mb-5 overflow-auto max-h-36">
                <p className="text-label font-mono text-danger-base break-all font-semibold">
                  {this.state.error.name}: {this.state.error.message}
                </p>
                {this.state.errorInfo?.componentStack && (
                  <pre className="text-caption font-mono text-text-muted mt-2 opacity-70 whitespace-pre-wrap">
                    {this.state.errorInfo.componentStack.trim().slice(0, 300)}...
                  </pre>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                onClick={this.handleReset}
                className="px-3 py-1.5 text-label font-medium rounded-group bg-surface-base hover:bg-surface-hover text-text-base border border-border-base transition-colors flex items-center gap-1.5"
              >
                <FallbackText messageKey="errorBoundary.retry" />
              </button>
              <button
                onClick={this.handleReload}
                className="px-3 py-1.5 text-label font-medium rounded-group bg-primary-base hover:bg-primary-hover text-white transition-colors flex items-center gap-1.5"
              >
                <RefreshCw className="size-icon-sm" />
                <FallbackText messageKey="errorBoundary.reload" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
