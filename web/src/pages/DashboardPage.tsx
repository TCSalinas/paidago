import { Bookmark, Flame, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { DashboardSkeleton } from "../components/Skeletons";
import { useApp } from "../lib/store";
import { computeStreak } from "../lib/storage";
import { useDocumentMeta } from "../lib/useDocumentMeta";

const DEMRE_SKILLS = [
  "Resolver problemas",
  "Modelar",
  "Representar",
  "Argumentar",
  "Mecanización",
];

export function DashboardPage() {
  const { manifest, manifestLoading, manifestError, state } = useApp();

  useDocumentMeta({
    title: "Tu progreso",
    description: "Revisa tus clases completadas, racha diaria y precisión por eje y habilidad DEMRE.",
    canonicalPath: "/progreso",
  });

  const streak = useMemo(() => computeStreak(state.activity), [state.activity]);
  const openErrors = useMemo(
    () => Object.values(state.errors).filter((e) => !e.resolved).length,
    [state.errors],
  );
  const completedLessons = useMemo(
    () => Object.values(state.progress).filter((p) => p.lessonCompleted).length,
    [state.progress],
  );
  const completedGuides = useMemo(
    () => Object.values(state.progress).filter((p) => p.guideCompleted).length,
    [state.progress],
  );

  const skillStats = useMemo(() => {
    const totals: Record<string, [number, number]> = {};
    for (const sk of DEMRE_SKILLS) totals[sk] = [0, 0];
    for (const att of state.attempts) {
      for (const [sk, [ok, tot]] of Object.entries(att.skillBreakdown || {})) {
        const cur = totals[sk] || [0, 0];
        totals[sk] = [cur[0] + ok, cur[1] + tot];
      }
    }
    return Object.entries(totals).filter(([, [, tot]]) => tot > 0);
  }, [state.attempts]);

  const bookmarks = Object.values(state.bookmarks);

  if (manifestLoading) return <DashboardSkeleton />;
  if (manifestError || !manifest) {
    return (
      <div className="card-surface mx-auto max-w-lg p-6 text-center">
        <p className="font-semibold text-[var(--sem-alert)]">No pudimos cargar tu progreso</p>
        <p className="mt-1 text-[14px] text-[var(--text-muted)]">{manifestError}</p>
      </div>
    );
  }

  const publishedTotal = manifest.summary.publishedModules;

  return (
    <div className="space-y-8">
      <h1 className="font-display text-[clamp(1.75rem,3.6vw,2.4rem)] font-bold text-[var(--text-primary)]">
        Tu progreso
      </h1>

      {/* Franja limpia sin 4 cajas repetidas */}
      <section className="grid grid-cols-2 gap-y-5 border-y border-[var(--border-subtle)] py-5 sm:grid-cols-4">
        <div>
          <p className="text-[13px] text-[var(--text-muted)]">Clases</p>
          <p className="mt-0.5 font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            {completedLessons}
            <span className="text-[14px] font-normal text-[var(--text-muted)]">/{publishedTotal}</span>
          </p>
        </div>
        <div>
          <p className="text-[13px] text-[var(--text-muted)]">Guías</p>
          <p className="mt-0.5 font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            {completedGuides}
          </p>
        </div>
        <div>
          <p className="text-[13px] text-[var(--text-muted)]">Racha</p>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            <Flame size={18} strokeWidth={1.75} className="text-[var(--text-muted)]" />
            {streak} {streak === 1 ? "día" : "días"}
          </p>
        </div>
        <Link to="/repaso" className="group inline-block">
          <p className="text-[13px] text-[var(--text-muted)]">Errores</p>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)] group-hover:underline">
            <RotateCcw size={17} strokeWidth={1.75} className="text-[var(--sem-alert)]" />
            {openErrors}
          </p>
        </Link>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-surface space-y-4 p-5">
          <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
            Por nivel
          </h2>
          <div className="space-y-3">
            {manifest.tracks
              .filter((t) => manifest.modules.some((m) => m.trackId === t.id && m.status === "published"))
              .map((t) => {
                const pub = manifest.modules.filter((m) => m.trackId === t.id && m.status === "published");
                const done = pub.filter(
                  (m) => state.progress[m.id]?.lessonCompleted || state.progress[m.id]?.guideCompleted,
                ).length;
                const pct = pub.length > 0 ? Math.round((done / pub.length) * 100) : 0;
                return (
                  <div key={t.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[14px]">
                      <Link
                        to={`/ruta/${t.id}`}
                        className="inline-flex min-h-[44px] items-center font-medium text-[var(--text-primary)] hover:underline md:min-h-0"
                      >
                        {t.name}
                      </Link>
                      <span className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
                        {done}/{pub.length} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                      <div className="progress-bar-fill rounded-full bg-[var(--text-primary)]" style={{ transform: `scaleX(${pct / 100})` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        <div className="card-surface space-y-4 p-5">
          <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
            Por eje
          </h2>
          <div className="space-y-3">
            {manifest.axes.map((ax) => {
              const pub = manifest.modules.filter((m) => m.axisId === ax.id && m.status === "published");
              const done = pub.filter(
                (m) => state.progress[m.id]?.lessonCompleted || state.progress[m.id]?.guideCompleted,
              ).length;
              const pct = pub.length > 0 ? Math.round((done / pub.length) * 100) : 0;
              return (
                <div key={ax.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="font-medium text-[var(--text-primary)]">{ax.name}</span>
                    <span className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
                      {done}/{pub.length} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                    <div className="h-full rounded-full bg-[var(--text-primary)] transition-[width] duration-300" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="card-surface space-y-4 p-5">
        <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
          Habilidades DEMRE
        </h2>
        {skillStats.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14.5px] text-[var(--text-muted)]">
              Entrega una guía para ver tu precisión por habilidad.
            </p>
            <Link to="/ruta/paes-m1" className="btn-secondary min-h-[44px] text-[13.5px] md:min-h-[38px]">
              Ir a PAES M1
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {skillStats.map(([skill, [ok, tot]]) => {
              const pct = Math.round((ok / tot) * 100);
              return (
                <div key={skill} className="space-y-1">
                  <div className="flex justify-between text-[14px]">
                    <span className="font-medium text-[var(--text-primary)]">{skill}</span>
                    <span className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
                      {ok}/{tot} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                    <div
                      className="progress-bar-fill rounded-full"
                      style={{
                        transform: `scaleX(${pct / 100})`,
                        backgroundColor: pct >= 70 ? "var(--sem-tip)" : pct >= 45 ? "var(--sem-bridge)" : "var(--sem-alert)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-surface space-y-3 p-5">
          <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
            Recientes
          </h2>
          {state.attempts.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">Sin entregas todavía.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {state.attempts.slice(0, 8).map((att) => {
                const meta = manifest.modules.find((m) => m.id === att.moduleId);
                return (
                  <li key={att.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <Link
                        to={`/practica/${att.moduleId}`}
                        className="flex min-h-[44px] items-center truncate text-[14.5px] font-medium text-[var(--text-primary)] hover:underline md:min-h-0"
                      >
                        {meta?.title || att.moduleId}
                      </Link>
                      <p className="text-[12.5px] text-[var(--text-muted)]">
                        {att.mode === "simulacro" ? "Simulacro" : "Práctica"} ·{" "}
                        {new Date(att.completedAt).toLocaleDateString("es-CL")}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-[13.5px] font-semibold text-[var(--text-primary)]">
                      {att.scorePct}% ({att.correctCount}/{att.totalQuestions})
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card-surface space-y-3 p-5">
          <h2 className="flex items-center gap-2 font-display text-[18px] font-bold text-[var(--text-primary)]">
            <Bookmark size={16} strokeWidth={1.75} />
            Guardados
          </h2>
          {bookmarks.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">
              Sin clases ni preguntas guardadas.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {bookmarks.slice(0, 10).map((bm) => (
                <li key={bm.itemKey} className="flex items-center justify-between gap-3 py-2.5">
                  <Link
                    to={bm.itemType === "lesson" ? `/clase/${bm.moduleId}` : `/practica/${bm.moduleId}`}
                    className="inline-flex min-h-[44px] min-w-0 items-center truncate text-[14.5px] font-medium text-[var(--text-primary)] hover:underline md:min-h-0"
                  >
                    {bm.label}
                  </Link>
                  <span className="shrink-0 text-[12px] text-[var(--text-muted)]">
                    {bm.itemType === "lesson" ? "Clase" : "Pregunta"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
