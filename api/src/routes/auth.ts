import { z } from "zod";
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessJwt,
  timingSafeEqualStrings,
  verifyAccessJwt,
  verifyPassword,
} from "../lib/crypto";
import { errorResponse, jsonResponse } from "../lib/http";
import { verifyTurnstileIfEnabled } from "../lib/turnstile";
import type { AuthUser, Env, UserRole } from "../types";

const REFRESH_TTL_DAYS = 30;
const DUMMY_PBKDF2_HASH =
  "pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

const TRACK_ENUM = z.enum(["1m", "2m", "3m", "4m", "paes-m1", "paes-m2"]);

const registerSchema = z.object({
  email: z.string().trim().email("Ingresa un correo válido.").max(180),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(128),
  displayName: z.string().trim().min(2, "Ingresa tu nombre.").max(80),
  preferredTrack: TRACK_ENUM.optional(),
  courseLevel: z.string().trim().min(1).max(32).optional(),
  cohortCode: z.string().trim().max(40).nullable().optional(),
  turnstileToken: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(1).max(128),
  turnstileToken: z.string().optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(16).max(256),
});

const updateMeSchema = z.object({
  displayName: z.string().trim().min(2, "Ingresa tu nombre.").max(80).optional(),
  preferredTrack: TRACK_ENUM.optional(),
  courseLevel: z.string().trim().min(1).max(32).optional(),
  cohortCode: z.string().trim().max(40).nullable().optional(),
});

interface DbUserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash?: string | null;
  role: UserRole;
  preferred_track: string | null;
  course_level: string | null;
  cohort_code: string | null;
  is_active: number | null;
  created_at?: string;
  last_login_at?: string | null;
}

function getJwtSecret(env: Env): string {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET no configurado o demasiado corto (mínimo 32 caracteres).");
  }
  return env.JWT_SECRET;
}

export function parseAdminEmails(env: Env): Set<string> {
  return new Set(
    (env.ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isEmailAdmin(email: string, env: Env): boolean {
  return parseAdminEmails(env).has(email.trim().toLowerCase());
}

export function isAdminRole(role: string | undefined): boolean {
  return role === "admin" || role === "teacher";
}

function mapUserRow(row: DbUserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    preferredTrack: row.preferred_track || "paes-m1",
    courseLevel: row.course_level || row.preferred_track || "paes-m1",
    cohortCode: row.cohort_code ?? null,
    isActive: row.is_active !== 0,
    ...(row.created_at ? { createdAt: row.created_at } : {}),
    lastLoginAt: row.last_login_at ?? null,
  };
}

async function resolveRoleAndSync(
  db: D1Database,
  row: Pick<DbUserRow, "id" | "email" | "role">,
  env: Env,
): Promise<UserRole> {
  if (isEmailAdmin(row.email, env) && row.role !== "admin") {
    await db
      .prepare("UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?")
      .bind(row.id)
      .run();
    return "admin";
  }
  return row.role;
}

async function validateActiveCohortCode(
  db: D1Database,
  rawCode: string | null | undefined,
): Promise<{ ok: true; code: string | null } | { ok: false; message: string }> {
  if (rawCode === undefined) return { ok: true, code: null };
  if (rawCode === null) return { ok: true, code: null };
  const clean = rawCode.trim();
  if (!clean) return { ok: true, code: null };
  const cohort = await db
    .prepare("SELECT code, is_active FROM cohorts WHERE code = ? COLLATE NOCASE")
    .bind(clean)
    .first<{ code: string; is_active: number }>();
  if (!cohort || cohort.is_active !== 1) {
    return { ok: false, message: "El código de cohorte no existe o no está activo." };
  }
  return { ok: true, code: cohort.code };
}

export async function authenticateRequest(request: Request, env: Env): Promise<AuthUser | null> {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  let secret: string;
  try {
    secret = getJwtSecret(env);
  } catch {
    return null;
  }
  const payload = await verifyAccessJwt(token, secret);
  if (!payload) return null;

  const row = await env.DB.prepare(
    `SELECT id, email, display_name, role, preferred_track, course_level, cohort_code, is_active, created_at, last_login_at
     FROM users WHERE id = ?`,
  )
    .bind(payload.sub)
    .first<DbUserRow>();

  if (!row || row.is_active === 0) return null;
  const effectiveRole = isEmailAdmin(row.email, env) ? "admin" : row.role;
  return mapUserRow({ ...row, role: effectiveRole });
}

export async function requireAdminOrIngestKey(
  request: Request,
  env: Env,
): Promise<{ ok: true; via: "admin" | "ingest_key"; user: AuthUser | null } | { ok: false; status: 401 | 403; code: string; message: string }> {
  const ingestKeyHeader = (request.headers.get("X-Ingest-Key") || "").trim();
  if (ingestKeyHeader) {
    const configured = (env.INGEST_API_KEY || "").trim();
    if (!configured) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "INGEST_API_KEY no está configurada en este entorno.",
      };
    }
    const valid = await timingSafeEqualStrings(ingestKeyHeader, configured);
    if (!valid) {
      return {
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
        message: "Clave X-Ingest-Key inválida.",
      };
    }
    return { ok: true, via: "ingest_key", user: null };
  }

  const user = await authenticateRequest(request, env);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Debes iniciar sesión como administrador.",
    };
  }
  if (!isAdminRole(user.role)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "No tienes permisos de administrador para acceder a este recurso.",
    };
  }
  return { ok: true, via: "admin", user };
}

