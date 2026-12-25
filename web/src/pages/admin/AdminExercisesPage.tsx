import { Drawer } from "@base-ui/react/drawer";
import clsx from "clsx";
import {
  Check,
  Copy,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { ContentBlocks, InlineNodes } from "../../components/MathText";
import { DashboardSkeleton } from "../../components/Skeletons";
import {
  createAdminExercise,
  deleteAdminExercise,
  generateSimilarAdminExercises,
  getSimilarAdminExercises,
  ingestAdminExercises,
  listAdminExercises,
  listAdminIngestions,
  updateAdminExercise,
} from "../../lib/adminApi";
import {
  AXIS_OPTIONS,
  COURSE_TRACK_OPTIONS,
  SKILL_OPTIONS,
  createDataSufficiencyOptions,
  parseBlocksFromText,
  parseInlineText,
  serializeBlocksToText,
  serializeInlineNodes,
} from "../../lib/blockText";
import { clearContentCache } from "../../lib/contentLoader";
import { useApp } from "../../lib/store";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type {
  AdminExerciseItem,
  AdminIngestionBatch,
  ExerciseDifficulty,
  ExerciseOrigin,
  ExerciseStatus,
  IngestionFormat,
} from "../../types/admin";
import type { AxisId, QuestionType, TrackId } from "../../types/content";

type PageTab = "bank" | "ingest";

const PAGE_LIMIT = 15;

const STATUS_LABELS: Record<ExerciseStatus, { label: string; className: string }> = {
  published: {
    label: "Publicado",
    className:
      "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]",
  },
  draft: {
    label: "Borrador",
    className:
      "border-[var(--sem-bridge-border)] bg-[var(--sem-bridge-bg)] text-[var(--sem-bridge)]",
  },
  archived: {
    label: "Archivado",
    className:
      "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]",
  },
};

const ORIGIN_LABELS: Record<ExerciseOrigin, string> = {
  seed: "Base",
  admin_manual: "Manual",
  ingested: "Ingestado",
  ai_isomorphic: "Variante IA",
  agent_verified: "Verificado",
};

const DIFFICULTY_LABELS: Record<ExerciseDifficulty, string> = {
  basica: "Básica",
  media: "Media",
  alta: "Alta",
};

const TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: "Alternativas",
  data_sufficiency: "Suficiencia",
  graph_choice: "Gráfica",
  open_ended: "Desarrollo",
};

interface ExerciseFormState {
  id: string | null;
  moduleId: string;
  trackId: TrackId;
  axisId: AxisId;
  oaCodesText: string;
  skill: string;
  questionType: QuestionType;
  difficulty: ExerciseDifficulty;
  questionNumber: string;
  sectionLabel: string;
  promptText: string;
  optionsText: Array<{ key: string; text: string }>;
  correctAnswer: string;
  solutionSummary: string;
  solutionText: string;
  tagsText: string;
  sourceLabel: string;
  status: ExerciseStatus;
  verifiedByPython: boolean;
}

function emptyFormState(defaultModuleId = ""): ExerciseFormState {
  return {
    id: null,
    moduleId: defaultModuleId,
    trackId: "paes-m1",
    axisId: "numeros",
    oaCodesText: "",
    skill: "Resolver problemas",
    questionType: "multiple_choice",
    difficulty: "media",
    questionNumber: "",
    sectionLabel: "",
    promptText: "",
    optionsText: [
      { key: "A", text: "" },
      { key: "B", text: "" },
      { key: "C", text: "" },
      { key: "D", text: "" },
    ],
    correctAnswer: "A",
    solutionSummary: "",
    solutionText: "",
    tagsText: "",
    sourceLabel: "",
    status: "draft",
    verifiedByPython: false,
  };
}

function itemToFormState(item: AdminExerciseItem): ExerciseFormState {
  const letters = ["A", "B", "C", "D", "E"];
  const opts =
    item.options.length > 0
      ? item.options.map((o) => ({ key: o.key, text: serializeInlineNodes(o.content) }))
      : letters.slice(0, 4).map((k) => ({ key: k, text: "" }));

  return {
    id: item.id,
    moduleId: item.moduleId || "",
    trackId: item.trackId,
    axisId: item.axisId,
    oaCodesText: item.oaCodes.join(", "),
    skill: item.skill || "Resolver problemas",
    questionType: item.questionType,
    difficulty: item.difficulty,
    questionNumber: item.questionNumber != null ? String(item.questionNumber) : "",
    sectionLabel: item.sectionLabel || "",
    promptText:
      item.promptBlocks.length > 0
        ? serializeBlocksToText(item.promptBlocks)
        : item.promptLatex,
    optionsText: opts,
    correctAnswer: item.correctAnswer || "A",
    solutionSummary: item.solutionSummaryLatex || "",
    solutionText:
      item.solutionBlocks.length > 0
        ? serializeBlocksToText(item.solutionBlocks)
        : "",
    tagsText: item.tags.join(", "),
    sourceLabel: item.sourceLabel || "",
    status: item.status,
    verifiedByPython: item.verifiedByPython,
  };
}

