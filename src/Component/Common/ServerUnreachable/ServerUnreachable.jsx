import { useDispatch } from 'react-redux';
import { FaWifi } from 'react-icons/fa';
import { checkAuth } from '../../../redux/authSlice';

// Shown instead of a protected page when the first session check couldn't
// reach the server. The session may still be valid, so the user isn't sent to
// /login; Retry runs the check again.
const ServerUnreachable = () => {
  const dispatch = useDispatch();

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] p-6">
      <div className="w-full max-w-sm bg-[var(--surface-1)] rounded-2xl shadow-lg border border-[var(--border)] p-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-full bg-[var(--warning-bg)] text-[var(--warning)] flex items-center justify-center mb-4">
          <FaWifi className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-bold text-[var(--text-primary)]">Can't reach Hisabify</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Check your internet connection. You are still logged in.
        </p>
        <button
          type="button"
          onClick={() => dispatch(checkAuth())}
          className="mt-5 w-full rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-sm font-semibold py-2.5 transition-colors"
        >
          Retry
        </button>
      </div>
    </div>
  );
};

export default ServerUnreachable;
