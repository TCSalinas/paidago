export function HomeSkeleton() {
  return (
    <div className="space-y-8 py-2">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-2">
          <div className="skeleton h-9 w-56" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
        <div className="skeleton h-11 w-40 rounded-[6px]" />
      </div>
      <div className="space-y-3">
        <div className="skeleton h-6 w-24" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="skeleton h-36 w-full rounded-[10px]" />
          <div className="skeleton h-36 w-full rounded-[10px]" />
        </div>
      </div>
      <div className="space-y-3">
        <div className="skeleton h-6 w-40" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-28 w-full rounded-[10px]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function LessonSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 py-4 lg:grid-cols-[1fr_240px]">
      <div className="space-y-5">
        <div className="skeleton h-4 w-36" />
        <div className="skeleton h-10 w-4/5" />
        <div className="skeleton h-5 w-2/3" />
        <div className="skeleton h-28 w-full rounded-[10px]" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-11/12" />
        <div className="skeleton h-48 w-full rounded-[10px]" />
      </div>
      <div className="hidden space-y-3 lg:block">
        <div className="skeleton h-4 w-28" />
        <div className="skeleton h-3 w-full" />
        <div className="skeleton h-3 w-5/6" />
        <div className="skeleton h-3 w-4/6" />
      </div>
    </div>
  );
}

export function TrackSkeleton() {
  return (
    <div className="space-y-6 py-2">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-10 w-24 shrink-0" />
        ))}
      </div>
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div className="skeleton h-9 w-2/3 max-w-md" />
        <div className="skeleton h-4 w-full max-w-md" />
        <div className="skeleton h-2 w-56" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-44 w-full rounded-[10px]" />
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8 py-2">
      <div className="skeleton h-9 w-44" />
      <div className="grid grid-cols-2 gap-4 border-y border-[var(--border-subtle)] py-5 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="skeleton h-3.5 w-20" />
            <div className="skeleton h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="skeleton h-52 w-full rounded-[10px]" />
        <div className="skeleton h-52 w-full rounded-[10px]" />
      </div>
    </div>
  );
}

export function PracticeSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 py-2">
      <div className="skeleton h-10 w-full" />
      <div className="skeleton h-44 w-full rounded-[10px]" />
      <div className="grid grid-cols-1 gap-2.5">
        <div className="skeleton h-13 w-full rounded-[8px]" />
        <div className="skeleton h-13 w-full rounded-[8px]" />
        <div className="skeleton h-13 w-full rounded-[8px]" />
        <div className="skeleton h-13 w-full rounded-[8px]" />
      </div>
    </div>
  );
}

export function ErrorBankSkeleton() {
  return (
    <div className="space-y-6 py-2">
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <div className="skeleton h-9 w-52" />
      </div>
      <div className="flex flex-wrap justify-between gap-3">
        <div className="flex gap-2">
          <div className="skeleton h-10 w-20 rounded-[6px]" />
          <div className="skeleton h-10 w-24 rounded-[6px]" />
        </div>
        <div className="skeleton h-10 w-40 rounded-[6px]" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton h-20 w-full rounded-[10px]" />
        ))}
      </div>
    </div>
  );
}
