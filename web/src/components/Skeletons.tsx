export function HomeSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-12 py-2">
      <span className="sr-only">Cargando inicio…</span>
      <div className="flex flex-col items-center space-y-5 py-6 sm:py-12">
        <div className="skeleton h-11 w-80 max-w-full rounded-full" />
        <div className="skeleton h-4 w-48 rounded-full" />
        <div className="skeleton h-12 w-full max-w-md rounded-[16px]" />
        <div className="skeleton h-5 w-full max-w-sm rounded-[12px]" />
        <div className="skeleton h-12 w-48 rounded-full" />
        <div className="skeleton h-1.5 w-64 rounded-full" />
      </div>
      <div className="space-y-4 border-t border-[var(--border-subtle)] pt-10">
        <div className="skeleton h-6 w-24 rounded-[10px]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="skeleton h-40 w-full rounded-[16px]" />
          <div className="skeleton h-40 w-full rounded-[16px]" />
        </div>
      </div>
      <div className="space-y-4">
        <div className="skeleton h-6 w-40 rounded-[10px]" />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-32 w-full rounded-[16px]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function LessonSkeleton() {
  return (
    <div role="status" aria-busy="true" className="grid grid-cols-1 gap-10 py-4 lg:grid-cols-[1fr_220px]">
      <span className="sr-only">Cargando clase…</span>
      <div className="mx-auto w-full max-w-[66ch] space-y-5">
        <div className="skeleton h-4 w-36 rounded-full" />
        <div className="skeleton h-10 w-4/5 rounded-[14px]" />
        <div className="skeleton h-5 w-2/3 rounded-[10px]" />
        <div className="skeleton h-28 w-full rounded-[16px]" />
        <div className="skeleton h-4 w-full rounded-[8px]" />
        <div className="skeleton h-4 w-11/12 rounded-[8px]" />
        <div className="skeleton h-48 w-full rounded-[16px]" />
      </div>
      <div className="hidden space-y-3 lg:block">
        <div className="skeleton h-4 w-24 rounded-full" />
        <div className="skeleton h-7 w-full rounded-[10px]" />
        <div className="skeleton h-7 w-5/6 rounded-[10px]" />
        <div className="skeleton h-7 w-4/6 rounded-[10px]" />
      </div>
    </div>
  );
}

export function TrackSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6 py-2">
      <span className="sr-only">Cargando ruta…</span>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-10 w-24 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
        <div className="skeleton h-9 w-2/3 max-w-md rounded-[12px]" />
        <div className="skeleton h-4 w-full max-w-md rounded-[8px]" />
        <div className="skeleton h-1.5 w-56 rounded-full" />
      </div>
      <div className="space-y-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton h-36 w-full rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-8 py-2">
      <span className="sr-only">Cargando progreso…</span>
      <div className="skeleton h-9 w-44 rounded-[12px]" />
      <div className="grid grid-cols-2 gap-4 border-y border-[var(--border-subtle)] py-5 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="skeleton h-3.5 w-20 rounded-full" />
            <div className="skeleton h-7 w-16 rounded-[10px]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="skeleton h-52 w-full rounded-[16px]" />
        <div className="skeleton h-52 w-full rounded-[16px]" />
      </div>
    </div>
  );
}

export function PracticeSkeleton() {
  return (
    <div role="status" aria-busy="true" className="mx-auto max-w-[760px] space-y-5 py-2">
      <span className="sr-only">Cargando ejercicios…</span>
      <div className="skeleton h-10 w-full rounded-full" />
      <div className="skeleton h-1 w-full rounded-full" />
      <div className="skeleton h-44 w-full rounded-[20px]" />
      <div className="grid grid-cols-1 gap-2.5">
        <div className="skeleton h-14 w-full rounded-[14px]" />
        <div className="skeleton h-14 w-full rounded-[14px]" />
        <div className="skeleton h-14 w-full rounded-[14px]" />
        <div className="skeleton h-14 w-full rounded-[14px]" />
      </div>
    </div>
  );
}

export function ErrorBankSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6 py-2">
      <span className="sr-only">Cargando repaso de errores…</span>
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <div className="skeleton h-9 w-52 rounded-[12px]" />
      </div>
      <div className="flex flex-wrap justify-between gap-3">
        <div className="flex gap-2">
          <div className="skeleton h-10 w-20 rounded-full" />
          <div className="skeleton h-10 w-24 rounded-full" />
        </div>
        <div className="skeleton h-10 w-40 rounded-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton h-20 w-full rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}
