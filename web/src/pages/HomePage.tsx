import clsx from "clsx";
import { ChevronRight, Clock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HomeSkeleton } from "../components/Skeletons";
import { getCleanTrackDescription, getModuleStepState, getNextRecommendedModule } from "../lib/learningPath";
import { useApp } from "../lib/store";
import { computeStreak } from "../lib/storage";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import type { TrackId } from "../types/content";

export function HomePage() {
  const { manifest, manifestLoading, manifestError, state } = useApp();

  useDocumentMeta({
    canonicalPath: "/",
  });

  const publishedTracks = useMemo(() => {
    if (!manifest) return [];
    return manifest.tracks.filter((t) =>
      manifest.modules.some((m) => m.trackId === t.id && m.status === "published"),
    );
  }, [manifest]);

  const initialTrackId = useMemo<TrackId | null>(() => {
    if (!manifest || publishedTracks.length === 0) return null;
    if (state.lastVisited) {
      const mod = manifest.modules.find((m) => m.id === state.lastVisited?.moduleId);
      if (mod && publishedTracks.some((t) => t.id === mod.trackId)) {
        return mod.trackId;
      }
    }
    return publishedTracks[0].id;
  }, [manifest, publishedTracks, state.lastVisited]);

  const [selectedTrackId, setSelectedTrackId] = useState<TrackId | null>(null);

  useEffect(() => {
    if (!selectedTrackId && initialTrackId) {
      setSelectedTrackId(initialTrackId);
    }
  }, [selectedTrackId, initialTrackId]);

  const activeTrackId = selectedTrackId ?? initialTrackId;

  const streak = useMemo(() => computeStreak(state.activity), [state.activity]);
  const openErrors = useMemo(
    () => Object.values(state.errors).filter((e) => !e.resolved).length,
    [state.errors],
  );

  const trackStats = (trackId: string) => {
    if (!manifest) {
      return { total: 0, published: 0, done: 0, questions: 0, pct: 0, nextMod: null };
    }
    const mods = manifest.modules.filter((m) => m.trackId === trackId);
    const pub = mods.filter((m) => m.status === "published");
    const done = pub.filter((m) => getModuleStepState(m, state.progress[m.id]).fullDone).length;
    const questions = pub.reduce((acc, m) => acc + m.stats.questionCount, 0);
    const pct = pub.length > 0 ? Math.round((done / pub.length) * 100) : 0;
    const rec = getNextRecommendedModule(manifest, trackId, state.progress);
    return {
      total: mods.length,
      published: pub.length,
      done,
      questions,
      pct,
      nextMod: rec && !rec.allCompleted ? rec.mod : null,
    };
  };

  const featured = useMemo(() => {
    if (!manifest || !activeTrackId) return null;
    const track = manifest.tracks.find((t) => t.id === activeTrackId);
    if (!track) return null;

    if (state.lastVisited) {
      const visited = manifest.modules.find(
        (m) =>
          m.id === state.lastVisited?.moduleId &&
          m.trackId === activeTrackId &&
          m.status === "published",
      );
      if (visited) {
        const steps = getModuleStepState(visited, state.progress[visited.id]);
        return { track, mod: visited, steps, isResume: !steps.fullDone, isCompleted: steps.fullDone };
      }
    }

    const rec = getNextRecommendedModule(manifest, activeTrackId, state.progress);
    if (!rec) return null;
    const steps = getModuleStepState(rec.mod, state.progress[rec.mod.id]);
    return { track, mod: rec.mod, steps, isResume: false, isCompleted: rec.allCompleted };
  }, [manifest, activeTrackId, state.lastVisited, state.progress]);

  if (manifestLoading) return <HomeSkeleton />;
  if (manifestError || !manifest) {
    return (
      <div className="card-surface mx-auto max-w-lg p-8 text-center">
        <p className="font-semibold text-[var(--sem-alert)]">No pudimos cargar los cursos</p>
        <p className="mt-1 text-[14px] text-[var(--text-muted)]">{manifestError}</p>
      </div>
    );
  }

  const paesTracks = manifest.tracks.filter((t) => t.category === "paes");
  const mediaTracks = manifest.tracks.filter((t) => t.category === "media");
  const activeStats = activeTrackId ? trackStats(activeTrackId) : null;

  return (
    <div>
      {/* Escenario principal — Sala Silenciosa: una sola decisión por pantalla */}
      <section className="flex flex-col items-center py-6 text-center sm:py-12 md:py-14">
        {publishedTracks.length > 0 && (
          <div
            role="group"
            aria-label="Curso activo"
            className="no-scrollbar mb-8 inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-subtle)] sm:mb-10"
          >
            {publishedTracks.map((t) => {
              const isSelected = t.id === activeTrackId;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedTrackId(t.id)}
                  className={clsx(
                    "pressable min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-[13.5px] font-medium md:min-h-[34px]",
                    isSelected
                      ? "bg-[var(--bg-surface-subtle)] font-semibold text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
        )}

        {featured && activeStats && (
          <div className="flex w-full max-w-2xl flex-col items-center space-y-5">
            <div className="space-y-3">
              <p className="text-[13.5px] font-medium text-[var(--text-muted)]">
                {featured.isCompleted
                  ? `Completada · ${featured.track.shortLabel} · ${featured.mod.kind === "module" ? `Clase ${featured.mod.order}` : "Repaso"}`
                  : featured.isResume
                    ? `En curso · ${featured.track.shortLabel} · ${featured.mod.kind === "module" ? `Clase ${featured.mod.order}` : "Repaso"}`
                    : `Tu clase de hoy · ${featured.track.shortLabel} · ${featured.mod.kind === "module" ? `Clase ${featured.mod.order}` : "Repaso"}`}
              </p>

              <h1 className="mx-auto max-w-[18ch] font-display text-[clamp(2rem,4.8vw,3.15rem)] font-bold text-[var(--text-primary)]">
                {featured.mod.title}
              </h1>

              <p className="mx-auto max-w-[46ch] text-balance text-[15.5px] leading-[1.6] text-[var(--text-muted)]">
                {featured.mod.subtitle}
                {featured.mod.stats.questionCount > 0 && (
                  <>
                    {" "}
                    <span className="text-[var(--text-primary)]">
                      {featured.mod.hasLesson ? "Teoría y " : ""}
                      {featured.mod.stats.questionCount}{" "}
                      {featured.mod.kind === "simulacro" ? "preguntas" : "ejercicios"}.
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="pt-1">
              <Link
                to={featured.steps.nextRoute}
                className="btn-primary min-h-[48px] px-8 text-[15px]"
              >
                {featured.isCompleted
                  ? "Repasar clase"
                  : featured.isResume
                    ? "Continuar clase"
                    : featured.mod.hasLesson
                      ? "Empezar clase"
                      : "Iniciar práctica"}
              </Link>
            </div>

            {/* Progreso minimalista del curso seleccionado */}
            <div className="w-full max-w-[280px] space-y-2.5 pt-2">
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                <div
                  className="progress-bar-fill rounded-full bg-[var(--text-primary)]"
                  style={{ transform: `scaleX(${activeStats.pct / 100})` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] text-[var(--text-muted)]">
                <span className="font-mono-tabular">
                  {activeStats.done} de {activeStats.published} clases listas
                </span>
                {streak > 0 && (
                  <span>
                    · {streak} {streak === 1 ? "día" : "días"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-0.5 text-[13.5px]">
              <Link
                to={`/ruta/${featured.track.id}`}
                className="inline-flex min-h-[44px] items-center font-medium text-[var(--text-muted)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--text-primary)] md:min-h-[32px]"
              >
                Ver secuencia completa
              </Link>
              {openErrors > 0 && (
                <Link
                  to="/repaso"
                  className="inline-flex min-h-[44px] items-center font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-[var(--text-primary)] md:min-h-[32px]"
                >
                  {openErrors} {openErrors === 1 ? "error para repasar" : "errores para repasar"}
                </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Catálogo completo bajo el pliegue */}
      <div id="rutas" className="mt-12 scroll-mt-24 space-y-10 border-t border-[var(--border-subtle)] pt-10">
        <section className="space-y-4">
          <h2 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
            PAES
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {paesTracks.map((track) => {
              const st = trackStats(track.id);
              return (
                <Link
                  key={track.id}
                  to={`/ruta/${track.id}`}
                  className="card-surface card-interactive flex flex-col justify-between p-6"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--text-muted)]">
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {track.shortLabel}
                      </span>
                      <span className="font-mono-tabular">
                        {st.published} módulos · {st.questions} ej.
                      </span>
                    </div>
                    <h3 className="font-display pt-1 text-[21px] font-bold text-[var(--text-primary)]">
                      {track.fullName}
                    </h3>
                    <p className="text-[14px] leading-[1.55] text-[var(--text-muted)]">
                      {getCleanTrackDescription(track)}
                    </p>
                  </div>

                  <div className="mt-6 space-y-2.5">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                      <div
                        className="progress-bar-fill rounded-full bg-[var(--text-primary)]"
                        style={{ transform: `scaleX(${st.pct / 100})` }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--text-muted)]">
                      <span className="shrink-0 font-mono-tabular">
                        {st.done}/{st.published} listos ({st.pct}%)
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

        <section className="space-y-4">
          <h2 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
            Enseñanza Media
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {mediaTracks.map((track) => {
              const st = trackStats(track.id);
              const hasContent = st.published > 0;
              return (
                <Link
                  key={track.id}
                  to={`/ruta/${track.id}`}
                  className="card-surface card-interactive flex flex-col justify-between p-5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {track.shortLabel}
                      </span>
                      {!hasContent && (
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} strokeWidth={1.75} />
                          En preparación
                        </span>
                      )}
                    </div>
                    <h3 className="font-display pt-0.5 text-[18px] font-bold text-[var(--text-primary)]">
                      {track.name}
                    </h3>
                    <p className="text-[13.5px] leading-[1.5] text-[var(--text-muted)]">
                      {getCleanTrackDescription(track)}
                    </p>
                  </div>

                  <div className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-[12.5px] text-[var(--text-muted)]">
                    {hasContent ? (
                      <span className="font-mono-tabular">
                        {st.published} disponibles · {st.pct}% listo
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
    </div>
  );
}
