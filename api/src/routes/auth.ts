import { z } from "zod";
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessJwt,
  verifyAccessJwt,
  verifyPassword,
} from "../lib/crypto";
import { errorResponse, jsonResponse } from "../lib/http";
import { verifyTurnstileIfEnabled } from "../lib/turnstile";
import type { AuthUser, Env } from "../types";

const REFRESH_TTL_DAYS = 30;

const TRACK_ENUM = z.enum(["1m", "2m", "3m", "4m", "paes-m1", "paes-m2"]);

const registerSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(128),
  displayName: z.string().trim().min(2, "Ingresa tu nombre.").max(80),
  preferredTrack: TRACK_ENUM.optional(),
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

function getJwtSecret(env: Env): string {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET no configurado o demasiado corto (mínimo 32 caracteres).");
  }
  return env.JWT_SECRET;
}

const DUMMY_PBKDF2_HASH = "pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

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
  return {
    id: payload.sub,
    email: payload.email,
    displayName: payload.name,
    role: payload.role,
    preferredTrack: "paes-m1",
  };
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
      return errorResponse("VALIDATION_ERROR", parsed.error.issues[0]?.message || "Datos inválidos.", 400, request, env);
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
    const userId = crypto.randomUUID();
    const pwHash = await hashPassword(parsed.data.password);
    const preferredTrack = parsed.data.preferredTrack || "paes-m1";
    try {
      await env.DB.prepare(
        "INSERT INTO users (id, email, display_name, password_hash, role, preferred_track) VALUES (?, ?, ?, ?, 'student', ?)",
      )
        .bind(userId, email, parsed.data.displayName, pwHash, preferredTrack)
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
      role: "student",
      preferredTrack,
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
      "SELECT id, email, display_name, password_hash, role, preferred_track FROM users WHERE email = ?",
    )
      .bind(parsed.data.email.toLowerCase())
      .first<{
        id: string;
        email: string;
        display_name: string;
        password_hash: string | null;
        role: "student" | "teacher";
        preferred_track: string | null;
      }>();

    if (!row || !row.password_hash) {
      // Mitigación de enumeración por timing
      await verifyPassword(parsed.data.password, DUMMY_PBKDF2_HASH);
      return errorResponse("INVALID_CREDENTIALS", "Correo o contraseña incorrectos.", 401, request, env);
    }
    const valid = await verifyPassword(parsed.data.password, row.password_hash);
    if (!valid) {
      return errorResponse("INVALID_CREDENTIALS", "Correo o contraseña incorrectos.", 401, request, env);
    }
    const user: AuthUser = {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      preferredTrack: row.preferred_track || "paes-m1",
    };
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
      `SELECT s.id AS session_id, s.expires_at, u.id, u.email, u.display_name, u.role, u.preferred_track
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
      .bind(tokenHash)
      .first<{
        session_id: string;
        expires_at: string;
        id: string;
        email: string;
        display_name: string;
        role: "student" | "teacher";
        preferred_track: string | null;
      }>();

    if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
      if (session) {
        await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(session.session_id).run();
      }
      return errorResponse("INVALID_SESSION", "Sesión expirada. Inicia sesión nuevamente.", 401, request, env);
    }
    // Rotación atómica: primero consume el token; solo si changes === 1 emite uno nuevo
    const delRes = await env.DB.prepare(
      "DELETE FROM sessions WHERE id = ? AND token_hash = ?",
    )
      .bind(session.session_id, tokenHash)
      .run();
    if ((delRes.meta?.changes ?? 0) !== 1) {
      return errorResponse("INVALID_SESSION", "Sesión ya utilizada. Inicia sesión nuevamente.", 401, request, env);
    }
    const user: AuthUser = {
      id: session.id,
      email: session.email,
      displayName: session.display_name,
      role: session.role,
      preferredTrack: session.preferred_track || "paes-m1",
    };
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
      // logout idempotente aunque el body sea vacío o inválido
    }
    return jsonResponse({ ok: true }, 200, request, env);
  }

  if (pathname === "/api/auth/me" && request.method === "GET") {
    const authUser = await authenticateRequest(request, env);
    if (!authUser) {
      return errorResponse("UNAUTHORIZED", "Debes iniciar sesión.", 401, request, env);
    }
    const row = await env.DB.prepare(
      "SELECT id, email, display_name, role, preferred_track, created_at FROM users WHERE id = ?",
    )
      .bind(authUser.id)
      .first<{
        id: string;
        email: string;
        display_name: string;
        role: "student" | "teacher";
        preferred_track: string | null;
        created_at: string;
      }>();
    if (!row) {
      return errorResponse("UNAUTHORIZED", "Cuenta no encontrada.", 401, request, env);
    }
    return jsonResponse(
      {
        user: {
          id: row.id,
          email: row.email,
          displayName: row.display_name,
          role: row.role,
          preferredTrack: row.preferred_track || "paes-m1",
          createdAt: row.created_at,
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
