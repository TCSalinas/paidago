import clsx from "clsx";
import { Check, ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ContentBlocks, InlineNodes } from "../components/MathText";
import { ErrorBankSkeleton } from "../components/Skeletons";
import { loadModuleDetail, resolvePdfUrl } from "../lib/contentLoader";
import { useApp } from "../lib/store";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import type { ErrorBankItem, ModuleDetail, QuestionItem } from "../types/content";

function formatLastAnswer(val: string | null): string {
  if (!val) return "";
  if (val === "doubt") return "Con dudas";
  if (val === "review") return "Por repasar";
  if (val === "mastered") return "Lograda";
  return val;
}

export function ErrorBankPage() {
  const { manifest, manifestLoading, manifestError, state, resolveError } = useApp();
  useDocumentMeta({
    title: "Repaso de errores",
    description: "Reintenta las preguntas que fallaste en guías y simulacros con solucionario paso a paso.",
    canonicalPath: "/repaso",
  });
  const [filterTrack, setFilterTrack] = useState<string>("all");
  const [showResolved, setShowResolved] = useState(false);

  const [activeError, setActiveError] = useState<ErrorBankItem | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<QuestionItem | null>(null);
  const [activePdfUrls, setActivePdfUrls] = useState<{ guide: string | null; sol: string | null }>({ guide: null, sol: null });
  const [loadingQ, setLoadingQ] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [showSol, setShowSol] = useState(false);

  const items = useMemo(() => {
    return Object.values(state.errors)
      .filter((e) => (showResolved ? true : !e.resolved))
      .filter((e) => (filterTrack === "all" ? true : e.trackId === filterTrack))
      .sort((a, b) => (a.lastSeenAt < b.lastSeenAt ? 1 : -1));
  }, [state.errors, filterTrack, showResolved]);

  useEffect(() => {
    if (!activeError) return;
    let mounted = true;
    setLoadingQ(true);
    setPicked(null);
    setShowSol(false);
    const numStr = activeError.questionKey.split(":q")[1];
    const qNum = Number(numStr);
    loadModuleDetail(activeError.moduleId)
      .then((mod: ModuleDetail) => {
        if (!mounted) return;
        const found = mod.practice?.questions.find((q) => q.number === qNum) || null;
        setActiveQuestion(found);
        setActivePdfUrls({
          guide: resolvePdfUrl(mod.pdfPaths?.guide),
          sol: resolvePdfUrl(mod.pdfPaths?.solution),
        });
        setLoadingQ(false);
      })
      .catch(() => {
        if (mounted) setLoadingQ(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeError]);

  const moduleTitle = (id: string) => manifest?.modules.find((m) => m.id === id)?.title || id;

  const handleResolve = (key: string, resolved: boolean) => {
    resolveError(key, resolved);
    if (resolved) {
      toast.success("Marcada como dominada", {
        action: {
          label: "Deshacer",
          onClick: () => resolveError(key, false),
        },
      });
    } else {
      toast("Reabierta para repasar");
    }
  };

  if (manifestLoading) return <ErrorBankSkeleton />;
  if (manifestError || !manifest) {
    return (
      <div className="card-surface mx-auto max-w-lg p-6 text-center">
        <p className="font-semibold text-[var(--sem-alert)]">No pudimos cargar tus errores</p>
        <p className="mt-1 text-[14px] text-[var(--text-muted)]">{manifestError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="border-b border-[var(--border-subtle)] pb-4 font-display text-[clamp(1.75rem,3.6vw,2.4rem)] font-bold text-[var(--text-primary)]">
        Repaso de errores
      </h1>

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={filterTrack === "all"}
            onClick={() => setFilterTrack("all")}
            className={clsx(
              "pressable h-11 rounded-[var(--radius-control)] border px-4 text-[13.5px] font-medium md:h-9",
              filterTrack === "all"
                ? "border-[var(--text-primary)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            Todos
          </button>
          {(manifest?.tracks || [])
            .filter((t) => Object.values(state.errors).some((e) => e.trackId === t.id))
            .map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={filterTrack === t.id}
                onClick={() => setFilterTrack(t.id)}
                className={clsx(
                  "pressable h-11 rounded-[var(--radius-control)] border px-4 text-[13.5px] font-medium md:h-9",
                  filterTrack === t.id
                    ? "border-[var(--text-primary)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                {t.name}
              </button>
            ))}
        </div>

        <button
          type="button"
          aria-pressed={showResolved}
          onClick={() => setShowResolved((v) => !v)}
          className={clsx(
            "pressable inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] border px-4 text-[13.5px] font-medium md:h-9",
            showResolved
              ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          <span
            className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border"
            style={{
              borderColor: showResolved ? "var(--sem-tip)" : "var(--border-control)",
              backgroundColor: showResolved ? "var(--sem-tip)" : "transparent",
              color: "var(--sem-tip-on)",
            }}
            aria-hidden="true"
          >
            {showResolved && <Check size={12} strokeWidth={2.5} />}
          </span>
          Mostrar dominadas
        </button>
      </div>

      {/* Reintento activo */}
      <AnimatePresence initial={false}>
        {activeError && (
          <motion.section
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="card-surface space-y-4 p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                  {activeError.questionKey.replace(":q", " · P")}
                </p>
                <h2 className="font-display text-[19px] font-bold text-[var(--text-primary)]">
                  {moduleTitle(activeError.moduleId)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveError(null);
                  setActiveQuestion(null);
                }}
                className="btn-secondary h-11 px-3 text-[13.5px] md:h-9"
              >
                Cerrar
              </button>
            </div>

            {loadingQ ? (
              <div className="space-y-3">
                <div className="skeleton h-20 w-full" />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="skeleton h-12 w-full" />
                  <div className="skeleton h-12 w-full" />
                </div>
              </div>
            ) : !activeQuestion ? (
              <p className="text-[14px] text-[var(--text-muted)]">No pudimos cargar el enunciado.</p>
            ) : (
              <div className="space-y-4">
                <ContentBlocks blocks={activeQuestion.promptBlocks} fallbackPdfUrl={activePdfUrls.guide} />

                {activeQuestion.questionType !== "open_ended" && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeQuestion.options.map((opt) => {
                      const isPick = picked === opt.key;
                      const isKey = opt.key === activeQuestion.correctAnswer;
                      let borderColor = "var(--border-subtle)";
                      let bg = "var(--bg-surface)";
                      if (picked) {
                        if (isKey) {
                          borderColor = "var(--sem-tip)";
                          bg = "var(--sem-tip-bg)";
                        } else if (isPick) {
                          borderColor = "var(--sem-alert)";
                          bg = "var(--sem-alert-bg)";
                        }
                      }
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={isPick}
                          onClick={() => setPicked(opt.key)}
                          className="pressable flex min-h-[50px] items-center gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-left"
                          style={{ borderColor, backgroundColor: bg }}
                        >
                          <span className="font-mono-tabular text-[13px] font-semibold">{opt.key})</span>
                          <span className="min-w-0 flex-1 text-[14.5px]">
                            <InlineNodes nodes={opt.content} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {picked && activeQuestion.questionType !== "open_ended" && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="rounded-[12px] border px-3.5 py-2.5 text-[14px] font-medium"
                    style={{
                      borderColor: picked === activeQuestion.correctAnswer ? "var(--sem-tip-border)" : "var(--sem-alert-border)",
                      backgroundColor: picked === activeQuestion.correctAnswer ? "var(--sem-tip-bg)" : "var(--sem-alert-bg)",
                      color: picked === activeQuestion.correctAnswer ? "var(--sem-tip)" : "var(--sem-alert)",
                    }}
                  >
                    {picked === activeQuestion.correctAnswer
                      ? `¡Bien! Marcaste ${activeQuestion.correctAnswer}. Abre el desarrollo si quieres confirmar el método.`
                      : `Casi: elegiste ${picked}, pero la clave es ${activeQuestion.correctAnswer}. Revisa el desarrollo para ubicar la trampa.`}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {((picked && picked === activeQuestion.correctAnswer) ||
                    activeQuestion.questionType === "open_ended") && (
                    <button
                      type="button"
                      onClick={() => {
                        handleResolve(activeError.questionKey, true);
                        setActiveError(null);
                        setActiveQuestion(null);
                      }}
                      className="btn-primary"
                    >
                      <Check size={16} strokeWidth={1.75} />
                      Marcar dominada
                    </button>
                  )}

                  <button
                    type="button"
                    aria-expanded={showSol}
                    onClick={() => setShowSol((s) => !s)}
                    className="btn-secondary !h-11 text-[13.5px] md:!h-9"
                  >
                    {showSol ? <ChevronUp size={15} strokeWidth={1.75} /> : <ChevronDown size={15} strokeWidth={1.75} />}
                    {showSol ? "Ocultar desarrollo" : "Ver desarrollo"}
                  </button>
                </div>

                <AnimatePresence initial={false}>
                  {showSol && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4, transition: { duration: 0.11 } }}
                      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                      className="rounded-[12px] border-t border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] p-4 text-[14.5px]"
                    >
                      <ContentBlocks blocks={activeQuestion.solutionBlocks} fallbackPdfUrl={activePdfUrls.sol} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Lista */}
      {items.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <RotateCcw size={22} strokeWidth={1.75} className="mx-auto text-[var(--text-muted)]" />
          <p className="mt-3 font-display text-[19px] font-bold text-[var(--text-primary)]">
            Sin errores pendientes
          </p>
          <p className="mt-1 text-[14.5px] text-[var(--text-muted)]">
            Las preguntas que falles en guías o simulacros aparecerán aquí.
          </p>
          <Link to="/ruta/paes-m1" className="btn-primary mt-5 inline-flex">
            Ir a practicar
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const qNum = item.questionKey.split(":q")[1];
            return (
              <li
                key={item.questionKey}
                className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular text-[12.5px] font-semibold text-[var(--text-primary)]">
                      P{qNum}
                    </span>
                    <span className="text-[12.5px] text-[var(--text-muted)]">{item.skill}</span>
                    {item.resolved && (
                      <span className="text-[12px] font-medium text-[var(--sem-tip)]">Dominada</span>
                    )}
                  </div>
                  <p className="truncate text-[15px] font-medium text-[var(--text-primary)]">
                    {moduleTitle(item.moduleId)}
                  </p>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    {item.wrongCount} {item.wrongCount === 1 ? "fallo" : "fallos"}
                    {item.lastWrongAnswer ? ` · Última: ${formatLastAnswer(item.lastWrongAnswer)}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveError(item)}
                    className="btn-secondary !h-11 !px-4 text-[14px] font-semibold md:!h-9"
                  >
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolve(item.questionKey, !item.resolved)}
                    className="btn-secondary !h-11 !px-3 text-[13.5px] md:!h-9"
                  >
                    {item.resolved ? "Reabrir" : "Dominada"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