export function AdminExercisesPage() {
  useDocumentMeta({
    title: "Ejercicios · Admin",
    description: "Banco de ejercicios, ingesta multi-formato y generación de similares.",
    canonicalPath: "/admin/ejercicios",
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const { manifest, refreshManifest } = useApp();

  const initialTab: PageTab =
    searchParams.get("tab") === "ingest" ? "ingest" : "bank";
  const initialModuleId = searchParams.get("moduleId") || "";

  const [tab, setTab] = useState<PageTab>(initialTab);

  // Banco
  const [items, setItems] = useState<AdminExerciseItem[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [q, setQ] = useState("");
  const [track, setTrack] = useState("");
  const [moduleIdFilter, setModuleIdFilter] = useState(initialModuleId);
  const [axis, setAxis] = useState("");
  const [oa, setOa] = useState("");
  const [skill, setSkill] = useState("");
  const [qType, setQType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [originFilter, setOriginFilter] = useState("");

  // Drawer Crear / Editar
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<ExerciseFormState>(() =>
    emptyFormState(initialModuleId),
  );
  const [savingForm, setSavingForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminExerciseItem | null>(null);

  // Drawer Similares
  const [similarTarget, setSimilarTarget] = useState<AdminExerciseItem | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [localMatches, setLocalMatches] = useState<AdminExerciseItem[]>([]);
  const [genCount, setGenCount] = useState(2);
  const [genDifficulty, setGenDifficulty] = useState<"" | ExerciseDifficulty>("");
  const [genInstructions, setGenInstructions] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genResult, setGenResult] = useState<{
    mode: "gemini" | "local_fallback";
    generated: AdminExerciseItem[];
    agentPrompt?: string;
    notice?: string;
  } | null>(null);

  // Pestaña Ingestar
  const [ingestTitle, setIngestTitle] = useState("");
  const [ingestFormat, setIngestFormat] = useState<IngestionFormat>("latex");
  const [ingestContent, setIngestContent] = useState("");
  const [ingestFileBase64, setIngestFileBase64] = useState<string | null>(null);
  const [ingestMimeType, setIngestMimeType] = useState<string | null>(null);
  const [ingestFileName, setIngestFileName] = useState<string | null>(null);
  const [ingestTrack, setIngestTrack] = useState<TrackId>("paes-m1");
  const [ingestAxis, setIngestAxis] = useState<AxisId>("numeros");
  const [ingestModuleId, setIngestModuleId] = useState(initialModuleId);
  const [ingestOas, setIngestOas] = useState("");
  const [ingestDifficulty, setIngestDifficulty] = useState<ExerciseDifficulty>("media");
  const [ingestStatus, setIngestStatus] = useState<ExerciseStatus>("draft");
  const [ingesting, setIngesting] = useState(false);
  const [batches, setBatches] = useState<AdminIngestionBatch[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(false);

  const loadExercises = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAdminExercises({
        q,
        track,
        moduleId: moduleIdFilter,
        axis,
        oa,
        skill,
        type: qType,
        difficulty,
        status: statusFilter,
        origin: originFilter,
        limit: PAGE_LIMIT,
        offset,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el banco de ejercicios.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    q,
    track,
    moduleIdFilter,
    axis,
    oa,
    skill,
    qType,
    difficulty,
    statusFilter,
    originFilter,
    offset,
  ]);

  const loadBatches = useCallback(async () => {
    setBatchesLoading(true);
    try {
      const list = await listAdminIngestions();
      setBatches(list);
    } catch {
      // Silencioso si no hay lotes aún
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "bank") return;
    const id = window.setTimeout(() => {
      void loadExercises();
    }, q ? 220 : 0);
    return () => window.clearTimeout(id);
  }, [tab, loadExercises, q]);

  useEffect(() => {
    if (tab === "ingest") {
      void loadBatches();
    }
  }, [tab, loadBatches]);

  const switchTab = (next: PageTab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    if (next === "ingest") params.set("tab", "ingest");
    else params.delete("tab");
    setSearchParams(params, { replace: true });
  };

  const resetFilterOffset = () => setOffset(0);

  const openCreateDrawer = () => {
    setForm(emptyFormState(moduleIdFilter));
    setEditorOpen(true);
  };

  const openEditDrawer = (item: AdminExerciseItem) => {
    setForm(itemToFormState(item));
    setEditorOpen(true);
  };

  const handleSaveExercise = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.promptText.trim()) {
      toast.error("Ingresa el enunciado del ejercicio");
      return;
    }
    setSavingForm(true);
    try {
      const promptBlocks = parseBlocksFromText(form.promptText);
      const solutionBlocks = parseBlocksFromText(form.solutionText);
      const options =
        form.questionType === "data_sufficiency"
          ? createDataSufficiencyOptions()
          : form.questionType === "open_ended"
            ? []
            : form.optionsText
                .filter((o) => o.text.trim())
                .map((o) => ({ key: o.key, content: parseInlineText(o.text.trim()) }));

      const payload = {
        moduleId: form.moduleId.trim() || null,
        trackId: form.trackId,
        axisId: form.axisId,
        oaCodes: form.oaCodesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        skill: form.skill,
        questionType: form.questionType,
        difficulty: form.difficulty,
        questionNumber: form.questionNumber ? Number(form.questionNumber) : null,
        sectionLabel: form.sectionLabel.trim(),
        promptLatex: form.promptText.trim(),
        promptBlocks,
        options,
        correctAnswer:
          form.questionType === "open_ended" ? null : form.correctAnswer || "A",
        solutionSummaryLatex: form.solutionSummary.trim(),
        solutionBlocks,
        tags: form.tagsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        sourceLabel: form.sourceLabel.trim(),
        status: form.status,
        verifiedByPython: form.verifiedByPython,
      };

      if (form.id) {
        const updated = await updateAdminExercise(form.id, payload);
        setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
        setGenResult((prev) =>
          prev
            ? {
                ...prev,
                generated: prev.generated.map((it) =>
                  it.id === updated.id ? updated : it,
                ),
              }
            : prev,
        );
        toast.success("Ejercicio actualizado");
      } else {
        await createAdminExercise({ ...payload, sourceOrigin: "admin_manual" });
        toast.success("Ejercicio creado");
        await loadExercises();
      }
      clearContentCache();
      await refreshManifest();
      setEditorOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el ejercicio");
    } finally {
      setSavingForm(false);
    }
  };

  const handlePublishItem = async (item: AdminExerciseItem) => {
    try {
      const updated = await updateAdminExercise(item.id, { status: "published" });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      setGenResult((prev) =>
        prev
          ? {
              ...prev,
              generated: prev.generated.map((it) =>
                it.id === updated.id ? updated : it,
              ),
            }
          : prev,
      );
      clearContentCache();
      await refreshManifest();
      toast.success("Ejercicio publicado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo publicar");
    }
  };

  const handleDeleteExercise = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminExercise(deleteTarget.id);
      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      setTotal((t) => Math.max(0, t - 1));
      clearContentCache();
      await refreshManifest();
      toast.success("Ejercicio eliminado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setDeleteTarget(null);
    }
  };

  const openSimilarDrawer = async (item: AdminExerciseItem) => {
    setSimilarTarget(item);
    setGenResult(null);
    setGenDifficulty("");
    setGenInstructions("");
    setSimilarLoading(true);
    try {
      const matches = await getSimilarAdminExercises(item.id, 8);
      setLocalMatches(matches);
    } catch {
      setLocalMatches([]);
      toast.error("No se pudieron cargar similares locales");
    } finally {
      setSimilarLoading(false);
    }
  };

  const handleGenerateSimilar = async (e: FormEvent) => {
    e.preventDefault();
    if (!similarTarget) return;
    setGenerating(true);
    try {
      const res = await generateSimilarAdminExercises(similarTarget.id, {
        count: genCount,
        difficulty: genDifficulty || undefined,
        instructions: genInstructions.trim() || undefined,
      });
      setGenResult({
        mode: res.mode,
        generated: res.generated,
        agentPrompt: res.agentPrompt,
        notice: res.notice,
      });
      if (res.localMatches.length > 0) {
        setLocalMatches(res.localMatches);
      }
      if (res.mode === "gemini") {
        toast.success(`${res.generated.length} variantes creadas en borrador`);
        await loadExercises();
      } else {
        toast("Mostrando similares locales y prompt para Antigravity");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al generar similares");
    } finally {
      setGenerating(false);
    }
  };

  const handleIngestFile = (file: File | undefined) => {
    if (!file) return;
    setIngestFileName(file.name);
    const ext = file.name.split(".").pop()?.toLowerCase() || "";

    if (ext === "pdf" || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
      const fmt: IngestionFormat = ext === "pdf" ? "pdf" : "image";
      setIngestFormat(fmt);
      setIngestMimeType(file.type || (ext === "pdf" ? "application/pdf" : "image/png"));
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const base64 = result.includes(",") ? result.split(",")[1] : result;
        setIngestFileBase64(base64);
      };
      reader.readAsDataURL(file);
      return;
    }

    // Texto plano (.tex, .json, .md, .txt)
    if (ext === "json") setIngestFormat("json");
    else if (ext === "tex") setIngestFormat("latex");
    else if (ext === "md") setIngestFormat("markdown");
    else setIngestFormat("text");

    setIngestFileBase64(null);
    setIngestMimeType(null);
    const reader = new FileReader();
    reader.onload = () => {
      setIngestContent(String(reader.result || ""));
    };
    reader.readAsText(file);
  };

  const handleRunIngest = async (e: FormEvent) => {
    e.preventDefault();
    const isBinary = ingestFormat === "pdf" || ingestFormat === "image";
    if (!isBinary && !ingestContent.trim()) {
      toast.error("Pega contenido o sube un archivo para ingestar");
      return;
    }
    if (isBinary && !ingestFileBase64) {
      toast.error("Selecciona un archivo PDF o imagen primero");
      return;
    }

    setIngesting(true);
    try {
      const res = await ingestAdminExercises({
        title: ingestTitle.trim() || ingestFileName || `Ingesta ${ingestFormat.toUpperCase()}`,
        inputFormat: ingestFormat,
        content: ingestContent,
        fileBase64: isBinary ? ingestFileBase64 || undefined : undefined,
        mimeType: isBinary ? ingestMimeType || undefined : undefined,
        defaults: {
          trackId: ingestTrack,
          axisId: ingestAxis,
          moduleId: ingestModuleId || undefined,
          oaCodes: ingestOas
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          difficulty: ingestDifficulty,
          status: ingestStatus,
        },
      });
      toast.success(`Se importaron ${res.itemsCreated} ejercicios`);
      setIngestContent("");
      setIngestTitle("");
      setIngestFileBase64(null);
      setIngestFileName(null);
      clearContentCache();
      await refreshManifest();
      await loadBatches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo completar la ingesta");
    } finally {
      setIngesting(false);
    }
  };

  const trackLabel = (id: string) =>
    COURSE_TRACK_OPTIONS.find((c) => c.id === id)?.label || id;

  const moduleOptions = manifest?.modules || [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  const currentPage = Math.floor(offset / PAGE_LIMIT) + 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-[clamp(1.7rem,3.4vw,2.2rem)] font-bold text-[var(--text-primary)]">
            Ejercicios
          </h1>
          <p className="text-[14.5px] text-[var(--text-muted)]">
            Administra el banco de ítems, ingesta guías o genera variantes isomórficas en borrador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              aria-pressed={tab === "bank"}
              onClick={() => switchTab("bank")}
              className={clsx(
                "pressable min-h-[44px] rounded-full px-4 text-[13.5px] font-medium md:min-h-[34px]",
                tab === "bank"
                  ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "text-[var(--text-muted)]",
              )}
            >
              Banco ({total})
            </button>
            <button
              type="button"
              aria-pressed={tab === "ingest"}
              onClick={() => switchTab("ingest")}
              className={clsx(
                "pressable min-h-[44px] rounded-full px-4 text-[13.5px] font-medium md:min-h-[34px]",
                tab === "ingest"
                  ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "text-[var(--text-muted)]",
              )}
            >
              Ingestar
            </button>
          </div>

          {tab === "bank" && (
            <button type="button" onClick={openCreateDrawer} className="btn-primary">
              <Plus size={15} strokeWidth={1.75} />
              Nuevo ejercicio
            </button>
          )}
        </div>
      </header>

      {tab === "bank" ? (
        <>
          {/* Filtros */}
          <section className="card-surface grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  resetFilterOffset();
                }}
                placeholder="Buscar en enunciado o tags"
                aria-label="Buscar ejercicios"
                className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-9 pr-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
              />
            </div>

            <select
              aria-label="Curso"
              value={track}
              onChange={(e) => {
                setTrack(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los cursos</option>
              {COURSE_TRACK_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Módulo"
              value={moduleIdFilter}
              onChange={(e) => {
                setModuleIdFilter(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los módulos</option>
              {moduleOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} · {m.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Eje"
              value={axis}
              onChange={(e) => {
                setAxis(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los ejes</option>
              {AXIS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={oa}
              onChange={(e) => {
                setOa(e.target.value);
                resetFilterOffset();
              }}
              placeholder="OA (ej. MA1M OA 04)"
              aria-label="Filtrar por OA"
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[13.5px] text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            />

            <select
              aria-label="Habilidad"
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10 lg:col-span-2"
            >
              <option value="">Todas las habilidades</option>
              {SKILL_OPTIONS.map((sk) => (
                <option key={sk} value={sk}>
                  {sk}
                </option>
              ))}
            </select>

            <select
              aria-label="Tipo"
              value={qType}
              onChange={(e) => {
                setQType(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los tipos</option>
              <option value="multiple_choice">Alternativas</option>
              <option value="data_sufficiency">Suficiencia</option>
              <option value="graph_choice">Gráfica</option>
              <option value="open_ended">Desarrollo</option>
            </select>

            <select
              aria-label="Dificultad"
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Toda dificultad</option>
              <option value="basica">Básica</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>

            <select
              aria-label="Estado"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los estados</option>
              <option value="published">Publicado</option>
              <option value="draft">Borrador</option>
              <option value="archived">Archivado</option>
            </select>

            <select
              aria-label="Origen"
              value={originFilter}
              onChange={(e) => {
                setOriginFilter(e.target.value);
                resetFilterOffset();
              }}
              className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
            >
              <option value="">Todos los orígenes</option>
              <option value="seed">Base</option>
              <option value="admin_manual">Manual</option>
              <option value="ingested">Ingestado</option>
              <option value="ai_isomorphic">IA</option>
              <option value="agent_verified">Verificado</option>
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
          ) : items.length === 0 ? (
            <div className="card-surface p-8 text-center">
              <p className="font-display text-[18px] font-bold text-[var(--text-primary)]">
                Sin ejercicios para estos filtros
              </p>
              <p className="mt-1 text-[14px] text-[var(--text-muted)]">
                Crea uno manualmente o usa la pestaña Ingestar.
              </p>
            </div>
          ) : (
            <ul className="space-y-3.5">
              {items.map((item) => {
                const stMeta = STATUS_LABELS[item.status] || STATUS_LABELS.draft;
                return (
                  <li key={item.id} className="card-surface space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[12px]">
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                          {trackLabel(item.trackId)}
                          {item.moduleId ? ` · ${item.moduleId}` : ""}
                          {item.questionNumber != null ? ` · P${item.questionNumber}` : ""}
                        </span>
                        <span
                          className={clsx(
                            "rounded-[var(--radius-tag)] border px-2 py-0.5 font-medium",
                            stMeta.className,
                          )}
                        >
                          {stMeta.label}
                        </span>
                        <span className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[var(--text-muted)]">
                          {TYPE_LABELS[item.questionType]} · {DIFFICULTY_LABELS[item.difficulty]}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {ORIGIN_LABELS[item.sourceOrigin]}
                        </span>
                        {item.verifiedByPython && (
                          <span className="font-medium text-[var(--sem-tip)]">
                            · Verificado
                          </span>
                        )}
                      </div>

                      {item.correctAnswer && (
                        <span className="font-mono-tabular text-[12.5px] font-semibold text-[var(--text-primary)]">
                          Clave: {item.correctAnswer}
                        </span>
                      )}
                    </div>

                    <div className="text-[15px] leading-[1.6]">
                      <ContentBlocks blocks={item.promptBlocks} />
                    </div>

                    {item.options.length > 0 && (
                      <div className="grid grid-cols-1 gap-1.5 text-[13.5px] text-[var(--text-muted)] sm:grid-cols-2">
                        {item.options.map((opt) => (
                          <p
                            key={opt.key}
                            className={clsx(
                              "flex gap-1.5",
                              item.correctAnswer === opt.key &&
                                "font-medium text-[var(--sem-tip)]",
                            )}
                          >
                            <span className="font-mono-tabular font-semibold">{opt.key})</span>
                            <span className="min-w-0">
                              <InlineNodes nodes={opt.content} />
                            </span>
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                        {item.skill}
                        {item.oaCodes.length > 0 ? ` · ${item.oaCodes.join(", ")}` : ""}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => handlePublishItem(item)}
                            className="btn-primary !min-h-[44px] !px-3.5 text-[13px] md:!min-h-[34px]"
                          >
                            <Check size={14} strokeWidth={2} />
                            Aprobar y publicar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openSimilarDrawer(item)}
                          className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[34px]"
                        >
                          <Sparkles size={14} strokeWidth={1.75} />
                          Similares
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditDrawer(item)}
                          className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[34px]"
                        >
                          <PenLine size={14} strokeWidth={1.75} />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label="Eliminar ejercicio"
                          className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] text-[var(--sem-alert)] hover:bg-[var(--sem-alert-bg)] md:h-[34px] md:w-[34px]"
                        >
                          <Trash2 size={14} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Paginación */}
          {total > PAGE_LIMIT && (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4 text-[13.5px]">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))}
                className="btn-secondary !min-h-[44px] disabled:opacity-45 md:!min-h-[38px]"
              >
                Anterior
              </button>
              <span className="font-mono-tabular text-[var(--text-muted)]">
                Página {currentPage} de {totalPages}
              </span>
              <button
                type="button"
                disabled={offset + PAGE_LIMIT >= total}
                onClick={() => setOffset(offset + PAGE_LIMIT)}
                className="btn-secondary !min-h-[44px] disabled:opacity-45 md:!min-h-[38px]"
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      ) : (
        /* ---------------- PESTAÑA INGESTAR ---------------- */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form onSubmit={handleRunIngest} className="card-surface space-y-4 p-5">
            <div className="space-y-1">
              <h2 className="font-display text-[19px] font-bold text-[var(--text-primary)]">
                Ingestar lote de ejercicios
              </h2>
              <p className="text-[14px] text-[var(--text-muted)]">
                Pega código LaTeX Paidago, JSON, Markdown, texto o sube un archivo. Se recomienda guardar como borrador para revisar cálculos antes de publicar.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ing-title"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Nombre del lote
                </label>
                <input
                  id="ing-title"
                  value={ingestTitle}
                  onChange={(e) => setIngestTitle(e.target.value)}
                  placeholder="Ej: Guía logaritmos refuerzo"
                  className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="ing-fmt"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Formato de entrada
                </label>
                <select
                  id="ing-fmt"
                  value={ingestFormat}
                  onChange={(e) => setIngestFormat(e.target.value as IngestionFormat)}
                  className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                >
                  <option value="latex">LaTeX Paidago (.tex)</option>
                  <option value="json">JSON estructurado (.json)</option>
                  <option value="markdown">Markdown (.md)</option>
                  <option value="text">Texto plano (.txt)</option>
                  <option value="pdf">PDF (requiere Gemini API)</option>
                  <option value="image">Imagen (requiere Gemini API)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-secondary cursor-pointer !min-h-[44px] md:!min-h-[40px]">
                <Upload size={15} strokeWidth={1.75} />
                <span>Subir archivo</span>
                <input
                  type="file"
                  accept=".tex,.json,.md,.txt,.pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    handleIngestFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {ingestFileName && (
                <span className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
                  {ingestFileName}
                </span>
              )}
            </div>

            {ingestFormat !== "pdf" && ingestFormat !== "image" && (
              <div>
                <label
                  htmlFor="ing-content"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Contenido
                </label>
                <textarea
                  id="ing-content"
                  rows={10}
                  spellCheck={false}
                  value={ingestContent}
                  onChange={(e) => setIngestContent(e.target.value)}
                  placeholder="Pega aquí las preguntas en LaTeX, JSON, Markdown o texto..."
                  className="w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3.5 font-mono-tabular text-[13.5px] leading-[1.55] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ing-track"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Curso por defecto
                </label>
                <select
                  id="ing-track"
                  value={ingestTrack}
                  onChange={(e) => setIngestTrack(e.target.value as TrackId)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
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
                  htmlFor="ing-axis"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Eje por defecto
                </label>
                <select
                  id="ing-axis"
                  value={ingestAxis}
                  onChange={(e) => setIngestAxis(e.target.value as AxisId)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
                >
                  {AXIS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="ing-mod"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Módulo (opcional)
                </label>
                <select
                  id="ing-mod"
                  value={ingestModuleId}
                  onChange={(e) => setIngestModuleId(e.target.value)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
                >
                  <option value="">Sin módulo asignado</option>
                  {moduleOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ing-oas"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  OA por defecto
                </label>
                <input
                  id="ing-oas"
                  value={ingestOas}
                  onChange={(e) => setIngestOas(e.target.value)}
                  placeholder="MA1M OA 04"
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
                />
              </div>
              <div>
                <label
                  htmlFor="ing-diff"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Dificultad
                </label>
                <select
                  id="ing-diff"
                  value={ingestDifficulty}
                  onChange={(e) => setIngestDifficulty(e.target.value as ExerciseDifficulty)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
                >
                  <option value="basica">Básica</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="ing-status"
                  className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                >
                  Estado inicial
                </label>
                <select
                  id="ing-status"
                  value={ingestStatus}
                  onChange={(e) => setIngestStatus(e.target.value as ExerciseStatus)}
                  className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none md:h-10"
                >
                  <option value="draft">Borrador (recomendado)</option>
                  <option value="published">Publicado</option>
                </select>
              </div>
            </div>

            <button type="submit" disabled={ingesting} className="btn-primary">
              <Upload size={15} strokeWidth={1.75} />
              {ingesting ? "Procesando lote..." : "Ejecutar ingesta"}
            </button>
          </form>

          <aside className="card-surface space-y-3 p-5">
            <h3 className="font-display text-[17px] font-bold text-[var(--text-primary)]">
              Lotes recientes
            </h3>
            {batchesLoading ? (
              <p className="text-[13.5px] text-[var(--text-muted)]">Cargando...</p>
            ) : batches.length === 0 ? (
              <p className="text-[13.5px] text-[var(--text-muted)]">
                Aún no hay ingestas registradas.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {batches.map((b) => (
                  <li key={b.id} className="space-y-0.5 py-2.5 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                        {b.title}
                      </p>
                      <span className="shrink-0 font-mono-tabular text-[12.5px] font-semibold text-[var(--text-primary)]">
                        +{b.itemsCreated}
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                      {b.inputFormat.toUpperCase()} ·{" "}
                      {new Date(
                        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(b.createdAt.trim())
                          ? `${b.createdAt.trim().replace(" ", "T")}Z`
                          : b.createdAt,
                      ).toLocaleDateString("es-CL")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}

      {/* Drawer: Crear / Editar ejercicio */}
      <Drawer.Root open={editorOpen} onOpenChange={setEditorOpen} swipeDirection="down">
        <Drawer.Portal>
          <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <Drawer.Popup className="drawer-popup pb-safe flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none sm:rounded-[20px]">
              <div
                className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                <Drawer.Title className="font-display text-[18px] font-bold text-[var(--text-primary)]">
                  {form.id ? "Editar ejercicio" : "Nuevo ejercicio"}
                </Drawer.Title>
                <Drawer.Close
                  aria-label="Cerrar editor"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-10 md:w-10"
                >
                  <X size={18} strokeWidth={1.75} />
                </Drawer.Close>
              </div>
              <Drawer.Content className="sheet-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <form id="ex-form" onSubmit={handleSaveExercise} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Curso
                      </label>
                      <select
                        value={form.trackId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, trackId: e.target.value as TrackId }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] md:h-10"
                      >
                        {COURSE_TRACK_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Eje
                      </label>
                      <select
                        value={form.axisId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, axisId: e.target.value as AxisId }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] md:h-10"
                      >
                        {AXIS_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Módulo
                      </label>
                      <select
                        value={form.moduleId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, moduleId: e.target.value }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="">Sin módulo</option>
                        {moduleOptions.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} · {m.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Tipo
                      </label>
                      <select
                        value={form.questionType}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            questionType: e.target.value as QuestionType,
                          }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[13.5px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="multiple_choice">Alternativas</option>
                        <option value="data_sufficiency">Suficiencia</option>
                        <option value="graph_choice">Gráfica</option>
                        <option value="open_ended">Desarrollo</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Dificultad
                      </label>
                      <select
                        value={form.difficulty}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            difficulty: e.target.value as ExerciseDifficulty,
                          }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[13.5px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="basica">Básica</option>
                        <option value="media">Media</option>
                        <option value="alta">Alta</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Habilidad
                      </label>
                      <select
                        value={form.skill}
                        onChange={(e) => setForm((f) => ({ ...f, skill: e.target.value }))}
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[13.5px] text-[var(--text-primary)] md:h-10"
                      >
                        {SKILL_OPTIONS.map((sk) => (
                          <option key={sk} value={sk}>
                            {sk}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Estado
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            status: e.target.value as ExerciseStatus,
                          }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[13.5px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="draft">Borrador</option>
                        <option value="published">Publicado</option>
                        <option value="archived">Archivado</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                      Enunciado (admite LaTeX $...$ y $$...$$)
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={form.promptText}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, promptText: e.target.value }))
                      }
                      className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-[14.5px] text-[var(--text-primary)]"
                    />
                  </div>

                  {form.questionType !== "open_ended" &&
                    form.questionType !== "data_sufficiency" && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-medium text-[var(--text-muted)]">
                            Alternativas
                          </span>
                          <select
                            aria-label="Respuesta correcta"
                            value={form.correctAnswer}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, correctAnswer: e.target.value }))
                            }
                            className="h-11 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 font-mono-tabular text-[13px] text-[var(--text-primary)] md:h-9"
                          >
                            {form.optionsText.map((o) => (
                              <option key={o.key} value={o.key}>
                                Clave: {o.key}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {form.optionsText.map((opt, idx) => (
                            <div key={opt.key} className="flex items-center gap-2">
                              <span className="w-5 font-mono-tabular text-[13px] font-semibold text-[var(--text-primary)]">
                                {opt.key})
                              </span>
                              <input
                                value={opt.text}
                                onChange={(e) => {
                                  const next = [...form.optionsText];
                                  next[idx] = { ...opt, text: e.target.value };
                                  setForm((f) => ({ ...f, optionsText: next }));
                                }}
                                placeholder={`Opción ${opt.key}`}
                                className="h-11 min-w-0 flex-1 rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[14px] text-[var(--text-primary)] md:h-10"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {form.questionType === "data_sufficiency" && (
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Clave Suficiencia (A–E)
                      </label>
                      <select
                        value={form.correctAnswer}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, correctAnswer: e.target.value }))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 font-mono-tabular text-[14px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="A">A — (1) por sí sola</option>
                        <option value="B">B — (2) por sí sola</option>
                        <option value="C">C — Ambas juntas</option>
                        <option value="D">D — Cada una por sí sola</option>
                        <option value="E">E — Se requiere información adicional</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                      Resolución paso a paso
                    </label>
                    <textarea
                      rows={4}
                      value={form.solutionText}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, solutionText: e.target.value }))
                      }
                      className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-[14.5px] text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Códigos OA (coma)
                      </label>
                      <input
                        value={form.oaCodesText}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, oaCodesText: e.target.value }))
                        }
                        placeholder="MA1M OA 04"
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[13.5px] text-[var(--text-primary)] md:h-10"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]">
                        Tags (coma)
                      </label>
                      <input
                        value={form.tagsText}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, tagsText: e.target.value }))
                        }
                        placeholder="logaritmos, cambio de base"
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[13.5px] text-[var(--text-primary)] md:h-10"
                      />
                    </div>
                  </div>

                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[13.5px] text-[var(--text-primary)] md:min-h-0">
                    <input
                      type="checkbox"
                      checked={form.verifiedByPython}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, verifiedByPython: e.target.checked }))
                      }
                      className="accent-[var(--accent-cta)]"
                    />
                    <span>Cálculo y distractores verificados algebraicamente</span>
                  </label>
                </form>
              </Drawer.Content>
              <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
                <Drawer.Close className="btn-secondary">Cancelar</Drawer.Close>
                <button
                  type="submit"
                  form="ex-form"
                  disabled={savingForm}
                  className="btn-primary"
                >
                  {savingForm ? "Guardando..." : "Guardar ejercicio"}
                </button>
              </div>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Drawer: Similares + Generación isomórfica */}
      <Drawer.Root
        open={Boolean(similarTarget)}
        onOpenChange={(open) => {
          if (!open) setSimilarTarget(null);
        }}
        swipeDirection="down"
      >
        <Drawer.Portal>
          <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <Drawer.Popup className="drawer-popup pb-safe flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none sm:rounded-[20px]">
              <div
                className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                <Drawer.Title className="font-display text-[18px] font-bold text-[var(--text-primary)]">
                  Ejercicios similares y variantes
                </Drawer.Title>
                <Drawer.Close
                  aria-label="Cerrar similares"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-10 md:w-10"
                >
                  <X size={18} strokeWidth={1.75} />
                </Drawer.Close>
              </div>

              <Drawer.Content className="sheet-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
                {similarTarget && (
                  <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[14px]">
                    <p className="mb-1 font-mono-tabular text-[12px] font-semibold text-[var(--text-muted)]">
                      Ejercicio base · {similarTarget.oaCodes.join(", ") || similarTarget.skill}
                    </p>
                    <ContentBlocks blocks={similarTarget.promptBlocks} />
                  </div>
                )}

                {/* Formulario generar similares isomórficos */}
                <form
                  onSubmit={handleGenerateSimilar}
                  className="space-y-3 border-y border-[var(--border-subtle)] py-4"
                >
                  <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Generar similares isomórficos
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="gen-count"
                        className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]"
                      >
                        Cantidad (1–5)
                      </label>
                      <input
                        id="gen-count"
                        type="number"
                        min={1}
                        max={5}
                        value={genCount}
                        onChange={(e) =>
                          setGenCount(Math.min(5, Math.max(1, Number(e.target.value) || 1)))
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[14px] text-[var(--text-primary)] md:h-10"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="gen-diff"
                        className="mb-1 block text-[12px] font-medium text-[var(--text-muted)]"
                      >
                        Dificultad objetivo
                      </label>
                      <select
                        id="gen-diff"
                        value={genDifficulty}
                        onChange={(e) =>
                          setGenDifficulty(e.target.value as "" | ExerciseDifficulty)
                        }
                        className="h-11 w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-2.5 pr-8 text-[14px] text-[var(--text-primary)] md:h-10"
                      >
                        <option value="">Igual al original</option>
                        <option value="basica">Básica</option>
                        <option value="media">Media</option>
                        <option value="alta">Alta</option>
                      </select>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={genInstructions}
                    onChange={(e) => setGenInstructions(e.target.value)}
                    placeholder="Instrucción opcional (ej: usar contexto cotidiano de ahorro en pesos chilenos)"
                    className="w-full rounded-[10px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
                  />
                  <button type="submit" disabled={generating} className="btn-primary">
                    <Sparkles size={15} strokeWidth={1.75} />
                    {generating ? "Generando..." : "Generar variantes"}
                  </button>
                </form>

                {/* Resultado de generación */}
                {genResult && genResult.mode === "gemini" && genResult.generated.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Variantes creadas en borrador
                    </p>
                    {genResult.generated.map((g) => (
                      <div
                        key={g.id}
                        className="space-y-2.5 rounded-[12px] border border-[var(--sem-bridge-border)] bg-[var(--sem-bridge-bg)] p-4 text-[14px]"
                      >
                        <ContentBlocks blocks={g.promptBlocks} />
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {g.status === "draft" ? (
                            <button
                              type="button"
                              onClick={() => handlePublishItem(g)}
                              className="btn-primary !min-h-[44px] !px-3.5 text-[13px] md:!min-h-[38px]"
                            >
                              <Check size={14} strokeWidth={2} />
                              Aprobar y publicar
                            </button>
                          ) : (
                            <span className="text-[13px] font-medium text-[var(--sem-tip)]">
                              Publicada
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSimilarTarget(null);
                              openEditDrawer(g);
                            }}
                            className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                          >
                            Editar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {genResult && genResult.mode === "local_fallback" && (
                  <div className="space-y-3 rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4">
                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Generación automática en pausa (GEMINI_API_KEY no configurada)
                    </p>
                    <p className="text-[13.5px] leading-[1.55] text-[var(--text-muted)]">
                      {genResult.notice ||
                        "Puedes revisar los similares locales de abajo o copiar este prompt listo para Antigravity con verificación Python."}
                    </p>
                    {genResult.agentPrompt && (
                      <div className="space-y-2">
                        <pre className="max-h-40 overflow-auto rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 font-mono-tabular text-[12px] whitespace-pre-wrap text-[var(--text-primary)]">
                          {genResult.agentPrompt}
                        </pre>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                genResult.agentPrompt || "",
                              );
                              toast.success("Prompt copiado para Antigravity");
                            } catch {
                              toast.error("No se pudo copiar");
                            }
                          }}
                          className="btn-secondary !min-h-[44px] !px-3 text-[13px] md:!min-h-[38px]"
                        >
                          <Copy size={14} strokeWidth={1.75} />
                          Copiar prompt para Antigravity
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Similares locales */}
                <div className="space-y-2.5">
                  <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Similares existentes en el banco ({localMatches.length})
                  </p>
                  {similarLoading ? (
                    <p className="text-[13.5px] text-[var(--text-muted)]">Buscando...</p>
                  ) : localMatches.length === 0 ? (
                    <p className="text-[13.5px] text-[var(--text-muted)]">
                      Aún no hay otros ejercicios similares en la base.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {localMatches.map((m) => (
                        <li
                          key={m.id}
                          className="space-y-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[14px]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                            <span className="font-mono-tabular">
                              {trackLabel(m.trackId)} · {m.skill}
                            </span>
                            {m.similarityScore != null && (
                              <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                {Math.round(
                                  m.similarityScore <= 1
                                    ? m.similarityScore * 100
                                    : m.similarityScore,
                                )}
                                % afinidad
                              </span>
                            )}
                          </div>
                          <ContentBlocks blocks={m.promptBlocks} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="¿Eliminar este ejercicio del banco?"
        description="Si está publicado dentro de un módulo, dejará de mostrarse a los estudiantes."
        confirmLabel="Eliminar"
        destructive
        onConfirm={handleDeleteExercise}
      />
    </div>
  );
}
