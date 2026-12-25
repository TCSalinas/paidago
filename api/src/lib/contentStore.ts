import type {
  AxisId,
  AxisInfo,
  ContentBlock,
  Env,
  LessonData,
  Manifest,
  ManifestModule,
  ModuleDetail,
  ModuleKind,
  ModuleStatus,
  PracticeData,
  PracticeMeta,
  TrackId,
  TrackInfo,
} from "../types";
import {
  exerciseRecordToQuestionItem,
  mapExerciseRow,
  safeJsonParse,
} from "./exerciseParser";

export const DEFAULT_AXES: AxisInfo[] = [
  { id: "numeros", name: "Números", shortName: "Números", order: 1 },
  { id: "algebra_funciones", name: "Álgebra y Funciones", shortName: "Álgebra y Func.", order: 2 },
  { id: "geometria", name: "Geometría", shortName: "Geometría", order: 3 },
  {
    id: "probabilidad_estadistica",
    name: "Probabilidad y Estadística",
    shortName: "Prob. y Estad.",
    order: 4,
  },
];

export const DEFAULT_TRACKS: TrackInfo[] = [
  {
    id: "paes-m1",
    category: "paes",
    name: "PAES M1",
    fullName: "PAES Matemática 1",
    shortLabel: "M1",
    description: "Prueba obligatoria · 7° básico a 2° medio · 2h20m (Adm. 2027: 65 / 2028: 55).",
    order: 1,
    sourceDir: "01_PAES_M1",
  },
  {
    id: "paes-m2",
    category: "paes",
    name: "PAES M2",
    fullName: "PAES Matemática 2",
    shortLabel: "M2",
    description: "Prueba electiva · incluye Suficiencia de Datos · 2h20m (Adm. 2027: 55 / 2028: 40).",
    order: 2,
    sourceDir: "02_PAES_M2",
  },
  {
    id: "1m",
    category: "media",
    name: "1° Medio",
    fullName: "Matemática 1° Medio",
    shortLabel: "1°M",
    description: "OA 01 al 15 · clases, guías y 3 simulacros.",
    order: 3,
    sourceDir: "04_1ro_Medio",
  },
  {
    id: "2m",
    category: "media",
    name: "2° Medio",
    fullName: "Matemática 2° Medio",
    shortLabel: "2°M",
    description: "OA 01 al 12 · 4 unidades con clases, guías y solucionarios.",
    order: 4,
    sourceDir: "06_2do_Medio",
  },
  {
    id: "3m",
    category: "media",
    name: "3° Medio",
    fullName: "Matemática 3° Medio",
    shortLabel: "3°M",
    description: "Circunferencia (FG-MATE-3M-OAC-04) disponible · OAC-01 al 03 en curso.",
    order: 5,
    sourceDir: "05_3ro_Medio",
  },
  {
    id: "4m",
    category: "media",
    name: "4° Medio",
    fullName: "Matemática 4° Medio",
    shortLabel: "4°M",
    description: "FG-MATE-4M-OAC-01 al 04 · 4 unidades con Suficiencia de Datos M2.",
    order: 6,
    sourceDir: "07_4to_Medio",
  },
];

export interface ModuleOverrideRow {
  module_id: string;
  track_id: TrackId;
  axis_id: AxisId;
  unit_number: number | null;
  sort_order: number;
  code: string;
  title: string;
  subtitle: string;
  oas_json: string;
  kind: ModuleKind;
  estimated_minutes: number;
  status: ModuleStatus;
  is_custom: number;
  lesson_json: string | null;
  practice_meta_json: string | null;
  version: number;
  updated_by: string | null;
  updated_at: string;
}

interface ExerciseModuleAgg {
  module_id: string;
  published_count: number;
  draft_count: number;
  total_count: number;
  has_ds: number;
  has_open: number;
}

function countFiguresInBlocks(blocks: ContentBlock[] | undefined): number {
  if (!Array.isArray(blocks)) return 0;
  let count = 0;
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    if (b.type === "figure") count += 1;
    else if (b.type === "callout" || b.type === "example") {
      count += countFiguresInBlocks(b.blocks);
    } else if (b.type === "list" && Array.isArray(b.items)) {
      for (const item of b.items) count += countFiguresInBlocks(item);
    }
  }
  return count;
}

