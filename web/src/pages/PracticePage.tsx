import { Drawer } from "@base-ui/react/drawer";
import clsx from "clsx";
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Flag,
  Info,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ClassJourneyBar } from "../components/ClassJourneyBar";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContentBlocks, InlineNodes } from "../components/MathText";
import { PracticeSkeleton } from "../components/Skeletons";
import { NestedSurfaceContext } from "../components/SurfaceNesting";
import { loadModuleDetail, resolvePdfUrl } from "../lib/contentLoader";
import { getModuleNeighbors } from "../lib/learningPath";
import { getScrollBehavior } from "../lib/scroll";
import { useApp } from "../lib/store";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import type {
  AttemptAnswer,
  ModuleDetail,
  QuestionItem,
  QuizAttempt,
  SelfEval,
} from "../types/content";

type PracticeMode = "intro" | "practice" | "simulacro" | "results";

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

const DATA_SUFFICIENCY_HINTS: Record<string, string> = {
  A: "Basta el dato (1); el dato (2) no alcanza.",
  B: "Basta el dato (2); el dato (1) no alcanza.",
  C: "Ninguno basta solo, pero juntos sí alcanzan.",
  D: "Cualquiera de los dos basta por separado.",
  E: "Ni siquiera combinando ambos datos alcanza.",
};

function getWrongFeedbackHint(q: QuestionItem): string {
  if (q.questionType === "data_sufficiency") {
    return "Prueba (1) olvidando (2) y luego (2) olvidando (1). A veces una incógnita se simplifica y no hace falta 'Ambas juntas'.";
  }
  const skill = (q.skill || "").toLowerCase();
  if (skill.includes("model")) {
    return "Revisa cómo tradujiste el enunciado a la expresión y verifica si cambiaste bien las unidades.";
  }
  if (skill.includes("argument")) {
    return "Busca un contraejemplo rápido o revisa qué condición falta para asegurar la afirmación.";
  }
  if (skill.includes("represent")) {
    return "Confirma los signos, interceptos o escalas antes de elegir la representación.";
  }
  if (skill.includes("mecan")) {
    return "Revisa la jerarquía de operaciones, signos negativos o propiedades aplicadas en el paso intermedio.";
  }
  return "Revisa el desarrollo para ubicar exactamente qué trampa frecuente cambió el resultado.";
}

