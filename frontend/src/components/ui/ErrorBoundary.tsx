import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Route-level ErrorBoundary (Phase W2-e):
 * Ensures one broken panel never blanks the entire application.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; routeName?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; routeName?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected render error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="m-6 p-5 rounded-[4px] border border-[#FCA5A5]/40 bg-[#111315] font-mono text-xs text-[#E6EDF3] space-y-2.5"
        >
          <div className="text-[#FCA5A5] font-semibold">
            [error] panel failed to render{this.props.routeName ? ` (${this.props.routeName})` : ''}
          </div>
          <p className="text-[#8A8F98] break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1 rounded-[4px] border border-[#80E6AE]/50 text-[#80E6AE] hover:bg-[#80E6AE]/10"
          >
            [retry]
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
