import { z } from "zod";
import { errorResponse, jsonResponse } from "../lib/http";
import type { Env } from "../types";
import { authenticateRequest } from "./auth";

const moduleProgressSchema = z.object({
  trackId: z.string().min(1).max(24),
  axisId: z.string().min(1).max(40),
  lessonCompleted: z.boolean().optional(),
  guideCompleted: z.boolean().optional(),
  bestScorePct: z.number().min(0).max(100).nullable().optional(),
});

const attemptAnswerSchema = z.object({
  questionKey: z.string().min(1).max(80),
  selected: z.string().max(40).nullable(),
  correct: z.string().max(40).nullable(),
  skill: z.string().min(1).max(40),
  isCorrect: z.boolean(),
  selfEval: z.enum(["mastered", "doubt", "review"]).optional(),
});

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/).max(40);

const skillBreakdownSchema = z
  .record(z.string().min(1).max(40), z.tuple([z.number().int().min(0).max(200), z.number().int().min(0).max(200)]))
  .refine((obj) => Object.keys(obj).length <= 16, "Demasiadas habilidades en skillBreakdown");

const createAttemptSchema = z.object({
  id: z.string().min(8).max(80).optional(),
  moduleId: z.string().min(1).max(80),
  trackId: z.string().min(1).max(24),
  axisId: z.string().min(1).max(40),
  mode: z.enum(["practice", "simulacro", "error_review"]),
  totalQuestions: z.number().int().min(1).max(200),
  correctCount: z.number().int().min(0).max(200),
  scorePct: z.number().min(0).max(100),
  durationSeconds: z.number().int().min(0).max(86400).default(0),
  answers: z.array(attemptAnswerSchema).max(200),
  skillBreakdown: skillBreakdownSchema,
  completedAt: isoDateSchema.optional(),
  studyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).refine((d) => d.correctCount <= d.totalQuestions, "correctCount no puede superar totalQuestions");

const resolveErrorSchema = z.object({
  questionKey: z.string().min(1).max(80),
  resolved: z.boolean().default(true),
});

const bookmarkSchema = z.object({
  itemKey: z.string().min(1).max(100),
  itemType: z.enum(["lesson", "question"]),
  moduleId: z.string().min(1).max(80),
  label: z.string().min(1).max(160),
});

const syncImportSchema = z.object({
  progress: z.array(
    z.object({
      moduleId: z.string().min(1).max(80),
      trackId: z.string().min(1).max(24),
      axisId: z.string().min(1).max(40),
      lessonCompleted: z.boolean(),
      lessonCompletedAt: isoDateSchema.nullable().optional(),
      guideCompleted: z.boolean(),
      bestScorePct: z.number().min(0).max(100).nullable().optional(),
      lastAccessedAt: isoDateSchema.optional(),
    }),
  ).max(300).default([]),
  attempts: z.array(createAttemptSchema).max(200).default([]),
  errors: z.array(
    z.object({
      questionKey: z.string().min(1).max(80),
      moduleId: z.string().min(1).max(80),
      trackId: z.string().min(1).max(24),
      axisId: z.string().min(1).max(40),
      skill: z.string().min(1).max(40),
      lastWrongAnswer: z.string().max(40).nullable().optional(),
      wrongCount: z.number().int().min(1).max(999).default(1),
      resolved: z.boolean().default(false),
      lastSeenAt: isoDateSchema.optional(),
    }),
  ).max(500).default([]),
  bookmarks: z.array(bookmarkSchema).max(300).default([]),
  activityDates: z.array(
    z.object({
      studyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      actionsCount: z.number().int().min(1).max(1000).default(1),
    }),
  ).max(400).default([]),
});

function todayChile(): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date());
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  try {
    return JSON.parse(String(raw || "")) as T;
  } catch {
    return fallback;
  }
}

