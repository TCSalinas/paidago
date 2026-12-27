import { z } from "zod";
import {
  buildMergedLessonsCatalog,
  loadBaseModuleDetail,
  loadMergedModuleDetail,
  type ModuleOverrideRow,
} from "../lib/contentStore";
import { generateTemporaryPassword, hashPassword } from "../lib/crypto";
import {
  buildNormalizedExercise,
  mapExerciseRow,
  type NormalizedExerciseInput,
  parseJsonExercises,
  parseLatexExercises,
  parseMarkdownOrTextExercises,
  safeJsonParse,
  stripAccents,
} from "../lib/exerciseParser";
import { errorResponse, jsonResponse, logStructuredError } from "../lib/http";
import {
  buildAgentIsomorphicPrompt,
  callGeminiGenerateSimilar,
  callGeminiMultimodalIngest,
  findSimilarExercises,
} from "../lib/similarEngine";
import type {
  AxisId,
  Env,
  ExerciseDifficulty,
  ExerciseRecord,
  ExerciseStatus,
  LessonData,
  ModuleKind,
  ModuleStatus,
  PracticeMeta,
  TrackId,
} from "../types";
import { requireAdminOrIngestKey, requireAdminUser } from "./auth";
import { fetchFullUserState } from "./study";

const TRACK_ENUM = z.enum(["1m", "2m", "3m", "4m", "paes-m1", "paes-m2"]);
const AXIS_ENUM = z.enum(["numeros", "algebra_funciones", "geometria", "probabilidad_estadistica"]);
const MODULE_STATUS_ENUM = z.enum(["published", "draft", "coming_soon", "hidden"]);
const MODULE_KIND_ENUM = z.enum(["module", "simulacro", "extra"]);
const QUESTION_TYPE_ENUM = z.enum(["multiple_choice", "data_sufficiency", "graph_choice", "open_ended"]);
const DIFFICULTY_ENUM = z.enum(["basica", "media", "alta"]);
const EXERCISE_STATUS_ENUM = z.enum(["draft", "published", "archived"]);
const EXERCISE_ORIGIN_ENUM = z.enum([
  "seed",
  "admin_manual",
  "ingested",
  "ai_isomorphic",
  "agent_verified",
]);

const createCohortSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "El código debe tener al menos 2 caracteres.")
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Usa solo letras, números, guiones o puntos."),
  name: z.string().trim().min(2, "Ingresa un nombre para la cohorte.").max(100),
  trackId: TRACK_ENUM.default("paes-m1"),
  description: z.string().trim().max(400).default(""),
  isActive: z.boolean().default(true),
});

const updateCohortSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  name: z.string().trim().min(2).max(100).optional(),
  trackId: TRACK_ENUM.optional(),
  description: z.string().trim().max(400).optional(),
  isActive: z.boolean().optional(),
});

const updateStudentSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  preferredTrack: TRACK_ENUM.optional(),
  courseLevel: z.string().trim().min(1).max(32).optional(),
  cohortCode: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  adminNotes: z.string().max(4000).optional(),
});

const resetPasswordSchema = z.object({
  password: z.string().min(8, "La contraseña temporal debe tener al menos 8 caracteres.").max(128).optional(),
  temporaryPassword: z.string().min(8, "La contraseña temporal debe tener al menos 8 caracteres.").max(128).optional(),
});

const createLessonSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9_-]{2,79}$/, "ID de clase inválido (minúsculas, números y guiones).")
    .optional(),
  trackId: TRACK_ENUM,
  axisId: AXIS_ENUM,
  unitNumber: z.number().int().min(1).max(20).nullable().optional(),
  order: z.number().int().min(0).max(9999).default(100),
  code: z.string().trim().max(40).default("C-NEW"),
  title: z.string().trim().min(2, "Ingresa un título para la clase.").max(180),
  subtitle: z.string().trim().max(300).default(""),
  oas: z.array(z.string().trim().max(60)).max(20).default([]),
  kind: MODULE_KIND_ENUM.default("module"),
  estimatedMinutes: z.number().int().min(5).max(300).default(35),
  status: MODULE_STATUS_ENUM.default("draft"),
  lesson: z.record(z.string(), z.unknown()).nullable().optional(),
  practiceMeta: z.record(z.string(), z.unknown()).nullable().optional(),
  changeNote: z.string().trim().max(300).default("Creación de clase personalizada"),
});

const updateLessonSchema = z.object({
  trackId: TRACK_ENUM.optional(),
  axisId: AXIS_ENUM.optional(),
  unitNumber: z.number().int().min(1).max(20).nullable().optional(),
  order: z.number().int().min(0).max(9999).optional(),
  code: z.string().trim().max(40).optional(),
  title: z.string().trim().min(2).max(180).optional(),
  subtitle: z.string().trim().max(300).optional(),
  oas: z.array(z.string().trim().max(60)).max(20).optional(),
  kind: MODULE_KIND_ENUM.optional(),
  estimatedMinutes: z.number().int().min(5).max(300).optional(),
  status: MODULE_STATUS_ENUM.optional(),
  lesson: z.record(z.string(), z.unknown()).nullable().optional(),
  practiceMeta: z.record(z.string(), z.unknown()).nullable().optional(),
  changeNote: z.string().trim().max(300).optional(),
});

const restoreLessonSchema = z.object({
  revisionId: z.string().trim().min(1).max(120).optional(),
  toBase: z.boolean().optional(),
});

const exercisePayloadSchema = z.object({
  id: z.string().trim().min(3).max(100).regex(/^[A-Za-z0-9._:-]+$/).optional(),
  moduleId: z.string().trim().max(100).nullable().optional(),
  trackId: TRACK_ENUM.default("paes-m1"),
  axisId: AXIS_ENUM.default("numeros"),
  oaCodes: z.array(z.string().trim().max(60)).max(20).default([]),
  skill: z.string().trim().min(1).max(60).default("Resolver problemas"),
  questionType: QUESTION_TYPE_ENUM.default("multiple_choice"),
  difficulty: DIFFICULTY_ENUM.default("media"),
  questionNumber: z.number().int().min(1).max(999).nullable().optional(),
  sectionLabel: z.string().trim().max(200).default(""),
  promptLatex: z.string().trim().max(15000).default(""),
  promptBlocks: z.array(z.unknown()).max(200).optional(),
  options: z.array(z.unknown()).max(5).default([]),
  correctAnswer: z.string().trim().max(40).nullable().optional(),
  solutionSummaryLatex: z.string().trim().max(15000).default(""),
  solutionBlocks: z.array(z.unknown()).max(200).optional(),
  distractorErrors: z.record(z.string(), z.string()).default({}),
  tags: z.array(z.string().trim().max(50)).max(30).default([]),
  sourceOrigin: EXERCISE_ORIGIN_ENUM.default("admin_manual"),
  sourceLabel: z.string().trim().max(200).default(""),
  parentExerciseId: z.string().trim().max(100).nullable().optional(),
  status: EXERCISE_STATUS_ENUM.default("draft"),
  verifiedByPython: z.boolean().default(false),
});

const ingestSchema = z.object({
  title: z.string().trim().max(160).optional(),
  inputFormat: z.enum(["json", "latex", "markdown", "text", "pdf", "image"]),
  content: z.string().max(400_000).default(""),
  fileBase64: z.string().max(12_000_000).optional(),
  mimeType: z.string().trim().max(100).optional(),
  defaults: z
    .object({
      trackId: TRACK_ENUM.optional(),
      axisId: AXIS_ENUM.optional(),
      moduleId: z.string().trim().max(100).nullable().optional(),
      oaCodes: z.array(z.string().trim().max(60)).max(20).optional(),
      skill: z.string().trim().max(60).optional(),
      difficulty: DIFFICULTY_ENUM.optional(),
      status: EXERCISE_STATUS_ENUM.optional(),
      sourceOrigin: EXERCISE_ORIGIN_ENUM.optional(),
      verifiedByPython: z.boolean().optional(),
    })
    .optional(),
});

const generateSimilarSchema = z.object({
  count: z.number().int().min(1).max(5).default(2),
  difficulty: DIFFICULTY_ENUM.optional(),
  instructions: z.string().trim().max(1000).optional(),
});

function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&");
}

