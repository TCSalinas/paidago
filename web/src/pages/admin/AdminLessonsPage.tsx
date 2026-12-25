import { Dialog } from "@base-ui/react/dialog";
import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  PenLine,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardSkeleton } from "../../components/Skeletons";
import {
  createAdminLesson,
  getAdminLessonDetail,
  listAdminLessons,
  updateAdminLesson,
} from "../../lib/adminApi";
import {
  AXIS_OPTIONS,
  COURSE_TRACK_OPTIONS,
  createCalloutBlock,
  createParagraphBlock,
  slugifySectionId,
} from "../../lib/blockText";
import { clearContentCache } from "../../lib/contentLoader";
import { useApp } from "../../lib/store";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type { AdminLessonSummary } from "../../types/admin";
import type { AxisId, ModuleKind, ModuleStatus, TrackId } from "../../types/content";

const STATUS_META: Record<ModuleStatus, { label: string; className: string }> = {
  published: {
    label: "Publicada",
    className:
      "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]",
  },
  draft: {
    label: "Borrador",
    className:
      "border-[var(--sem-bridge-border)] bg-[var(--sem-bridge-bg)] text-[var(--sem-bridge)]",
  },
  in_progress: {
    label: "En curso",
    className:
      "border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]",
  },
  coming_soon: {
    label: "Próximamente",
    className:
      "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]",
  },
  hidden: {
    label: "Oculta",
    className:
      "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
  },
};