export async function fetchFullUserState(db: D1Database, userId: string) {
  const [progressRes, attemptsRes, errorsRes, bookmarksRes, activityRes] = await Promise.all([
    db.prepare(
      "SELECT module_id, track_id, axis_id, lesson_completed, lesson_completed_at, guide_completed, best_score_pct, last_accessed_at FROM progress_modules WHERE user_id = ?",
    ).bind(userId).all(),
    db.prepare(
      "SELECT id, module_id, track_id, axis_id, mode, total_questions, correct_count, score_pct, duration_seconds, answers_json, skill_breakdown_json, completed_at FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 100",
    ).bind(userId).all(),
    db.prepare(
      "SELECT question_key, module_id, track_id, axis_id, skill, last_wrong_answer, wrong_count, resolved, last_seen_at, resolved_at FROM error_bank WHERE user_id = ? ORDER BY last_seen_at DESC",
    ).bind(userId).all(),
    db.prepare(
      "SELECT item_key, item_type, module_id, label, created_at FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC",
    ).bind(userId).all(),
    db.prepare(
      "SELECT study_date, actions_count, minutes_spent FROM study_activity_daily WHERE user_id = ? ORDER BY study_date DESC LIMIT 120",
    ).bind(userId).all(),
  ]);

  return {
    progress: (progressRes.results || []).map((r: Record<string, unknown>) => ({
      moduleId: r.module_id,
      trackId: r.track_id,
      axisId: r.axis_id,
      lessonCompleted: r.lesson_completed === 1,
      lessonCompletedAt: r.lesson_completed_at,
      guideCompleted: r.guide_completed === 1,
      bestScorePct: r.best_score_pct,
      lastAccessedAt: r.last_accessed_at,
    })),
    attempts: (attemptsRes.results || []).map((r: Record<string, unknown>) => ({
      id: r.id,
      moduleId: r.module_id,
      trackId: r.track_id,
      axisId: r.axis_id,
      mode: r.mode,
      totalQuestions: r.total_questions,
      correctCount: r.correct_count,
      scorePct: r.score_pct,
      durationSeconds: r.duration_seconds,
      answers: safeJsonParse(r.answers_json, []),
      skillBreakdown: safeJsonParse(r.skill_breakdown_json, {}),
      completedAt: r.completed_at,
    })),
    errors: (errorsRes.results || []).map((r: Record<string, unknown>) => ({
      questionKey: r.question_key,
      moduleId: r.module_id,
      trackId: r.track_id,
      axisId: r.axis_id,
      skill: r.skill,
      lastWrongAnswer: r.last_wrong_answer,
      wrongCount: r.wrong_count,
      resolved: r.resolved === 1,
      lastSeenAt: r.last_seen_at,
      resolvedAt: r.resolved_at,
    })),
    bookmarks: (bookmarksRes.results || []).map((r: Record<string, unknown>) => ({
      itemKey: r.item_key,
      itemType: r.item_type,
      moduleId: r.module_id,
      label: r.label,
      createdAt: r.created_at,
    })),
    activityDates: (activityRes.results || []).map((r: Record<string, unknown>) => ({
      studyDate: r.study_date,
      actionsCount: r.actions_count,
      minutesSpent: r.minutes_spent,
    })),
  };
}