function slugifyId(text: string): string {
  const base = stripAccents(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "clase";
}

async function readJsonBody(request: Request): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    return { ok: true, data: await request.json() };
  } catch {
    return { ok: false };
  }
}

function mapCohortRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    trackId: String(r.track_id || "paes-m1"),
    description: String(r.description || ""),
    isActive: Number(r.is_active) === 1,
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: String(r.created_at || ""),
    studentCount: Number(r.student_count || 0),
  };
}

function mapRevisionRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    moduleId: String(r.module_id),
    version: Number(r.version),
    changeNote: String(r.change_note || ""),
    createdBy: r.created_by ? String(r.created_by) : null,
    createdAt: String(r.created_at || ""),
    snapshot: safeJsonParse<Record<string, unknown>>(r.snapshot_json, {}),
  };
}

async function insertExerciseRow(
  db: D1Database,
  ex: NormalizedExerciseInput,
  createdBy: string | null,
): Promise<ExerciseRecord> {
  const id = ex.id || `ex-${crypto.randomUUID()}`;
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO exercise_bank (
        id, module_id, track_id, axis_id, oa_codes_json, skill, question_type, difficulty,
        question_number, section_label, prompt_latex, prompt_blocks_json, options_json,
        correct_answer, solution_summary_latex, solution_blocks_json, distractor_errors_json,
        tags_json, source_origin, source_label, parent_exercise_id, status,
        verified_by_python, search_text, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      ex.moduleId,
      ex.trackId,
      ex.axisId,
      JSON.stringify(ex.oaCodes),
      ex.skill,
      ex.questionType,
      ex.difficulty,
      ex.questionNumber,
      ex.sectionLabel,
      ex.promptLatex,
      JSON.stringify(ex.promptBlocks),
      JSON.stringify(ex.options),
      ex.correctAnswer,
      ex.solutionSummaryLatex,
      JSON.stringify(ex.solutionBlocks),
      JSON.stringify(ex.distractorErrors),
      JSON.stringify(ex.tags),
      ex.sourceOrigin,
      ex.sourceLabel,
      ex.parentExerciseId,
      ex.status,
      ex.verifiedByPython ? 1 : 0,
      ex.searchText,
      createdBy,
      nowIso,
      nowIso,
    )
    .run();

  const saved = await db
    .prepare("SELECT * FROM exercise_bank WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  return mapExerciseRow(saved!);
}

async function fetchLessonRevisions(db: D1Database, moduleId: string) {
  const res = await db
    .prepare(
      `SELECT id, module_id, version, snapshot_json, change_note, created_by, created_at
       FROM module_revisions
       WHERE module_id = ?
       ORDER BY version DESC, created_at DESC
       LIMIT 30`,
    )
    .bind(moduleId)
    .all<Record<string, unknown>>();
  return (res.results || []).map(mapRevisionRow);
}

async function loadExerciseCandidatesForSimilarity(
  db: D1Database,
  target: ExerciseRecord,
): Promise<ExerciseRecord[]> {
  const res = await db
    .prepare(
      `SELECT * FROM exercise_bank
       WHERE id != ? AND status != 'archived'
         AND (axis_id = ? OR track_id = ? OR module_id = ?)
       ORDER BY updated_at DESC
       LIMIT 250`,
    )
    .bind(target.id, target.axisId, target.trackId, target.moduleId || "")
    .all<Record<string, unknown>>();

  let candidates = (res.results || []).map(mapExerciseRow);
  if (candidates.length < 10) {
    const fallbackRes = await db
      .prepare("SELECT * FROM exercise_bank WHERE id != ? AND status != 'archived' LIMIT 150")
      .bind(target.id)
      .all<Record<string, unknown>>();
    const seen = new Set(candidates.map((c) => c.id));
    for (const row of fallbackRes.results || []) {
      const mapped = mapExerciseRow(row);
      if (!seen.has(mapped.id)) candidates.push(mapped);
    }
  }
  return candidates;
}

export async function handleAdminRoutes(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const url = new URL(request.url);

  // Special dual-auth boundary for the exercise routes used by Admin JWT and CLI X-Ingest-Key
  const isExercisesListRoute = pathname === "/api/admin/exercises" && (request.method === "GET" || request.method === "POST");
  const isExercisePutMatch = pathname.match(/^\/api\/admin\/exercises\/([A-Za-z0-9._:-]+)$/);
  const isExerciseUpdateRoute = Boolean(isExercisePutMatch && request.method === "PUT");
  const isExerciseIngestRoute = pathname === "/api/admin/exercises/ingest" && request.method === "POST";
  const isExerciseSimilarRoute = Boolean(
    request.method === "GET" && /^\/api\/admin\/exercises\/([A-Za-z0-9._:-]+)\/similar$/.test(pathname),
  );

  let authUserId: string | null = null;
  if (isExercisesListRoute || isExerciseUpdateRoute || isExerciseIngestRoute || isExerciseSimilarRoute) {
    const gate = await requireAdminOrIngestKey(request, env);
    if (!gate.ok) {
      return errorResponse(gate.code, gate.message, gate.status, request, env);
    }
    authUserId = gate.user?.id ?? null;
  } else {
    const gate = await requireAdminUser(request, env);
    if (!gate.ok) {
      return errorResponse(gate.code, gate.message, gate.status, request, env);
    }
    authUserId = gate.user.id;
  }

  // ---------------------------------------------------------------------------
  // 1. OVERVIEW
  // ---------------------------------------------------------------------------
  if (pathname === "/api/admin/overview" && request.method === "GET") {
    const [
      userCounts,
      exerciseCounts,
      cohortCounts,
      attemptCounts,
      ingestionCounts,
      mergedLessons,
      recentAttemptsRes,
      recentIngestionsRes,
    ] = await Promise.all([
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total_students,
           SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_students
         FROM users
         WHERE role = 'student'`,
      ).first<{ total_students: number; active_students: number }>(),
      env.DB.prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published,
           SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
           SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archived,
           SUM(CASE WHEN verified_by_python = 1 THEN 1 ELSE 0 END) AS verified
         FROM exercise_bank`,
      ).first<{ total: number; published: number; draft: number; archived: number; verified: number }>(),
      env.DB.prepare(
        "SELECT SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_cohorts, COUNT(*) AS total_cohorts FROM cohorts",
      ).first<{ active_cohorts: number; total_cohorts: number }>(),
      env.DB.prepare(
        "SELECT COUNT(*) AS attempts_7d FROM quiz_attempts WHERE completed_at >= datetime('now', '-7 days')",
      ).first<{ attempts_7d: number }>(),
      env.DB.prepare("SELECT COUNT(*) AS total_batches FROM ingestion_batches").first<{ total_batches: number }>(),
      buildMergedLessonsCatalog(env, request.url),
      env.DB.prepare(
        `SELECT a.id, a.user_id, u.display_name, u.email, a.module_id, a.track_id, a.mode, a.score_pct, a.correct_count, a.total_questions, a.completed_at
         FROM quiz_attempts a
         JOIN users u ON u.id = a.user_id
         ORDER BY a.completed_at DESC
         LIMIT 8`,
      ).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, title, input_format, items_created, created_at
         FROM ingestion_batches
         ORDER BY created_at DESC
         LIMIT 6`,
      ).all<Record<string, unknown>>(),
    ]);

    const lessons = mergedLessons.lessons;
    const baseLessons = lessons.filter((l) => !l.isCustom).length;
    const customLessons = lessons.filter((l) => l.isCustom).length;
    const overriddenLessons = lessons.filter((l) => l.isOverridden && !l.isCustom).length;
    const draftLessons = lessons.filter((l) => l.status === "draft").length;
    const hiddenLessons = lessons.filter((l) => l.status === "hidden").length;

    return jsonResponse(
      {
        students: {
          total: Number(userCounts?.total_students || 0),
          active: Number(userCounts?.active_students || 0),
        },
        lessons: {
          total: lessons.length,
          base: baseLessons,
          custom: customLessons,
          overridden: overriddenLessons,
          draft: draftLessons,
          hidden: hiddenLessons,
          published: lessons.filter((l) => l.status === "published").length,
        },
        exercises: {
          total: Number(exerciseCounts?.total || 0),
          published: Number(exerciseCounts?.published || 0),
          draft: Number(exerciseCounts?.draft || 0),
          archived: Number(exerciseCounts?.archived || 0),
          verified: Number(exerciseCounts?.verified || 0),
          verifiedByPython: Number(exerciseCounts?.verified || 0),
        },
        attemptsLast7Days: Number(attemptCounts?.attempts_7d || 0),
        cohorts: {
          active: Number(cohortCounts?.active_cohorts || 0),
          total: Number(cohortCounts?.total_cohorts || 0),
        },
        ingestionBatches: Number(ingestionCounts?.total_batches || 0),
        geminiEnabled: Boolean((env.GEMINI_API_KEY || "").trim()),
        ingestKeyConfigured: Boolean((env.INGEST_API_KEY || "").trim()),
        recentAttempts: (recentAttemptsRes.results || []).map((r) => ({
          id: r.id,
          userId: r.user_id,
          studentName: r.display_name,
          studentEmail: r.email,
          moduleId: r.module_id,
          trackId: r.track_id,
          mode: r.mode,
          scorePct: r.score_pct,
          correctCount: Number(r.correct_count || 0),
          totalQuestions: r.total_questions,
          completedAt: r.completed_at,
        })),
        recentIngestions: (recentIngestionsRes.results || []).map((r) => ({
          id: r.id,
          title: r.title,
          inputFormat: r.input_format,
          itemsCreated: Number(r.items_created || 0),
          createdAt: r.created_at,
        })),
      },
      200,
      request,
      env,
    );
  }

  // ---------------------------------------------------------------------------
  // 2. COHORTS
  // ---------------------------------------------------------------------------
  if (pathname === "/api/admin/cohorts" && request.method === "GET") {
    const res = await env.DB.prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.cohort_code = c.code COLLATE NOCASE) AS student_count
       FROM cohorts c
       ORDER BY c.is_active DESC, c.created_at DESC`,
    ).all<Record<string, unknown>>();
    return jsonResponse({ cohorts: (res.results || []).map(mapCohortRow) }, 200, request, env);
  }

  if (pathname === "/api/admin/cohorts" && request.method === "POST") {
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = createCohortSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos inválidos.", 400, request, env);
    }
    const id = crypto.randomUUID();
    const d = parsed.data;
    try {
      await env.DB.prepare(
        `INSERT INTO cohorts (id, code, name, track_id, description, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(id, d.code.toUpperCase(), d.name, d.trackId, d.description, d.isActive ? 1 : 0, authUserId)
        .run();
    } catch (err) {
      if (String(err).toUpperCase().includes("UNIQUE")) {
        return errorResponse("COHORT_EXISTS", "Ya existe una cohorte con ese código.", 409, request, env);
      }
      throw err;
    }
    const row = await env.DB.prepare("SELECT c.*, 0 AS student_count FROM cohorts c WHERE c.id = ?")
      .bind(id)
      .first<Record<string, unknown>>();
    return jsonResponse({ cohort: mapCohortRow(row!) }, 201, request, env);
  }

  const cohortMatch = pathname.match(/^\/api\/admin\/cohorts\/([A-Za-z0-9_-]{1,80})$/);
  if (cohortMatch && request.method === "PATCH") {
    const cohortId = cohortMatch[1];
    const existing = await env.DB.prepare("SELECT * FROM cohorts WHERE id = ?")
      .bind(cohortId)
      .first<Record<string, unknown>>();
    if (!existing) {
      return errorResponse("NOT_FOUND", "Cohorte no encontrada.", 404, request, env);
    }
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = updateCohortSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos inválidos.", 400, request, env);
    }
    const d = parsed.data;
    const oldCode = String(existing.code);
    const nextCode = d.code ? d.code.toUpperCase() : oldCode;
    const nextName = d.name ?? String(existing.name);
    const nextTrack = d.trackId ?? String(existing.track_id);
    const nextDesc = d.description ?? String(existing.description || "");
    const nextActive = d.isActive !== undefined ? (d.isActive ? 1 : 0) : Number(existing.is_active);

    try {
      const stmts: D1PreparedStatement[] = [
        env.DB.prepare(
          "UPDATE cohorts SET code = ?, name = ?, track_id = ?, description = ?, is_active = ? WHERE id = ?",
        ).bind(nextCode, nextName, nextTrack, nextDesc, nextActive, cohortId),
      ];
      if (nextCode !== oldCode) {
        stmts.push(
          env.DB.prepare("UPDATE users SET cohort_code = ? WHERE cohort_code = ? COLLATE NOCASE").bind(
            nextCode,
            oldCode,
          ),
        );
      }
      await env.DB.batch(stmts);
    } catch (err) {
      if (String(err).toUpperCase().includes("UNIQUE")) {
        return errorResponse("COHORT_EXISTS", "Ya existe una cohorte con ese código.", 409, request, env);
      }
      throw err;
    }

    const updated = await env.DB.prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM users u WHERE u.cohort_code = c.code COLLATE NOCASE) AS student_count
       FROM cohorts c WHERE c.id = ?`,
    )
      .bind(cohortId)
      .first<Record<string, unknown>>();
    return jsonResponse({ cohort: mapCohortRow(updated!) }, 200, request, env);
  }

  if (cohortMatch && request.method === "DELETE") {
    const cohortId = cohortMatch[1];
    const existing = await env.DB.prepare("SELECT code FROM cohorts WHERE id = ?")
      .bind(cohortId)
      .first<{ code: string }>();
    if (!existing) {
      return errorResponse("NOT_FOUND", "Cohorte no encontrada.", 404, request, env);
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET cohort_code = NULL WHERE cohort_code = ? COLLATE NOCASE").bind(
        existing.code,
      ),
      env.DB.prepare("DELETE FROM cohorts WHERE id = ?").bind(cohortId),
    ]);
    return jsonResponse({ ok: true, id: cohortId }, 200, request, env);
  }

  // ---------------------------------------------------------------------------
  // 3. STUDENTS
  // ---------------------------------------------------------------------------
  if (pathname === "/api/admin/students" && request.method === "GET") {
    const q = (url.searchParams.get("q") || "").trim();
    const track = (url.searchParams.get("track") || "").trim();
    const cohort = (url.searchParams.get("cohort") || "").trim();
    const status = (url.searchParams.get("status") || "").trim();

    const conditions: string[] = ["u.role = 'student'"];
    const params: unknown[] = [];

    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      conditions.push("(u.display_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR COALESCE(u.cohort_code, '') LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern, pattern);
    }
    if (track) {
      conditions.push("(u.preferred_track = ? OR u.course_level = ?)");
      params.push(track, track);
    }
    if (cohort) {
      if (cohort === "__none__") {
        conditions.push("(u.cohort_code IS NULL OR u.cohort_code = '')");
      } else {
        conditions.push("u.cohort_code = ? COLLATE NOCASE");
        params.push(cohort);
      }
    }
    if (status === "active") {
      conditions.push("u.is_active = 1");
    } else if (status === "inactive" || status === "disabled") {
      conditions.push("u.is_active = 0");
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.role,
        u.preferred_track,
        u.course_level,
        u.cohort_code,
        u.is_active,
        u.admin_notes,
        u.last_login_at,
        u.created_at,
        COALESCE((SELECT COUNT(*) FROM progress_modules pm WHERE pm.user_id = u.id AND pm.lesson_completed = 1), 0) AS completed_lessons,
        COALESCE((SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.user_id = u.id), 0) AS attempt_count,
        (SELECT ROUND(AVG(qa.score_pct), 1) FROM quiz_attempts qa WHERE qa.user_id = u.id) AS avg_score_pct,
        (SELECT MAX(qa.score_pct) FROM quiz_attempts qa WHERE qa.user_id = u.id) AS best_score_pct,
        COALESCE((SELECT COUNT(*) FROM error_bank eb WHERE eb.user_id = u.id AND eb.resolved = 0), 0) AS open_errors,
        COALESCE(
          (SELECT MAX(qa.completed_at) FROM quiz_attempts qa WHERE qa.user_id = u.id),
          (SELECT MAX(pm.last_accessed_at) FROM progress_modules pm WHERE pm.user_id = u.id),
          u.last_login_at,
          u.created_at
        ) AS last_activity_at
      FROM users u
      ${whereClause}
      ORDER BY CASE WHEN u.role = 'student' THEN 0 ELSE 1 END ASC, last_activity_at DESC
    `;
    const res = await env.DB.prepare(sql)
      .bind(...params)
      .all<Record<string, unknown>>();

    const students = (res.results || []).map((r) => ({
      id: String(r.id),
      email: String(r.email),
      displayName: String(r.display_name),
      role: String(r.role),
      preferredTrack: String(r.preferred_track || "paes-m1"),
      courseLevel: String(r.course_level || r.preferred_track || "paes-m1"),
      cohortCode: r.cohort_code ? String(r.cohort_code) : null,
      isActive: Number(r.is_active) === 1,
      adminNotes: String(r.admin_notes || ""),
      lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      createdAt: String(r.created_at || ""),
      metrics: {
        completedLessons: Number(r.completed_lessons || 0),
        attemptCount: Number(r.attempt_count || 0),
        avgScorePct: r.avg_score_pct !== null && r.avg_score_pct !== undefined ? Number(r.avg_score_pct) : null,
        bestScorePct: r.best_score_pct !== null && r.best_score_pct !== undefined ? Number(r.best_score_pct) : null,
        openErrors: Number(r.open_errors || 0),
        lastActivityAt: r.last_activity_at ? String(r.last_activity_at) : null,
      },
    }));

    return jsonResponse({ students, total: students.length }, 200, request, env);
  }

  const studentResetMatch = pathname.match(/^\/api\/admin\/students\/([A-Za-z0-9_-]{1,100})\/reset-password$/);
  if (studentResetMatch && request.method === "POST") {
    const userId = studentResetMatch[1];
    const existing = await env.DB.prepare("SELECT id, email FROM users WHERE id = ?")
      .bind(userId)
      .first<{ id: string; email: string }>();
    if (!existing) {
      return errorResponse("NOT_FOUND", "Alumno no encontrado.", 404, request, env);
    }

    let chosenPassword: string | undefined;
    const rawText = await request.text();
    if (rawText.trim()) {
      let jsonVal: unknown;
      try {
        jsonVal = JSON.parse(rawText);
      } catch {
        return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
      }
      const parsed = resetPasswordSchema.safeParse(jsonVal);
      if (!parsed.success) {
        return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Contraseña inválida.", 400, request, env);
      }
      chosenPassword = parsed.data.password ?? parsed.data.temporaryPassword;
    }

    const temporaryPassword = chosenPassword || generateTemporaryPassword();
    const pwHash = await hashPassword(temporaryPassword);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(
        pwHash,
        userId,
      ),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    ]);

    return jsonResponse({ ok: true, temporaryPassword }, 200, request, env);
  }

  const studentDetailMatch = pathname.match(/^\/api\/admin\/students\/([A-Za-z0-9_-]{1,100})$/);
  if (studentDetailMatch && request.method === "GET") {
    const userId = studentDetailMatch[1];
    const row = await env.DB.prepare(
      `SELECT id, email, display_name, role, preferred_track, course_level, cohort_code,
              is_active, admin_notes, last_login_at, created_at, updated_at
       FROM users WHERE id = ?`,
    )
      .bind(userId)
      .first<Record<string, unknown>>();
    if (!row) {
      return errorResponse("NOT_FOUND", "Alumno no encontrado.", 404, request, env);
    }
    const state = await fetchFullUserState(env.DB, userId);
    return jsonResponse(
      {
        student: {
          id: String(row.id),
          email: String(row.email),
          displayName: String(row.display_name),
          role: String(row.role),
          preferredTrack: String(row.preferred_track || "paes-m1"),
          courseLevel: String(row.course_level || row.preferred_track || "paes-m1"),
          cohortCode: row.cohort_code ? String(row.cohort_code) : null,
          isActive: Number(row.is_active) === 1,
          adminNotes: String(row.admin_notes || ""),
          lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
          createdAt: String(row.created_at || ""),
          updatedAt: String(row.updated_at || ""),
        },
        state,
      },
      200,
      request,
      env,
    );
  }

  if (studentDetailMatch && request.method === "PATCH") {
    const userId = studentDetailMatch[1];
    const existing = await env.DB.prepare("SELECT * FROM users WHERE id = ?")
      .bind(userId)
      .first<Record<string, unknown>>();
    if (!existing) {
      return errorResponse("NOT_FOUND", "Alumno no encontrado.", 404, request, env);
    }
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = updateStudentSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos inválidos.", 400, request, env);
    }
    const d = parsed.data;
    let nextCohortCode = existing.cohort_code ? String(existing.cohort_code) : null;
    if (d.cohortCode !== undefined) {
      if (!d.cohortCode) {
        nextCohortCode = null;
      } else {
        const cohort = await env.DB.prepare("SELECT code FROM cohorts WHERE code = ? COLLATE NOCASE")
          .bind(d.cohortCode)
          .first<{ code: string }>();
        if (!cohort) {
          return errorResponse("INVALID_COHORT", "La cohorte indicada no existe.", 400, request, env);
        }
        nextCohortCode = cohort.code;
      }
    }

    const nextName = d.displayName ?? String(existing.display_name);
    const nextTrack = d.preferredTrack ?? String(existing.preferred_track || "paes-m1");
    const nextCourse = d.courseLevel ?? String(existing.course_level || nextTrack);
    const nextActive = d.isActive !== undefined ? (d.isActive ? 1 : 0) : Number(existing.is_active);
    const nextNotes = d.adminNotes ?? String(existing.admin_notes || "");

    const stmts: D1PreparedStatement[] = [
      env.DB.prepare(
        `UPDATE users
         SET display_name = ?, preferred_track = ?, course_level = ?, cohort_code = ?,
             is_active = ?, admin_notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).bind(nextName, nextTrack, nextCourse, nextCohortCode, nextActive, nextNotes, userId),
    ];
    if (nextActive === 0) {
      stmts.push(env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId));
    }
    await env.DB.batch(stmts);

    const updated = await env.DB.prepare(
      `SELECT id, email, display_name, role, preferred_track, course_level, cohort_code,
              is_active, admin_notes, last_login_at, created_at, updated_at
       FROM users WHERE id = ?`,
    )
      .bind(userId)
      .first<Record<string, unknown>>();

    return jsonResponse(
      {
        student: {
          id: String(updated!.id),
          email: String(updated!.email),
          displayName: String(updated!.display_name),
          role: String(updated!.role),
          preferredTrack: String(updated!.preferred_track || "paes-m1"),
          courseLevel: String(updated!.course_level || "paes-m1"),
          cohortCode: updated!.cohort_code ? String(updated!.cohort_code) : null,
          isActive: Number(updated!.is_active) === 1,
          adminNotes: String(updated!.admin_notes || ""),
          lastLoginAt: updated!.last_login_at ? String(updated!.last_login_at) : null,
          createdAt: String(updated!.created_at || ""),
          updatedAt: String(updated!.updated_at || ""),
        },
      },
      200,
      request,
      env,
    );
  }

  // ---------------------------------------------------------------------------
  // 4. LESSONS CMS (with versioning & restore)
  // ---------------------------------------------------------------------------
  if (pathname === "/api/admin/lessons" && request.method === "GET") {
    const { lessons } = await buildMergedLessonsCatalog(env, request.url);
    return jsonResponse({ lessons, total: lessons.length }, 200, request, env);
  }

  if (pathname === "/api/admin/lessons" && request.method === "POST") {
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = createLessonSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos de clase inválidos.", 400, request, env);
    }
    const d = parsed.data;
    const moduleId = d.id || `${d.trackId}-${slugifyId(d.title)}-${crypto.randomUUID().slice(0, 6)}`;
    const existing = await env.DB.prepare("SELECT module_id FROM module_overrides WHERE module_id = ?")
      .bind(moduleId)
      .first();
    if (existing) {
      return errorResponse("MODULE_EXISTS", "Ya existe una clase con ese ID.", 409, request, env);
    }

    const lessonPayload: LessonData = (d.lesson as unknown as LessonData | null) ?? {
      sty: "paes_estilo",
      kicker: `${d.trackId.toUpperCase()} | ${d.code}`,
      title: d.title,
      subtitle: d.subtitle,
      introBlocks: [],
      sections: [],
    };
    const practiceMeta: PracticeMeta | null = (d.practiceMeta as unknown as PracticeMeta | null) ?? null;
    const nowIso = new Date().toISOString();

    const snapshot = {
      moduleId,
      trackId: d.trackId,
      axisId: d.axisId,
      unitNumber: d.unitNumber ?? null,
      order: d.order,
      code: d.code,
      title: d.title,
      subtitle: d.subtitle,
      oas: d.oas,
      kind: d.kind,
      estimatedMinutes: d.estimatedMinutes,
      status: d.status,
      isCustom: true,
      lesson: lessonPayload,
      practiceMeta,
    };

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO module_overrides (
          module_id, track_id, axis_id, unit_number, sort_order, code, title, subtitle,
          oas_json, kind, estimated_minutes, status, is_custom, lesson_json, practice_meta_json,
          version, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1, ?, ?)`,
      ).bind(
        moduleId,
        d.trackId,
        d.axisId,
        d.unitNumber ?? null,
        d.order,
        d.code,
        d.title,
        d.subtitle,
        JSON.stringify(d.oas),
        d.kind,
        d.estimatedMinutes,
        d.status,
        JSON.stringify(lessonPayload),
        practiceMeta ? JSON.stringify(practiceMeta) : null,
        authUserId,
        nowIso,
      ),
      env.DB.prepare(
        `INSERT INTO module_revisions (id, module_id, version, snapshot_json, change_note, created_by, created_at)
         VALUES (?, ?, 1, ?, ?, ?, ?)`,
      ).bind(crypto.randomUUID(), moduleId, JSON.stringify(snapshot), d.changeNote, authUserId, nowIso),
    ]);

    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    const revisions = await fetchLessonRevisions(env.DB, moduleId);
    return jsonResponse(
      {
        module: loaded!.detail,
        isOverridden: true,
        isCustom: true,
        version: 1,
        revisions,
      },
      201,
      request,
      env,
    );
  }

  const lessonRestoreMatch = pathname.match(/^\/api\/admin\/lessons\/([A-Za-z0-9_-]{1,120})\/restore$/);
  if (lessonRestoreMatch && request.method === "POST") {
    const moduleId = lessonRestoreMatch[1];
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = restoreLessonSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Parámetros de restauración inválidos.", 400, request, env);
    }

    const existing = await env.DB.prepare("SELECT * FROM module_overrides WHERE module_id = ?")
      .bind(moduleId)
      .first<ModuleOverrideRow>();

    if (parsed.data.toBase) {
      if (!existing) {
        const base = await loadBaseModuleDetail(env, request.url, moduleId);
        if (!base) return errorResponse("NOT_FOUND", "Clase no encontrada.", 404, request, env);
        return jsonResponse(
          { ok: true, restoredToBase: true, module: base, isOverridden: false, isCustom: false, version: 1, revisions: [] },
          200,
          request,
          env,
        );
      }
      if (existing.is_custom === 1) {
        return errorResponse(
          "NO_BASE_MODULE",
          "Esta clase es personalizada y no tiene una versión base .tex para restaurar.",
          400,
          request,
          env,
        );
      }
      await env.DB.prepare("DELETE FROM module_overrides WHERE module_id = ?").bind(moduleId).run();
      const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
      const revisions = await fetchLessonRevisions(env.DB, moduleId);
      return jsonResponse(
        {
          ok: true,
          restoredToBase: true,
          module: loaded?.detail ?? null,
          isOverridden: false,
          isCustom: false,
          version: 1,
          revisions,
        },
        200,
        request,
        env,
      );
    }

    if (!parsed.data.revisionId) {
      return errorResponse("VALIDATION_ERROR", "Indica revisionId o toBase: true.", 400, request, env);
    }

    const rev = await env.DB.prepare(
      "SELECT * FROM module_revisions WHERE id = ? AND module_id = ?",
    )
      .bind(parsed.data.revisionId, moduleId)
      .first<Record<string, unknown>>();
    if (!rev) {
      return errorResponse("NOT_FOUND", "Revisión no encontrada para esta clase.", 404, request, env);
    }

    const snap = safeJsonParse<Record<string, unknown>>(rev.snapshot_json, {});
    const maxVerRow = await env.DB.prepare(
      "SELECT MAX(version) AS max_ver FROM module_revisions WHERE module_id = ?",
    )
      .bind(moduleId)
      .first<{ max_ver: number | null }>();
    const nextVersion = Math.max(Number(existing?.version || 0), Number(maxVerRow?.max_ver || 0)) + 1;
    const nowIso = new Date().toISOString();

    const trackId = String(snap.trackId || existing?.track_id || "paes-m1");
    const axisId = String(snap.axisId || existing?.axis_id || "numeros");
    const unitNumber = snap.unitNumber !== undefined ? (snap.unitNumber as number | null) : (existing?.unit_number ?? null);
    const sortOrder = Number(snap.order ?? existing?.sort_order ?? 100);
    const code = String(snap.code ?? existing?.code ?? "");
    const title = String(snap.title ?? existing?.title ?? moduleId);
    const subtitle = String(snap.subtitle ?? existing?.subtitle ?? "");
    const oas = Array.isArray(snap.oas) ? snap.oas : safeJsonParse<string[]>(existing?.oas_json, []);
    const kind = String(snap.kind ?? existing?.kind ?? "module");
    const estimatedMinutes = Number(snap.estimatedMinutes ?? existing?.estimated_minutes ?? 35);
    const status = String(snap.status ?? existing?.status ?? "draft");
    const isCustom = snap.isCustom ? 1 : (existing?.is_custom ?? 0);
    const lessonJson = snap.lesson !== undefined && snap.lesson !== null ? JSON.stringify(snap.lesson) : (existing?.lesson_json ?? null);
    const practiceMetaJson =
      snap.practiceMeta !== undefined && snap.practiceMeta !== null
        ? JSON.stringify(snap.practiceMeta)
        : (existing?.practice_meta_json ?? null);

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO module_overrides (
          module_id, track_id, axis_id, unit_number, sort_order, code, title, subtitle,
          oas_json, kind, estimated_minutes, status, is_custom, lesson_json, practice_meta_json,
          version, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(module_id) DO UPDATE SET
          track_id = excluded.track_id,
          axis_id = excluded.axis_id,
          unit_number = excluded.unit_number,
          sort_order = excluded.sort_order,
          code = excluded.code,
          title = excluded.title,
          subtitle = excluded.subtitle,
          oas_json = excluded.oas_json,
          kind = excluded.kind,
          estimated_minutes = excluded.estimated_minutes,
          status = excluded.status,
          lesson_json = excluded.lesson_json,
          practice_meta_json = excluded.practice_meta_json,
          version = excluded.version,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at`,
      ).bind(
        moduleId,
        trackId,
        axisId,
        unitNumber,
        sortOrder,
        code,
        title,
        subtitle,
        JSON.stringify(oas),
        kind,
        estimatedMinutes,
        status,
        isCustom,
        lessonJson,
        practiceMetaJson,
        nextVersion,
        authUserId,
        nowIso,
      ),
      env.DB.prepare(
        `INSERT INTO module_revisions (id, module_id, version, snapshot_json, change_note, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        moduleId,
        nextVersion,
        JSON.stringify(snap),
        `Restaurado desde v${Number(rev.version)}`,
        authUserId,
        nowIso,
      ),
    ]);

    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    const revisions = await fetchLessonRevisions(env.DB, moduleId);
    return jsonResponse(
      {
        ok: true,
        module: loaded!.detail,
        isOverridden: true,
        isCustom: isCustom === 1,
        version: nextVersion,
        revisions,
      },
      200,
      request,
      env,
    );
  }

  const lessonMatch = pathname.match(/^\/api\/admin\/lessons\/([A-Za-z0-9_-]{1,120})$/);
  if (lessonMatch && request.method === "GET") {
    const moduleId = lessonMatch[1];
    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    if (!loaded) {
      return errorResponse("NOT_FOUND", "Clase no encontrada.", 404, request, env);
    }
    const revisions = await fetchLessonRevisions(env.DB, moduleId);
    return jsonResponse(
      {
        module: loaded.detail,
        isOverridden: Boolean(loaded.override),
        isCustom: loaded.override?.is_custom === 1,
        version: loaded.override ? Number(loaded.override.version) : 1,
        revisions,
      },
      200,
      request,
      env,
    );
  }

  if (lessonMatch && request.method === "PUT") {
    const moduleId = lessonMatch[1];
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = updateLessonSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos inválidos.", 400, request, env);
    }
    const d = parsed.data;
    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    if (!loaded) {
      return errorResponse("NOT_FOUND", "Clase no encontrada.", 404, request, env);
    }

    const cur = loaded.detail;
    const ov = loaded.override;
    const nextTrackId: TrackId = d.trackId ?? cur.trackId;
    const nextAxisId: AxisId = d.axisId ?? cur.axisId;
    const nextUnitNumber = d.unitNumber !== undefined ? d.unitNumber : (cur.unitNumber ?? null);
    const nextOrder = d.order ?? cur.order;
    const nextCode = d.code ?? cur.code;
    const nextTitle = d.title ?? cur.title;
    const nextSubtitle = d.subtitle ?? cur.subtitle;
    const nextOas = d.oas ?? cur.oas;
    const nextKind: ModuleKind = d.kind ?? cur.kind;
    const nextEstimatedMinutes = d.estimatedMinutes ?? cur.estimatedMinutes;
    const nextStatus: ModuleStatus = d.status ?? cur.status;
    const nextIsCustom = ov?.is_custom === 1 ? 1 : 0;

    const nextLesson: LessonData | null =
      d.lesson !== undefined
        ? (d.lesson as unknown as LessonData | null)
        : cur.lesson;
    const nextPracticeMeta: PracticeMeta | null =
      d.practiceMeta !== undefined
        ? (d.practiceMeta as unknown as PracticeMeta | null)
        : ov?.practice_meta_json
          ? safeJsonParse<PracticeMeta | null>(ov.practice_meta_json, null)
          : null;

    const maxVerRow = await env.DB.prepare(
      "SELECT MAX(version) AS max_ver FROM module_revisions WHERE module_id = ?",
    )
      .bind(moduleId)
      .first<{ max_ver: number | null }>();
    const nextVersion = Math.max(Number(ov?.version || 0), Number(maxVerRow?.max_ver || 0)) + 1;
    const nowIso = new Date().toISOString();

    const snapshot = {
      moduleId,
      trackId: nextTrackId,
      axisId: nextAxisId,
      unitNumber: nextUnitNumber,
      order: nextOrder,
      code: nextCode,
      title: nextTitle,
      subtitle: nextSubtitle,
      oas: nextOas,
      kind: nextKind,
      estimatedMinutes: nextEstimatedMinutes,
      status: nextStatus,
      isCustom: nextIsCustom === 1,
      lesson: nextLesson,
      practiceMeta: nextPracticeMeta,
    };

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO module_overrides (
          module_id, track_id, axis_id, unit_number, sort_order, code, title, subtitle,
          oas_json, kind, estimated_minutes, status, is_custom, lesson_json, practice_meta_json,
          version, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(module_id) DO UPDATE SET
          track_id = excluded.track_id,
          axis_id = excluded.axis_id,
          unit_number = excluded.unit_number,
          sort_order = excluded.sort_order,
          code = excluded.code,
          title = excluded.title,
          subtitle = excluded.subtitle,
          oas_json = excluded.oas_json,
          kind = excluded.kind,
          estimated_minutes = excluded.estimated_minutes,
          status = excluded.status,
          lesson_json = excluded.lesson_json,
          practice_meta_json = excluded.practice_meta_json,
          version = excluded.version,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at`,
      ).bind(
        moduleId,
        nextTrackId,
        nextAxisId,
        nextUnitNumber,
        nextOrder,
        nextCode,
        nextTitle,
        nextSubtitle,
        JSON.stringify(nextOas),
        nextKind,
        nextEstimatedMinutes,
        nextStatus,
        nextIsCustom,
        nextLesson ? JSON.stringify(nextLesson) : null,
        nextPracticeMeta ? JSON.stringify(nextPracticeMeta) : null,
        nextVersion,
        authUserId,
        nowIso,
      ),
      env.DB.prepare(
        `INSERT INTO module_revisions (id, module_id, version, snapshot_json, change_note, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        moduleId,
        nextVersion,
        JSON.stringify(snapshot),
        d.changeNote || `Actualización v${nextVersion}`,
        authUserId,
        nowIso,
      ),
    ]);

    const updated = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    const revisions = await fetchLessonRevisions(env.DB, moduleId);
    return jsonResponse(
      {
        module: updated!.detail,
        isOverridden: true,
        isCustom: nextIsCustom === 1,
        version: nextVersion,
        revisions,
      },
      200,
      request,
      env,
    );
  }

  if (lessonMatch && request.method === "DELETE") {
    const moduleId = lessonMatch[1];
    const ov = await env.DB.prepare("SELECT * FROM module_overrides WHERE module_id = ?")
      .bind(moduleId)
      .first<ModuleOverrideRow>();

    if (ov?.is_custom === 1) {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM module_overrides WHERE module_id = ?").bind(moduleId),
        env.DB.prepare("DELETE FROM module_revisions WHERE module_id = ?").bind(moduleId),
      ]);
      return jsonResponse({ ok: true, deleted: true, hidden: false, moduleId }, 200, request, env);
    }

    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts: true });
    if (!loaded) {
      return errorResponse("NOT_FOUND", "Clase no encontrada.", 404, request, env);
    }

    const cur = loaded.detail;
    const nextVersion = (ov ? Number(ov.version) : 0) + 1;
    const nowIso = new Date().toISOString();
    const snapshot = {
      moduleId,
      trackId: cur.trackId,
      axisId: cur.axisId,
      unitNumber: cur.unitNumber ?? null,
      order: cur.order,
      code: cur.code,
      title: cur.title,
      subtitle: cur.subtitle,
      oas: cur.oas,
      kind: cur.kind,
      estimatedMinutes: cur.estimatedMinutes,
      status: "hidden",
      isCustom: false,
      lesson: ov?.lesson_json ? safeJsonParse(ov.lesson_json, null) : cur.lesson,
      practiceMeta: ov?.practice_meta_json ? safeJsonParse(ov.practice_meta_json, null) : null,
    };

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO module_overrides (
          module_id, track_id, axis_id, unit_number, sort_order, code, title, subtitle,
          oas_json, kind, estimated_minutes, status, is_custom, lesson_json, practice_meta_json,
          version, updated_by, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'hidden', 0, ?, ?, ?, ?, ?)
        ON CONFLICT(module_id) DO UPDATE SET
          status = 'hidden',
          version = excluded.version,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at`,
      ).bind(
        moduleId,
        cur.trackId,
        cur.axisId,
        cur.unitNumber ?? null,
        cur.order,
        cur.code,
        cur.title,
        cur.subtitle,
        JSON.stringify(cur.oas),
        cur.kind,
        cur.estimatedMinutes,
        ov?.lesson_json ?? null,
        ov?.practice_meta_json ?? null,
        nextVersion,
        authUserId,
        nowIso,
      ),
      env.DB.prepare(
        `INSERT INTO module_revisions (id, module_id, version, snapshot_json, change_note, created_by, created_at)
         VALUES (?, ?, ?, ?, 'Clase ocultada', ?, ?)`,
      ).bind(crypto.randomUUID(), moduleId, nextVersion, JSON.stringify(snapshot), authUserId, nowIso),
    ]);

    return jsonResponse({ ok: true, deleted: false, hidden: true, moduleId, version: nextVersion }, 200, request, env);
  }

  // ---------------------------------------------------------------------------
  // 5. EXERCISE BANK, INGESTION & SIMILAR ENGINE
  // ---------------------------------------------------------------------------
  if (pathname === "/api/admin/ingestions" && request.method === "GET") {
    const res = await env.DB.prepare(
      `SELECT id, title, input_format, raw_excerpt, items_created, created_by, created_at
       FROM ingestion_batches
       ORDER BY created_at DESC
       LIMIT 50`,
    ).all<Record<string, unknown>>();
    return jsonResponse(
      {
        ingestions: (res.results || []).map((r) => ({
          id: String(r.id),
          title: String(r.title),
          inputFormat: String(r.input_format),
          rawExcerpt: String(r.raw_excerpt || ""),
          itemsCreated: Number(r.items_created || 0),
          createdBy: r.created_by ? String(r.created_by) : null,
          createdAt: String(r.created_at || ""),
        })),
      },
      200,
      request,
      env,
    );
  }

  if (pathname === "/api/admin/exercises/ingest" && request.method === "POST") {
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = ingestSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Datos de ingesta inválidos.",
        400,
        request,
        env,
      );
    }
    const { title, inputFormat, content, fileBase64, mimeType, defaults = {} } = parsed.data;
    const effectiveDefaults = {
      trackId: defaults.trackId || "paes-m1",
      axisId: defaults.axisId || "numeros",
      moduleId: defaults.moduleId ?? null,
      oaCodes: defaults.oaCodes || [],
      skill: defaults.skill,
      difficulty: (defaults.difficulty || "media") as ExerciseDifficulty,
      status: (defaults.status || "draft") as ExerciseStatus,
      sourceOrigin: defaults.sourceOrigin || ("ingested" as const),
      verifiedByPython: defaults.verifiedByPython ?? false,
    };

    let candidates: NormalizedExerciseInput[] = [];
    if (inputFormat === "pdf" || inputFormat === "image") {
      if (!(env.GEMINI_API_KEY || "").trim()) {
        return errorResponse(
          "GEMINI_REQUIRED",
          "Para ingestar archivos PDF o imagen directamente desde la web necesitas configurar GEMINI_API_KEY. Mientras tanto, pega el contenido en formato texto, Markdown, LaTeX o JSON, o usa el CLI local scripts/exercise_bank_cli.py desde Antigravity.",
          400,
          request,
          env,
        );
      }
      try {
        candidates = await callGeminiMultimodalIngest(env, {
          inputFormat,
          fileBase64,
          mimeType,
          content,
          defaults: effectiveDefaults,
        });
      } catch (err) {
        logStructuredError({ path: pathname, method: request.method, code: "GEMINI_INGEST_FAILED", status: 502, err });
        return errorResponse(
          "GEMINI_INGEST_FAILED",
          "No se pudo procesar el archivo con Gemini API. Verifica el formato o intenta pegando texto/LaTeX.",
          502,
          request,
          env,
        );
      }
    } else if (inputFormat === "json") {
      try {
        candidates = parseJsonExercises(content, effectiveDefaults);
      } catch {
        return errorResponse("INVALID_EXERCISE_JSON", "El contenido JSON no es válido.", 400, request, env);
      }
    } else if (inputFormat === "latex") {
      candidates = parseLatexExercises(content, effectiveDefaults);
    } else {
      candidates = parseMarkdownOrTextExercises(content, effectiveDefaults);
    }

    if (candidates.length === 0) {
      return errorResponse(
        "NO_EXERCISES_PARSED",
        "No se detectaron ejercicios válidos en el contenido proporcionado.",
        400,
        request,
        env,
      );
    }

    if (candidates.length > 200) {
      return errorResponse(
        "BATCH_TOO_LARGE",
        "Máximo 200 ejercicios por lote de ingesta.",
        400,
        request,
        env,
      );
    }

    const created: ExerciseRecord[] = [];
    for (const ex of candidates) {
      const saved = await insertExerciseRow(env.DB, ex, authUserId);
      created.push(saved);
    }

    const batchId = crypto.randomUUID();
    const batchTitle = title || `Ingesta ${inputFormat.toUpperCase()} (${created.length})`;
    const excerpt = (content || `[archivo ${inputFormat}]`).trim().slice(0, 320);

    await env.DB.prepare(
      `INSERT INTO ingestion_batches (id, title, input_format, raw_excerpt, items_created, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(batchId, batchTitle, inputFormat, excerpt, created.length, authUserId)
      .run();

    return jsonResponse(
      {
        batch: {
          id: batchId,
          title: batchTitle,
          inputFormat,
          itemsCreated: created.length,
        },
        created,
        itemsCreated: created.length,
      },
      201,
      request,
      env,
    );
  }

  if (pathname === "/api/admin/exercises" && request.method === "GET") {
    const q = (url.searchParams.get("q") || "").trim();
    const track = (url.searchParams.get("track") || "").trim();
    const moduleId = (url.searchParams.get("moduleId") || "").trim();
    const axis = (url.searchParams.get("axis") || "").trim();
    const oa = (url.searchParams.get("oa") || "").trim();
    const skill = (url.searchParams.get("skill") || "").trim();
    const type = (url.searchParams.get("type") || "").trim();
    const difficulty = (url.searchParams.get("difficulty") || "").trim();
    const status = (url.searchParams.get("status") || "").trim();
    const origin = (url.searchParams.get("origin") || "").trim();
    const limitRaw = Number(url.searchParams.get("limit") || "50");
    const offsetRaw = Number(url.searchParams.get("offset") || "0");
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.trunc(limitRaw))) : 50;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.trunc(offsetRaw)) : 0;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (q) {
      const normalizedQ = stripAccents(q).toLowerCase();
      conditions.push("search_text LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(normalizedQ)}%`);
    }
    if (track) {
      conditions.push("track_id = ?");
      params.push(track);
    }
    if (moduleId) {
      conditions.push("module_id = ?");
      params.push(moduleId);
    }
    if (axis) {
      conditions.push("axis_id = ?");
      params.push(axis);
    }
    if (oa) {
      conditions.push("LOWER(oa_codes_json) LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(oa.toLowerCase())}%`);
    }
    if (skill) {
      conditions.push("LOWER(skill) = ?");
      params.push(skill.toLowerCase());
    }
    if (type) {
      conditions.push("question_type = ?");
      params.push(type);
    }
    if (difficulty) {
      conditions.push("difficulty = ?");
      params.push(difficulty);
    }
    if (status) {
      conditions.push("status = ?");
      params.push(status);
    }
    if (origin) {
      conditions.push("source_origin = ?");
      params.push(origin);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const [countRow, rowsRes] = await Promise.all([
      env.DB.prepare(`SELECT COUNT(*) AS total FROM exercise_bank ${whereClause}`)
        .bind(...params)
        .first<{ total: number }>(),
      env.DB.prepare(
        `SELECT * FROM exercise_bank ${whereClause}
         ORDER BY updated_at DESC, COALESCE(question_number, 999999) ASC, id ASC
         LIMIT ? OFFSET ?`,
      )
        .bind(...params, limit, offset)
        .all<Record<string, unknown>>(),
    ]);

    const exercises = (rowsRes.results || []).map(mapExerciseRow);
    return jsonResponse(
      {
        exercises,
        total: Number(countRow?.total || 0),
        limit,
        offset,
      },
      200,
      request,
      env,
    );
  }

  if (pathname === "/api/admin/exercises" && request.method === "POST") {
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = exercisePayloadSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Datos de ejercicio inválidos.",
        400,
        request,
        env,
      );
    }
    const normalized = buildNormalizedExercise(parsed.data as Record<string, unknown>, {
      sourceOrigin: parsed.data.sourceOrigin,
      status: parsed.data.status,
    });
    if (!normalized.promptLatex && normalized.promptBlocks.length === 0) {
      return errorResponse("VALIDATION_ERROR", "El enunciado del ejercicio no puede estar vacío.", 400, request, env);
    }
    try {
      const exercise = await insertExerciseRow(env.DB, normalized, authUserId);
      return jsonResponse({ exercise }, 201, request, env);
    } catch (err) {
      if (String(err).toUpperCase().includes("UNIQUE") || String(err).toUpperCase().includes("PRIMARY KEY")) {
        return errorResponse("EXERCISE_EXISTS", "Ya existe un ejercicio con ese ID.", 409, request, env);
      }
      throw err;
    }
  }

  const similarMatch = pathname.match(/^\/api\/admin\/exercises\/([A-Za-z0-9._:-]+)\/similar$/);
  if (similarMatch && request.method === "GET") {
    const exerciseId = similarMatch[1];
    const row = await env.DB.prepare("SELECT * FROM exercise_bank WHERE id = ?")
      .bind(exerciseId)
      .first<Record<string, unknown>>();
    if (!row) {
      return errorResponse("NOT_FOUND", "Ejercicio no encontrado.", 404, request, env);
    }
    const target = mapExerciseRow(row);
    const limitRaw = Number(url.searchParams.get("limit") || "8");
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(25, Math.trunc(limitRaw))) : 8;
    const candidates = await loadExerciseCandidatesForSimilarity(env.DB, target);
    const matches = findSimilarExercises(target, candidates, limit);
    return jsonResponse({ targetId: target.id, matches }, 200, request, env);
  }

  const genSimilarMatch = pathname.match(/^\/api\/admin\/exercises\/([A-Za-z0-9._:-]+)\/generate-similar$/);
  if (genSimilarMatch && request.method === "POST") {
    const exerciseId = genSimilarMatch[1];
    const row = await env.DB.prepare("SELECT * FROM exercise_bank WHERE id = ?")
      .bind(exerciseId)
      .first<Record<string, unknown>>();
    if (!row) {
      return errorResponse("NOT_FOUND", "Ejercicio no encontrado.", 404, request, env);
    }
    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const parsed = generateSimilarSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Parámetros inválidos.", 400, request, env);
    }

    const target = mapExerciseRow(row);
    const candidates = await loadExerciseCandidatesForSimilarity(env.DB, target);
    const localMatches = findSimilarExercises(target, candidates, 8);

    if (!(env.GEMINI_API_KEY || "").trim()) {
      const agentPrompt = buildAgentIsomorphicPrompt(
        target,
        parsed.data.count,
        parsed.data.difficulty,
        parsed.data.instructions,
      );
      return jsonResponse(
        {
          mode: "local_fallback",
          generated: [],
          localMatches,
          agentPrompt,
          notice:
            "GEMINI_API_KEY no está configurada en este servidor. Mostramos ejercicios similares locales y un prompt listo para generar y verificar variantes isomórficas con Python desde Antigravity.",
        },
        200,
        request,
        env,
      );
    }

    try {
      const drafts = await callGeminiGenerateSimilar(env, target, parsed.data);
      const generated: ExerciseRecord[] = [];
      for (const draft of drafts) {
        // Hard safety invariant: AI variants ALWAYS start as draft & ai_isomorphic
        const saved = await insertExerciseRow(
          env.DB,
          {
            ...draft,
            status: "draft",
            sourceOrigin: "ai_isomorphic",
            parentExerciseId: target.id,
          },
          authUserId,
        );
        generated.push(saved);
      }
      return jsonResponse(
        {
          mode: "gemini",
          generated,
          localMatches,
        },
        200,
        request,
        env,
      );
    } catch (err) {
      logStructuredError({ path: pathname, method: request.method, code: "GEMINI_SIMILAR_FAILED", status: 502, err });
      return errorResponse(
        "GEMINI_SIMILAR_FAILED",
        "Error al generar variantes con Gemini API. Puedes revisar los similares locales o usar el prompt de Antigravity.",
        502,
        request,
        env,
      );
    }
  }

  const exerciseMatch = pathname.match(/^\/api\/admin\/exercises\/([A-Za-z0-9._:-]+)$/);
  if (exerciseMatch && request.method === "GET") {
    const row = await env.DB.prepare("SELECT * FROM exercise_bank WHERE id = ?")
      .bind(exerciseMatch[1])
      .first<Record<string, unknown>>();
    if (!row) {
      return errorResponse("NOT_FOUND", "Ejercicio no encontrado.", 404, request, env);
    }
    return jsonResponse({ exercise: mapExerciseRow(row) }, 200, request, env);
  }

  if (exerciseMatch && request.method === "PUT") {
    const exerciseId = exerciseMatch[1];
    const existingRow = await env.DB.prepare("SELECT * FROM exercise_bank WHERE id = ?")
      .bind(exerciseId)
      .first<Record<string, unknown>>();
    if (!existingRow) {
      return errorResponse("NOT_FOUND", "Ejercicio no encontrado.", 404, request, env);
    }
    const existing = mapExerciseRow(existingRow);

    const body = await readJsonBody(request);
    if (!body.ok) return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    const partialSchema = exercisePayloadSchema.partial();
    const parsed = partialSchema.safeParse(body.data);
    if (!parsed.success) {
      return errorResponse(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Datos de ejercicio inválidos.",
        400,
        request,
        env,
      );
    }

    const d = parsed.data;
    const mergedRaw: Record<string, unknown> = {
      id: exerciseId,
      moduleId: d.moduleId !== undefined ? d.moduleId : existing.moduleId,
      trackId: d.trackId ?? existing.trackId,
      axisId: d.axisId ?? existing.axisId,
      oaCodes: d.oaCodes ?? existing.oaCodes,
      skill: d.skill ?? existing.skill,
      questionType: d.questionType ?? existing.questionType,
      difficulty: d.difficulty ?? existing.difficulty,
      questionNumber: d.questionNumber !== undefined ? d.questionNumber : existing.questionNumber,
      sectionLabel: d.sectionLabel ?? existing.sectionLabel,
      promptLatex: d.promptLatex !== undefined ? d.promptLatex : existing.promptLatex,
      promptBlocks:
        d.promptBlocks !== undefined
          ? d.promptBlocks
          : d.promptLatex !== undefined
            ? []
            : existing.promptBlocks,
      options: d.options !== undefined ? d.options : existing.options,
      correctAnswer: d.correctAnswer !== undefined ? d.correctAnswer : existing.correctAnswer,
      solutionSummaryLatex:
        d.solutionSummaryLatex !== undefined ? d.solutionSummaryLatex : existing.solutionSummaryLatex,
      solutionBlocks:
        d.solutionBlocks !== undefined
          ? d.solutionBlocks
          : d.solutionSummaryLatex !== undefined
            ? []
            : existing.solutionBlocks,
      distractorErrors: d.distractorErrors ?? existing.distractorErrors,
      tags: d.tags ?? existing.tags,
      sourceOrigin: d.sourceOrigin ?? existing.sourceOrigin,
      sourceLabel: d.sourceLabel ?? existing.sourceLabel,
      parentExerciseId:
        d.parentExerciseId !== undefined ? d.parentExerciseId : existing.parentExerciseId,
      status: d.status ?? existing.status,
      verifiedByPython: d.verifiedByPython ?? existing.verifiedByPython,
    };

    const next = buildNormalizedExercise(mergedRaw, {
      sourceOrigin: existing.sourceOrigin,
      status: existing.status,
    });
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE exercise_bank SET
         module_id = ?, track_id = ?, axis_id = ?, oa_codes_json = ?, skill = ?,
         question_type = ?, difficulty = ?, question_number = ?, section_label = ?,
         prompt_latex = ?, prompt_blocks_json = ?, options_json = ?, correct_answer = ?,
         solution_summary_latex = ?, solution_blocks_json = ?, distractor_errors_json = ?,
         tags_json = ?, source_origin = ?, source_label = ?, parent_exercise_id = ?,
         status = ?, verified_by_python = ?, search_text = ?, updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        next.moduleId,
        next.trackId,
        next.axisId,
        JSON.stringify(next.oaCodes),
        next.skill,
        next.questionType,
        next.difficulty,
        next.questionNumber,
        next.sectionLabel,
        next.promptLatex,
        JSON.stringify(next.promptBlocks),
        JSON.stringify(next.options),
        next.correctAnswer,
        next.solutionSummaryLatex,
        JSON.stringify(next.solutionBlocks),
        JSON.stringify(next.distractorErrors),
        JSON.stringify(next.tags),
        next.sourceOrigin,
        next.sourceLabel,
        next.parentExerciseId,
        next.status,
        next.verifiedByPython ? 1 : 0,
        next.searchText,
        nowIso,
        exerciseId,
      )
      .run();

    const updated = await env.DB.prepare("SELECT * FROM exercise_bank WHERE id = ?")
      .bind(exerciseId)
      .first<Record<string, unknown>>();
    return jsonResponse({ exercise: mapExerciseRow(updated!) }, 200, request, env);
  }

  if (exerciseMatch && request.method === "DELETE") {
    const exerciseId = exerciseMatch[1];
    const res = await env.DB.prepare("DELETE FROM exercise_bank WHERE id = ?").bind(exerciseId).run();
    if ((res.meta?.changes ?? 0) === 0) {
      return errorResponse("NOT_FOUND", "Ejercicio no encontrado.", 404, request, env);
    }
    return jsonResponse({ ok: true, id: exerciseId }, 200, request, env);
  }

  return null;
}
