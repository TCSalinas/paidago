import clsx from "clsx";
import { Check, ChevronLeft } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatModuleDisplayLabel, getModuleNeighbors } from "../lib/learningPath";
import { useApp } from "../lib/store";
import type { ModuleDetail } from "../types/content";

interface ClassJourneyBarProps {
  mod: ModuleDetail;
  activeStep: "lesson" | "practice";
  /** Return false to intercept navigation (e.g. show ConfirmDialog with unsaved answers). */
  onBeforeNavigate?: (to: string) => boolean;
  /** Optional contextual action controls (e.g. Bookmark, TOC, PDF) folded into the same quiet row. */
  actions?: ReactNode;
}

export function ClassJourneyBar({
  mod,
  activeStep,
  onBeforeNavigate,
  actions,
}: ClassJourneyBarProps) {
  const { manifest, state } = useApp();
  const navigate = useNavigate();

  const neighbors = useMemo(
    () => getModuleNeighbors(manifest, mod.id),
    [manifest, mod.id],
  );

  const prog = state.progress[mod.id];
  const lessonDone = Boolean(prog?.lessonCompleted);
  const practiceDone = Boolean(prog?.guideCompleted);
  const bestScore = prog?.bestScorePct != null ? Math.round(prog.bestScorePct) : null;
  const hasLesson = Boolean(mod.lesson);
  const hasPractice = Boolean(mod.practice);
  const qCount = mod.stats?.questionCount || mod.practice?.questions?.length || 0;

  const trackLabel = neighbors.track?.shortLabel || mod.trackId;
  const classPosition =
    neighbors.regularIndex > 0
      ? `${trackLabel} · Clase ${neighbors.regularIndex} de ${neighbors.regularTotal}`
      : `${trackLabel} · ${formatModuleDisplayLabel(mod)}`;

  const go = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onBeforeNavigate && !onBeforeNavigate(to)) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    navigate(to);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3.5">
      <Link
        to={`/ruta/${mod.trackId}`}
        onClick={go(`/ruta/${mod.trackId}`)}
        className="pressable inline-flex min-h-[44px] items-center gap-1 rounded-full pr-3 text-[13.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:min-h-[36px]"
      >
        <ChevronLeft size={16} strokeWidth={1.75} className="shrink-0" />
        <span className="font-mono-tabular">{classPosition}</span>
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        {(hasLesson || hasPractice) && (
          <nav
            aria-label="Pasos de esta clase"
            className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-subtle)]"
          >
            {hasLesson && (
              <Link
                to={`/clase/${mod.id}`}
                onClick={go(`/clase/${mod.id}`)}
                aria-current={activeStep === "lesson" ? "step" : undefined}
                className={clsx(
                  "pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap md:min-h-[30px]",
                  activeStep === "lesson"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {lessonDone && (
                  <Check
                    size={13}
                    strokeWidth={2.2}
                    className={clsx(
                      "shrink-0",
                      activeStep === "lesson" ? "text-[var(--bg-canvas)]" : "text-[var(--sem-tip)]",
                    )}
                  />
                )}
                <span>1. Teoría</span>
              </Link>
            )}

            {hasPractice && (
              <Link
                to={`/practica/${mod.id}`}
                onClick={go(`/practica/${mod.id}`)}
                aria-current={activeStep === "practice" ? "step" : undefined}
                className={clsx(
                  "pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap md:min-h-[30px]",
                  activeStep === "practice"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {practiceDone && (
                  <Check
                    size={13}
                    strokeWidth={2.2}
                    className={clsx(
                      "shrink-0",
                      activeStep === "practice" ? "text-[var(--bg-canvas)]" : "text-[var(--sem-tip)]",
                    )}
                  />
                )}
                <span>
                  {hasLesson ? "2. " : ""}
                  {mod.kind === "simulacro" ? "Simulacro" : "Ejercicios"}
                  {bestScore != null
                    ? ` · ${bestScore}%`
                    : qCount > 0
                      ? ` (${qCount})`
                      : ""}
                </span>
              </Link>
            )}
          </nav>
        )}

        {actions && <div className="flex items-center gap-1.5">{actions}</div>}
      </div>
    </div>
  );
}
