import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled UI error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="glass-panel"
          style={{
            maxWidth: 560,
            margin: '2rem auto',
            padding: '1.5rem',
            textAlign: 'center'
          }}
        >
          <h2 style={{ marginTop: 0 }}>Something went wrong</h2>
          <p style={{ margin: '0.75rem 0 1.25rem' }}>
            Please reload the page. If the issue persists, try signing out and back in.
          </p>
          <button type="button" className="primary-btn" onClick={this.handleReload}>
            Reload
          </button>
          <style>{`
            .primary-btn {
              background: #ff716b;
              color: #1a0807;
              padding: 0.9rem 2rem;
              border-radius: 99px;
              font-weight: 600;
              font-size: 1rem;
            }
            .primary-btn:hover {
              background: #ff837d;
            }
          `}</style>
        </div>
      );
    }

    return this.props.children;
  }
}