export function PracticePage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const navigate = useNavigate();
  const { manifest, state, recordAttempt, toggleBookmark, setLastVisited } = useApp();

  const [mod, setMod] = useState<ModuleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useDocumentMeta({
    title: mod ? `Práctica: ${mod.title}` : "Práctica",
    description: mod ? `Ejercicios con solucionario paso a paso de ${mod.title}.` : undefined,
    canonicalPath: moduleId ? `/practica/${moduleId}` : undefined,
  });

  const [mode, setMode] = useState<PracticeMode>("intro");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [navDir, setNavDir] = useState<-1 | 0 | 1>(0);
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [selfEvals, setSelfEvals] = useState<Record<number, SelfEval>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [revealedSol, setRevealedSol] = useState<Record<number, boolean>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [lastAttempt, setLastAttempt] = useState<QuizAttempt | null>(null);
  const [gridOpen, setGridOpen] = useState(false);
  const [theoryOpen, setTheoryOpen] = useState(false);
  const [dsGuideOpen, setDsGuideOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [pendingExitRoute, setPendingExitRoute] = useState<string | null>(null);

  const startRef = useRef<number>(Date.now());
  const autoSubmittedRef = useRef<boolean>(false);
  const finishSessionRef = useRef<() => void>(() => {});
  const questionCardRef = useRef<HTMLElement | null>(null);

  const goToQuestion = (nextIdx: number, dir?: -1 | 0 | 1) => {
    setNavDir(dir ?? (nextIdx > currentIdx ? 1 : nextIdx < currentIdx ? -1 : 0));
    setCurrentIdx(nextIdx);
    const el = questionCardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    // Evita desplazar el encabezado/ClassJourneyBar tras la cápsula flotante cuando la tarjeta ya está visible
    if (rect.top < 88 || rect.top > window.innerHeight * 0.6) {
      el.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    }
  };

  const neighbors = useMemo(
    () => (mod ? getModuleNeighbors(manifest, mod.id) : null),
    [manifest, mod],
  );

  useEffect(() => {
    if (!moduleId) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadModuleDetail(moduleId)
      .then((data) => {
        if (!active) return;
        setMod(data);
        setLoading(false);
        setLastVisited(data.id, `/practica/${data.id}`, data.title);
        startRef.current = Date.now();
        autoSubmittedRef.current = false;
        setMode(data.kind === "simulacro" ? "intro" : "practice");
        setCurrentIdx(0);
        setSelected({});
        setSelfEvals({});
        setRevealedSol({});
        setFlagged({});
        setNotes({});
        setElapsedSec(0);
        setLastAttempt(null);
        setConfirmSubmitOpen(false);
        setGridOpen(false);
        setTheoryOpen(false);
        setPendingExitRoute(null);
        setTimeLeftSec((data.estimatedMinutes || 35) * 60);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No se pudo cargar la guía.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [moduleId, setLastVisited]);

  useEffect(() => {
    if (mode !== "practice" && mode !== "simulacro") return;
    const id = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startRef.current) / 1000);
      setElapsedSec(secs);
      if (mode === "simulacro" && mod) {
        const total = (mod.estimatedMinutes || 35) * 60;
        const left = Math.max(0, total - secs);
        setTimeLeftSec(left);
        if (left === 0 && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          finishSessionRef.current();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, mod]);

  const questions = useMemo(() => mod?.practice?.questions || [], [mod]);
  const activeQ: QuestionItem | undefined = questions[currentIdx];

  const startMode = (next: "practice" | "simulacro") => {
    startRef.current = Date.now();
    autoSubmittedRef.current = false;
    setElapsedSec(0);
    setTimeLeftSec((mod?.estimatedMinutes || 35) * 60);
    setCurrentIdx(0);
    setSelected({});
    setSelfEvals({});
    setRevealedSol({});
    setFlagged({});
    setLastAttempt(null);
    setConfirmSubmitOpen(false);
    setGridOpen(false);
    setTheoryOpen(false);
    setMode(next);
  };

  const finishSession = () => {
    if (!mod) return;
    const durationSeconds = Math.max(1, Math.floor((Date.now() - startRef.current) / 1000));
    const answers: AttemptAnswer[] = [];
    const skillBreakdown: Record<string, [number, number]> = {};
    let correctCount = 0;

    for (const q of questions) {
      const qKey = `${mod.id}:q${q.number}`;
      const isOpen = q.questionType === "open_ended";
      let isCorrect = false;
      let selVal: string | null = null;
      let se: SelfEval | undefined;

      if (isOpen) {
        se = selfEvals[q.number] || "doubt";
        isCorrect = se === "mastered";
        selVal = se;
      } else {
        selVal = selected[q.number] ?? null;
        isCorrect = Boolean(selVal && q.correctAnswer && selVal === q.correctAnswer);
      }

      if (isCorrect) correctCount += 1;
      const sk = q.skill || "Resolver problemas";
      const cur = skillBreakdown[sk] || [0, 0];
      skillBreakdown[sk] = [cur[0] + (isCorrect ? 1 : 0), cur[1] + 1];

      answers.push({
        questionKey: qKey,
        selected: selVal,
        correct: q.correctAnswer,
        skill: sk,
        isCorrect,
        selfEval: se,
      });
    }

    const total = questions.length;
    const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const attempt: QuizAttempt = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `att-${Date.now()}`,
      moduleId: mod.id,
      trackId: mod.trackId,
      axisId: mod.axisId,
      mode: mode === "simulacro" ? "simulacro" : "practice",
      totalQuestions: total,
      correctCount,
      scorePct,
      durationSeconds,
      answers,
      skillBreakdown,
      completedAt: new Date().toISOString(),
    };
    recordAttempt(attempt);
    setLastAttempt(attempt);
    setMode("results");
    toast.success(`Sesión guardada · ${scorePct}%`);
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  };
  finishSessionRef.current = finishSession;

  if (loading) return <PracticeSkeleton />;
  if (error || !mod || !mod.practice) {
    return (
      <div className="card-surface mx-auto max-w-lg p-8 text-center">
        <p className="font-display text-[20px] font-bold">Guía no disponible</p>
        <p className="mt-1.5 text-[14.5px] text-[var(--text-muted)]">{error}</p>
        <Link to="/" className="btn-secondary mt-5 inline-flex">
          Volver al inicio
        </Link>
      </div>
    );
  }

  const pdfGuideUrl = resolvePdfUrl(mod.pdfPaths?.guide);
  const pdfSolUrl = resolvePdfUrl(mod.pdfPaths?.solution);
  const pdfLessonUrl = resolvePdfUrl(mod.pdfPaths?.lesson);

  const answeredCount = questions.filter((q) =>
    q.questionType === "open_ended" ? Boolean(selfEvals[q.number]) : Boolean(selected[q.number]),
  ).length;

  const isQuestionAnswered = (q: QuestionItem) =>
    q.questionType === "open_ended" ? Boolean(selfEvals[q.number]) : Boolean(selected[q.number]);

  const interceptJourneyNav = (to: string): boolean => {
    if ((mode === "practice" || mode === "simulacro") && answeredCount > 0) {
      setPendingExitRoute(to);
      setConfirmExitOpen(true);
      return false;
    }
    return true;
  };

  /* ---------------- PANTALLA PREVIA (SOLO SIMULACROS) ---------------- */
  if (mode === "intro") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <ClassJourneyBar mod={mod} activeStep="practice" />

        <header className="space-y-2 border-b border-[var(--border-subtle)] pb-5">
          <h1 className="font-display text-[clamp(1.75rem,3.8vw,2.35rem)] font-bold text-[var(--text-primary)]">
            {mod.practice.title || mod.title}
          </h1>
          <p className="font-mono-tabular text-[13.5px] text-[var(--text-muted)]">
            {questions.length} preguntas · {mod.estimatedMinutes || 35} min · Sin solucionario durante la prueba
          </p>
        </header>

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => startMode("simulacro")} className="btn-primary">
            <Timer size={16} strokeWidth={1.75} />
            Iniciar simulacro
          </button>
          <button type="button" onClick={() => startMode("practice")} className="btn-secondary">
            Practicar sin reloj
          </button>
        </div>

        {(pdfGuideUrl || pdfSolUrl) && (
          <div className="flex flex-wrap gap-2 pt-2">
            {pdfGuideUrl && (
              <a href={pdfGuideUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary h-11 text-[13.5px] md:h-9">
                <Download size={14} strokeWidth={1.75} />
                PDF guía
              </a>
            )}
            {pdfSolUrl && (
              <a href={pdfSolUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary h-11 text-[13.5px] md:h-9">
                <Download size={14} strokeWidth={1.75} />
                PDF solucionario
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  /* ---------------- RESULTADOS ---------------- */
  if (mode === "results" && lastAttempt) {
    const failedCount = lastAttempt.answers.filter((a) => !a.isCorrect).length;
    const nextMod = neighbors?.next || null;
    const nextHref = nextMod
      ? nextMod.hasLesson
        ? `/clase/${nextMod.id}`
        : `/practica/${nextMod.id}`
      : null;
    const shouldAdvance = Boolean(nextMod && lastAttempt.scorePct >= 60);

    return (
      <div className="mx-auto max-w-3xl space-y-8">
        <ClassJourneyBar mod={mod} activeStep="practice" />

        <section className="card-surface rounded-[20px] p-6 sm:p-8">
          <p className="text-[13.5px] font-medium text-[var(--text-muted)]">
            {lastAttempt.mode === "simulacro" ? "Resultado del simulacro" : "Resumen de la clase"}
          </p>
          <h1 className="mt-1 font-display text-[clamp(2rem,4.5vw,2.75rem)] font-bold text-[var(--text-primary)]">
            {lastAttempt.scorePct}%
          </h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[14.5px] text-[var(--text-muted)]">
            <span>
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {lastAttempt.correctCount}/{lastAttempt.totalQuestions}
              </strong>{" "}
              correctas
            </span>
            <span className="font-mono-tabular">{formatTimer(lastAttempt.durationSeconds)}</span>
            {failedCount > 0 && (
              <Link
                to="/repaso"
                className="-my-2 inline-flex min-h-[44px] items-center font-medium underline underline-offset-4 md:my-0 md:min-h-0"
                style={{ color: "var(--sem-alert)" }}
              >
                {failedCount} en Repaso
              </Link>
            )}
          </div>

          <div className="mt-6 space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
            {Object.entries(lastAttempt.skillBreakdown).map(([skill, [ok, tot]]) => {
              const spct = tot > 0 ? Math.round((ok / tot) * 100) : 0;
              return (
                <div key={skill} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                    <span className="min-w-0 truncate text-[var(--text-primary)]">{skill}</span>
                    <span className="shrink-0 font-mono-tabular text-[var(--text-muted)]">
                      {ok}/{tot} ({spct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                    <div
                      className="progress-bar-fill rounded-full"
                      style={{
                        transform: `scaleX(${spct / 100})`,
                        backgroundColor:
                          spct >= 70 ? "var(--sem-tip)" : spct >= 40 ? "var(--sem-bridge)" : "var(--sem-alert)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Cierre pedagógico: siguiente clase o reforzar errores */}
          <div className="mt-6 flex flex-wrap gap-2.5">
            {shouldAdvance && nextMod && nextHref ? (
              <>
                <Link to={nextHref} className="btn-primary max-w-full">
                  <span className="truncate">Siguiente clase: {nextMod.title}</span>
                  <ChevronRight size={16} strokeWidth={1.75} className="shrink-0" />
                </Link>
                {failedCount > 0 && (
                  <Link to="/repaso" className="btn-secondary">
                    Repasar ({failedCount})
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => startMode(lastAttempt.mode === "simulacro" ? "simulacro" : "practice")}
                  className="btn-secondary"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  Reintentar
                </button>
              </>
            ) : failedCount > 0 ? (
              <>
                <Link to="/repaso" className="btn-primary">
                  Repasar errores ({failedCount})
                </Link>
                <button
                  type="button"
                  onClick={() => startMode(lastAttempt.mode === "simulacro" ? "simulacro" : "practice")}
                  className="btn-secondary"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  Reintentar
                </button>
                {nextMod && nextHref && (
                  <Link to={nextHref} className="btn-secondary max-w-full">
                    <span className="truncate">Siguiente: {nextMod.code}</span>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link to={`/ruta/${mod.trackId}`} className="btn-primary">
                  Volver a la ruta
                </Link>
                <button
                  type="button"
                  onClick={() => startMode(lastAttempt.mode === "simulacro" ? "simulacro" : "practice")}
                  className="btn-secondary"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  Reintentar
                </button>
              </>
            )}
          </div>
        </section>

        <section className="space-y-3.5">
          <h2 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
            Revisión
          </h2>
          {questions.map((q) => {
            const ans = lastAttempt.answers.find((a) => a.questionKey === `${mod.id}:q${q.number}`);
            const ok = Boolean(ans?.isCorrect);
            const isOpen = Boolean(revealedSol[q.number]);
            return (
              <article key={q.number} className="card-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[13.5px] font-semibold text-[var(--text-primary)]">
                    P{q.number}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[13px] font-semibold"
                    style={{ color: ok ? "var(--sem-tip)" : "var(--sem-alert)" }}
                  >
                    {ok ? <Check size={14} strokeWidth={1.75} /> : <X size={14} strokeWidth={1.75} />}
                    {q.questionType === "open_ended"
                      ? ans?.selfEval === "mastered"
                        ? "Lograda"
                        : ans?.selfEval === "doubt"
                          ? "Con dudas"
                          : "Por repasar"
                      : ok
                        ? `Correcta (${q.correctAnswer})`
                        : `${ans?.selected || "Omitida"} · Clave: ${q.correctAnswer}`}
                  </span>
                </div>
                <div className="mt-3 text-[15px]">
                  <ContentBlocks blocks={q.promptBlocks} fallbackPdfUrl={pdfGuideUrl} />
                </div>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setRevealedSol((p) => ({ ...p, [q.number]: !p[q.number] }))}
                  className="pressable mt-3 inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-[var(--text-primary)] md:h-9"
                >
                  {isOpen ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
                  {isOpen ? "Ocultar desarrollo" : "Ver desarrollo"}
                </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
                        transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                        className={clsx(
                          "mt-3 rounded-[12px] border-t p-4 text-[14.5px]",
                          ok
                            ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]",
                        )}
                      >
                        <NestedSurfaceContext.Provider value={true}>
                          <ContentBlocks blocks={q.solutionBlocks} fallbackPdfUrl={pdfSolUrl} />
                        </NestedSurfaceContext.Provider>
                      </motion.div>
                    )}
                  </AnimatePresence>
              </article>
            );
          })}
        </section>
      </div>
    );
  }

  /* ---------------- SESIÓN ACTIVA ---------------- */
  if (!activeQ) return null;

  const isSim = mode === "simulacro";
  const chosen = selected[activeQ.number];
  const isOpenEnded = activeQ.questionType === "open_ended";
  const showFeedback = !isSim && !isOpenEnded && Boolean(chosen);
  const isCorrectNow = Boolean(chosen && activeQ.correctAnswer && chosen === activeQ.correctAnswer);
  const solOpen = Boolean(revealedSol[activeQ.number]);
  const qBookmarkKey = `question:${mod.id}:q${activeQ.number}`;
  const isBookmarked = Boolean(state.bookmarks[qBookmarkKey]);
  const isFlagged = Boolean(flagged[activeQ.number]);

  const isDataSufficiency = activeQ.questionType === "data_sufficiency";
  const progressPct = questions.length > 0 ? Math.round(((currentIdx + 1) / questions.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-[760px] space-y-5">
      {/* Hilo superior de la clase */}
      <ClassJourneyBar mod={mod} activeStep="practice" onBeforeNavigate={interceptJourneyNav} />

      {/* Barra fina de avance de la sesión (GPU scaleX) */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
        <div
          className="progress-bar-fill rounded-full bg-[var(--accent-cta)]"
          style={{ transform: `scaleX(${progressPct / 100})` }}
        />
      </div>

      {/* Barra de sesión: radios diferenciados (controles 12px vs reloj tag 8px) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular text-[13.5px] font-semibold text-[var(--text-primary)]">
            {currentIdx + 1}/{questions.length}
          </span>
          {/* Panel rápido de teoría durante la práctica sin perder respuestas */}
          {!isSim && mod.lesson && (
            <Drawer.Root open={theoryOpen} onOpenChange={setTheoryOpen} swipeDirection="down">
              <Drawer.Trigger className="pressable inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:h-9">
                <BookOpen size={14} strokeWidth={1.75} />
                <span>Teoría</span>
              </Drawer.Trigger>
              <Drawer.Portal>
                <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
                <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
                  <Drawer.Popup className="drawer-popup pb-safe flex max-h-[82dvh] w-full max-w-2xl flex-col rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none sm:rounded-[20px]">
                    <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" aria-hidden="true" />
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
                      <Drawer.Title
                        className="min-w-0 font-display text-[17px] font-bold text-[var(--text-primary)]"
                        style={{ overflowWrap: "anywhere" }}
                      >
                        Teoría · {mod.lesson.title || mod.title}
                      </Drawer.Title>
                      <Drawer.Close
                        aria-label="Cerrar teoría"
                        className="pressable inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-9 md:w-9"
                      >
                        <X size={18} strokeWidth={1.75} />
                      </Drawer.Close>
                    </div>
                    <Drawer.Content className="sheet-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
                      <div className="space-y-6">
                        {mod.lesson.introBlocks.length > 0 && (
                          <ContentBlocks blocks={mod.lesson.introBlocks} fallbackPdfUrl={pdfLessonUrl} />
                        )}
                        {mod.lesson.sections.map((sec) => (
                          <section key={sec.id} className="space-y-3">
                            <h3 className="border-b border-[var(--border-subtle)] pb-1.5 font-display text-[18px] font-bold text-[var(--text-primary)]">
                              {sec.title}
                            </h3>
                            <ContentBlocks blocks={sec.blocks} fallbackPdfUrl={pdfLessonUrl} />
                          </section>
                        ))}
                      </div>
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mod.kind !== "simulacro" && (
            <button
              type="button"
              onClick={() => startMode(isSim ? "practice" : "simulacro")}
              className="pressable inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:h-9"
            >
              <Timer size={14} strokeWidth={1.75} />
              <span className="sm:hidden">{isSim ? "Práctica" : "Simulacro"}</span>
              <span className="hidden sm:inline">{isSim ? "Modo práctica" : "Modo simulacro"}</span>
            </button>
          )}
          <span
            role="timer"
            aria-label={isSim ? `Restan ${formatTimer(timeLeftSec)}` : `Tiempo ${formatTimer(elapsedSec)}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-tag)] bg-[var(--bg-surface-subtle)] px-3 font-mono-tabular tabular-nums text-[13px] font-semibold md:h-9"
            style={{ color: isSim && timeLeftSec < 300 ? "var(--sem-alert)" : "var(--text-primary)" }}
          >
            <Timer size={14} strokeWidth={1.75} />
            {isSim ? formatTimer(timeLeftSec) : formatTimer(elapsedSec)}
          </span>
          <button
            type="button"
            aria-expanded={gridOpen}
            onClick={() => setGridOpen((v) => !v)}
            className="pressable inline-flex h-11 items-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:h-9"
          >
            Mapa ({answeredCount}/{questions.length})
          </button>
        </div>
      </div>

      {/* Mapa desplegable */}
      <AnimatePresence initial={false}>
        {gridOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="card-surface p-4"
          >
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-10">
              {questions.map((q, i) => {
                const done = isQuestionAnswered(q);
                const flg = Boolean(flagged[q.number]);
                const active = i === currentIdx;
                return (
                  <button
                    key={q.number}
                    type="button"
                    onClick={() => {
                      goToQuestion(i, 0);
                      setGridOpen(false);
                    }}
                    className={clsx(
                      "pressable relative flex h-11 items-center justify-center rounded-[10px] border font-mono-tabular text-[13px] font-semibold md:h-10",
                      active
                        ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                        : done
                          ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]",
                    )}
                  >
                    {q.number}
                    {flg && (
                      <span
                        className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--accent-cta)]"
                        aria-hidden="true"
                      />
                    )}
                    {flg && <span className="sr-only"> (marcada)</span>}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tarjeta de pregunta con transición direccional no bloqueante */}
      <article ref={questionCardRef} className="card-surface scroll-mt-28 overflow-hidden rounded-[20px] p-5 sm:p-8">
        <motion.div
          key={activeQ.number}
          initial={navDir === 0 ? false : { opacity: 0, x: navDir * 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="space-y-5"
        >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono-tabular text-[14px] font-semibold text-[var(--text-primary)]">
                Pregunta {activeQ.number}
              </span>
              {activeQ.questionType === "data_sufficiency" && (
                <span className="text-[12.5px] font-medium text-[var(--sem-bridge)]">
                  · Suficiencia de Datos
                </span>
              )}
              {isOpenEnded && (
                <span className="text-[12.5px] font-medium text-[var(--text-muted)]">
                  · Desarrollo
                </span>
              )}
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">
              {activeQ.skill}
              {activeQ.source ? ` · ${activeQ.source}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setFlagged((p) => ({ ...p, [activeQ.number]: !p[activeQ.number] }))}
              aria-pressed={isFlagged}
              aria-label={isFlagged ? "Quitar marca" : "Marcar para revisar"}
              className={clsx(
                "pressable inline-flex h-11 w-11 items-center justify-center rounded-full border md:h-9 md:w-9",
                isFlagged
                  ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              <Flag size={15} strokeWidth={1.75} fill={isFlagged ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              aria-pressed={isBookmarked}
              onClick={() => {
                toggleBookmark({
                  itemKey: qBookmarkKey,
                  itemType: "question",
                  moduleId: mod.id,
                  label: `${mod.kind === "module" ? `Clase ${mod.order}` : mod.title} · P${activeQ.number}`,
                });
                toast(isBookmarked ? "Quitada de guardados" : "Pregunta guardada");
              }}
              aria-label={isBookmarked ? "Quitar de guardados" : "Guardar pregunta"}
              className={clsx(
                "pressable inline-flex h-11 w-11 items-center justify-center rounded-full border md:h-9 md:w-9",
                isBookmarked
                  ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              <Bookmark size={15} strokeWidth={1.75} fill={isBookmarked ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        <div className="text-[16px]" style={{ minWidth: 0 }}>
          <NestedSurfaceContext.Provider value={true}>
            <ContentBlocks blocks={activeQ.promptBlocks} fallbackPdfUrl={pdfGuideUrl} />
          </NestedSurfaceContext.Provider>
        </div>

        {/* Recordatorio breve A–E en Suficiencia de Datos */}
        {isDataSufficiency && (
          <div className="border-y border-[var(--sem-bridge-border)] py-2.5">
            <button
              type="button"
              aria-expanded={dsGuideOpen}
              onClick={() => setDsGuideOpen((v) => !v)}
              className="pressable flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-[13.5px] font-medium text-[var(--sem-bridge)] md:min-h-[34px]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info size={15} strokeWidth={1.75} aria-hidden="true" />
                Recordatorio rápido: qué significa cada opción A–E
              </span>
              {dsGuideOpen ? (
                <ChevronUp size={15} strokeWidth={1.75} className="shrink-0" />
              ) : (
                <ChevronDown size={15} strokeWidth={1.75} className="shrink-0" />
              )}
            </button>
            <AnimatePresence initial={false}>
              {dsGuideOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.11 } }}
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  className="mt-2 space-y-2 pb-1 text-[13.5px] text-[var(--text-muted)]"
                >
                  <p className="leading-[1.55]">
                    No necesitas calcular el valor final: basta decidir si puedes responder con
                    seguridad. Evalúa primero (1) sola y luego (2) sola.
                  </p>
                  <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {Object.entries(DATA_SUFFICIENCY_HINTS).map(([k, desc]) => (
                      <li key={k} className="leading-[1.45]">
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                          {k}:
                        </span>{" "}
                        {desc}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {!isOpenEnded ? (
          <div className={clsx("grid gap-2.5", activeQ.questionType === "graph_choice" ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1")}>
            {activeQ.options.map((opt) => {
              const isPicked = chosen === opt.key;
              const isKey = opt.key === activeQ.correctAnswer;
              let borderColor = "var(--border-subtle)";
              let bgColor = "var(--bg-surface)";
              if (showFeedback) {
                if (isKey) {
                  borderColor = "var(--sem-tip)";
                  bgColor = "var(--sem-tip-bg)";
                } else if (isPicked && !isKey) {
                  borderColor = "var(--sem-alert)";
                  bgColor = "var(--sem-alert-bg)";
                }
              } else if (isPicked) {
                borderColor = "var(--accent-cta)";
                bgColor = "var(--accent-soft)";
              }
              const dsCue = isDataSufficiency ? DATA_SUFFICIENCY_HINTS[opt.key] : undefined;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={isPicked}
                  onClick={() =>
                    setSelected((prev) => ({
                      ...prev,
                      [activeQ.number]: opt.key,
                    }))
                  }
                  className="pressable flex min-h-[54px] w-full items-center gap-3.5 rounded-[var(--radius-control)] border px-4 py-3 text-left"
                  style={{
                    borderColor,
                    backgroundColor: bgColor,
                    borderWidth: isPicked || (showFeedback && isKey) ? "1.5px" : "1px",
                  }}
                >
                  <span
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono-tabular text-[13px] font-semibold"
                    style={{
                      borderColor:
                        showFeedback && isKey
                          ? "var(--sem-tip)"
                          : showFeedback && isPicked && !isKey
                            ? "var(--sem-alert)"
                            : isPicked
                              ? "var(--accent-cta)"
                              : "var(--border-strong)",
                      color:
                        showFeedback && isKey
                          ? "var(--sem-tip)"
                          : showFeedback && isPicked && !isKey
                            ? "var(--sem-alert)"
                            : isPicked
                              ? "var(--accent-soft-text)"
                              : "var(--text-primary)",
                    }}
                  >
                    {opt.key}
                  </span>
                  <span className="min-w-0 flex-1" style={{ overflowWrap: "anywhere" }}>
                    <span className="block text-[15px] text-[var(--text-primary)]">
                      <InlineNodes nodes={opt.content} />
                    </span>
                    {dsCue && (
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-[var(--text-muted)]">
                        {dsCue}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label htmlFor={`notes-${activeQ.number}`} className="mb-1.5 block text-[13.5px] font-medium text-[var(--text-muted)]">
                Tu borrador (opcional)
              </label>
              <textarea
                id={`notes-${activeQ.number}`}
                rows={4}
                value={notes[activeQ.number] || ""}
                onChange={(e) => setNotes((p) => ({ ...p, [activeQ.number]: e.target.value }))}
                placeholder="Anota tus pasos antes de ver la pauta..."
                className="w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3.5 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
              />
            </div>

            {!isSim && (
              <div className="space-y-2">
                <p className="text-[13.5px] font-medium text-[var(--text-muted)]">Autoevaluación:</p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "mastered", label: "Lograda", color: "var(--sem-tip)", bg: "var(--sem-tip-bg)" },
                      { id: "doubt", label: "Con dudas", color: "var(--sem-bridge)", bg: "var(--sem-bridge-bg)" },
                      { id: "review", label: "Por repasar", color: "var(--sem-alert)", bg: "var(--sem-alert-bg)" },
                    ] as const
                  ).map((ev) => {
                    const active = selfEvals[activeQ.number] === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelfEvals((p) => ({ ...p, [activeQ.number]: ev.id }))}
                        className="pressable h-11 rounded-[var(--radius-control)] border px-4 text-[14px] font-medium md:h-10"
                        style={{
                          borderColor: active ? ev.color : "var(--border-subtle)",
                          backgroundColor: active ? ev.bg : "var(--bg-surface)",
                          color: active ? ev.color : "var(--text-primary)",
                        }}
                      >
                        {ev.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {showFeedback && (
            <motion.div
              key={`${activeQ.number}-${chosen}`}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              className="rounded-[12px] border px-4 py-3.5 text-[14.5px]"
              style={{
                borderColor: isCorrectNow ? "var(--sem-tip-border)" : "var(--sem-alert-border)",
                backgroundColor: isCorrectNow ? "var(--sem-tip-bg)" : "var(--sem-alert-bg)",
              }}
            >
              <div className="flex items-start gap-2.5">
                {isCorrectNow ? (
                  <CheckCircle2
                    size={18}
                    strokeWidth={1.75}
                    className="mt-0.5 shrink-0"
                    style={{ color: "var(--sem-tip)" }}
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    size={18}
                    strokeWidth={1.75}
                    className="mt-0.5 shrink-0"
                    style={{ color: "var(--sem-alert)" }}
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className="font-semibold"
                    style={{ color: isCorrectNow ? "var(--sem-tip)" : "var(--sem-alert)" }}
                  >
                    {isCorrectNow
                      ? `¡Bien! Marcaste ${activeQ.correctAnswer}.`
                      : `Casi: elegiste ${chosen}, pero la clave es ${activeQ.correctAnswer}.`}
                  </p>
                  <p className="text-[13.5px] leading-[1.55] text-[var(--text-primary)]">
                    {isCorrectNow
                      ? "Revisa el desarrollo si quieres confirmar si tu camino coincide con el más rápido."
                      : getWrongFeedbackHint(activeQ)}
                  </p>
                  {!solOpen && (
                    <button
                      type="button"
                      onClick={() => setRevealedSol((p) => ({ ...p, [activeQ.number]: true }))}
                      className="pressable mt-1 inline-flex min-h-[44px] items-center text-[13.5px] font-semibold underline underline-offset-4 md:min-h-[32px]"
                      style={{ color: isCorrectNow ? "var(--sem-tip)" : "var(--sem-alert)" }}
                    >
                      {isCorrectNow ? "Comparar con el desarrollo" : `Ver por qué es ${activeQ.correctAnswer}`}
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {!isSim && (
          <div className={clsx((!showFeedback || solOpen) && "border-t border-[var(--border-subtle)] pt-3.5")}>
            {(!showFeedback || solOpen) && (
              <button
                type="button"
                aria-expanded={solOpen}
                onClick={() => setRevealedSol((p) => ({ ...p, [activeQ.number]: !p[activeQ.number] }))}
                className="pressable inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-[var(--text-primary)] md:h-9"
              >
                {solOpen ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
                {solOpen ? "Ocultar desarrollo" : "Ver desarrollo"}
              </button>
            )}
            <AnimatePresence initial={false}>
              {solOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.11 } }}
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  className={clsx(
                    "mt-3 rounded-[12px] border-t p-4 text-[15px]",
                    isCorrectNow || selfEvals[activeQ.number] === "mastered"
                      ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]",
                  )}
                >
                  {activeQ.solutionSummary.length > 0 && isOpenEnded && (
                    <p className="mb-2 text-[14px] font-semibold text-[var(--text-primary)]">
                      Respuesta: <InlineNodes nodes={activeQ.solutionSummary} />
                    </p>
                  )}
                  <NestedSurfaceContext.Provider value={true}>
                    <ContentBlocks blocks={activeQ.solutionBlocks} fallbackPdfUrl={pdfSolUrl} />
                  </NestedSurfaceContext.Provider>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        </motion.div>
      </article>

      {/* Navegación inferior minimalista */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => goToQuestion(Math.max(0, currentIdx - 1), -1)}
          disabled={currentIdx === 0}
          className="btn-secondary disabled:opacity-40"
        >
          <ChevronLeft size={16} strokeWidth={1.75} />
          Anterior
        </button>

        <span className="hidden font-mono-tabular text-[13px] text-[var(--text-muted)] sm:inline">
          {currentIdx + 1} / {questions.length}
        </span>

        {currentIdx < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => goToQuestion(Math.min(questions.length - 1, currentIdx + 1), 1)}
            className="btn-primary"
          >
            Siguiente
            <ChevronRight size={16} strokeWidth={1.75} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (isSim && answeredCount < questions.length) setConfirmSubmitOpen(true);
              else finishSession();
            }}
            className="btn-primary"
          >
            <Check size={16} strokeWidth={1.75} />
            {isSim ? "Entregar" : "Guardar sesión"}
          </button>
        )}
      </div>

      {isSim && currentIdx < questions.length - 1 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              if (answeredCount < questions.length) setConfirmSubmitOpen(true);
              else finishSession();
            }}
            className="pressable h-11 text-[13.5px] font-medium text-[var(--text-muted)] underline underline-offset-4 md:h-9"
          >
            Entregar simulacro ({answeredCount}/{questions.length})
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="¿Entregar simulacro incompleto?"
        description={`Te faltan ${questions.length - answeredCount} preguntas por responder.`}
        confirmLabel="Entregar igual"
        cancelLabel="Seguir respondiendo"
        onConfirm={() => finishSession()}
      />

      <ConfirmDialog
        open={confirmExitOpen}
        onOpenChange={(next) => {
          setConfirmExitOpen(next);
          if (!next) setPendingExitRoute(null);
        }}
        title="¿Salir sin entregar?"
        description="Perderás las respuestas marcadas en esta sesión."
        confirmLabel="Salir sin entregar"
        cancelLabel="Seguir respondiendo"
        destructive
        onConfirm={() => {
          if (pendingExitRoute) {
            const target = pendingExitRoute;
            setPendingExitRoute(null);
            navigate(target);
          } else if (mod.kind === "simulacro") {
            setMode("intro");
          } else {
            navigate(`/ruta/${mod.trackId}`);
          }
        }}
      />
    </div>
  );
}