export async function handleStudyRoutes(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const user = await authenticateRequest(request, env);
  if (!user) {
    return errorResponse("UNAUTHORIZED", "Inicia sesión para sincronizar tu progreso.", 401, request, env);
  }

  if (pathname === "/api/progress" && request.method === "GET") {
    const state = await fetchFullUserState(env.DB, user.id);
    return jsonResponse(state, 200, request, env);
  }

  const modMatch = pathname.match(/^\/api\/progress\/module\/([A-Za-z0-9_-]{1,80})$/);
  if (modMatch && request.method === "PUT") {
    const moduleId = modMatch[1];
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = moduleProgressSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Datos de progreso inválidos.", 400, request, env);
    }
    const d = parsed.data;
    const nowIso = new Date().toISOString();
    const today = todayChile();
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO progress_modules (user_id, module_id, track_id, axis_id, lesson_completed, lesson_completed_at, guide_completed, best_score_pct, last_accessed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, module_id) DO UPDATE SET
           lesson_completed = CASE WHEN excluded.lesson_completed = 1 THEN 1 ELSE progress_modules.lesson_completed END,
           lesson_completed_at = COALESCE(progress_modules.lesson_completed_at, excluded.lesson_completed_at),
           guide_completed = CASE WHEN excluded.guide_completed = 1 THEN 1 ELSE progress_modules.guide_completed END,
           best_score_pct = CASE
             WHEN excluded.best_score_pct IS NULL THEN progress_modules.best_score_pct
             WHEN progress_modules.best_score_pct IS NULL THEN excluded.best_score_pct
             ELSE MAX(progress_modules.best_score_pct, excluded.best_score_pct)
           END,
           last_accessed_at = excluded.last_accessed_at`,
      ).bind(
        user.id,
        moduleId,
        d.trackId,
        d.axisId,
        d.lessonCompleted ? 1 : 0,
        d.lessonCompleted ? nowIso : null,
        d.guideCompleted ? 1 : 0,
        d.bestScorePct ?? null,
        nowIso,
      ),
      env.DB.prepare(
        `INSERT INTO study_activity_daily (user_id, study_date, actions_count, minutes_spent)
         VALUES (?, ?, 1, 0)
         ON CONFLICT(user_id, study_date) DO UPDATE SET actions_count = study_activity_daily.actions_count + 1`,
      ).bind(user.id, today),
    ]);
    return jsonResponse({ ok: true, moduleId }, 200, request, env);
  }

  if (pathname === "/api/attempts" && request.method === "GET") {
    const res = await env.DB.prepare(
      "SELECT id, module_id, track_id, axis_id, mode, total_questions, correct_count, score_pct, duration_seconds, answers_json, skill_breakdown_json, completed_at FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC LIMIT 100",
    ).bind(user.id).all();
    return jsonResponse({ attempts: res.results || [] }, 200, request, env);
  }

  if (pathname === "/api/attempts" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = createAttemptSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Datos de intento inválidos.", 400, request, env);
    }
    const d = parsed.data;
    const attemptId = d.id || crypto.randomUUID();
    const completedAt = d.completedAt || new Date().toISOString();
    const studyDate = d.studyDate || todayChile();

    const stmts: D1PreparedStatement[] = [
      env.DB.prepare(
        `INSERT OR IGNORE INTO quiz_attempts
         (id, user_id, module_id, track_id, axis_id, mode, total_questions, correct_count, score_pct, duration_seconds, answers_json, skill_breakdown_json, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        attemptId,
        user.id,
        d.moduleId,
        d.trackId,
        d.axisId,
        d.mode,
        d.totalQuestions,
        d.correctCount,
        d.scorePct,
        d.durationSeconds,
        JSON.stringify(d.answers),
        JSON.stringify(d.skillBreakdown),
        completedAt,
      ),
      env.DB.prepare(
        `INSERT INTO progress_modules (user_id, module_id, track_id, axis_id, guide_completed, best_score_pct, last_accessed_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(user_id, module_id) DO UPDATE SET
           guide_completed = 1,
           best_score_pct = COALESCE(MAX(progress_modules.best_score_pct, excluded.best_score_pct), excluded.best_score_pct),
           last_accessed_at = excluded.last_accessed_at`,
      ).bind(user.id, d.moduleId, d.trackId, d.axisId, d.scorePct, completedAt),
      env.DB.prepare(
        `INSERT INTO study_activity_daily (user_id, study_date, actions_count, minutes_spent)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(user_id, study_date) DO UPDATE SET
           actions_count = study_activity_daily.actions_count + 1,
           minutes_spent = study_activity_daily.minutes_spent + excluded.minutes_spent`,
      ).bind(user.id, studyDate, Math.max(1, Math.round(d.durationSeconds / 60))),
    ];

    for (const ans of d.answers) {
      if (!ans.isCorrect || ans.selfEval === "review") {
        stmts.push(
          env.DB.prepare(
            `INSERT INTO error_bank (user_id, question_key, module_id, track_id, axis_id, skill, last_wrong_answer, wrong_count, resolved, last_seen_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
             ON CONFLICT(user_id, question_key) DO UPDATE SET
               wrong_count = error_bank.wrong_count + 1,
               last_wrong_answer = excluded.last_wrong_answer,
               resolved = 0,
               last_seen_at = excluded.last_seen_at,
               resolved_at = NULL`,
          ).bind(user.id, ans.questionKey, d.moduleId, d.trackId, d.axisId, ans.skill, ans.selected, completedAt),
        );
      } else if (d.mode === "error_review" && ans.isCorrect) {
        stmts.push(
          env.DB.prepare(
            "UPDATE error_bank SET resolved = 1, resolved_at = ? WHERE user_id = ? AND question_key = ?",
          ).bind(completedAt, user.id, ans.questionKey),
        );
      }
    }

    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }
    return jsonResponse({ ok: true, id: attemptId }, 201, request, env);
  }

  if (pathname === "/api/errors" && request.method === "GET") {
    const res = await env.DB.prepare(
      "SELECT question_key, module_id, track_id, axis_id, skill, last_wrong_answer, wrong_count, resolved, last_seen_at, resolved_at FROM error_bank WHERE user_id = ? ORDER BY last_seen_at DESC",
    ).bind(user.id).all();
    return jsonResponse({ errors: res.results || [] }, 200, request, env);
  }

  if (pathname === "/api/errors/resolve" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = resolveErrorSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Datos inválidos.", 400, request, env);
    }
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      "UPDATE error_bank SET resolved = ?, resolved_at = ? WHERE user_id = ? AND question_key = ?",
    )
      .bind(parsed.data.resolved ? 1 : 0, parsed.data.resolved ? nowIso : null, user.id, parsed.data.questionKey)
      .run();
    return jsonResponse({ ok: true }, 200, request, env);
  }

  if (pathname === "/api/bookmarks" && request.method === "GET") {
    const res = await env.DB.prepare(
      "SELECT item_key, item_type, module_id, label, created_at FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC",
    ).bind(user.id).all();
    return jsonResponse({ bookmarks: res.results || [] }, 200, request, env);
  }

  if (pathname === "/api/bookmarks" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = bookmarkSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Datos de marcador inválidos.", 400, request, env);
    }
    await env.DB.prepare(
      `INSERT INTO bookmarks (user_id, item_key, item_type, module_id, label)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, item_key) DO UPDATE SET label = excluded.label`,
    )
      .bind(user.id, parsed.data.itemKey, parsed.data.itemType, parsed.data.moduleId, parsed.data.label)
      .run();
    return jsonResponse({ ok: true }, 201, request, env);
  }

  const bmMatch = pathname.match(/^\/api\/bookmarks\/(.+)$/);
  if (bmMatch && request.method === "DELETE") {
    let itemKey: string;
    try {
      itemKey = decodeURIComponent(bmMatch[1]);
    } catch {
      return errorResponse("INVALID_KEY", "Clave de marcador inválida.", 400, request, env);
    }
    await env.DB.prepare("DELETE FROM bookmarks WHERE user_id = ? AND item_key = ?")
      .bind(user.id, itemKey)
      .run();
    return jsonResponse({ ok: true }, 200, request, env);
  }

  if (pathname === "/api/sync/import" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = syncImportSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Formato de respaldo local inválido.", 400, request, env);
    }
    const d = parsed.data;
    const stmts: D1PreparedStatement[] = [];
    const nowIso = new Date().toISOString();

    for (const p of d.progress) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO progress_modules (user_id, module_id, track_id, axis_id, lesson_completed, lesson_completed_at, guide_completed, best_score_pct, last_accessed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, module_id) DO UPDATE SET
             lesson_completed = MAX(progress_modules.lesson_completed, excluded.lesson_completed),
             lesson_completed_at = COALESCE(progress_modules.lesson_completed_at, excluded.lesson_completed_at),
             guide_completed = MAX(progress_modules.guide_completed, excluded.guide_completed),
             best_score_pct = CASE
               WHEN excluded.best_score_pct IS NULL THEN progress_modules.best_score_pct
               WHEN progress_modules.best_score_pct IS NULL THEN excluded.best_score_pct
               ELSE MAX(progress_modules.best_score_pct, excluded.best_score_pct)
             END,
             last_accessed_at = MAX(progress_modules.last_accessed_at, excluded.last_accessed_at)`,
        ).bind(
          user.id,
          p.moduleId,
          p.trackId,
          p.axisId,
          p.lessonCompleted ? 1 : 0,
          p.lessonCompletedAt ?? (p.lessonCompleted ? nowIso : null),
          p.guideCompleted ? 1 : 0,
          p.bestScorePct ?? null,
          p.lastAccessedAt ?? nowIso,
        ),
      );
    }

    for (const a of d.attempts) {
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO quiz_attempts
           (id, user_id, module_id, track_id, axis_id, mode, total_questions, correct_count, score_pct, duration_seconds, answers_json, skill_breakdown_json, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          a.id || crypto.randomUUID(),
          user.id,
          a.moduleId,
          a.trackId,
          a.axisId,
          a.mode,
          a.totalQuestions,
          a.correctCount,
          a.scorePct,
          a.durationSeconds,
          JSON.stringify(a.answers),
          JSON.stringify(a.skillBreakdown),
          a.completedAt || nowIso,
        ),
      );
    }

    for (const e of d.errors) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO error_bank (user_id, question_key, module_id, track_id, axis_id, skill, last_wrong_answer, wrong_count, resolved, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, question_key) DO UPDATE SET
             wrong_count = MAX(error_bank.wrong_count, excluded.wrong_count),
             last_wrong_answer = COALESCE(excluded.last_wrong_answer, error_bank.last_wrong_answer),
             resolved = CASE WHEN excluded.last_seen_at >= error_bank.last_seen_at THEN excluded.resolved ELSE error_bank.resolved END,
             last_seen_at = MAX(error_bank.last_seen_at, excluded.last_seen_at)`,
        ).bind(
          user.id,
          e.questionKey,
          e.moduleId,
          e.trackId,
          e.axisId,
          e.skill,
          e.lastWrongAnswer ?? null,
          e.wrongCount,
          e.resolved ? 1 : 0,
          e.lastSeenAt || nowIso,
        ),
      );
    }

    for (const b of d.bookmarks) {
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO bookmarks (user_id, item_key, item_type, module_id, label)
           VALUES (?, ?, ?, ?, ?)`,
        ).bind(user.id, b.itemKey, b.itemType, b.moduleId, b.label),
      );
    }

    for (const act of d.activityDates) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO study_activity_daily (user_id, study_date, actions_count, minutes_spent)
           VALUES (?, ?, ?, 0)
           ON CONFLICT(user_id, study_date) DO UPDATE SET
             actions_count = MAX(study_activity_daily.actions_count, excluded.actions_count)`,
        ).bind(user.id, act.studyDate, act.actionsCount),
      );
    }

    // D1 batch en chunks de 50 para respetar límites por transacción
    for (let i = 0; i < stmts.length; i += 50) {
      await env.DB.batch(stmts.slice(i, i + 50));
    }

    const merged = await fetchFullUserState(env.DB, user.id);
    return jsonResponse({ ok: true, importedStatements: stmts.length, state: merged }, 200, request, env);
  }

  return null;
}
