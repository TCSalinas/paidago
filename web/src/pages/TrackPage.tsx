import clsx from "clsx";
import {
  BookOpen,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  PenLine,
  Timer,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PaesReformCard } from "../components/PaesReformCard";
import { TrackSkeleton } from "../components/Skeletons";
import {
  formatModuleDisplayLabel,
  getCleanTrackDescription,
  getModuleStepState,
  getNextRecommendedModule,
} from "../lib/learningPath";
import { useApp } from "../lib/store";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import type { AxisId, ManifestModule } from "../types/content";

export function TrackPage() {
  const { trackId } = useParams<{ trackId: string }>();
  const { manifest, manifestLoading, state, isAdmin, getModuleMeta } = useApp();
  const [selectedAxis, setSelectedAxis] = useState<AxisId | "all">("all");
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    setSelectedAxis("all");
  }, [trackId]);

  useEffect(() => {
    if (manifestLoading) return;
    const strip = tabStripRef.current;
    const active = activeTabRef.current;
    if (!strip || !active) return;
    const targetLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: "auto" });
  }, [trackId, manifestLoading]);

  const track = useMemo(
    () => manifest?.tracks.find((t) => t.id === trackId),
    [manifest, trackId],
  );

  useDocumentMeta({
    title: track ? track.fullName : undefined,
    description: track ? getCleanTrackDescription(track) : undefined,
    canonicalPath: track ? `/ruta/${track.id}` : undefined,
  });

  const trackModules = useMemo(
    () =>
      (manifest?.modules || [])
        .filter((m) => m.trackId === trackId)
        .sort((a, b) => a.order - b.order),
    [manifest, trackId],
  );

  const nextRecommended = useMemo(
    () =>
      manifest && trackId
        ? getNextRecommendedModule(manifest, trackId, state.progress)
        : null,
    [manifest, trackId, state.progress],
  );

  const filtered = useMemo(() => {
    if (selectedAxis === "all") return trackModules;
    return trackModules.filter((m) => m.axisId === selectedAxis);
  }, [trackModules, selectedAxis]);

  const regularModules = useMemo(
    () => filtered.filter((m) => m.kind === "module"),
    [filtered],
  );
  const specialModules = useMemo(
    () => filtered.filter((m) => m.kind !== "module"),
    [filtered],
  );

  if (manifestLoading) return <TrackSkeleton />;
  if (!manifest || !track) {
    return (
      <div className="card-surface p-8 text-center">
        <p className="font-display text-[20px] font-bold">Ruta no encontrada</p>
        <Link to="/" className="btn-secondary mt-4 inline-flex">
          Volver al inicio
        </Link>
      </div>
    );
  }

  const publishedCount = trackModules.filter((m) => m.status === "published").length;
  const completedCount = trackModules.filter(
    (m) => m.status === "published" && getModuleStepState(m, state.progress[m.id]).fullDone,
  ).length;
  const pct = publishedCount > 0 ? Math.round((completedCount / publishedCount) * 100) : 0;

  const axisName = (id: AxisId) => manifest.axes.find((a) => a.id === id)?.shortName || id;

  const renderTimelineRow = (mod: ManifestModule, idx: number, total: number) => {
    const prog = state.progress[mod.id];
    const isComingSoon = mod.status !== "published";
    const stepState = getModuleStepState(mod, prog);
    const isNext = !isComingSoon && nextRecommended && !nextRecommended.allCompleted && nextRecommended.mod.id === mod.id;
    const isLast = idx === total - 1;
    const relatedPublished = (mod.relatedModules || [])
      .map((id) => getModuleMeta(id))
      .filter((m): m is ManifestModule => Boolean(m && m.status === "published"));

    return (
      <li key={mod.id} className="relative flex gap-3.5 sm:gap-4">
        {/* Nodo vertical de la secuencia de clases */}
        <div className="relative flex w-8 shrink-0 justify-center pt-4">
          {!isLast && <span aria-hidden="true" className="study-rail-line" />}
          <span
            aria-hidden="true"
            className={clsx(
              "relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border font-mono-tabular text-[12.5px] font-semibold",
              isComingSoon
                ? "border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                : stepState.fullDone
                  ? "border-[var(--sem-tip)] bg-[var(--sem-tip)] text-[var(--sem-tip-on)]"
                  : isNext
                    ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
            )}
          >
            {!isComingSoon && stepState.fullDone ? (
              <Check size={15} strokeWidth={2.2} />
            ) : (
              idx + 1
            )}
          </span>
        </div>

        {/* Tarjeta horizontal del módulo con secuencia Teoría → Ejercicios */}
        <article
          className={clsx(
            "card-surface min-w-0 flex-1 p-5",
            isComingSoon && "bg-[var(--bg-surface-subtle)]/50",
            isNext && "border-[var(--border-strong)]",
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {formatModuleDisplayLabel(mod)}
                </span>
                <span>·</span>
                <span>{axisName(mod.axisId)}</span>
                {isNext && (
                  <span className="font-semibold text-[var(--text-primary)]">
                    · Siguiente
                  </span>
                )}
                {isComingSoon && (
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} strokeWidth={1.75} />
                    En preparación
                  </span>
                )}
              </div>

              <h3 className="font-display text-[18.5px] font-bold text-[var(--text-primary)]">
                {mod.title}
              </h3>
              <p className="text-[14px] leading-[1.5] text-[var(--text-muted)]">
                {mod.subtitle}
              </p>
            </div>

            {!isComingSoon && mod.estimatedMinutes && (
              <span className="shrink-0 font-mono-tabular text-[12px] text-[var(--text-muted)]">
                ~{mod.estimatedMinutes} min
              </span>
            )}
          </div>

          {/* Módulos futuros: puentes directos sin cajas anidadas */}
          {isComingSoon && relatedPublished.length > 0 && (
            <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
              <p className="mb-1.5 text-[12.5px] font-medium text-[var(--text-muted)]">
                Disponible en PAES:
              </p>
              <div className="flex flex-wrap gap-x-3.5 gap-y-1.5">
                {relatedPublished.map((rel) => (
                  <Link
                    key={rel.id}
                    to={rel.hasLesson ? `/clase/${rel.id}` : `/practica/${rel.id}`}
                    className="-my-1.5 inline-flex min-h-[44px] items-center text-[13px] font-medium text-[var(--accent-soft-text)] underline underline-offset-4 md:my-0 md:min-h-0"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {manifest.tracks.find((t) => t.id === rel.trackId)?.shortLabel} {rel.code} — {rel.title}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Secuencia natural: 1. Teoría → 2. Ejercicios */}
          {(!isComingSoon || isAdmin) && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3.5">
              {!isComingSoon && mod.hasLesson && (
                <Link
                  to={`/clase/${mod.id}`}
                  className={clsx(
                    "pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border px-4 py-2 text-[13.5px] font-medium md:min-h-[38px]",
                    prog?.lessonCompleted
                      ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]",
                  )}
                >
                  {prog?.lessonCompleted ? (
                    <Check size={14} strokeWidth={2} />
                  ) : (
                    <BookOpen size={14} strokeWidth={1.75} />
                  )}
                  <span>{prog?.lessonCompleted ? "1. Teoría lista" : "1. Teoría"}</span>
                </Link>
              )}

              {!isComingSoon && mod.hasLesson && mod.hasPractice && (
                <ChevronRight
                  size={15}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="hidden shrink-0 text-[var(--text-muted)] sm:inline"
                />
              )}

              {!isComingSoon && mod.hasPractice && (
                <Link
                  to={`/practica/${mod.id}`}
                  className={clsx(
                    "pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border px-4 py-2 text-[13.5px] font-medium md:min-h-[38px]",
                    prog?.guideCompleted
                      ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]",
                  )}
                >
                  {prog?.guideCompleted ? (
                    <Check size={14} strokeWidth={2} />
                  ) : (
                    <ClipboardList size={14} strokeWidth={1.75} />
                  )}
                  <span>
                    {mod.hasLesson ? "2. " : ""}
                    Ejercicios ({mod.stats.questionCount})
                    {prog?.bestScorePct != null ? ` · ${Math.round(prog.bestScorePct)}%` : ""}
                  </span>
                </Link>
              )}

              {isAdmin && (
                <Link
                  to={`/admin/clases/${mod.id}`}
                  className="pressable ml-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:min-h-[38px]"
                >
                  <PenLine size={13.5} strokeWidth={1.75} />
                  <span>Editar clase</span>
                </Link>
              )}
            </div>
          )}
        </article>
      </li>
    );
  };

  const renderSpecialCard = (mod: ManifestModule) => {
    const prog = state.progress[mod.id];
    return (
      <article key={mod.id} className="card-surface flex flex-col justify-between p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
              {formatModuleDisplayLabel(mod)}
            </span>
            {prog?.bestScorePct != null && (
              <span className="font-mono-tabular text-[12.5px] font-medium text-[var(--sem-tip)]">
                Mejor: {Math.round(prog.bestScorePct)}%
              </span>
            )}
          </div>
          <h3 className="font-display pt-0.5 text-[18.5px] font-bold text-[var(--text-primary)]">
            {mod.title}
          </h3>
          <p className="text-[14px] text-[var(--text-muted)]">{mod.subtitle}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3.5">
          {mod.hasLesson && (
            <Link to={`/clase/${mod.id}`} className="btn-secondary flex-1 sm:flex-none">
              <BookOpen size={15} strokeWidth={1.75} />
              Repaso
            </Link>
          )}
          {mod.hasPractice && (
            <Link to={`/practica/${mod.id}`} className="btn-secondary flex-1 sm:flex-none">
              {mod.kind === "simulacro" ? (
                <Timer size={15} strokeWidth={1.75} />
              ) : (
                <ClipboardList size={15} strokeWidth={1.75} />
              )}
              {mod.kind === "simulacro"
                ? `Simulacro (${mod.stats.questionCount})`
                : `Practicar (${mod.stats.questionCount})`}
            </Link>
          )}
          {isAdmin && (
            <Link to={`/admin/clases/${mod.id}`} className="btn-secondary flex-1 sm:flex-none">
              <PenLine size={14} strokeWidth={1.75} />
              Editar clase
            </Link>
          )}
        </div>
      </article>
    );
  };

  const nextStepMeta =
    nextRecommended &&
    getModuleStepState(nextRecommended.mod, state.progress[nextRecommended.mod.id]);

  return (
    <div className="space-y-6">
      {/* Pestañas de ruta */}
      <div
        ref={tabStripRef}
        className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {manifest.tracks.map((t) => (
          <Link
            key={t.id}
            ref={t.id === track.id ? activeTabRef : undefined}
            to={`/ruta/${t.id}`}
            aria-current={t.id === track.id ? "page" : undefined}
            className={clsx(
              "pressable inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-[14px] font-medium md:h-9",
              t.id === track.id
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {t.name}
          </Link>
        ))}
      </div>

      {/* Cabecera + CTA directo al siguiente paso */}
      <section className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <h1 className="font-display text-[clamp(1.75rem,3.6vw,2.4rem)] font-bold text-[var(--text-primary)]">
            {track.fullName}
          </h1>
          <p className="max-w-xl text-[15px] text-[var(--text-muted)]">
            {getCleanTrackDescription(track)}
          </p>
          {publishedCount > 0 && (
            <div className="flex max-w-sm items-center gap-3 pt-0.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                <div
                  className="progress-bar-fill rounded-full bg-[var(--text-primary)]"
                  style={{ transform: `scaleX(${pct / 100})` }}
                />
              </div>
              <span className="font-mono-tabular text-[12.5px] font-medium text-[var(--text-primary)]">
                {completedCount}/{publishedCount} ({pct}%)
              </span>
            </div>
          )}
        </div>

        {nextRecommended && nextStepMeta && selectedAxis === "all" && (
          <Link to={nextStepMeta.nextRoute} className="btn-primary shrink-0 self-start sm:self-end">
            {nextRecommended.allCompleted
              ? "Repasar ruta"
              : nextStepMeta.nextActionLabel}
          </Link>
        )}
      </section>

      {/* Ficha sobria PAES Admisión 2027 vs Reforma Admisión 2028 */}
      <PaesReformCard trackId={track.id} />

      {/* Filtro por eje */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={selectedAxis === "all"}
          onClick={() => setSelectedAxis("all")}
          className={clsx(
            "pressable h-11 rounded-[var(--radius-control)] border px-4 text-[13.5px] font-medium md:h-9",
            selectedAxis === "all"
              ? "border-[var(--text-primary)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
              : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          Todos
        </button>
        {manifest.axes.map((ax) => (
          <button
            key={ax.id}
            type="button"
            aria-pressed={selectedAxis === ax.id}
            onClick={() => setSelectedAxis(ax.id)}
            className={clsx(
              "pressable h-11 rounded-[var(--radius-control)] border px-4 text-[13.5px] font-medium md:h-9",
              selectedAxis === ax.id
                ? "border-[var(--text-primary)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            {ax.shortName}
          </button>
        ))}
      </div>

      {/* Hilo secuencial de clases */}
      <section className="space-y-3.5">
        <h2 className="font-display text-[19px] font-bold text-[var(--text-primary)]">
          {publishedCount > 0 ? "Secuencia de clases" : "Unidades"}
        </h2>
        {regularModules.length === 0 ? (
          <p className="text-[14.5px] text-[var(--text-muted)]">
            Sin módulos en este eje.
          </p>
        ) : (
          <ol className="space-y-3.5">
            {regularModules.map((mod, idx) =>
              renderTimelineRow(mod, idx, regularModules.length),
            )}
          </ol>
        )}
      </section>

      {specialModules.length > 0 && (
        <section className="space-y-3.5 pt-2">
          <h2 className="font-display text-[19px] font-bold text-[var(--text-primary)]">
            Simulacros y repaso
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {specialModules.map(renderSpecialCard)}
          </div>
        </section>
      )}
    </div>
  );
}
