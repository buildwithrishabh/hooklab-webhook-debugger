import { Component } from 'react';
import { CircleAlert, RotateCw } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('HookLab UI error boundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="not-found-standalone" role="alert">
        <div className="not-found-wrap">
          <div className="not-found-card">
            <div className="empty-mark" style={{ margin: '0 auto 14px' }}>
              <CircleAlert size={20} aria-hidden="true" />
            </div>
            <h1>Something went wrong.</h1>
            <p>
              An unexpected error interrupted this page. Reloading usually fixes it.
            </p>
            {this.state.error?.message && (
              <div className="not-found-path" title={this.state.error.message}>
                {this.state.error.message}
              </div>
            )}
            <div className="not-found-actions">
              <button
                type="button"
                className="button primary"
                onClick={() => window.location.reload()}
              >
                <RotateCw size={14} />
                Reload page
              </button>
              <a className="button secondary" href="/">
                Back to home
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
