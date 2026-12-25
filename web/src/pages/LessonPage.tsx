import { Drawer } from "@base-ui/react/drawer";
import clsx from "clsx";
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  List,
  PenLine,
  X,
} from "lucide-react";
import { motion, useScroll, useSpring } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ClassJourneyBar } from "../components/ClassJourneyBar";
import { ContentBlocks } from "../components/MathText";
import { LessonSkeleton } from "../components/Skeletons";
import { loadModuleDetail, resolvePdfUrl } from "../lib/contentLoader";
import { getModuleNeighbors } from "../lib/learningPath";
import { getScrollBehavior } from "../lib/scroll";
import { useApp } from "../lib/store";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import type { ModuleDetail } from "../types/content";

export function LessonPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const navigate = useNavigate();
  const { manifest, getModuleMeta, state, isAdmin, markLessonCompleted, toggleBookmark, setLastVisited } = useApp();
  const [mod, setMod] = useState<ModuleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>("");

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 320, damping: 36, restDelta: 0.001 });

  const meta = moduleId ? getModuleMeta(moduleId) : undefined;
  const neighbors = useMemo(
    () => (mod ? getModuleNeighbors(manifest, mod.id) : null),
    [manifest, mod],
  );

  useDocumentMeta({
    title: mod?.lesson?.title || mod?.title || meta?.title,
    description: mod?.lesson?.subtitle || mod?.subtitle || meta?.subtitle,
    canonicalPath: moduleId ? `/clase/${moduleId}` : undefined,
  });

  useEffect(() => {
    if (!moduleId) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadModuleDetail(moduleId)
      .then((data) => {
        if (!active) return;
        setMod(data);
        setActiveSectionId(data.lesson?.sections?.[0]?.id || "");
        setLoading(false);
        setLastVisited(data.id, `/clase/${data.id}`, data.title);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No se pudo cargar la clase.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [moduleId, setLastVisited]);

  // Seguir la sección visible en el índice lateral
  useEffect(() => {
    const secs = mod?.lesson?.sections || [];
    if (secs.length === 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: "-80px 0px -60% 0px", threshold: 0 },
    );
    for (const s of secs) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [mod]);

  if (loading) return <LessonSkeleton />;
  if (error || !mod || !mod.lesson) {
    return (
      <div className="card-surface mx-auto max-w-lg p-8 text-center">
        <p className="font-display text-[20px] font-bold">Clase no disponible</p>
        <p className="mt-1.5 text-[14.5px] text-[var(--text-muted)]">
          {error || "Este módulo aún no tiene clase escrita."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Link to={mod?.practice ? `/practica/${mod.id}` : "/"} className="btn-primary inline-flex">
            {mod?.practice ? "Ir a los ejercicios" : "Volver al inicio"}
          </Link>
          {isAdmin && moduleId && (
            <Link to={`/admin/clases/${moduleId}`} className="btn-secondary inline-flex">
              <PenLine size={15} strokeWidth={1.75} />
              Editar clase
            </Link>
          )}
        </div>
      </div>
    );
  }

  const prog = state.progress[mod.id];
  const isCompleted = Boolean(prog?.lessonCompleted);
  const bookmarkKey = `lesson:${mod.id}`;
  const isBookmarked = Boolean(state.bookmarks[bookmarkKey]);
  const pdfUrl = resolvePdfUrl(mod.pdfPaths?.lesson);
  const sections = mod.lesson.sections;
  const activeSecIdx = Math.max(
    0,
    sections.findIndex((s) => s.id === activeSectionId),
  );
  const qCount = mod.stats?.questionCount || mod.practice?.questions?.length || 0;

  const scrollToSection = (id: string) => {
    setTocOpen(false);
    setActiveSectionId(id);
    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: getScrollBehavior(), block: "start" });
    });
  };

  const handleGoToExercises = () => {
    if (meta && !isCompleted) {
      markLessonCompleted(meta, true);
      toast.success("Teoría lista · Vamos a los ejercicios");
    }
    navigate(`/practica/${mod.id}`);
  };

  const headerActions = (
    <>
      {isAdmin && (
        <Link
          to={`/admin/clases/${mod.id}`}
          className="pressable inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:h-9"
        >
          <PenLine size={14} strokeWidth={1.75} />
          <span>Editar clase</span>
        </Link>
      )}
      <button
        type="button"
        onClick={() => {
          toggleBookmark({
            itemKey: bookmarkKey,
            itemType: "lesson",
            moduleId: mod.id,
            label: mod.title,
          });
          toast(isBookmarked ? "Quitada de guardados" : "Clase guardada");
        }}
        aria-pressed={isBookmarked}
        aria-label={isBookmarked ? "Quitar de guardados" : "Guardar clase"}
        className={clsx(
          "pressable inline-flex h-11 w-11 items-center justify-center rounded-full border md:h-9 md:w-9",
          isBookmarked
            ? "border-[var(--accent-cta)] bg-[var(--accent-soft)] text-[var(--accent-soft-text)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]",
        )}
      >
        <Bookmark size={15} strokeWidth={1.75} fill={isBookmarked ? "currentColor" : "none"} />
      </button>

      {sections.length > 1 && (
        <Drawer.Root open={tocOpen} onOpenChange={setTocOpen} swipeDirection="down">
          <Drawer.Trigger
            aria-label="Abrir índice"
            className="pressable inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] lg:hidden"
          >
            <List size={15} strokeWidth={1.75} />
            <span>Índice</span>
          </Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
            <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center lg:hidden">
              <Drawer.Popup className="drawer-popup pb-safe max-h-[75dvh] w-full rounded-t-[24px] border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-elevated)] focus:outline-none">
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
                <div className="mb-3 flex items-center justify-between">
                  <Drawer.Title className="font-display text-[17px] font-bold text-[var(--text-primary)]">
                    Índice de la clase
                  </Drawer.Title>
                  <Drawer.Close
                    aria-label="Cerrar índice"
                    className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)]"
                  >
                    <X size={18} strokeWidth={1.75} />
                  </Drawer.Close>
                </div>
                <Drawer.Content className="sheet-scroll max-h-[55dvh] overflow-y-auto">
                  <ul className="space-y-1">
                    {sections.map((sec) => (
                      <li key={sec.id}>
                        <button
                          type="button"
                          onClick={() => scrollToSection(sec.id)}
                          aria-current={activeSectionId === sec.id ? "location" : undefined}
                          className={clsx(
                            "pressable flex min-h-[44px] w-full items-center rounded-[12px] px-3.5 py-2 text-left text-[15px] active:bg-[var(--bg-surface-subtle)]",
                            activeSectionId === sec.id
                              ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-soft-text)]"
                              : "text-[var(--text-primary)]",
                          )}
                        >
                          {sec.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </Drawer.Content>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}

      {pdfUrl && (
        <a
          href={pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Descargar PDF"
          className="pressable inline-flex h-11 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:h-9"
        >
          <Download size={14} strokeWidth={1.75} />
          <span className="hidden sm:inline">PDF</span>
        </a>
      )}
    </>
  );

  return (
    <div className="space-y-8">
      {/* Barra fina de lectura GPU-only en el borde superior */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed left-0 right-0 top-0 z-40 h-[2.5px] origin-left bg-[var(--accent-cta)]"
        style={{ scaleX }}
      />

      {/* Hilo superior limpio con acciones integradas en una sola banda */}
      <ClassJourneyBar mod={mod} activeStep="lesson" actions={headerActions} />

      {/* Columna de lectura + índice sticky silencioso en desktop */}
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_220px]">
        <article className="mx-auto w-full max-w-[66ch]" style={{ minWidth: 0 }}>
          <header className="mb-10 space-y-2.5 border-b border-[var(--border-subtle)] pb-6">
            <h1 className="font-display text-[clamp(1.9rem,4vw,2.65rem)] font-bold text-[var(--text-primary)]">
              {mod.lesson.title || mod.title}
            </h1>
            <p className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
              {mod.code}
              {mod.oas.length > 0 ? ` · ${mod.oas.join(" · ")}` : ""}
              {mod.estimatedMinutes ? ` · ~${mod.estimatedMinutes} min` : ""}
            </p>
            {(mod.lesson.subtitle || mod.subtitle) && (
              <p className="pt-1 text-[16px] leading-[1.6] text-[var(--text-muted)]">
                {mod.lesson.subtitle || mod.subtitle}
              </p>
            )}
          </header>

          {mod.lesson.introBlocks.length > 0 && (
            <div className="mb-10">
              <ContentBlocks blocks={mod.lesson.introBlocks} fallbackPdfUrl={pdfUrl} />
            </div>
          )}

          <div className="space-y-12">
            {sections.map((sec) => (
              <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-4">
                <h2 className="border-b border-[var(--border-subtle)] pb-2.5 font-display text-[23px] font-bold text-[var(--text-primary)]">
                  {sec.title}
                </h2>
                <ContentBlocks blocks={sec.blocks} fallbackPdfUrl={pdfUrl} />
              </section>
            ))}
          </div>

          {/* Cierre natural: Paso 1 Teoría → Paso 2 Ejercicios + navegación entre clases */}
          <footer className="mt-14 space-y-5">
            <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="font-display text-[20px] font-bold text-[var(--text-primary)]">
                    {mod.practice
                      ? "¿Listo para practicar esta clase?"
                      : isCompleted
                        ? "Clase completada"
                        : "¿Terminaste de leer?"}
                  </h3>
                  {mod.practice && (
                    <p className="text-[14px] text-[var(--text-muted)]">
                      {qCount} ejercicios con solucionario paso a paso.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 sm:shrink-0 sm:flex-row">
                  {mod.practice ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (!meta) return;
                          const next = !isCompleted;
                          markLessonCompleted(meta, next);
                          toast.success(next ? "Clase completada" : "Clase desmarcada");
                        }}
                        className="btn-secondary"
                      >
                        <Check size={16} strokeWidth={1.75} />
                        {isCompleted ? "Completada" : "Marcar lista"}
                      </button>
                      <button
                        type="button"
                        onClick={handleGoToExercises}
                        className="btn-primary"
                      >
                        <ClipboardList size={16} strokeWidth={1.75} />
                        Pasar a los ejercicios ({qCount})
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!meta) return;
                        const next = !isCompleted;
                        markLessonCompleted(meta, next);
                        toast.success(next ? "Clase completada" : "Clase desmarcada");
                      }}
                      className={isCompleted ? "btn-secondary" : "btn-primary"}
                    >
                      <Check size={16} strokeWidth={1.75} />
                      {isCompleted ? "Desmarcar" : "Marcar completada"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {neighbors && (neighbors.prev || neighbors.next) && (
              <nav
                aria-label="Navegación entre clases"
                className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2"
              >
                {neighbors.prev ? (
                  <Link
                    to={neighbors.prev.hasLesson ? `/clase/${neighbors.prev.id}` : `/practica/${neighbors.prev.id}`}
                    className="card-surface card-interactive flex items-center gap-3 p-4"
                  >
                    <ChevronLeft size={18} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <p className="text-[12px] text-[var(--text-muted)]">Anterior</p>
                      <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {neighbors.prev.title}
                      </p>
                    </div>
                  </Link>
                ) : (
                  <div className="hidden sm:block" />
                )}

                {neighbors.next && (
                  <Link
                    to={neighbors.next.hasLesson ? `/clase/${neighbors.next.id}` : `/practica/${neighbors.next.id}`}
                    className="card-surface card-interactive flex items-center justify-end gap-3 p-4 text-right"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] text-[var(--text-muted)]">Siguiente clase</p>
                      <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {neighbors.next.title}
                      </p>
                    </div>
                    <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" />
                  </Link>
                )}
              </nav>
            )}
          </footer>
        </article>

        {/* Índice lateral sticky silencioso */}
        {sections.length > 0 && (
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold text-[var(--text-muted)]">
                  Contenido
                </p>
                {sections.length > 1 && (
                  <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    {activeSecIdx + 1}/{sections.length}
                  </span>
                )}
              </div>
              <nav aria-label="Secciones de la clase" className="space-y-1">
                {sections.map((sec) => {
                  const isActive = activeSectionId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => scrollToSection(sec.id)}
                      aria-current={isActive ? "location" : undefined}
                      className={clsx(
                        "pressable block w-full rounded-[10px] px-2.5 py-1.5 text-left text-[13.5px] leading-[1.35] transition-colors",
                        isActive
                          ? "bg-[var(--bg-surface-subtle)] font-semibold text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      {sec.title}
                    </button>
                  );
                })}
              </nav>
              {mod.practice && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleGoToExercises}
                    className="btn-secondary w-full text-[13.5px]"
                  >
                    <ClipboardList size={15} strokeWidth={1.75} />
                    Ir a ejercicios ({qCount})
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