function countFiguresInLesson(lesson: LessonData | null | undefined): number {
  if (!lesson) return 0;
  let total = countFiguresInBlocks(lesson.introBlocks);
  for (const sec of lesson.sections || []) {
    total += countFiguresInBlocks(sec.blocks);
  }
  return total;
}

export async function fetchAssetJson<T>(
  env: Env,
  requestUrl: string,
  assetPath: string,
  validator: (val: unknown) => val is T,
): Promise<T | null> {
  if (!env.ASSETS) return null;
  try {
    const cleanPath = assetPath.startsWith("/") ? assetPath : `/${assetPath}`;
    const targetUrl = new URL(cleanPath, requestUrl).toString();
    const res = await env.ASSETS.fetch(
      new Request(targetUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
      }),
    );
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.trimStart().startsWith("<")) return null;
    const parsed = JSON.parse(text) as unknown;
    return validator(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isManifestShape(val: unknown): val is Manifest {
  return Boolean(
    val &&
      typeof val === "object" &&
      Array.isArray((val as Manifest).modules) &&
      Array.isArray((val as Manifest).tracks),
  );
}

export function isModuleDetailShape(val: unknown): val is ModuleDetail {
  return Boolean(
    val &&
      typeof val === "object" &&
      typeof (val as ModuleDetail).id === "string" &&
      typeof (val as ModuleDetail).trackId === "string",
  );
}

export async function loadBaseManifest(env: Env, requestUrl: string): Promise<Manifest> {
  const fromAssets = await fetchAssetJson<Manifest>(
    env,
    requestUrl,
    "/content/manifest.json",
    isManifestShape,
  );
  if (fromAssets) return fromAssets;
  return {
    version: "1.0.0",
    brand: "Paidago",
    axes: DEFAULT_AXES,
    tracks: DEFAULT_TRACKS,
    modules: [],
    summary: {
      publishedModules: 0,
      comingSoonModules: 0,
      totalQuestions: 0,
      totalFigures: 0,
      uniqueFigures: 0,
      processedTexFiles: 0,
    },
  };
}

export async function loadBaseModuleDetail(
  env: Env,
  requestUrl: string,
  moduleId: string,
): Promise<ModuleDetail | null> {
  return fetchAssetJson<ModuleDetail>(
    env,
    requestUrl,
    `/content/modules/${encodeURIComponent(moduleId)}.json`,
    isModuleDetailShape,
  );
}

async function queryExerciseStatsByModule(db: D1Database): Promise<Map<string, ExerciseModuleAgg>> {
  const res = await db
    .prepare(
      `SELECT
         module_id,
         SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_count,
         SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_count,
         SUM(CASE WHEN status != 'archived' THEN 1 ELSE 0 END) AS total_count,
         MAX(CASE WHEN status = 'published' AND question_type = 'data_sufficiency' THEN 1 ELSE 0 END) AS has_ds,
         MAX(CASE WHEN status = 'published' AND question_type = 'open_ended' THEN 1 ELSE 0 END) AS has_open
       FROM exercise_bank
       WHERE module_id IS NOT NULL AND module_id != ''
       GROUP BY module_id`,
    )
    .all<ExerciseModuleAgg>();

  const map = new Map<string, ExerciseModuleAgg>();
  for (const row of res.results || []) {
    map.set(row.module_id, {
      module_id: row.module_id,
      published_count: Number(row.published_count || 0),
      draft_count: Number(row.draft_count || 0),
      total_count: Number(row.total_count || 0),
      has_ds: Number(row.has_ds || 0),
      has_open: Number(row.has_open || 0),
    });
  }
  return map;
}

export interface AdminLessonSummary extends ManifestModule {
  isOverridden: boolean;
  isCustom: boolean;
  version: number;
  updatedAt: string | null;
  exerciseCount: number;
  publishedExerciseCount: number;
  draftExerciseCount: number;
}

export async function buildMergedLessonsCatalog(
  env: Env,
  requestUrl: string,
): Promise<{ baseManifest: Manifest; lessons: AdminLessonSummary[] }> {
  const [baseManifest, overridesRes, exStatsMap] = await Promise.all([
    loadBaseManifest(env, requestUrl),
    env.DB.prepare("SELECT * FROM module_overrides").all<ModuleOverrideRow>(),
    queryExerciseStatsByModule(env.DB),
  ]);

  const overrideMap = new Map<string, ModuleOverrideRow>();
  for (const ov of overridesRes.results || []) {
    overrideMap.set(ov.module_id, ov);
  }

  const seenIds = new Set<string>();
  const lessons: AdminLessonSummary[] = [];

  for (const baseMod of baseManifest.modules) {
    seenIds.add(baseMod.id);
    const ov = overrideMap.get(baseMod.id);
    const exAgg = exStatsMap.get(baseMod.id);
    const parsedLesson = ov?.lesson_json ? safeJsonParse<LessonData | null>(ov.lesson_json, null) : null;

    const sectionTitles = parsedLesson
      ? (parsedLesson.sections || []).map((s) => s.title)
      : baseMod.sectionTitles || [];
    const lessonSections = parsedLesson
      ? (parsedLesson.sections || []).length
      : baseMod.stats?.lessonSections ?? sectionTitles.length;

    const publishedExCount = exAgg?.published_count ?? 0;
    const draftExCount = exAgg?.draft_count ?? 0;
    const questionCount = publishedExCount > 0 ? publishedExCount : (baseMod.stats?.questionCount ?? 0);
    const hasDataSufficiency =
      publishedExCount > 0 ? Boolean(exAgg?.has_ds) : Boolean(baseMod.stats?.hasDataSufficiency);
    const hasOpenEnded =
      publishedExCount > 0 ? Boolean(exAgg?.has_open) : Boolean(baseMod.stats?.hasOpenEnded);
    const figureCount = parsedLesson
      ? countFiguresInLesson(parsedLesson)
      : (baseMod.stats?.figureCount ?? 0);

    const hasLesson = parsedLesson
      ? (parsedLesson.sections?.length ?? 0) > 0 || (parsedLesson.introBlocks?.length ?? 0) > 0
      : Boolean(baseMod.hasLesson);

    lessons.push({
      id: baseMod.id,
      trackId: (ov?.track_id ?? baseMod.trackId) as TrackId,
      axisId: (ov?.axis_id ?? baseMod.axisId) as AxisId,
      unitNumber: ov ? ov.unit_number : (baseMod.unitNumber ?? null),
      order: ov ? Number(ov.sort_order) : baseMod.order,
      code: ov ? ov.code : baseMod.code,
      title: ov ? ov.title : baseMod.title,
      subtitle: ov ? ov.subtitle : baseMod.subtitle,
      oas: ov ? safeJsonParse<string[]>(ov.oas_json, baseMod.oas) : baseMod.oas,
      kind: (ov?.kind ?? baseMod.kind) as ModuleKind,
      estimatedMinutes: ov ? Number(ov.estimated_minutes) : (baseMod.estimatedMinutes ?? 35),
      status: (ov?.status ?? baseMod.status) as ModuleStatus,
      hasLesson,
      hasPractice: questionCount > 0 || Boolean(baseMod.hasPractice),
      relatedModules: baseMod.relatedModules || [],
      pdfPaths: baseMod.pdfPaths || {},
      sectionTitles,
      stats: {
        lessonSections,
        questionCount,
        hasDataSufficiency,
        hasOpenEnded,
        figureCount,
      },
      isOverridden: Boolean(ov),
      isCustom: ov?.is_custom === 1,
      version: ov ? Number(ov.version) : 1,
      updatedAt: ov?.updated_at ?? null,
      exerciseCount: exAgg ? exAgg.total_count : questionCount,
      publishedExerciseCount: publishedExCount,
      draftExerciseCount: draftExCount,
    });
  }

  // Append custom modules (or overrides whose module_id was not in base manifest)
  for (const ov of overridesRes.results || []) {
    if (seenIds.has(ov.module_id)) continue;
    const exAgg = exStatsMap.get(ov.module_id);
    const parsedLesson = ov.lesson_json ? safeJsonParse<LessonData | null>(ov.lesson_json, null) : null;
    const sectionTitles = parsedLesson ? (parsedLesson.sections || []).map((s) => s.title) : [];
    const lessonSections = sectionTitles.length;
    const publishedExCount = exAgg?.published_count ?? 0;
    const draftExCount = exAgg?.draft_count ?? 0;
    const hasLesson = Boolean(
      parsedLesson &&
        ((parsedLesson.sections?.length ?? 0) > 0 || (parsedLesson.introBlocks?.length ?? 0) > 0),
    );

    lessons.push({
      id: ov.module_id,
      trackId: ov.track_id,
      axisId: ov.axis_id,
      unitNumber: ov.unit_number ?? null,
      order: Number(ov.sort_order),
      code: ov.code,
      title: ov.title,
      subtitle: ov.subtitle,
      oas: safeJsonParse<string[]>(ov.oas_json, []),
      kind: ov.kind || "module",
      estimatedMinutes: Number(ov.estimated_minutes || 35),
      status: ov.status,
      hasLesson,
      hasPractice: publishedExCount > 0,
      relatedModules: [],
      pdfPaths: {},
      sectionTitles,
      stats: {
        lessonSections,
        questionCount: publishedExCount,
        hasDataSufficiency: Boolean(exAgg?.has_ds),
        hasOpenEnded: Boolean(exAgg?.has_open),
        figureCount: countFiguresInLesson(parsedLesson),
      },
      isOverridden: true,
      isCustom: true,
      version: Number(ov.version || 1),
      updatedAt: ov.updated_at,
      exerciseCount: exAgg?.total_count ?? 0,
      publishedExerciseCount: publishedExCount,
      draftExerciseCount: draftExCount,
    });
  }

  lessons.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return { baseManifest, lessons };
}

export async function loadMergedManifest(
  env: Env,
  requestUrl: string,
  opts: { includeDrafts: boolean },
): Promise<Manifest> {
  const { baseManifest, lessons } = await buildMergedLessonsCatalog(env, requestUrl);
  const visibleLessons = opts.includeDrafts
    ? lessons
    : lessons.filter((m) => m.status !== "draft" && m.status !== "hidden");

  const modules: ManifestModule[] = visibleLessons.map(
    ({
      isOverridden: _o,
      isCustom: _c,
      version: _v,
      updatedAt: _u,
      exerciseCount: _ec,
      publishedExerciseCount: _pec,
      draftExerciseCount: _dec,
      ...manifestMod
    }) => manifestMod,
  );

  const publishedModules = modules.filter((m) => m.status === "published").length;
  const comingSoonModules = modules.filter((m) => m.status === "coming_soon").length;
  const totalQuestions = modules.reduce((acc, m) => acc + (m.stats?.questionCount || 0), 0);
  const totalFigures = modules.reduce((acc, m) => acc + (m.stats?.figureCount || 0), 0);

  return {
    ...baseManifest,
    modules,
    summary: {
      ...baseManifest.summary,
      publishedModules,
      comingSoonModules,
      totalQuestions,
      totalFigures: totalFigures || baseManifest.summary.totalFigures,
    },
  };
}

export async function loadMergedModuleDetail(
  env: Env,
  requestUrl: string,
  moduleId: string,
  opts: { includeDrafts: boolean },
): Promise<{
  detail: ModuleDetail;
  override: ModuleOverrideRow | null;
  hasBase: boolean;
} | null> {
  const ov = await env.DB.prepare("SELECT * FROM module_overrides WHERE module_id = ?")
    .bind(moduleId)
    .first<ModuleOverrideRow>();

  const baseModule = ov?.is_custom === 1 ? null : await loadBaseModuleDetail(env, requestUrl, moduleId);

  if (!ov && !baseModule) return null;

  const status = (ov?.status ?? baseModule!.status) as ModuleStatus;
  if (!opts.includeDrafts && (status === "draft" || status === "hidden")) {
    return null;
  }

  const title = ov ? ov.title : baseModule!.title;
  const subtitle = ov ? ov.subtitle : baseModule!.subtitle;
  const code = ov ? ov.code : baseModule!.code;
  const trackId = (ov?.track_id ?? baseModule!.trackId) as TrackId;
  const axisId = (ov?.axis_id ?? baseModule!.axisId) as AxisId;
  const unitNumber = ov ? ov.unit_number : (baseModule?.unitNumber ?? null);
  const order = ov ? Number(ov.sort_order) : baseModule!.order;
  const oas = ov ? safeJsonParse<string[]>(ov.oas_json, baseModule?.oas ?? []) : baseModule!.oas;
  const kind = (ov?.kind ?? baseModule!.kind) as ModuleKind;
  const estimatedMinutes = ov ? Number(ov.estimated_minutes) : (baseModule?.estimatedMinutes ?? 35);

  let lesson: LessonData | null = null;
  if (ov?.lesson_json) {
    lesson = safeJsonParse<LessonData | null>(ov.lesson_json, null);
  } else if (baseModule?.lesson) {
    lesson = baseModule.lesson;
  } else if (ov?.is_custom === 1) {
    lesson = {
      sty: "paes_estilo",
      kicker: `${trackId.toUpperCase()} | ${code}`,
      title,
      subtitle,
      introBlocks: [],
      sections: [],
    };
  }

  const exRowsRes = await env.DB.prepare(
    `SELECT * FROM exercise_bank
     WHERE module_id = ? AND status = 'published'
     ORDER BY COALESCE(question_number, 999999) ASC, created_at ASC, id ASC`,
  )
    .bind(moduleId)
    .all<Record<string, unknown>>();

  const publishedExercises = (exRowsRes.results || []).map(mapExerciseRow);

  const practiceMetaOverride = ov?.practice_meta_json
    ? safeJsonParse<PracticeMeta | null>(ov.practice_meta_json, null)
    : null;

  let practice: PracticeData | null = baseModule?.practice ?? null;
  if (publishedExercises.length > 0) {
    const questions = publishedExercises.map((ex, idx) => exerciseRecordToQuestionItem(ex, idx));
    const basePracticeMeta: PracticeMeta = practiceMetaOverride ?? {
      sty: baseModule?.practice?.sty || "paes_estilo",
      kicker: baseModule?.practice?.kicker || `Ejercicios ${code}`,
      title: baseModule?.practice?.title || title,
      subtitle:
        baseModule?.practice?.subtitle || `${questions.length} ejercicios seleccionados`,
      introBlocks: baseModule?.practice?.introBlocks || [],
    };
    practice = {
      ...basePracticeMeta,
      questions,
    };
  } else if (practiceMetaOverride && practice) {
    practice = {
      ...practice,
      ...practiceMetaOverride,
    };
  }

  const questionCount = practice?.questions?.length ?? 0;
  const hasDataSufficiency = Boolean(
    practice?.questions?.some((q) => q.questionType === "data_sufficiency"),
  );
  const hasOpenEnded = Boolean(
    practice?.questions?.some((q) => q.questionType === "open_ended"),
  );
  const lessonSections = lesson?.sections?.length ?? 0;
  const figureCount = lesson
    ? countFiguresInLesson(lesson)
    : (baseModule?.stats?.figureCount ?? 0);

  const detail: ModuleDetail = {
    id: moduleId,
    trackId,
    axisId,
    unitNumber,
    order,
    code,
    title,
    subtitle,
    oas,
    kind,
    estimatedMinutes,
    status,
    relatedModules: baseModule?.relatedModules || [],
    pdfPaths: baseModule?.pdfPaths || {},
    stats: {
      lessonSections,
      questionCount,
      hasDataSufficiency,
      hasOpenEnded,
      figureCount,
    },
    lesson,
    practice,
  };

  return {
    detail,
    override: ov ?? null,
    hasBase: Boolean(baseModule),
  };
}
