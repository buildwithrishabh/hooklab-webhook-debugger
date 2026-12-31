export function EndpointListSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-3" aria-busy="true" aria-label="Loading endpoints">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card-surface rounded-xl p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-2.5 flex-1">
              <div className="flex items-center gap-2">
                <div className="skeleton h-5 w-16 rounded-full" />
                <div className="skeleton h-4 w-44" />
                <div className="skeleton h-4 w-12" />
              </div>
              <div className="skeleton h-3 w-72 max-w-full" />
              <div className="flex items-center gap-2">
                <div className="skeleton h-7 w-80 max-w-full" />
                <div className="skeleton h-6 w-12" />
                <div className="skeleton h-6 w-14" />
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="space-y-1.5">
                <div className="skeleton h-3.5 w-20 ml-auto" />
                <div className="skeleton h-3 w-16 ml-auto" />
              </div>
              <div className="skeleton h-7 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EventStreamSkeleton({ count = 7 }) {
  return (
    <div className="divide-y divide-[#22252B]" aria-busy="true" aria-label="Loading events">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
          <div className="skeleton h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="skeleton h-4 w-12" />
                <div className="skeleton h-3.5 w-20" />
              </div>
              <div className="skeleton h-3 w-12" />
            </div>
            <div className="flex items-center gap-1.5">
              <div className="skeleton h-4 w-14" />
              <div className="skeleton h-4 w-20" />
              <div className="skeleton h-3 w-10 ml-auto" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function EventDetailSkeleton() {
  return (
    <div className="card-surface rounded-xl overflow-hidden" aria-busy="true" aria-label="Loading event details">
      <div className="border-b border-[#22252B] bg-[#14161B] px-4 py-3 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="skeleton h-5 w-12" />
            <div className="skeleton h-4 w-48" />
          </div>
          <div className="skeleton h-7 w-20" />
        </div>
        <div className="flex items-center gap-3">
          <div className="skeleton h-5 w-16" />
          <div className="skeleton h-5 w-20" />
          <div className="skeleton h-4 w-32" />
        </div>
      </div>
      <div className="flex items-center gap-2 border-b border-[#22252B] bg-[#0D0F12] px-3 py-2">
        <div className="skeleton h-6 w-14" />
        <div className="skeleton h-6 w-28" />
        <div className="skeleton h-6 w-20" />
        <div className="skeleton h-6 w-16" />
      </div>
      <div className="p-4 space-y-2">
        <div className="skeleton h-4 w-2/3" />
        <div className="skeleton h-4 w-1/2" />
        <div className="skeleton h-4 w-3/4" />
        <div className="skeleton h-4 w-1/3" />
        <div className="skeleton h-4 w-5/6" />
      </div>
    </div>
  );
}
