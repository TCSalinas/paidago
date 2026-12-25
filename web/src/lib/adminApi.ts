import type {
  AdminCohort,
  AdminCreateLessonInput,
  AdminExerciseFilters,
  AdminExerciseItem,
  AdminExerciseListResponse,
  AdminIngestRequest,
  AdminIngestResponse,
  AdminIngestionBatch,
  AdminLessonDetailResponse,
  AdminLessonSummary,
  AdminModuleRevision,
  AdminOverview,
  AdminRecentAttempt,
  AdminStudentDetail,
  AdminStudentSummary,
  AdminUpdateLessonInput,
  AdminUpsertExerciseInput,
  ExerciseDifficulty,
  ExerciseOrigin,
  ExerciseStatus,
  GenerateSimilarRequest,
  GenerateSimilarResponse,
  IngestionFormat,
} from "../types/admin";
import type {
  AxisId,
  ContentBlock,
  ModuleDetail,
  ModuleKind,
  ModuleStatus,
  QuestionOption,
  QuestionType,
  TrackId,
  UserRole,
} from "../types/content";
import { apiRequest, type AuthConfigResponse, type RemoteUserState } from "./apiClient";
import { parseBlocksFromText, parseInlineText } from "./blockText";

type AnyRecord = Record<string, unknown>;

function asRecord(val: unknown): AnyRecord {
  return val && typeof val === "object" && !Array.isArray(val) ? (val as AnyRecord) : {};
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : val == null ? fallback : String(val);
}

