import clsx from "clsx";
import { BookOpen, Check, ChevronLeft, ClipboardList } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getModuleNeighbors } from "../lib/learningPath";
import { useApp } from "../lib/store";
import type { ModuleDetail } from "../types/content";

interface ClassJourneyBarProps {
  mod: ModuleDetail;
  activeStep: "lesson" | "practice";
  /** Return false to intercept navigation (e.g. show ConfirmDialog with unsaved answers). */
  onBeforeNavigate?: (to: string) => boolean;
}

export function ClassJourneyBar({
  mod,
  activeStep,
  onBeforeNavigate,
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
      : `${trackLabel} · ${mod.code}`;

  const go = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onBeforeNavigate && !onBeforeNavigate(to)) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    navigate(to);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3">
      <Link
        to={`/ruta/${mod.trackId}`}
        onClick={go(`/ruta/${mod.trackId}`)}
        className="pressable inline-flex min-h-[44px] items-center gap-1.5 text-[13.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:min-h-[36px]"
      >
        <ChevronLeft size={16} strokeWidth={1.75} className="shrink-0" />
        <span className="font-mono-tabular">{classPosition}</span>
      </Link>

      {/* Secuencia conectada: 1. Teoría — 2. Ejercicios */}
      <nav
        aria-label="Pasos de esta clase"
        className="flex flex-wrap items-center gap-1.5"
      >
        {hasLesson && (
          <Link
            to={`/clase/${mod.id}`}
            onClick={go(`/clase/${mod.id}`)}
            aria-current={activeStep === "lesson" ? "step" : undefined}
            className={clsx(
              "pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium md:min-h-[34px]",
              activeStep === "lesson"
                ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                : lessonDone
                  ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
            )}
          >
            {lessonDone ? (
              <Check size={14} strokeWidth={2} className="shrink-0" />
            ) : (
              <BookOpen size={14} strokeWidth={1.75} className="shrink-0" />
            )}
            <span>1. Teoría</span>
          </Link>
        )}

        {hasLesson && hasPractice && (
          <span
            aria-hidden="true"
            className={clsx(
              "h-px w-4 shrink-0 sm:w-6",
              lessonDone ? "bg-[var(--sem-tip)]" : "bg-[var(--border-strong)]",
            )}
          />
        )}

        {hasPractice && (
          <Link
            to={`/practica/${mod.id}`}
            onClick={go(`/practica/${mod.id}`)}
            aria-current={activeStep === "practice" ? "step" : undefined}
            className={clsx(
              "pressable inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium md:min-h-[34px]",
              activeStep === "practice"
                ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                : practiceDone
                  ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
            )}
          >
            {practiceDone ? (
              <Check size={14} strokeWidth={2} className="shrink-0" />
            ) : (
              <ClipboardList size={14} strokeWidth={1.75} className="shrink-0" />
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
    </div>
  );
}
