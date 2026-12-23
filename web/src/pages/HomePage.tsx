import clsx from "clsx";
import { BookOpen, Check, ChevronRight, ClipboardList, Clock } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { HomeSkeleton } from "../components/Skeletons";
import { getModuleStepState, getNextRecommendedModule } from "../lib/learningPath";
import { useApp } from "../lib/store";
import { computeStreak } from "../lib/storage";

export function HomePage() {
  const { manifest, manifestLoading, manifestError, state } = useApp();

  const streak = useMemo(() => computeStreak(state.activity), [state.activity]);
  const openErrors = useMemo(
    () => Object.values(state.errors).filter((e) => !e.resolved).length,
    [state.errors],
  );
  const completedLessons = useMemo(
    () => Object.values(state.progress).filter((p) => p.lessonCompleted).length,
    [state.progress],
  );

  const featuredModule = useMemo(() => {
    if (!manifest) return null;
    if (state.lastVisited) {
      const found = manifest.modules.find(
        (m) => m.id === state.lastVisited?.moduleId && m.status === "published",
      );
      if (found) {
        const done = getModuleStepState(found, state.progress[found.id]).fullDone;
        return { mod: found, isResume: true, isCompleted: done };
      }
    }
    const rec = getNextRecommendedModule(manifest, "paes-m1", state.progress);
    return rec ? { mod: rec.mod, isResume: false, isCompleted: rec.allCompleted } : null;
  }, [manifest, state.lastVisited, state.progress]);

  if (manifestLoading) return <HomeSkeleton />;
  if (manifestError || !manifest) {
    return (
      <div className="card-surface mx-auto max-w-lg p-6 text-center">
        <p className="font-semibold text-[var(--sem-alert)]">No pudimos cargar los cursos</p>
        <p className="mt-1 text-[14px] text-[var(--text-muted)]">{manifestError}</p>
      </div>
    );
  }

  const paesTracks = manifest.tracks.filter((t) => t.category === "paes");
  const mediaTracks = manifest.tracks.filter((t) => t.category === "media");

  const trackStats = (trackId: string) => {
    const mods = manifest.modules.filter((m) => m.trackId === trackId);
    const pub = mods.filter((m) => m.status === "published");
    const done = pub.filter(
      (m) => getModuleStepState(m, state.progress[m.id]).fullDone,
    ).length;
    const questions = pub.reduce((acc, m) => acc + m.stats.questionCount, 0);
    const rec = getNextRecommendedModule(manifest, trackId, state.progress);
    return { total: mods.length, published: pub.length, done, questions, nextMod: rec && !rec.allCompleted ? rec.mod : null };
  };

  const hasActivity = completedLessons > 0 || state.attempts.length > 0 || openErrors > 0;
  const featMod = featuredModule?.mod;
  const featTrack = featMod ? manifest.tracks.find((t) => t.id === featMod.trackId) : undefined;
  const featProg = featMod ? state.progress[featMod.id] : undefined;
  const featSteps = featMod ? getModuleStepState(featMod, featProg) : null;

  return (
    <div className="space-y-10">
      {/* Split editorial + tarjeta viva "Tu siguiente paso" */}
      <section className="grid grid-cols-1 gap-6 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-10">
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="font-display text-[clamp(1.9rem,4vw,2.65rem)] font-bold text-[var(--text-primary)]">
              Estudia Matemática paso a paso
            </h1>
            <p className="max-w-[46ch] text-[15.5px] leading-[1.55] text-[var(--text-muted)]">
              {manifest.summary.publishedModules} módulos y {manifest.summary.totalQuestions} ejercicios con solucionario. Cada clase sigue un orden claro: teoría, ejemplos y práctica.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 pt-1">
            {featMod && featSteps ? (
              <Link to={featSteps.nextRoute} className="btn-primary max-w-full">
                <BookOpen size={16} strokeWidth={1.75} className="shrink-0" />
                <span className="truncate">
                  {featuredModule?.isResume ? "Seguir estudiando" : "Empezar PAES M1"}
                </span>
              </Link>
            ) : (
              <Link to="/ruta/paes-m1" className="btn-primary">
                Empezar PAES M1
              </Link>
            )}
            <a href="#rutas" className="btn-secondary">
              Ver rutas
            </a>
          </div>

          {hasActivity && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-[13.5px] text-[var(--text-muted)]">
              <span>
                <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {completedLessons}
                </strong>{" "}
                {completedLessons === 1 ? "clase" : "clases"}
              </span>
              <span>
                <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {state.attempts.length}
                </strong>{" "}
                {state.attempts.length === 1 ? "guía" : "guías"}
              </span>
              <span>
                <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {streak}
                </strong>{" "}
                {streak === 1 ? "día" : "días"}
              </span>
              {openErrors > 0 && (
                <Link
                  to="/repaso"
                  className="-my-2 inline-flex min-h-[44px] items-center font-medium text-[var(--accent-soft-text)] underline underline-offset-4 md:my-0 md:min-h-0"
                >
                  {openErrors} {openErrors === 1 ? "error para repasar" : "errores para repasar"}
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Tarjeta viva: hilo real de la clase activa */}
        {featMod && featSteps && (
          <aside
            aria-label="Tu siguiente paso"
            className="card-surface p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tabular text-[12px] font-semibold text-[var(--text-muted)]">
                {featTrack?.shortLabel} · {featMod.code}
              </span>
              <span className="text-[12.5px] font-medium text-[var(--text-muted)]">
                {featuredModule?.isCompleted
                  ? "Completada"
                  : featuredModule?.isResume
                    ? "En curso"
                    : "Primera clase"}
              </span>
            </div>

            <h2 className="mt-2 font-display text-[20px] font-bold text-[var(--text-primary)]">
              {featMod.title}
            </h2>
            <p className="mt-1 text-[14px] leading-[1.5] text-[var(--text-muted)]">
              {featMod.subtitle}
            </p>

            {/* Hilo de 2 pasos plano dentro de la tarjeta (cero borde anidado) */}
            <div className="mt-4 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {featMod.hasLesson && (
                <Link
                  to={`/clase/${featMod.id}`}
                  className="pressable -mx-2 flex min-h-[48px] items-center justify-between gap-3 rounded-[6px] px-2 py-2.5 hover:bg-[var(--bg-surface-subtle)]/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={clsx(
                        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono-tabular text-[11.5px] font-semibold",
                        featProg?.lessonCompleted
                          ? "border-[var(--sem-tip)] bg-[var(--sem-tip)] text-[var(--sem-tip-on)]"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
                      )}
                    >
                      {featProg?.lessonCompleted ? <Check size={13} strokeWidth={2.2} /> : "1"}
                    </span>
                    <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                      Teoría y ejemplos
                    </span>
                  </div>
                  <span className="shrink-0 text-[12.5px] text-[var(--text-muted)]">
                    {featProg?.lessonCompleted ? "Completada" : "Leer"}
                  </span>
                </Link>
              )}

              {featMod.hasPractice && (
                <Link
                  to={`/practica/${featMod.id}`}
                  className="pressable -mx-2 flex min-h-[48px] items-center justify-between gap-3 rounded-[6px] px-2 py-2.5 hover:bg-[var(--bg-surface-subtle)]/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={clsx(
                        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono-tabular text-[11.5px] font-semibold",
                        featProg?.guideCompleted
                          ? "border-[var(--sem-tip)] bg-[var(--sem-tip)] text-[var(--sem-tip-on)]"
                          : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
                      )}
                    >
                      {featProg?.guideCompleted ? (
                        <Check size={13} strokeWidth={2.2} />
                      ) : (
                        featMod.hasLesson ? "2" : <ClipboardList size={12} strokeWidth={1.75} />
                      )}
                    </span>
                    <span className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                      {featMod.kind === "simulacro"
                        ? "Simulacro"
                        : `${featMod.stats.questionCount} ejercicios`}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
                    {featProg?.bestScorePct != null
                      ? `${Math.round(featProg.bestScorePct)}%`
                      : "Practicar"}
                  </span>
                </Link>
              )}
            </div>
          </aside>
        )}
      </section>

      {/* PAES */}
      <section id="rutas" className="scroll-mt-20 space-y-4">
        <h2 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
          PAES
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {paesTracks.map((track) => {
            const st = trackStats(track.id);
            const pct = st.published > 0 ? Math.round((st.done / st.published) * 100) : 0;
            return (
              <Link
                key={track.id}
                to={`/ruta/${track.id}`}
                className="card-surface card-interactive flex flex-col justify-between p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
                      {track.shortLabel}
                    </span>
                    <span className="font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
                      {st.published} módulos · {st.questions} ejercicios
                    </span>
                  </div>
                  <h3 className="font-display pt-1 text-[20px] font-bold text-[var(--text-primary)]">
                    {track.fullName}
                  </h3>
                  <p className="text-[14px] text-[var(--text-muted)]">
                    {track.description}
                  </p>
                </div>

                <div className="mt-5 space-y-2">
                  <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--bg-surface-subtle)]">
                    <div
                      className="h-full bg-[var(--text-primary)] transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--text-muted)]">
                    <span className="font-mono-tabular shrink-0">
                      {st.done}/{st.published} listos ({pct}%)
                    </span>
                    {st.nextMod && (
                      <span className="inline-flex min-w-0 items-center gap-0.5 truncate font-medium text-[var(--text-primary)]">
                        <span className="truncate">{st.nextMod.title}</span>
                        <ChevronRight size={14} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" />
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Enseñanza Media */}
      <section className="space-y-4">
        <h2 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
          Enseñanza Media
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {mediaTracks.map((track) => {
            const st = trackStats(track.id);
            const hasContent = st.published > 0;
            const pct = hasContent ? Math.round((st.done / st.published) * 100) : 0;
            return (
              <Link
                key={track.id}
                to={`/ruta/${track.id}`}
                className="card-surface card-interactive flex flex-col justify-between p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
                      {track.shortLabel}
                    </span>
                    {!hasContent && (
                      <span className="inline-flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
                        <Clock size={12} strokeWidth={1.75} />
                        Próximamente
                      </span>
                    )}
                  </div>
                  <h3 className="font-display pt-0.5 text-[18px] font-bold text-[var(--text-primary)]">
                    {track.name}
                  </h3>
                  <p className="text-[13.5px] leading-[1.45] text-[var(--text-muted)]">
                    {track.description}
                  </p>
                </div>

                <div className="mt-4 border-t border-[var(--border-subtle)] pt-2.5 text-[12.5px] text-[var(--text-muted)]">
                  {hasContent ? (
                    <span className="font-mono-tabular">
                      {st.published} disponibles · {pct}% listo
                    </span>
                  ) : (
                    <span>{st.total} unidades</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
