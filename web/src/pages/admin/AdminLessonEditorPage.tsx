import { Drawer } from "@base-ui/react/drawer";
import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { ContentBlocks } from "../../components/MathText";
import { LessonSkeleton } from "../../components/Skeletons";
import {
  getAdminLessonDetail,
  restoreAdminLesson,
  updateAdminLesson,
} from "../../lib/adminApi";
import {
  AXIS_OPTIONS,
  CALLOUT_VARIANT_LABELS,
  CALLOUT_VARIANTS,
  COURSE_TRACK_OPTIONS,
  createCalloutBlock,
  createExampleBlock,
  createListBlock,
  createMathDisplayBlock,
  createParagraphBlock,
  createSubheadingBlock,
  exportModuleToJson,
  exportModuleToLatex,
  parseBlocksFromText,
  parseInlineText,
  serializeBlocksToText,
  serializeInlineNodes,
  slugifySectionId,
} from "../../lib/blockText";
import { clearContentCache } from "../../lib/contentLoader";
import { useApp } from "../../lib/store";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type { AdminModuleRevision } from "../../types/admin";
import type {
  AxisId,
  CalloutVariant,
  ContentBlock,
  LessonData,
  LessonSection,
  ModuleDetail,
  ModuleKind,
  ModuleStatus,
  TrackId,
} from "../../types/content";

type EditorMode = "visual" | "text";
type MobilePane = "edit" | "preview";

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function parseApiDate(iso: string): Date {
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }
  return new Date(trimmed);
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-CL", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parseApiDate(iso));
  } catch {
    return iso;
  }
}

