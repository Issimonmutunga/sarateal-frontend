import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Changing this value clears a caught error, e.g. when the route changes. */
  resetKey?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

// A new version was deployed while this tab was open: the old page asks for
// script files that no longer exist. Reloading picks up the new version.
function isStaleBuildError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically/i.test(
    error.message,
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Sarateal hit an unexpected error", error, info.componentStack);
  }

  componentDidUpdate(previous: ErrorBoundaryProps): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    const { error } = this.state;

    if (!error) {
      return this.props.children;
    }

    const stale = isStaleBuildError(error);

    return (
      <main className="app-shell">
        <section className="status-page" role="alert">
          <span className="eyebrow">{stale ? "Update available" : "Something went wrong"}</span>
          <h1>{stale ? "Sarateal has been updated." : "This screen could not be shown."}</h1>
          <p>
            {stale
              ? "Reload to get the latest version. Your records are stored on this device and are not affected."
              : "Your records are stored on this device and are not affected. Reloading usually fixes it."}
          </p>
          <div className="status-page-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Reload
            </button>
            <a className="btn btn-secondary" href="/">
              Go to the home page
            </a>
          </div>
          {!stale && (
            <details className="status-page-detail">
              <summary>Technical detail</summary>
              <code>{error.message || String(error)}</code>
            </details>
          )}
        </section>
      </main>
    );
  }
}
