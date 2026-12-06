/** Placeholder shown for the split-second a page's code is still arriving. Same shapes as a page header and cards. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="grid gap-5">
      <div className="h-6 w-28 nexus-shimmer" />
      <div className="h-10 w-3/4 max-w-md nexus-shimmer" />
      <div className="h-4 w-1/2 max-w-sm nexus-shimmer" />
      <div className="mt-2 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-48 nexus-shimmer" />
        ))}
      </div>
    </div>
  );
}

/** Shimmering card placeholders while a section's first data arrives (instead of a "loading" sentence). */
export function LoadingCards({ count = 3, height = "h-40", className = "" }: { count?: number; height?: string; className?: string }) {
  return (
    <div aria-busy="true" aria-label="Loading" className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${height} nexus-shimmer`} />
      ))}
    </div>
  );
}