export function AdminLessonEditorPage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const { refreshManifest } = useApp();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Versionado
  const [isOverridden, setIsOverridden] = useState(false);
  const [isCustom, setIsCustom] = useState(false);
  const [version, setVersion] = useState(1);
  const [revisions, setRevisions] = useState<AdminModuleRevision[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmRestoreBase, setConfirmRestoreBase] = useState(false);
  const [revisionToRestore, setRevisionToRestore] = useState<AdminModuleRevision | null>(
    null,
  );

  // Metadatos editables
  const [trackId, setTrackId] = useState<TrackId>("paes-m1");
  const [axisId, setAxisId] = useState<AxisId>("numeros");
  const [unitNumber, setUnitNumber] = useState<number | null>(null);
  const [order, setOrder] = useState(100);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [oasText, setOasText] = useState("");
  const [kind, setKind] = useState<ModuleKind>("module");
  const [estimatedMinutes, setEstimatedMinutes] = useState(35);
  const [status, setStatus] = useState<ModuleStatus>("published");
  const [changeNote, setChangeNote] = useState("");
  const [baseModule, setBaseModule] = useState<ModuleDetail | null>(null);

  // Contenido editable
  const [introBlocks, setIntroBlocks] = useState<ContentBlock[]>([]);
  const [sections, setSections] = useState<LessonSection[]>([]);
  const [selectedSectionIdx, setSelectedSectionIdx] = useState<number>(0); // -1 = intro
  const [editorMode, setEditorMode] = useState<EditorMode>("visual");
  const [textDraft, setTextDraft] = useState("");
  const [mobilePane, setMobilePane] = useState<MobilePane>("edit");

  useDocumentMeta({
    title: title ? `Editar: ${title} · Admin` : "Editor de clases · Admin",
    canonicalPath: moduleId ? `/admin/clases/${moduleId}` : "/admin/clases",
  });

  const hydrate = useCallback((mod: ModuleDetail) => {
    setBaseModule(mod);
    setTrackId(mod.trackId);
    setAxisId(mod.axisId);
    setUnitNumber(mod.unitNumber ?? null);
    setOrder(mod.order ?? 100);
    setCode(mod.code || "");
    setTitle(mod.title || "");
    setSubtitle(mod.subtitle || "");
    setOasText((mod.oas || []).join(", "));
    setKind(mod.kind || "module");
    setEstimatedMinutes(mod.estimatedMinutes || 35);
    setStatus(mod.status || "published");

    const intros = mod.lesson?.introBlocks ? structuredClone(mod.lesson.introBlocks) : [];
    const secs = mod.lesson?.sections ? structuredClone(mod.lesson.sections) : [];
    setIntroBlocks(intros);
    setSections(secs);
    const firstIdx = secs.length > 0 ? 0 : -1;
    setSelectedSectionIdx(firstIdx);
    const initialBlocks = firstIdx === -1 ? intros : secs[firstIdx]?.blocks || [];
    setTextDraft(serializeBlocksToText(initialBlocks));
  }, []);

  const load = useCallback(async () => {
    if (!moduleId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminLessonDetail(moduleId);
      setIsOverridden(res.isOverridden);
      setIsCustom(res.isCustom);
      setVersion(res.version);
      setRevisions(res.revisions);
      hydrate(res.module);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la clase.");
    } finally {
      setLoading(false);
    }
  }, [moduleId, hydrate]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeBlocks = useMemo(() => {
    if (selectedSectionIdx === -1) return introBlocks;
    return sections[selectedSectionIdx]?.blocks || [];
  }, [selectedSectionIdx, introBlocks, sections]);

  const commitActiveBlocks = useCallback(
    (next: ContentBlock[]) => {
      if (selectedSectionIdx === -1) {
        setIntroBlocks(next);
      } else {
        setSections((prev) =>
          prev.map((sec, i) => (i === selectedSectionIdx ? { ...sec, blocks: next } : sec)),
        );
      }
    },
    [selectedSectionIdx],
  );

  // Sincronizar texto al cambiar sección
  const selectSection = (nextIdx: number) => {
    if (editorMode === "text") {
      commitActiveBlocks(parseBlocksFromText(textDraft));
    }
    setSelectedSectionIdx(nextIdx);
    const nextBlocks = nextIdx === -1 ? introBlocks : sections[nextIdx]?.blocks || [];
    setTextDraft(serializeBlocksToText(nextBlocks));
  };

  // Alternar entre bloques visuales y texto/LaTeX
  const switchMode = (nextMode: EditorMode) => {
    if (nextMode === editorMode) return;
    if (nextMode === "text") {
      setTextDraft(serializeBlocksToText(activeBlocks));
    } else {
      commitActiveBlocks(parseBlocksFromText(textDraft));
    }
    setEditorMode(nextMode);
  };

  const getMergedLessonSnapshot = (): {
    intros: ContentBlock[];
    secs: LessonSection[];
    lesson: LessonData;
  } => {
    let intros = introBlocks;
    let secs = sections;
    if (editorMode === "text") {
      const parsed = parseBlocksFromText(textDraft);
      if (selectedSectionIdx === -1) {
        intros = parsed;
      } else {
        secs = sections.map((sec, i) =>
          i === selectedSectionIdx ? { ...sec, blocks: parsed } : sec,
        );
      }
    }
    const oas = oasText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const lesson: LessonData = {
      sty: baseModule?.lesson?.sty || (trackId === "paes-m2" ? "paidago_m2" : "paidago_m1"),
      kicker:
        baseModule?.lesson?.kicker ||
        `${code.trim()}${oas.length ? ` · ${oas.join(", ")}` : ""}`,
      title: title.trim(),
      subtitle: subtitle.trim(),
      introBlocks: intros,
      sections: secs,
    };
    return { intros, secs, lesson };
  };

  const buildCurrentModuleDetail = (): ModuleDetail => {
    const { lesson } = getMergedLessonSnapshot();
    const oas = oasText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      id: moduleId || "",
      trackId,
      axisId,
      unitNumber,
      order: Number(order) || 100,
      code: code.trim() || "MOD",
      title: title.trim() || "Sin título",
      subtitle: subtitle.trim(),
      oas,
      kind,
      estimatedMinutes: Number(estimatedMinutes) || 35,
      status,
      relatedModules: baseModule?.relatedModules || [],
      pdfPaths: baseModule?.pdfPaths || {},
      stats: {
        lessonSections: lesson.sections.length,
        questionCount: baseModule?.stats?.questionCount || 0,
        hasDataSufficiency: baseModule?.stats?.hasDataSufficiency || false,
        hasOpenEnded: baseModule?.stats?.hasOpenEnded || false,
        figureCount: baseModule?.stats?.figureCount || 0,
      },
      lesson,
      practice: baseModule?.practice || null,
    };
  };

  const handleSave = async () => {
    if (!moduleId) return;
    if (!title.trim()) {
      toast.error("El título de la clase es obligatorio");
      return;
    }
    setSaving(true);
    try {
      const { intros, secs, lesson } = getMergedLessonSnapshot();
      setIntroBlocks(intros);
      setSections(secs);
      const oas = oasText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await updateAdminLesson(moduleId, {
        trackId,
        axisId,
        unitNumber,
        order: Number(order) || 100,
        code: code.trim() || "MOD",
        title: title.trim(),
        subtitle: subtitle.trim(),
        oas,
        kind,
        estimatedMinutes: Number(estimatedMinutes) || 35,
        status,
        lesson,
        changeNote: changeNote.trim() || "Actualización desde editor web",
      });
      setIsOverridden(res.isOverridden);
      setIsCustom(res.isCustom);
      setVersion(res.version);
      setRevisions(res.revisions);
      setChangeNote("");
      clearContentCache();
      await refreshManifest();
      toast.success(`Clase guardada (v${res.version})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al guardar la clase");
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (payload: { revisionId?: string; toBase?: boolean }) => {
    if (!moduleId) return;
    setSaving(true);
    try {
      const res = await restoreAdminLesson(moduleId, payload);
      setIsOverridden(res.isOverridden);
      setIsCustom(res.isCustom);
      setVersion(res.version);
      setRevisions(res.revisions);
      hydrate(res.module);
      setHistoryOpen(false);
      clearContentCache();
      await refreshManifest();
      toast.success(
        payload.toBase
          ? "Clase restaurada a la versión base .tex"
          : "Revisión restaurada",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo restaurar");
    } finally {
      setSaving(false);
      setRevisionToRestore(null);
      setConfirmRestoreBase(false);
    }
  };

  /* Operaciones sobre secciones */
  const addSection = () => {
    if (editorMode === "text") {
      commitActiveBlocks(parseBlocksFromText(textDraft));
    }
    const newSec: LessonSection = {
      id: `${slugifySectionId("seccion")}-${sections.length + 1}`,
      title: `Sección ${sections.length + 1}`,
      blocks: [createParagraphBlock("Escribe el desarrollo de esta sección...")],
    };
    const nextSections = [...sections, newSec];
    setSections(nextSections);
    setSelectedSectionIdx(nextSections.length - 1);
    setTextDraft(serializeBlocksToText(newSec.blocks));
  };

  const renameActiveSection = (newSecTitle: string) => {
    if (selectedSectionIdx < 0) return;
    setSections((prev) =>
      prev.map((sec, i) =>
        i === selectedSectionIdx
          ? {
              ...sec,
              title: newSecTitle,
              id: slugifySectionId(newSecTitle) || sec.id,
            }
          : sec,
      ),
    );
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setSections(copy);
    if (selectedSectionIdx === idx) setSelectedSectionIdx(target);
    else if (selectedSectionIdx === target) setSelectedSectionIdx(idx);
  };

  const removeSection = (idx: number) => {
    const next = sections.filter((_, i) => i !== idx);
    setSections(next);
    const nextIdx = next.length === 0 ? -1 : Math.min(idx, next.length - 1);
    setSelectedSectionIdx(nextIdx);
    const nextBlocks = nextIdx === -1 ? introBlocks : next[nextIdx]?.blocks || [];
    setTextDraft(serializeBlocksToText(nextBlocks));
  };

  /* Operaciones sobre bloques visuales */
  const addBlock = (block: ContentBlock) => {
    commitActiveBlocks([...activeBlocks, block]);
  };

  const updateBlock = (idx: number, nextBlock: ContentBlock) => {
    commitActiveBlocks(activeBlocks.map((b, i) => (i === idx ? nextBlock : b)));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeBlocks.length) return;
    const copy = [...activeBlocks];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    commitActiveBlocks(copy);
  };

  const duplicateBlock = (idx: number) => {
    const clone = structuredClone(activeBlocks[idx]);
    const copy = [...activeBlocks];
    copy.splice(idx + 1, 0, clone);
    commitActiveBlocks(copy);
  };

  const deleteBlock = (idx: number) => {
    commitActiveBlocks(activeBlocks.filter((_, i) => i !== idx));
  };

  const previewBlocks = useMemo(() => {
    if (editorMode === "text") {
      return parseBlocksFromText(textDraft);
    }
    return activeBlocks;
  }, [editorMode, textDraft, activeBlocks]);

  if (loading) return <LessonSkeleton />;

  if (error || !moduleId) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/clases"
          className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:min-h-0"
        >
          <ChevronLeft size={16} strokeWidth={1.75} />
          Volver a clases
        </Link>
        <div className="card-surface p-6">
          <p className="font-display text-[19px] font-bold text-[var(--text-primary)]">
            No pudimos abrir esta clase
          </p>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">{error}</p>
        </div>
      </div>
    );
  }

  const activeSection =
    selectedSectionIdx >= 0 ? sections[selectedSectionIdx] : null;

  return (
    <div className="space-y-6">
      {/* Barra superior de acciones */}
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-muted)]">
            <Link
              to="/admin/clases"
              className="inline-flex min-h-[44px] items-center gap-1 hover:text-[var(--text-primary)] md:min-h-0"
            >
              <ChevronLeft size={15} strokeWidth={1.75} />
              Clases
            </Link>
            <span>·</span>
            <span className="font-mono-tabular">
              {moduleId} · v{version}
              {isCustom ? " (propia)" : isOverridden ? " (editada)" : " (base .tex)"}
            </span>
          </div>
          <h1 className="truncate font-display text-[clamp(1.5rem,3vw,2rem)] font-bold text-[var(--text-primary)]">
            {title || "Editor de clase"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/admin/ejercicios?moduleId=${encodeURIComponent(moduleId)}`}
            className="btn-secondary !min-h-[44px] !px-3.5 text-[13px] md:!min-h-[38px]"
          >
            <ClipboardList size={14} strokeWidth={1.75} />
            Ejercicios
          </Link>
          <Link
            to={`/clase/${moduleId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary !min-h-[44px] !px-3.5 text-[13px] md:!min-h-[38px]"
          >
            <ExternalLink size={14} strokeWidth={1.75} />
            Ver alumno
          </Link>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="btn-secondary !min-h-[44px] !px-3.5 text-[13px] md:!min-h-[38px]"
          >
            <History size={14} strokeWidth={1.75} />
            Historial ({revisions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(
                `${moduleId}.json`,
                exportModuleToJson(buildCurrentModuleDetail()),
                "application/json",
              );
              toast.success("JSON descargado");
            }}
            className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
          >
            <Download size={14} strokeWidth={1.75} />
            JSON
          </button>
          <button
            type="button"
            onClick={() => {
              downloadTextFile(
                `${moduleId}.tex`,
                exportModuleToLatex(buildCurrentModuleDetail()),
                "application/x-tex",
              );
              toast.success("Archivo .tex descargado");
            }}
            className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
          >
            <Download size={14} strokeWidth={1.75} />
            .tex
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="btn-primary !min-h-[44px] !px-5 text-[13.5px] md:!min-h-[38px]"
          >
            <Save size={15} strokeWidth={1.75} />
            {saving ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </header>

      {/* Metadatos */}
      <section className="card-surface space-y-4 p-5">
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label
              htmlFor="ed-title"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Título
            </label>
            <input
              id="ed-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ed-code"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Código
            </label>
            <input
              id="ed-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ed-status"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Estado
            </label>
            <select
              id="ed-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ModuleStatus)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            >
              <option value="published">Publicada</option>
              <option value="draft">Borrador</option>
              <option value="coming_soon">Próximamente</option>
              <option value="hidden">Oculta</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="ed-sub"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Subtítulo
            </label>
            <input
              id="ed-sub"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="ed-track"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Curso / Ruta
            </label>
            <select
              id="ed-track"
              value={trackId}
              onChange={(e) => setTrackId(e.target.value as TrackId)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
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
              htmlFor="ed-axis"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Eje
            </label>
            <select
              id="ed-axis"
              value={axisId}
              onChange={(e) => setAxisId(e.target.value as AxisId)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            >
              {AXIS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="ed-oas"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Códigos OA (separados por coma)
            </label>
            <input
              id="ed-oas"
              value={oasText}
              onChange={(e) => setOasText(e.target.value)}
              placeholder="MA1M OA 04, MA2M OA 02"
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 font-mono-tabular text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="ed-min"
                className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
              >
                Minutos
              </label>
              <input
                id="ed-min"
                type="number"
                min={5}
                max={240}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="ed-order"
                className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
              >
                Orden
              </label>
              <input
                id="ed-order"
                type="number"
                value={order}
                onChange={(e) => setOrder(Number(e.target.value))}
                className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ed-note"
              className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
            >
              Nota de cambio (opcional)
            </label>
            <input
              id="ed-note"
              value={changeNote}
              onChange={(e) => setChangeNote(e.target.value)}
              placeholder="Ej: Ajusté ejemplo 2"
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Selector de secciones + modo editor */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => selectSection(-1)}
              className={clsx(
                "pressable inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-3.5 text-[13px] font-medium md:min-h-[34px]",
                selectedSectionIdx === -1
                  ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
              )}
            >
              Introducción ({introBlocks.length})
            </button>
            {sections.map((sec, idx) => (
              <button
                key={`${sec.id}-${idx}`}
                type="button"
                onClick={() => selectSection(idx)}
                className={clsx(
                  "pressable inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap md:min-h-[34px]",
                  selectedSectionIdx === idx
                    ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]",
                )}
              >
                {idx + 1}. {sec.title}
              </button>
            ))}
            <button
              type="button"
              onClick={addSection}
              className="pressable inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] bg-transparent px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] md:min-h-[34px]"
            >
              <Plus size={14} strokeWidth={1.75} />
              Sección
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                aria-pressed={editorMode === "visual"}
                onClick={() => switchMode("visual")}
                className={clsx(
                  "pressable min-h-[44px] rounded-full px-3.5 text-[13px] font-medium md:min-h-[32px]",
                  editorMode === "visual"
                    ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]",
                )}
              >
                Bloques visuales
              </button>
              <button
                type="button"
                aria-pressed={editorMode === "text"}
                onClick={() => switchMode("text")}
                className={clsx(
                  "pressable min-h-[44px] rounded-full px-3.5 text-[13px] font-medium md:min-h-[32px]",
                  editorMode === "text"
                    ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]",
                )}
              >
                Texto / LaTeX
              </button>
            </div>

            {/* Pestañas Editar / Vista previa en móvil */}
            <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 lg:hidden">
              <button
                type="button"
                aria-pressed={mobilePane === "edit"}
                onClick={() => setMobilePane("edit")}
                className={clsx(
                  "pressable min-h-[44px] rounded-full px-3 text-[13px] font-medium",
                  mobilePane === "edit"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)]",
                )}
              >
                Editar
              </button>
              <button
                type="button"
                aria-pressed={mobilePane === "preview"}
                onClick={() => setMobilePane("preview")}
                className={clsx(
                  "pressable min-h-[44px] rounded-full px-3 text-[13px] font-medium",
                  mobilePane === "preview"
                    ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                    : "text-[var(--text-muted)]",
                )}
              >
                Vista previa
              </button>
            </div>
          </div>
        </div>

        {/* Nombre y acciones de la sección activa */}
        {activeSection && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Título de la sección"
              value={activeSection.title}
              onChange={(e) => renameActiveSection(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 font-display text-[16px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => moveSection(selectedSectionIdx, -1)}
              disabled={selectedSectionIdx === 0}
              aria-label="Mover sección hacia arriba"
              className="btn-secondary !min-h-[44px] !w-11 !px-0 md:!min-h-[38px] md:!w-[38px]"
            >
              <ArrowUp size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => moveSection(selectedSectionIdx, 1)}
              disabled={selectedSectionIdx === sections.length - 1}
              aria-label="Mover sección hacia abajo"
              className="btn-secondary !min-h-[44px] !w-11 !px-0 md:!min-h-[38px] md:!w-[38px]"
            >
              <ArrowDown size={15} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => removeSection(selectedSectionIdx)}
              aria-label="Eliminar sección"
              className="btn-secondary !min-h-[44px] !w-11 !px-0 text-[var(--sem-alert)] md:!min-h-[38px] md:!w-[38px]"
            >
              <Trash2 size={15} strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Área híbrida lado a lado en desktop */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Columna Editor */}
          <div className={clsx("min-w-0 space-y-4", mobilePane === "preview" && "hidden lg:block")}>
            {editorMode === "text" ? (
              <div className="card-surface space-y-3 p-4">
                <p className="text-[12.5px] leading-[1.5] text-[var(--text-muted)]">
                  Usa <code className="font-mono-tabular">$...$</code> para matemática inline,{" "}
                  <code className="font-mono-tabular">$$...$$</code> en bloque,{" "}
                  <code className="font-mono-tabular">**negrita**</code>,{" "}
                  <code className="font-mono-tabular">### Subtítulo</code>,{" "}
                  <code className="font-mono-tabular">:::definicion Título</code> o entornos{" "}
                  <code className="font-mono-tabular">\begin&#123;ejemplo&#125;</code>.
                </p>
                <textarea
                  aria-label="Editor de texto y LaTeX"
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  rows={22}
                  spellCheck={false}
                  className="w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3.5 font-mono-tabular text-[14px] leading-[1.6] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-3">
                {activeBlocks.length === 0 ? (
                  <div className="card-surface p-6 text-center text-[14px] text-[var(--text-muted)]">
                    Esta sección aún no tiene bloques. Añade uno abajo.
                  </div>
                ) : (
                  activeBlocks.map((block, idx) => (
                    <BlockEditorCard
                      key={idx}
                      block={block}
                      index={idx}
                      total={activeBlocks.length}
                      onChange={(next) => updateBlock(idx, next)}
                      onMove={(dir) => moveBlock(idx, dir)}
                      onDuplicate={() => duplicateBlock(idx)}
                      onDelete={() => deleteBlock(idx)}
                    />
                  ))
                )}

                {/* Barra para añadir nuevos bloques */}
                <div className="card-surface space-y-2.5 p-4">
                  <p className="text-[12.5px] font-semibold text-[var(--text-muted)]">
                    Añadir bloque
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => addBlock(createParagraphBlock(""))}
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Párrafo
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock(createSubheadingBlock("Nuevo subtítulo"))}
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Subtítulo
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock(createMathDisplayBlock("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"))}
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Fórmula
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock(createCalloutBlock("definicion"))}
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Recuadro
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        addBlock(
                          createExampleBlock(
                            "Ejemplo guiado",
                            "Escribe el enunciado y desarrollo paso a paso.",
                          ),
                        )
                      }
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Ejemplo
                    </button>
                    <button
                      type="button"
                      onClick={() => addBlock(createListBlock(["Primer punto", "Segundo punto"]))}
                      className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <Plus size={14} strokeWidth={1.75} />
                      Lista
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Columna Vista previa KaTeX en vivo */}
          <div className={clsx("min-w-0", mobilePane === "edit" && "hidden lg:block")}>
            <div className="card-surface lg:sticky lg:top-20 p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <p className="text-[13px] font-semibold text-[var(--text-muted)]">
                  Vista previa en vivo (KaTeX)
                </p>
                <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                  {previewBlocks.length} bloques
                </span>
              </div>

              {activeSection && (
                <h2 className="mb-4 border-b border-[var(--border-subtle)] pb-2 font-display text-[22px] font-bold text-[var(--text-primary)]">
                  {activeSection.title}
                </h2>
              )}

              {previewBlocks.length === 0 ? (
                <p className="py-8 text-center text-[14px] text-[var(--text-muted)]">
                  Sin contenido para previsualizar.
                </p>
              ) : (
                <ContentBlocks blocks={previewBlocks} />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Drawer: Historial de versiones */}
      <Drawer.Root open={historyOpen} onOpenChange={setHistoryOpen} swipeDirection="down">
        <Drawer.Portal>
          <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <Drawer.Popup className="drawer-popup pb-safe flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none sm:rounded-[20px]">
              <div
                className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                <Drawer.Title className="font-display text-[18px] font-bold text-[var(--text-primary)]">
                  Historial de versiones
                </Drawer.Title>
                <Drawer.Close
                  aria-label="Cerrar historial"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-10 md:w-10"
                >
                  <X size={18} strokeWidth={1.75} />
                </Drawer.Close>
              </div>
              <Drawer.Content className="sheet-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {!isCustom && isOverridden && (
                  <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                        Versión base del repositorio (.tex)
                      </p>
                      <p className="text-[12.5px] text-[var(--text-muted)]">
                        Descarta los cambios guardados en la nube.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreBase(true)}
                      className="btn-secondary shrink-0 !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                    >
                      <RotateCcw size={14} strokeWidth={1.75} />
                      Restaurar base
                    </button>
                  </div>
                )}

                {revisions.length === 0 ? (
                  <p className="text-[14px] text-[var(--text-muted)]">
                    No hay revisiones previas guardadas todavía.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {revisions.map((rev) => (
                      <li
                        key={rev.id}
                        className="flex items-center justify-between gap-3 py-3 first:pt-0"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-mono-tabular text-[13.5px] font-semibold text-[var(--text-primary)]">
                            v{rev.version} · {formatDate(rev.createdAt)}
                          </p>
                          <p className="text-[13px] text-[var(--text-muted)]">
                            {rev.changeNote || "Sin nota"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRevisionToRestore(rev)}
                          className="btn-secondary shrink-0 !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                        >
                          Restaurar
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      <ConfirmDialog
        open={confirmRestoreBase}
        onOpenChange={setConfirmRestoreBase}
        title="¿Volver a la versión base .tex?"
        description="Se reemplazará el contenido editado en el panel por la versión original generada desde 03_Fuentes_LaTeX."
        confirmLabel="Restaurar base"
        destructive
        onConfirm={() => {
          void handleRestore({ toBase: true });
        }}
      />

      <ConfirmDialog
        open={Boolean(revisionToRestore)}
        onOpenChange={(open) => {
          if (!open) setRevisionToRestore(null);
        }}
        title={`¿Restaurar la versión v${revisionToRestore?.version || ""}?`}
        description="El estado actual se reemplazará por el contenido guardado en esa revisión."
        confirmLabel="Restaurar revisión"
        onConfirm={() => {
          if (revisionToRestore) {
            void handleRestore({ revisionId: revisionToRestore.id });
          }
        }}
      />
    </div>
  );
}

/* ============================================================================
   Tarjeta de edición por bloque visual
   ============================================================================ */

function BlockEditorCard({
  block,
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: {
  block: ContentBlock;
  index: number;
  total: number;
  onChange: (next: ContentBlock) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const typeLabel =
    block.type === "paragraph"
      ? "Párrafo"
      : block.type === "subheading"
        ? "Subtítulo"
        : block.type === "math_display"
          ? "Fórmula"
          : block.type === "callout"
            ? "Recuadro"
            : block.type === "example"
              ? "Ejemplo guiado"
              : block.type === "list"
                ? "Lista"
                : block.type === "table"
                  ? "Tabla"
                  : "Figura SVG";

  return (
    <div className="card-surface space-y-3 p-4">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <span className="font-mono-tabular text-[12px] font-semibold text-[var(--text-muted)]">
          {index + 1} · {typeLabel}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            aria-label="Subir bloque"
            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 md:h-8 md:w-8"
          >
            <ArrowUp size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            aria-label="Bajar bloque"
            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35 md:h-8 md:w-8"
          >
            <ArrowDown size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            aria-label="Duplicar bloque"
            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] md:h-8 md:w-8"
          >
            <Copy size={13.5} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Eliminar bloque"
            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[8px] text-[var(--sem-alert)] hover:bg-[var(--sem-alert-bg)] md:h-8 md:w-8"
          >
            <Trash2 size={14} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {block.type === "paragraph" && (
        <textarea
          rows={3}
          aria-label="Texto del párrafo"
          value={serializeInlineNodes(block.content)}
          onChange={(e) =>
            onChange({ type: "paragraph", content: parseInlineText(e.target.value) })
          }
          placeholder="Texto del párrafo (admite $fórmula$, **negrita** y *cursiva*)"
          className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-[14.5px] leading-[1.55] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        />
      )}

      {block.type === "subheading" && (
        <input
          aria-label="Texto del subtítulo"
          value={block.title}
          onChange={(e) => onChange({ type: "subheading", title: e.target.value })}
          className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-display text-[15.5px] font-bold text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
        />
      )}

      {block.type === "math_display" && (
        <textarea
          rows={3}
          spellCheck={false}
          aria-label="Fórmula LaTeX"
          value={block.tex}
          onChange={(e) => onChange({ type: "math_display", tex: e.target.value })}
          className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-tabular text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        />
      )}

      {block.type === "callout" && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              aria-label="Tipo de recuadro"
              value={block.variant}
              onChange={(e) =>
                onChange({ ...block, variant: e.target.value as CalloutVariant })
              }
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-9 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              {CALLOUT_VARIANTS.map((v) => (
                <option key={v} value={v}>
                  {CALLOUT_VARIANT_LABELS[v]}
                </option>
              ))}
            </select>
            <input
              aria-label="Título del recuadro"
              value={block.title}
              onChange={(e) => onChange({ ...block, title: e.target.value })}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            />
          </div>
          <textarea
            rows={4}
            aria-label="Contenido del recuadro"
            value={serializeBlocksToText(block.blocks)}
            onChange={(e) =>
              onChange({ ...block, blocks: parseBlocksFromText(e.target.value) })
            }
            className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-[14px] leading-[1.55] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
          />
        </div>
      )}

      {block.type === "example" && (
        <div className="space-y-2.5">
          <input
            aria-label="Título del ejemplo"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: e.target.value })}
            placeholder="Título del ejemplo (Pensar primero)"
            className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
          />
          <textarea
            rows={5}
            aria-label="Resolución paso a paso"
            value={serializeBlocksToText(block.blocks)}
            onChange={(e) =>
              onChange({ ...block, blocks: parseBlocksFromText(e.target.value) })
            }
            className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-[14px] leading-[1.55] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
          />
        </div>
      )}

      {block.type === "list" && (
        <div className="space-y-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] text-[var(--text-muted)] md:min-h-0">
            <input
              type="checkbox"
              checked={block.ordered}
              onChange={(e) => onChange({ ...block, ordered: e.target.checked })}
              className="accent-[var(--accent-cta)]"
            />
            Lista numerada
          </label>
          <textarea
            rows={4}
            aria-label="Elementos de la lista (uno por línea)"
            value={block.items
              .map((it) => serializeBlocksToText(it).replace(/\n+/g, " "))
              .join("\n")}
            onChange={(e) => {
              const lines = e.target.value.split("\n");
              onChange({
                ...block,
                items: lines.map((line) => [createParagraphBlock(line)]),
              });
            }}
            placeholder="Un elemento por línea"
            className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-[14px] leading-[1.55] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
          />
        </div>
      )}

      {block.type === "table" && (
        <textarea
          rows={5}
          aria-label="Tabla en formato Markdown"
          value={serializeBlocksToText([block])}
          onChange={(e) => {
            const parsed = parseBlocksFromText(e.target.value);
            if (parsed[0] && parsed[0].type === "table") {
              onChange(parsed[0]);
            }
          }}
          className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-tabular text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        />
      )}

      {block.type === "figure" && (
        <div className="space-y-2 text-[13px] text-[var(--text-muted)]">
          <p className="font-mono-tabular">ID: {block.id} (figura vectorial preservada)</p>
          <input
            aria-label="Pie de figura"
            value={block.caption || ""}
            onChange={(e) =>
              onChange({ ...block, caption: e.target.value || undefined })
            }
            placeholder="Pie de figura (opcional)"
            className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
          />
        </div>
      )}
    </div>
  );
}