export async function requireAdminUser(
  request: Request,
  env: Env,
): Promise<{ ok: true; user: AuthUser } | { ok: false; status: 401 | 403; code: string; message: string }> {
  const user = await authenticateRequest(request, env);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Debes iniciar sesión como administrador.",
    };
  }
  if (!isAdminRole(user.role)) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN",
      message: "No tienes permisos de administrador para acceder a este recurso.",
    };
  }
  return { ok: true, user };
}

async function createSessionTokens(user: AuthUser, env: Env) {
  const secret = getJwtSecret(env);
  const accessToken = await signAccessJwt(user, secret, 3600);
  const refreshToken = generateOpaqueToken(32);
  const tokenHash = await sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), user.id, tokenHash, expiresAt)
    .run();
  return { accessToken, refreshToken, expiresIn: 3600 };
}

export async function handleAuthRoutes(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  if (pathname === "/api/auth/config" && request.method === "GET") {
    return jsonResponse(
      {
        googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
        geminiEnabled: Boolean((env.GEMINI_API_KEY || "").trim()),
      },
      200,
      request,
      env,
    );
  }

  if (pathname === "/api/auth/register" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = registerSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Datos inválidos.",
        400,
        request,
        env,
      );
    }
    const ip = request.headers.get("CF-Connecting-IP");
    const okHuman = await verifyTurnstileIfEnabled(parsed.data.turnstileToken, env, ip);
    if (!okHuman) {
      return errorResponse("TURNSTILE_FAILED", "No se pudo verificar la protección anti-bot.", 403, request, env);
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (existing) {
      return errorResponse("EMAIL_EXISTS", "Ya existe una cuenta registrada con ese correo.", 409, request, env);
    }

    const cohortCheck = await validateActiveCohortCode(env.DB, parsed.data.cohortCode);
    if (!cohortCheck.ok) {
      return errorResponse("INVALID_COHORT", cohortCheck.message, 400, request, env);
    }

    const userId = crypto.randomUUID();
    const pwHash = await hashPassword(parsed.data.password);
    const preferredTrack = parsed.data.preferredTrack || "paes-m1";
    const courseLevel = parsed.data.courseLevel || preferredTrack;
    // STRICT privilege boundary: ignore any role sent by client. Only ADMIN_EMAILS gets 'admin'.
    const role: UserRole = isEmailAdmin(email, env) ? "admin" : "student";
    const nowIso = new Date().toISOString();

    try {
      await env.DB.prepare(
        `INSERT INTO users (id, email, display_name, password_hash, role, preferred_track, course_level, cohort_code, is_active, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
        .bind(userId, email, parsed.data.displayName, pwHash, role, preferredTrack, courseLevel, cohortCheck.code, nowIso)
        .run();
    } catch (err) {
      if (String(err).toUpperCase().includes("UNIQUE")) {
        return errorResponse("EMAIL_EXISTS", "Ya existe una cuenta registrada con ese correo.", 409, request, env);
      }
      throw err;
    }

    const user: AuthUser = {
      id: userId,
      email,
      displayName: parsed.data.displayName,
      role,
      preferredTrack,
      courseLevel,
      cohortCode: cohortCheck.code,
      isActive: true,
      createdAt: nowIso,
      lastLoginAt: nowIso,
    };
    const tokens = await createSessionTokens(user, env);
    return jsonResponse({ user, ...tokens }, 201, request, env);
  }

  if (pathname === "/api/auth/login" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = loginSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Ingresa correo y contraseña válidos.", 400, request, env);
    }
    const ip = request.headers.get("CF-Connecting-IP");
    const okHuman = await verifyTurnstileIfEnabled(parsed.data.turnstileToken, env, ip);
    if (!okHuman) {
      return errorResponse("TURNSTILE_FAILED", "No se pudo verificar la protección anti-bot.", 403, request, env);
    }

    const row = await env.DB.prepare(
      `SELECT id, email, display_name, password_hash, role, preferred_track, course_level, cohort_code, is_active, created_at, last_login_at
       FROM users WHERE email = ?`,
    )
      .bind(parsed.data.email.toLowerCase())
      .first<DbUserRow>();

    if (!row || !row.password_hash) {
      await verifyPassword(parsed.data.password, DUMMY_PBKDF2_HASH);
      return errorResponse("INVALID_CREDENTIALS", "Correo o contraseña incorrectos.", 401, request, env);
    }

    const valid = await verifyPassword(parsed.data.password, row.password_hash);
    if (!valid) {
      return errorResponse("INVALID_CREDENTIALS", "Correo o contraseña incorrectos.", 401, request, env);
    }

    if (row.is_active === 0) {
      return errorResponse(
        "ACCOUNT_DISABLED",
        "Tu cuenta está desactivada. Contacta al administrador.",
        403,
        request,
        env,
      );
    }

    const effectiveRole = await resolveRoleAndSync(env.DB, row, env);
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      "UPDATE users SET last_login_at = ?, updated_at = datetime('now') WHERE id = ?",
    )
      .bind(nowIso, row.id)
      .run();

    const user = mapUserRow({ ...row, role: effectiveRole, last_login_at: nowIso });
    const tokens = await createSessionTokens(user, env);
    return jsonResponse({ user, ...tokens }, 200, request, env);
  }

  if (pathname === "/api/auth/refresh" && request.method === "POST") {
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = refreshSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse("VALIDATION_ERROR", "Token de sesión inválido.", 400, request, env);
    }
    const tokenHash = await sha256Hex(parsed.data.refreshToken);
    const session = await env.DB.prepare(
      `SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.display_name, u.role, u.preferred_track,
              u.course_level, u.cohort_code, u.is_active, u.created_at, u.last_login_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
      .bind(tokenHash)
      .first<DbUserRow & { session_id: string; expires_at: string }>();

    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      if (session) {
        await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(session.session_id).run();
      }
      return errorResponse("INVALID_SESSION", "Sesión expirada. Inicia sesión nuevamente.", 401, request, env);
    }

    if (session.is_active === 0) {
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(session.id).run();
      return errorResponse(
        "ACCOUNT_DISABLED",
        "Tu cuenta está desactivada. Contacta al administrador.",
        403,
        request,
        env,
      );
    }

    // Atomic rotation: consume token first
    const delRes = await env.DB.prepare(
      "DELETE FROM sessions WHERE id = ? AND token_hash = ?",
    )
      .bind(session.session_id, tokenHash)
      .run();
    if ((delRes.meta?.changes ?? 0) !== 1) {
      return errorResponse("INVALID_SESSION", "Sesión ya utilizada. Inicia sesión nuevamente.", 401, request, env);
    }

    const effectiveRole = await resolveRoleAndSync(env.DB, session, env);
    const user = mapUserRow({ ...session, role: effectiveRole });
    const tokens = await createSessionTokens(user, env);
    return jsonResponse({ user, ...tokens }, 200, request, env);
  }

  if (pathname === "/api/auth/logout" && request.method === "POST") {
    try {
      const raw = await request.json();
      const parsed = refreshSchema.safeParse(raw);
      if (parsed.success) {
        const tokenHash = await sha256Hex(parsed.data.refreshToken);
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      }
    } catch {
      // idempotent logout
    }
    return jsonResponse({ ok: true }, 200, request, env);
  }

  if (pathname === "/api/auth/me" && request.method === "GET") {
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return errorResponse("UNAUTHORIZED", "Debes iniciar sesión.", 401, request, env);
    }
    return jsonResponse({ user: authUser }, 200, request, env);
  }

  if (pathname === "/api/auth/me" && request.method === "PATCH") {
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return errorResponse("UNAUTHORIZED", "Debes iniciar sesión.", 401, request, env);
    }
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Cuerpo JSON inválido.", 400, request, env);
    }
    const parsed = updateMeSchema.safeParse(raw);
    if (!parsed.success) {
      return errorResponse(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Datos inválidos.",
        400,
        request,
        env,
      );
    }

    let nextCohortCode = authUser.cohortCode;
    if (parsed.data.cohortCode !== undefined) {
      const cohortCheck = await validateActiveCohortCode(env.DB, parsed.data.cohortCode);
      if (!cohortCheck.ok) {
        return errorResponse("INVALID_COHORT", cohortCheck.message, 400, request, env);
      }
      nextCohortCode = cohortCheck.code;
    }

    const nextDisplayName = parsed.data.displayName ?? authUser.displayName;
    const nextPreferredTrack = parsed.data.preferredTrack ?? authUser.preferredTrack;
    const nextCourseLevel = parsed.data.courseLevel ?? authUser.courseLevel;

    await env.DB.prepare(
      `UPDATE users
       SET display_name = ?, preferred_track = ?, course_level = ?, cohort_code = ?, updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(nextDisplayName, nextPreferredTrack, nextCourseLevel, nextCohortCode, authUser.id)
      .run();

    return jsonResponse(
      {
        user: {
          ...authUser,
          displayName: nextDisplayName,
          preferredTrack: nextPreferredTrack,
          courseLevel: nextCourseLevel,
          cohortCode: nextCohortCode,
        },
      },
      200,
      request,
      env,
    );
  }

  if (pathname === "/api/auth/google/start" || pathname === "/api/auth/google/callback") {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      return errorResponse(
        "OAUTH_NOT_CONFIGURED",
        "El inicio de sesión con Google no está habilitado en este entorno.",
        501,
        request,
        env,
      );
    }
    return errorResponse("OAUTH_PENDING", "Configura la URL de callback en Google Cloud Console.", 501, request, env);
  }

  return null;
}