export function AdminLessonsPage() {
  useDocumentMeta({
    title: "Clases · Admin",
    description: "Gestión y ordenamiento de clases de Paidago.",
    canonicalPath: "/admin/clases",
  });

  const navigate = useNavigate();
  const { refreshManifest } = useApp();

  const [lessons, setLessons] = useState<AdminLessonSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filtros
  const [query, setQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modal nueva clase
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newCode, setNewCode] = useState("MOD");
  const [newTrack, setNewTrack] = useState<TrackId>("paes-m1");
  const [newAxis, setNewAxis] = useState<AxisId>("numeros");
  const [newOas, setNewOas] = useState("");
  const [newMinutes, setNewMinutes] = useState(35);
  const [newKind, setNewKind] = useState<ModuleKind>("module");
  const [creating, setCreating] = useState(false);

  const loadLessons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAdminLessons();
      list.sort((a, b) => {
        if (a.trackId !== b.trackId) return a.trackId.localeCompare(b.trackId);
        return a.order - b.order;
      });
      setLessons(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las clases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((l) => {
      if (trackFilter && l.trackId !== trackFilter) return false;
      if (statusFilter && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q) ||
        l.oas.some((oa) => oa.toLowerCase().includes(q))
      );
    });
  }, [lessons, query, trackFilter, statusFilter]);

  const trackLabel = (id: string) =>
    COURSE_TRACK_OPTIONS.find((c) => c.id === id)?.label || id;
  const axisLabel = (id: string) =>
    AXIS_OPTIONS.find((a) => a.id === id)?.label || id;

  const persistLessonPatch = async (
    target: AdminLessonSummary,
    patch: Partial<{ order: number; status: ModuleStatus }>,
    changeNote: string,
  ) => {
    setBusyId(target.id);
    try {
      const detail = await getAdminLessonDetail(target.id);
      const nextOrder = patch.order ?? target.order;
      const nextStatus = patch.status ?? target.status;
      await updateAdminLesson(target.id, {
        trackId: detail.module.trackId,
        axisId: detail.module.axisId,
        unitNumber: detail.module.unitNumber ?? null,
        order: nextOrder,
        code: detail.module.code,
        title: detail.module.title,
        subtitle: detail.module.subtitle,
        oas: detail.module.oas || [],
        kind: detail.module.kind || "module",
        estimatedMinutes: detail.module.estimatedMinutes || 35,
        status: nextStatus,
        lesson: detail.module.lesson,
        changeNote,
      });
      clearContentCache();
      await refreshManifest();
      setLessons((prev) =>
        prev
          .map((item) =>
            item.id === target.id
              ? {
                  ...item,
                  order: nextOrder,
                  status: nextStatus,
                  isOverridden: true,
                  version: item.version + 1,
                }
              : item,
          )
          .sort((a, b) => (a.trackId !== b.trackId ? a.trackId.localeCompare(b.trackId) : a.order - b.order)),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo actualizar la clase");
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVisibility = async (lesson: AdminLessonSummary) => {
    const nextStatus: ModuleStatus =
      lesson.status === "published" ? "hidden" : "published";
    await persistLessonPatch(
      lesson,
      { status: nextStatus },
      nextStatus === "published" ? "Publicada desde listado Admin" : "Ocultada desde listado Admin",
    );
    toast.success(
      nextStatus === "published" ? "Clase publicada" : "Clase ocultada para alumnos",
    );
  };

  const handleMove = async (lesson: AdminLessonSummary, direction: -1 | 1) => {
    const siblings = lessons
      .filter((l) => l.trackId === lesson.trackId)
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex((l) => l.id === lesson.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const neighbor = siblings[swapIdx];

    const newLessonOrder =
      lesson.order === neighbor.order ? neighbor.order + direction : neighbor.order;
    const newNeighborOrder = lesson.order;

    setBusyId(lesson.id);
    try {
      const [detA, detB] = await Promise.all([
        getAdminLessonDetail(lesson.id),
        getAdminLessonDetail(neighbor.id),
      ]);
      await Promise.all([
        updateAdminLesson(lesson.id, {
          trackId: detA.module.trackId,
          axisId: detA.module.axisId,
          unitNumber: detA.module.unitNumber ?? null,
          order: newLessonOrder,
          code: detA.module.code,
          title: detA.module.title,
          subtitle: detA.module.subtitle,
          oas: detA.module.oas || [],
          kind: detA.module.kind || "module",
          estimatedMinutes: detA.module.estimatedMinutes || 35,
          status: detA.module.status,
          lesson: detA.module.lesson,
          changeNote: "Reordenamiento",
        }),
        updateAdminLesson(neighbor.id, {
          trackId: detB.module.trackId,
          axisId: detB.module.axisId,
          unitNumber: detB.module.unitNumber ?? null,
          order: newNeighborOrder,
          code: detB.module.code,
          title: detB.module.title,
          subtitle: detB.module.subtitle,
          oas: detB.module.oas || [],
          kind: detB.module.kind || "module",
          estimatedMinutes: detB.module.estimatedMinutes || 35,
          status: detB.module.status,
          lesson: detB.module.lesson,
          changeNote: "Reordenamiento",
        }),
      ]);
      clearContentCache();
      await refreshManifest();
      await loadLessons();
      toast.success("Orden actualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo reordenar");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const slug = `${newTrack}-${slugifySectionId(newCode)}-${slugifySectionId(newTitle).slice(0, 24)}`;
      const maxOrder = lessons
        .filter((l) => l.trackId === newTrack)
        .reduce((max, l) => Math.max(max, l.order), 0);
      const oaList = newOas
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createAdminLesson({
        id: slug,
        trackId: newTrack,
        axisId: newAxis,
        order: maxOrder + 10,
        code: newCode.trim() || "MOD",
        title: newTitle.trim(),
        subtitle: newSubtitle.trim() || "Clase en preparación",
        oas: oaList,
        kind: newKind,
        estimatedMinutes: Number(newMinutes) || 35,
        status: "draft",
        lesson: {
          sty: newTrack === "paes-m2" ? "paidago_m2" : "paidago_m1",
          kicker: `${newCode.trim() || "MOD"}${oaList.length ? ` · ${oaList.join(", ")}` : ""}`,
          title: newTitle.trim(),
          subtitle: newSubtitle.trim(),
          introBlocks: [
            createCalloutBlock(
              "panorama",
              "Qué aprenderás en esta clase",
              "Escribe aquí la intuición inicial y los objetivos de la sesión.",
            ),
          ],
          sections: [
            {
              id: "idea-central",
              title: "Idea central",
              blocks: [
                createParagraphBlock(
                  "Explica el concepto partiendo de un ejemplo cercano antes de mostrar la fórmula general.",
                ),
              ],
            },
          ],
        },
        changeNote: "Creación inicial (borrador)",
      });
      clearContentCache();
      await refreshManifest();
      setNewOpen(false);
      toast.success("Clase creada en borrador");
      navigate(`/admin/clases/${created.module.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear la clase");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-[clamp(1.7rem,3.4vw,2.2rem)] font-bold text-[var(--text-primary)]">
            Clases
          </h1>
          <p className="text-[14.5px] text-[var(--text-muted)]">
            Edita teoría con vista previa KaTeX, reordena módulos y publica borradores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="btn-primary shrink-0 self-start sm:self-end"
        >
          <Plus size={16} strokeWidth={1.75} />
          Nueva clase
        </button>
      </header>

      {/* Filtros */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_210px_210px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título, código u OA"
            aria-label="Buscar clases"
            className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/30"
          />
        </div>

        <select
          aria-label="Filtrar por ruta"
          value={trackFilter}
          onChange={(e) => setTrackFilter(e.target.value)}
          className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        >
          <option value="">Todas las rutas</option>
          {COURSE_TRACK_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        >
          <option value="">Todos los estados</option>
          <option value="published">Publicada</option>
          <option value="draft">Borrador</option>
          <option value="coming_soon">Próximamente</option>
          <option value="hidden">Oculta</option>
        </select>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-[12px] border border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] px-4 py-3 text-[14px] text-[var(--sem-alert)]"
        >
          {error}
        </p>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : filtered.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <p className="font-display text-[18px] font-bold text-[var(--text-primary)]">
            No encontramos clases con esos filtros
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((lesson) => {
            const stMeta = STATUS_META[lesson.status] || STATUS_META.published;
            const isBusy = busyId === lesson.id;
            return (
              <li
                key={lesson.id}
                className="card-surface flex flex-col gap-3.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                      {trackLabel(lesson.trackId)} · {lesson.code}
                    </span>
                    <span
                      className={clsx(
                        "rounded-[var(--radius-tag)] border px-2 py-0.5 font-medium",
                        stMeta.className,
                      )}
                    >
                      {stMeta.label}
                    </span>
                    {lesson.isCustom && (
                      <span className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[var(--text-primary)]">
                        Propia
                      </span>
                    )}
                    {lesson.isOverridden && !lesson.isCustom && (
                      <span className="text-[var(--text-muted)]">v{lesson.version}</span>
                    )}
                  </div>

                  <Link
                    to={`/admin/clases/${lesson.id}`}
                    className="inline-flex min-h-[44px] items-center font-display text-[17.5px] font-bold text-[var(--text-primary)] hover:underline md:block md:min-h-0"
                  >
                    {lesson.title}
                  </Link>
                  <p className="text-[13.5px] text-[var(--text-muted)]">
                    {axisLabel(lesson.axisId)} · {lesson.sectionCount} secciones ·{" "}
                    {lesson.exerciseCount} ej. · ~{lesson.estimatedMinutes} min
                    {lesson.oas.length > 0 ? ` · ${lesson.oas.join(", ")}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleMove(lesson, -1)}
                    aria-label={`Subir orden de ${lesson.title}`}
                    className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-45 md:h-9 md:w-9"
                  >
                    <ArrowUp size={15} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleMove(lesson, 1)}
                    aria-label={`Bajar orden de ${lesson.title}`}
                    className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-45 md:h-9 md:w-9"
                  >
                    <ArrowDown size={15} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleVisibility(lesson)}
                    className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[36px]"
                  >
                    {lesson.status === "published" ? (
                      <>
                        <EyeOff size={14} strokeWidth={1.75} />
                        Ocultar
                      </>
                    ) : (
                      <>
                        <Eye size={14} strokeWidth={1.75} />
                        Publicar
                      </>
                    )}
                  </button>
                  <Link
                    to={`/admin/clases/${lesson.id}`}
                    className="btn-primary !min-h-[44px] !px-4 text-[13.5px] md:!min-h-[36px]"
                  >
                    <PenLine size={14} strokeWidth={1.75} />
                    Editar
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal: Nueva clase */}
      <Dialog.Root open={newOpen} onOpenChange={setNewOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup className="dialog-popup max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] focus:outline-none">
              <div className="flex items-start justify-between gap-2">
                <Dialog.Title className="font-display text-[20px] font-bold text-[var(--text-primary)]">
                  Nueva clase
                </Dialog.Title>
                <Dialog.Close
                  aria-label="Cerrar"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-10 md:w-10"
                >
                  <X size={18} strokeWidth={1.75} />
                </Dialog.Close>
              </div>
              <p className="mt-1 text-[14px] text-[var(--text-muted)]">
                Se creará como borrador para que puedas redactarla y previsualizarla antes de publicar.
              </p>

              <form onSubmit={handleCreateLesson} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="nl-title"
                    className="mb-1 block text-[13.5px] font-medium text-[var(--text-primary)]"
                  >
                    Título de la clase
                  </label>
                  <input
                    id="nl-title"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ej: Semejanza de triángulos y razón de escala"
                    className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="nl-sub"
                    className="mb-1 block text-[13.5px] font-medium text-[var(--text-primary)]"
                  >
                    Subtítulo breve
                  </label>
                  <input
                    id="nl-sub"
                    value={newSubtitle}
                    onChange={(e) => setNewSubtitle(e.target.value)}
                    placeholder="Resumen en una línea para los estudiantes"
                    className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="nl-track"
                      className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                    >
                      Curso / Ruta
                    </label>
                    <select
                      id="nl-track"
                      value={newTrack}
                      onChange={(e) => setNewTrack(e.target.value as TrackId)}
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    >
                      {COURSE_TRACK_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="nl-axis"
                      className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                    >
                      Eje temático
                    </label>
                    <select
                      id="nl-axis"
                      value={newAxis}
                      onChange={(e) => setNewAxis(e.target.value as AxisId)}
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    >
                      {AXIS_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="nl-code"
                      className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                    >
                      Código
                    </label>
                    <input
                      id="nl-code"
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value)}
                      placeholder="M1-11"
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="nl-min"
                      className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                    >
                      Minutos
                    </label>
                    <input
                      id="nl-min"
                      type="number"
                      min={5}
                      max={240}
                      value={newMinutes}
                      onChange={(e) => setNewMinutes(Number(e.target.value))}
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="nl-kind"
                      className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                    >
                      Tipo
                    </label>
                    <select
                      id="nl-kind"
                      value={newKind}
                      onChange={(e) => setNewKind(e.target.value as ModuleKind)}
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    >
                      <option value="module">Módulo</option>
                      <option value="simulacro">Simulacro</option>
                      <option value="extra">Extra</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="nl-oas"
                    className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
                  >
                    Códigos OA (separados por coma)
                  </label>
                  <input
                    id="nl-oas"
                    value={newOas}
                    onChange={(e) => setNewOas(e.target.value)}
                    placeholder="MA1M OA 10, MA2M OA 08"
                    className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 font-mono-tabular text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <Dialog.Close className="btn-secondary">Cancelar</Dialog.Close>
                  <button type="submit" disabled={creating} className="btn-primary">
                    {creating ? "Creando..." : "Crear y abrir editor"}
                  </button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
