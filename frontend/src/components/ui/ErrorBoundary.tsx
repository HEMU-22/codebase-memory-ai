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

  componentDidCatch(error: Error) {
    const msg = error?.message || '';
    const isStaleChunk =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Loading chunk');
    if (isStaleChunk && typeof window !== 'undefined') {
      const key = 'cmai_chunk_reload_once';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const isStaleChunk =
        this.state.message.includes('Failed to fetch dynamically imported module') ||
        this.state.message.includes('Importing a module script failed');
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
            onClick={() => {
              if (isStaleChunk) {
                sessionStorage.removeItem('cmai_chunk_reload_once');
                window.location.reload();
              } else {
                this.setState({ hasError: false, message: '' });
              }
            }}
            className="px-3 py-1 rounded-[4px] border border-[#80E6AE]/50 text-[#80E6AE] hover:bg-[#80E6AE]/10"
          >
            {isStaleChunk ? '[reload latest version]' : '[retry]'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
