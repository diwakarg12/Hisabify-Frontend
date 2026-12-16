// Small Tailwind spinners used while a chunk loads (#9).
export const PageSpinner = ({ fullScreen = false }) => (
  <div
    className={`${fullScreen ? 'min-h-screen bg-[var(--bg-page)]' : 'min-h-[40vh]'} flex items-center justify-center`}
    aria-label="Loading"
    role="status"
  >
    <div className="w-8 h-8 rounded-full border-4 border-[#269685]/30 border-t-[#269685] animate-spin" />
  </div>
);

// Over the page while a dialog's code loads the first time it is opened.
export const DialogSpinner = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" aria-label="Loading" role="status">
    <div className="w-8 h-8 rounded-full border-4 border-white/40 border-t-white animate-spin" />
  </div>
);

export default PageSpinner;