function asNullableString(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function asNumber(val: unknown, fallback = 0): number {
  const num = typeof val === "number" ? val : Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function asNullableNumber(val: unknown): number | null {
  if (val == null || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  return Number.isFinite(num) ? num : null;
}

function asBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val;
  if (val === 1 || val === "1" || val === "true") return true;
  if (val === 0 || val === "0" || val === "false") return false;
  return fallback;
}

function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val == null) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function normalizeCohort(raw: unknown): AdminCohort {
  const r = asRecord(raw);
  return {
    id: asString(r.id),
    code: asString(r.code),
    name: asString(r.name),
    trackId: asString(r.trackId ?? r.track_id, "paes-m1"),
    description: asString(r.description),
    isActive: asBoolean(r.isActive ?? r.is_active, true),
    studentCount: asNumber(r.studentCount ?? r.student_count, 0),
    createdAt: asString(r.createdAt ?? r.created_at),
  };
}

function normalizeStudentSummary(raw: unknown): AdminStudentSummary {
  const r = asRecord(raw);
  const metrics = asRecord(r.metrics);
  const course = asString(
    r.courseLevel ?? r.course_level ?? r.preferredTrack ?? r.preferred_track,
    "paes-m1",
  );
  return {
    id: asString(r.id),
    email: asString(r.email),
    displayName: asString(r.displayName ?? r.display_name, "Estudiante"),
    role: (asString(r.role, "student") as UserRole) || "student",
    preferredTrack: asString(r.preferredTrack ?? r.preferred_track, course),
    courseLevel: course,
    cohortCode: asNullableString(r.cohortCode ?? r.cohort_code),
    isActive: asBoolean(r.isActive ?? r.is_active, true),
    adminNotes: asString(r.adminNotes ?? r.admin_notes),
    createdAt: asString(r.createdAt ?? r.created_at),
    lastLoginAt: asNullableString(r.lastLoginAt ?? r.last_login_at),
    lessonsCompleted: asNumber(
      r.lessonsCompleted ??
        r.lessons_completed ??
        metrics.lessonsCompleted ??
        metrics.completedLessons,
      0,
    ),
    attemptsCount: asNumber(
      r.attemptsCount ??
        r.attempts_count ??
        r.attempts ??
        metrics.attemptsCount ??
        metrics.attemptCount,
      0,
    ),
    bestScorePct: asNullableNumber(
      r.bestScorePct ?? r.best_score_pct ?? metrics.bestScorePct,
    ),
    avgScorePct: asNullableNumber(
      r.avgScorePct ?? r.avg_score_pct ?? r.averageScorePct ?? metrics.avgScorePct,
    ),
    openErrorsCount: asNumber(
      r.openErrorsCount ??
        r.open_errors_count ??
        r.openErrors ??
        metrics.openErrorsCount ??
        metrics.openErrors,
      0,
    ),
    lastActivityAt: asNullableString(
      r.lastActivityAt ?? r.last_activity_at ?? metrics.lastActivityAt ?? r.lastLoginAt ?? r.last_login_at,
    ),
  };
}

function normalizeLessonSummary(raw: unknown): AdminLessonSummary {
  const r = asRecord(raw);
  const stats = asRecord(r.stats);
  const oas = parseJsonField<string[]>(r.oas ?? r.oas_json, []);
  return {
    id: asString(r.id ?? r.moduleId ?? r.module_id),
    trackId: asString(r.trackId ?? r.track_id, "paes-m1") as TrackId,
    axisId: asString(r.axisId ?? r.axis_id, "numeros") as AxisId,
    unitNumber: asNullableNumber(r.unitNumber ?? r.unit_number),
    order: asNumber(r.order ?? r.sortOrder ?? r.sort_order, 100),
    code: asString(r.code, "MOD"),
    title: asString(r.title, "Clase sin título"),
    subtitle: asString(r.subtitle),
    oas: Array.isArray(oas) ? oas.map(String) : [],
    kind: (asString(r.kind, "module") as ModuleKind) || "module",
    estimatedMinutes: asNumber(r.estimatedMinutes ?? r.estimated_minutes, 35),
    status: (asString(r.status, "published") as ModuleStatus) || "published",
    hasLesson: asBoolean(r.hasLesson ?? r.has_lesson, true),
    hasPractice: asBoolean(r.hasPractice ?? r.has_practice, false),
    isOverridden: asBoolean(r.isOverridden ?? r.is_overridden, false),
    isCustom: asBoolean(r.isCustom ?? r.is_custom, false),
    version: asNumber(r.version, 1),
    updatedAt: asNullableString(r.updatedAt ?? r.updated_at),
    exerciseCount: asNumber(
      r.exerciseCount ?? r.exercise_count ?? stats.questionCount,
      0,
    ),
    sectionCount: asNumber(
      r.sectionCount ?? r.section_count ?? stats.lessonSections,
      0,
    ),
  };
}

function normalizeRevision(raw: unknown): AdminModuleRevision {
  const r = asRecord(raw);
  return {
    id: asString(r.id),
    moduleId: asString(r.moduleId ?? r.module_id),
    version: asNumber(r.version, 1),
    changeNote: asString(r.changeNote ?? r.change_note),
    createdBy: asNullableString(r.createdBy ?? r.created_by),
    createdAt: asString(r.createdAt ?? r.created_at),
    snapshot: r.snapshot ?? parseJsonField(r.snapshot_json, undefined),
  };
}

function normalizeOptions(raw: unknown): QuestionOption[] {
  const arr = parseJsonField<unknown[]>(raw, []);
  if (!Array.isArray(arr)) return [];
  const letters = ["A", "B", "C", "D", "E"];
  return arr.map((item, idx) => {
    if (typeof item === "string") {
      return { key: letters[idx] || String(idx + 1), content: parseInlineText(item) };
    }
    const obj = asRecord(item);
    const key = asString(obj.key ?? obj.letter, letters[idx] || "A");
    if (Array.isArray(obj.content)) {
      return { key, content: obj.content as QuestionOption["content"] };
    }
    const text = asString(obj.text ?? obj.latex ?? obj.label ?? obj.value);
    return { key, content: parseInlineText(text) };
  });
}

function normalizeExerciseItem(raw: unknown): AdminExerciseItem {
  const r = asRecord(raw);
  const promptLatex = asString(r.promptLatex ?? r.prompt_latex);
  const rawPromptBlocks = parseJsonField<ContentBlock[]>(
    r.promptBlocks ?? r.prompt_blocks_json,
    [],
  );
  const promptBlocks =
    Array.isArray(rawPromptBlocks) && rawPromptBlocks.length > 0
      ? rawPromptBlocks
      : promptLatex
        ? parseBlocksFromText(promptLatex)
        : [];

  const solutionSummaryLatex = asString(
    r.solutionSummaryLatex ?? r.solution_summary_latex,
  );
  const rawSolutionBlocks = parseJsonField<ContentBlock[]>(
    r.solutionBlocks ?? r.solution_blocks_json,
    [],
  );
  const solutionBlocks =
    Array.isArray(rawSolutionBlocks) && rawSolutionBlocks.length > 0
      ? rawSolutionBlocks
      : solutionSummaryLatex
        ? parseBlocksFromText(solutionSummaryLatex)
        : [];

  const oaCodes = parseJsonField<string[]>(r.oaCodes ?? r.oa_codes_json, []);
  const tags = parseJsonField<string[]>(r.tags ?? r.tags_json, []);
  const distractorErrors = parseJsonField<Record<string, string>>(
    r.distractorErrors ?? r.distractor_errors_json,
    {},
  );

  return {
    id: asString(r.id),
    moduleId: asNullableString(r.moduleId ?? r.module_id),
    trackId: (asString(r.trackId ?? r.track_id, "paes-m1") as TrackId) || "paes-m1",
    axisId: (asString(r.axisId ?? r.axis_id, "numeros") as AxisId) || "numeros",
    oaCodes: Array.isArray(oaCodes) ? oaCodes.map(String) : [],
    skill: asString(r.skill, "Resolver problemas"),
    questionType:
      (asString(r.questionType ?? r.question_type, "multiple_choice") as QuestionType) ||
      "multiple_choice",
    difficulty:
      (asString(r.difficulty, "media") as ExerciseDifficulty) || "media",
    questionNumber: asNullableNumber(r.questionNumber ?? r.question_number),
    sectionLabel: asString(r.sectionLabel ?? r.section_label),
    promptLatex,
    promptBlocks,
    options: normalizeOptions(r.options ?? r.options_json),
    correctAnswer: asNullableString(r.correctAnswer ?? r.correct_answer),
    solutionSummaryLatex,
    solutionBlocks,
    distractorErrors:
      distractorErrors && typeof distractorErrors === "object" && !Array.isArray(distractorErrors)
        ? distractorErrors
        : {},
    tags: Array.isArray(tags) ? tags.map(String) : [],
    sourceOrigin:
      (asString(r.sourceOrigin ?? r.source_origin, "admin_manual") as ExerciseOrigin) ||
      "admin_manual",
    sourceLabel: asString(r.sourceLabel ?? r.source_label),
    parentExerciseId: asNullableString(r.parentExerciseId ?? r.parent_exercise_id),
    status: (asString(r.status, "draft") as ExerciseStatus) || "draft",
    verifiedByPython: asBoolean(r.verifiedByPython ?? r.verified_by_python, false),
    createdAt: asString(r.createdAt ?? r.created_at),
    updatedAt: asString(r.updatedAt ?? r.updated_at),
    similarityScore:
      r.similarityScore != null || r.score != null
        ? asNumber(r.similarityScore ?? r.score, 0)
        : undefined,
    similarityReasons: Array.isArray(r.similarityReasons ?? r.reasons)
      ? ((r.similarityReasons ?? r.reasons) as unknown[]).map(String)
      : undefined,
  };
}

function normalizeIngestionBatch(raw: unknown): AdminIngestionBatch {
  const r = asRecord(raw);
  return {
    id: asString(r.id),
    title: asString(r.title, "Lote de ejercicios"),
    inputFormat: (asString(r.inputFormat ?? r.input_format, "latex") as IngestionFormat) || "latex",
    rawExcerpt: asString(r.rawExcerpt ?? r.raw_excerpt),
    itemsCreated: asNumber(r.itemsCreated ?? r.items_created, 0),
    createdBy: asNullableString(r.createdBy ?? r.created_by),
    createdAt: asString(r.createdAt ?? r.created_at),
  };
}

function normalizeRecentAttempt(raw: unknown): AdminRecentAttempt {
  const r = asRecord(raw);
  return {
    id: asString(r.id),
    userId: asString(r.userId ?? r.user_id),
    studentName: asString(
      r.studentName ?? r.displayName ?? r.display_name ?? r.userName,
      "Estudiante",
    ),
    studentEmail: asString(r.studentEmail ?? r.email),
    moduleId: asString(r.moduleId ?? r.module_id),
    trackId: asString(r.trackId ?? r.track_id),
    mode: asString(r.mode, "practice"),
    scorePct: asNumber(r.scorePct ?? r.score_pct, 0),
    correctCount: asNumber(r.correctCount ?? r.correct_count, 0),
    totalQuestions: asNumber(r.totalQuestions ?? r.total_questions, 0),
    completedAt: asString(r.completedAt ?? r.completed_at),
  };
}

/* ============================================================================
   Endpoints tipados de Auth Config & Admin
   ============================================================================ */

export async function getAuthConfig(): Promise<AuthConfigResponse> {
  return apiRequest<AuthConfigResponse>("/api/auth/config", {}, null);
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const res = await apiRequest<unknown>("/api/admin/overview");
  const root = asRecord(res);
  const kpis = asRecord(root.kpis ?? root.overview ?? root);
  const studentsObj = asRecord(kpis.students);
  const lessonsObj = asRecord(kpis.lessons);
  const exercisesObj = asRecord(kpis.exercises);

  const recentRaw =
    root.recentActivity ??
    root.recentAttempts ??
    kpis.recentActivity ??
    kpis.recentAttempts ??
    [];
  const ingestionsRaw =
    root.recentIngestions ??
    root.ingestions ??
    kpis.recentIngestions ??
    [];

  return {
    totalStudents: asNumber(
      kpis.totalStudents ?? kpis.studentsTotal ?? studentsObj.total,
      0,
    ),
    activeStudents: asNumber(
      kpis.activeStudents ?? kpis.studentsActive ?? studentsObj.active,
      0,
    ),
    baseLessons: asNumber(
      kpis.baseLessons ?? kpis.lessonsBase ?? lessonsObj.base ?? lessonsObj.total,
      0,
    ),
    customLessons: asNumber(
      kpis.customLessons ?? kpis.lessonsCustom ?? lessonsObj.custom,
      0,
    ),
    overriddenLessons: asNumber(
      kpis.overriddenLessons ?? kpis.lessonsOverridden ?? lessonsObj.overridden,
      0,
    ),
    draftLessons: asNumber(
      kpis.draftLessons ?? kpis.lessonsDraft ?? lessonsObj.draft ?? lessonsObj.drafts,
      0,
    ),
    publishedExercises: asNumber(
      kpis.publishedExercises ?? kpis.exercisesPublished ?? exercisesObj.published,
      0,
    ),
    draftExercises: asNumber(
      kpis.draftExercises ?? kpis.exercisesDraft ?? exercisesObj.draft ?? exercisesObj.drafts,
      0,
    ),
    archivedExercises: asNumber(
      kpis.archivedExercises ?? kpis.exercisesArchived ?? exercisesObj.archived,
      0,
    ),
    verifiedExercises: asNumber(
      kpis.verifiedExercises ??
        kpis.exercisesVerified ??
        exercisesObj.verified ??
        exercisesObj.verifiedByPython,
      0,
    ),
    attemptsLast7Days: asNumber(
      kpis.attemptsLast7Days ?? kpis.attempts7d ?? kpis.recentAttemptsCount,
      0,
    ),
    ingestionBatches: asNumber(
      kpis.ingestionBatches ?? kpis.ingestionsCount ?? kpis.totalIngestions,
      0,
    ),
    activeCohorts: asNumber(
      kpis.activeCohorts ?? kpis.cohortsActive ?? asRecord(kpis.cohorts).active,
      0,
    ),
    recentActivity: Array.isArray(recentRaw) ? recentRaw.map(normalizeRecentAttempt) : [],
    recentIngestions: Array.isArray(ingestionsRaw)
      ? ingestionsRaw.map(normalizeIngestionBatch)
      : [],
  };
}

/* ---------------- Cohortes ---------------- */

export async function listAdminCohorts(): Promise<AdminCohort[]> {
  const res = await apiRequest<unknown>("/api/admin/cohorts");
  const arr = Array.isArray(res)
    ? res
    : (asRecord(res).cohorts ?? asRecord(res).items ?? []);
  return Array.isArray(arr) ? arr.map(normalizeCohort) : [];
}

export async function createAdminCohort(input: {
  code: string;
  name: string;
  trackId?: string;
  description?: string;
  isActive?: boolean;
}): Promise<AdminCohort> {
  const res = await apiRequest<unknown>("/api/admin/cohorts", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  return normalizeCohort(rec.cohort ?? res);
}

export async function updateAdminCohort(
  id: string,
  patch: {
    code?: string;
    name?: string;
    trackId?: string;
    description?: string;
    isActive?: boolean;
  },
): Promise<AdminCohort> {
  const res = await apiRequest<unknown>(`/api/admin/cohorts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  const rec = asRecord(res);
  return normalizeCohort(rec.cohort ?? res);
}

export async function deleteAdminCohort(id: string): Promise<void> {
  await apiRequest(`/api/admin/cohorts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/* ---------------- Alumnos ---------------- */

export async function listAdminStudents(filters?: {
  q?: string;
  track?: string;
  cohort?: string;
  status?: string;
}): Promise<AdminStudentSummary[]> {
  const params = new URLSearchParams();
  if (filters?.q?.trim()) params.set("q", filters.q.trim());
  if (filters?.track) params.set("track", filters.track);
  if (filters?.cohort) params.set("cohort", filters.cohort);
  if (filters?.status) params.set("status", filters.status);
  const qs = params.toString();
  const res = await apiRequest<unknown>(`/api/admin/students${qs ? `?${qs}` : ""}`);
  const arr = Array.isArray(res)
    ? res
    : (asRecord(res).students ?? asRecord(res).items ?? []);
  return Array.isArray(arr) ? arr.map(normalizeStudentSummary) : [];
}

export async function getAdminStudentDetail(userId: string): Promise<AdminStudentDetail> {
  const res = await apiRequest<unknown>(`/api/admin/students/${encodeURIComponent(userId)}`);
  const rec = asRecord(res);
  const stateRec = asRecord(rec.state);
  const state: RemoteUserState = {
    progress: Array.isArray(stateRec.progress) ? (stateRec.progress as RemoteUserState["progress"]) : [],
    attempts: Array.isArray(stateRec.attempts) ? (stateRec.attempts as RemoteUserState["attempts"]) : [],
    errors: Array.isArray(stateRec.errors) ? (stateRec.errors as RemoteUserState["errors"]) : [],
    bookmarks: Array.isArray(stateRec.bookmarks) ? (stateRec.bookmarks as RemoteUserState["bookmarks"]) : [],
    activityDates: Array.isArray(stateRec.activityDates)
      ? (stateRec.activityDates as RemoteUserState["activityDates"])
      : [],
  };
  return {
    student: normalizeStudentSummary(rec.student ?? res),
    state,
  };
}

export async function updateAdminStudent(
  userId: string,
  patch: {
    displayName?: string;
    courseLevel?: string;
    preferredTrack?: string;
    cohortCode?: string | null;
    isActive?: boolean;
    adminNotes?: string;
  },
): Promise<AdminStudentSummary> {
  const res = await apiRequest<unknown>(`/api/admin/students/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  const rec = asRecord(res);
  return normalizeStudentSummary(rec.student ?? res);
}

export async function resetAdminStudentPassword(
  userId: string,
  temporaryPassword?: string,
): Promise<{ ok: boolean; temporaryPassword: string }> {
  const body = temporaryPassword ? JSON.stringify({ temporaryPassword }) : JSON.stringify({});
  return apiRequest<{ ok: boolean; temporaryPassword: string }>(
    `/api/admin/students/${encodeURIComponent(userId)}/reset-password`,
    {
      method: "POST",
      body,
    },
  );
}

/* ---------------- Clases CMS ---------------- */

export async function listAdminLessons(): Promise<AdminLessonSummary[]> {
  const res = await apiRequest<unknown>("/api/admin/lessons");
  const arr = Array.isArray(res)
    ? res
    : (asRecord(res).lessons ?? asRecord(res).modules ?? asRecord(res).items ?? []);
  return Array.isArray(arr) ? arr.map(normalizeLessonSummary) : [];
}

export async function getAdminLessonDetail(
  moduleId: string,
): Promise<AdminLessonDetailResponse> {
  const res = await apiRequest<unknown>(`/api/admin/lessons/${encodeURIComponent(moduleId)}`);
  const rec = asRecord(res);
  const mod = (rec.module ?? res) as ModuleDetail;
  const revisionsRaw = rec.revisions ?? [];
  return {
    module: mod,
    isOverridden: asBoolean(rec.isOverridden ?? rec.is_overridden, false),
    isCustom: asBoolean(rec.isCustom ?? rec.is_custom, false),
    version: asNumber(rec.version, 1),
    revisions: Array.isArray(revisionsRaw) ? revisionsRaw.map(normalizeRevision) : [],
  };
}

export async function createAdminLesson(
  input: AdminCreateLessonInput,
): Promise<AdminLessonDetailResponse> {
  const res = await apiRequest<unknown>("/api/admin/lessons", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  const mod = (rec.module ?? rec.lesson ?? res) as ModuleDetail;
  return {
    module: mod,
    isOverridden: asBoolean(rec.isOverridden ?? true, true),
    isCustom: asBoolean(rec.isCustom ?? true, true),
    version: asNumber(rec.version, 1),
    revisions: Array.isArray(rec.revisions) ? rec.revisions.map(normalizeRevision) : [],
  };
}

export async function updateAdminLesson(
  moduleId: string,
  input: AdminUpdateLessonInput,
): Promise<AdminLessonDetailResponse> {
  const res = await apiRequest<unknown>(`/api/admin/lessons/${encodeURIComponent(moduleId)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  const mod = (rec.module ?? res) as ModuleDetail;
  return {
    module: mod,
    isOverridden: asBoolean(rec.isOverridden ?? true, true),
    isCustom: asBoolean(rec.isCustom, false),
    version: asNumber(rec.version, 1),
    revisions: Array.isArray(rec.revisions) ? rec.revisions.map(normalizeRevision) : [],
  };
}

export async function restoreAdminLesson(
  moduleId: string,
  payload: { revisionId?: string; toBase?: boolean },
): Promise<AdminLessonDetailResponse> {
  const res = await apiRequest<unknown>(
    `/api/admin/lessons/${encodeURIComponent(moduleId)}/restore`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  const rec = asRecord(res);
  const mod = (rec.module ?? res) as ModuleDetail;
  return {
    module: mod,
    isOverridden: asBoolean(rec.isOverridden, !payload.toBase),
    isCustom: asBoolean(rec.isCustom, false),
    version: asNumber(rec.version, 1),
    revisions: Array.isArray(rec.revisions) ? rec.revisions.map(normalizeRevision) : [],
  };
}

export async function deleteAdminLesson(moduleId: string): Promise<void> {
  await apiRequest(`/api/admin/lessons/${encodeURIComponent(moduleId)}`, {
    method: "DELETE",
  });
}

/* ---------------- Banco de Ejercicios, Ingesta y Similares ---------------- */

export async function listAdminExercises(
  filters: AdminExerciseFilters = {},
): Promise<AdminExerciseListResponse> {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.track) params.set("track", filters.track);
  if (filters.moduleId) params.set("moduleId", filters.moduleId);
  if (filters.axis) params.set("axis", filters.axis);
  if (filters.oa?.trim()) params.set("oa", filters.oa.trim());
  if (filters.skill) params.set("skill", filters.skill);
  if (filters.type) params.set("type", filters.type);
  if (filters.difficulty) params.set("difficulty", filters.difficulty);
  if (filters.status) params.set("status", filters.status);
  if (filters.origin) params.set("origin", filters.origin);
  if (filters.limit != null) params.set("limit", String(filters.limit));
  if (filters.offset != null) params.set("offset", String(filters.offset));

  const qs = params.toString();
  const res = await apiRequest<unknown>(`/api/admin/exercises${qs ? `?${qs}` : ""}`);
  if (Array.isArray(res)) {
    const items = res.map(normalizeExerciseItem);
    return {
      items,
      total: items.length,
      limit: filters.limit ?? 20,
      offset: filters.offset ?? 0,
    };
  }
  const rec = asRecord(res);
  const rawArr = rec.exercises ?? rec.items ?? [];
  const items = Array.isArray(rawArr) ? rawArr.map(normalizeExerciseItem) : [];
  return {
    items,
    total: asNumber(rec.total ?? rec.count, items.length),
    limit: asNumber(rec.limit, filters.limit ?? 20),
    offset: asNumber(rec.offset, filters.offset ?? 0),
  };
}

export async function getAdminExercise(id: string): Promise<AdminExerciseItem> {
  const res = await apiRequest<unknown>(`/api/admin/exercises/${encodeURIComponent(id)}`);
  const rec = asRecord(res);
  return normalizeExerciseItem(rec.exercise ?? res);
}

export async function createAdminExercise(
  input: AdminUpsertExerciseInput,
): Promise<AdminExerciseItem> {
  const res = await apiRequest<unknown>("/api/admin/exercises", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  return normalizeExerciseItem(rec.exercise ?? res);
}

export async function updateAdminExercise(
  id: string,
  input: Partial<AdminUpsertExerciseInput>,
): Promise<AdminExerciseItem> {
  const res = await apiRequest<unknown>(`/api/admin/exercises/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  return normalizeExerciseItem(rec.exercise ?? res);
}

export async function deleteAdminExercise(id: string): Promise<void> {
  await apiRequest(`/api/admin/exercises/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function ingestAdminExercises(
  input: AdminIngestRequest,
): Promise<AdminIngestResponse> {
  const res = await apiRequest<unknown>("/api/admin/exercises/ingest", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const rec = asRecord(res);
  const rawItems = rec.items ?? rec.exercises ?? rec.created ?? [];
  const items = Array.isArray(rawItems) ? rawItems.map(normalizeExerciseItem) : [];
  return {
    batchId: asString(rec.batchId ?? asRecord(rec.batch).id) || undefined,
    itemsCreated: asNumber(rec.itemsCreated ?? rec.count, items.length),
    items,
    notice: typeof rec.notice === "string" ? rec.notice : undefined,
  };
}

export async function getSimilarAdminExercises(
  id: string,
  limit = 8,
): Promise<AdminExerciseItem[]> {
  const res = await apiRequest<unknown>(
    `/api/admin/exercises/${encodeURIComponent(id)}/similar?limit=${limit}`,
  );
  const arr = Array.isArray(res)
    ? res
    : (asRecord(res).similar ?? asRecord(res).items ?? asRecord(res).matches ?? []);
  return Array.isArray(arr) ? arr.map(normalizeExerciseItem) : [];
}

export async function generateSimilarAdminExercises(
  id: string,
  input: GenerateSimilarRequest,
): Promise<GenerateSimilarResponse> {
  const res = await apiRequest<unknown>(
    `/api/admin/exercises/${encodeURIComponent(id)}/generate-similar`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  const rec = asRecord(res);
  const generatedRaw = rec.generated ?? [];
  const localRaw = rec.localMatches ?? rec.similar ?? [];
  return {
    mode: rec.mode === "gemini" ? "gemini" : "local_fallback",
    generated: Array.isArray(generatedRaw) ? generatedRaw.map(normalizeExerciseItem) : [],
    localMatches: Array.isArray(localRaw) ? localRaw.map(normalizeExerciseItem) : [],
    agentPrompt: typeof rec.agentPrompt === "string" ? rec.agentPrompt : undefined,
    notice: typeof rec.notice === "string" ? rec.notice : undefined,
  };
}

export async function listAdminIngestions(): Promise<AdminIngestionBatch[]> {
  const res = await apiRequest<unknown>("/api/admin/ingestions");
  const arr = Array.isArray(res)
    ? res
    : (asRecord(res).ingestions ?? asRecord(res).batches ?? asRecord(res).items ?? []);
  return Array.isArray(arr) ? arr.map(normalizeIngestionBatch) : [];
}
