import React from 'react';
import { clearChunkReloadFlag } from '../../../helpers/lazyPage';

// Shown when part of the app can't be loaded even after the automatic reload
// (helpers/lazyPage.js), e.g. offline or a broken deploy.
export default class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // A new resetKey (e.g. another route) clears the error, so the next page
  // gets a fresh try.
  componentDidUpdate(prevProps) {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  componentDidCatch(error) {
    console.error('Could not load part of the app:', error);
  }

  handleReload = () => {
    clearChunkReloadFlag();
    window.location.reload();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 p-6 text-center" role="alert">
        <p className="text-base font-semibold text-[var(--text-primary,#1f2937)]">Couldn&apos;t load this page.</p>
        <p className="text-sm text-[var(--text-secondary,#6b7280)]">Check your connection, then reload.</p>
        <button
          type="button"
          onClick={this.handleReload}
          className="px-4 py-2 rounded-lg bg-[#269685] text-white font-semibold hover:bg-[#1F7A6C]"
        >
          Reload
        </button>
      </div>
    );
  }
}
