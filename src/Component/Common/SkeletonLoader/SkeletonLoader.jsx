// Page skeleton shown during the first session check. Tailwind only (#9), so
// MUI isn't part of the first download. Same layout, sizes and breakpoints as
// the MUI version it replaces (MUI sm = 600px, md = 900px).
const Bone = ({ className = '', style }) => (
  <div className={`bg-[var(--text-primary)]/10 animate-pulse rounded ${className}`} style={style} />
);

const SkeletonLoader = () => (
  <div className="flex min-h-screen bg-[var(--bg-page)]" aria-label="Loading" role="status">
    {/* Sidebar — hidden on mobile */}
    <div className="hidden min-[600px]:flex w-[200px] min-[900px]:w-[220px] min-h-screen bg-[var(--surface-1)] border-r border-[var(--border)] p-4 flex-col gap-3 shrink-0">
      {/* Logo */}
      <Bone className="w-[80%] h-9 mb-4" />

      {/* Nav items */}
      <Bone className="w-[90%] h-[18px]" />
      <Bone className="w-[75%] h-[18px]" />
      <Bone className="w-[85%] h-[18px]" />
      <Bone className="w-[60%] h-[18px]" />
      <Bone className="w-[80%] h-[18px]" />

      {/* Bottom nav item */}
      <div className="mt-auto">
        <Bone className="w-[70%] h-[18px]" />
      </div>
    </div>

    {/* Main Content */}
    <div className="flex-1 p-4 min-[600px]:p-5 min-[900px]:p-6 flex flex-col gap-5">
      {/* Mobile: logo placeholder at top */}
      <Bone className="min-[600px]:hidden w-1/2 h-8 mb-2" />

      {/* Top stat cards — 1 column on mobile, 2 on small screens, 3 on desktop */}
      <div className="grid grid-cols-1 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 gap-3">
        <Bone className="h-20 rounded-lg" />
        <Bone className="h-20 rounded-lg" />
        <Bone className="hidden min-[600px]:block h-20 rounded-lg" />
      </div>

      {/* Chart area */}
      <Bone className="h-40 min-[600px]:h-[180px] min-[900px]:h-[200px] rounded-lg" />

      {/* List rows */}
      <div className="flex flex-col gap-[9.6px]">
        <Bone className="w-[30%] h-4" />
        <Bone className="h-11 rounded-lg" />
        <Bone className="h-11 rounded-lg" />
        <Bone className="h-11 rounded-lg" />
      </div>
    </div>
  </div>
);

export default SkeletonLoader;
