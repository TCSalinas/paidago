import type { Env } from "../types";

export function parseAllowedOrigins(env: Env): Set<string> {
  return new Set(
    (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  );
}

function getRequestSelfOrigin(request: Request): string {
  try {
    return new URL(request.url).origin.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export function isOriginAllowed(originHeader: string, request: Request, env: Env): boolean {
  const origin = originHeader.trim().replace(/\/+$/, "");
  if (!origin) return true;
  const selfOrigin = getRequestSelfOrigin(request);
  if (selfOrigin && origin === selfOrigin) return true;
  return parseAllowedOrigins(env).has(origin);
}

export function buildCorsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers();
  const origin = request.headers.get("Origin")?.trim().replace(/\/+$/, "") || "";
  if (origin && isOriginAllowed(origin, request, env)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Ingest-Key");
    headers.set("Access-Control-Max-Age", "86400");
  }
  headers.set("Vary", "Origin");
  // Security headers
  headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  headers.set("X-DNS-Prefetch-Control", "off");
  headers.set("X-Permitted-Cross-Domain-Policies", "none");
  return headers;
}

export function isOriginDisallowed(request: Request, env: Env): boolean {
  const origin = request.headers.get("Origin")?.trim().replace(/\/+$/, "");
  if (!origin) return false;
  return !isOriginAllowed(origin, request, env);
}

function sanitizeLogString(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/(key|token|secret|password|authorization)=([^\s&"']+)/gi, "$1=[REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]")
    .slice(0, 1000);
}

export function logStructuredError(details: {
  path: string;
  method?: string;
  code?: string;
  status?: number;
  err?: unknown;
}): void {
  const rawMessage = details.err instanceof Error ? details.err.message : String(details.err ?? "");
  console.error(
    JSON.stringify({
      level: "error",
      timestamp: new Date().toISOString(),
      path: details.path,
      method: details.method || "UNKNOWN",
      code: details.code || "INTERNAL_ERROR",
      status: details.status || 500,
      message: sanitizeLogString(rawMessage),
    }),
  );
}

export function jsonResponse(
  data: unknown,
  status: number,
  request: Request,
  env: Env,
): Response {
  const headers = buildCorsHeaders(request, env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
  request: Request,
  env: Env,
): Response {
  if (status >= 500) {
    logStructuredError({
      path: new URL(request.url).pathname,
      method: request.method,
      code,
      status,
      err: message,
    });
  }
  return jsonResponse({ error: { code, message } }, status, request, env);
}
