import {
  buildCorsHeaders,
  errorResponse,
  isOriginDisallowed,
  jsonResponse,
  logStructuredError,
} from "./lib/http";
import { handleAdminRoutes } from "./routes/admin";
import { handleAuthRoutes } from "./routes/auth";
import { handleContentRoutes } from "./routes/content";
import { handleStudyRoutes } from "./routes/study";
import type { Env } from "./types";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // Non-API routes are served by Cloudflare Workers Static Assets when configured
    if (!pathname.startsWith("/api/")) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return errorResponse("NOT_FOUND", "Ruta no encontrada.", 404, request, env);
    }

    if (request.method === "OPTIONS") {
      if (isOriginDisallowed(request, env)) {
        return errorResponse("CORS_FORBIDDEN", "Origen no autorizado.", 403, request, env);
      }
      return new Response(null, { status: 204, headers: buildCorsHeaders(request, env) });
    }

    if (isOriginDisallowed(request, env)) {
      return errorResponse("CORS_FORBIDDEN", "Origen no autorizado.", 403, request, env);
    }

    try {
      if (pathname === "/api/health" && request.method === "GET") {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return jsonResponse(
          { ok: true, service: "paidago-api", timestamp: new Date().toISOString() },
          200,
          request,
          env,
        );
      }

      if (pathname.startsWith("/api/auth/")) {
        const res = await handleAuthRoutes(request, env, pathname);
        if (res) return res;
      }

      if (pathname.startsWith("/api/content/")) {
        const res = await handleContentRoutes(request, env, pathname);
        if (res) return res;
      }

      if (pathname.startsWith("/api/admin/")) {
        const res = await handleAdminRoutes(request, env, pathname);
        if (res) return res;
      }

      if (
        pathname.startsWith("/api/progress") ||
        pathname.startsWith("/api/attempts") ||
        pathname.startsWith("/api/errors") ||
        pathname.startsWith("/api/bookmarks") ||
        pathname === "/api/sync/import"
      ) {
        const res = await handleStudyRoutes(request, env, pathname);
        if (res) return res;
      }

      if (pathname.startsWith("/api/pdfs/") && request.method === "GET") {
        if (!env.PDF_BUCKET) {
          return errorResponse("R2_NOT_CONFIGURED", "Descarga de PDFs vía R2 no habilitada.", 404, request, env);
        }
        let key: string;
        try {
          key = decodeURIComponent(pathname.slice("/api/pdfs/".length));
        } catch {
          return errorResponse("INVALID_KEY", "Ruta de PDF inválida.", 400, request, env);
        }
        const allowedPrefixes = [
          "01_PAES_M1/",
          "02_PAES_M2/",
          "04_1ro_Medio/",
          "05_3ro_Medio/",
          "06_2do_Medio/",
          "07_4to_Medio/",
        ];
        const hasBadChars =
          !key ||
          key.startsWith("/") ||
          key.includes("\\") ||
          key.includes("\0") ||
          key.includes("//") ||
          key.split("/").some((seg) => seg === "." || seg === "..");
        if (hasBadChars || !key.endsWith(".pdf") || !allowedPrefixes.some((p) => key.startsWith(p))) {
          return errorResponse("INVALID_KEY", "Ruta de PDF inválida.", 400, request, env);
        }
        const obj = await env.PDF_BUCKET.get(key);
        if (!obj) {
          return errorResponse("NOT_FOUND", "PDF no encontrado.", 404, request, env);
        }
        const headers = buildCorsHeaders(request, env);
        headers.set("Content-Type", "application/pdf");
        headers.set("Content-Disposition", "inline");
        headers.set("Cache-Control", "public, max-age=86400");
        return new Response(obj.body, { status: 200, headers });
      }

      return errorResponse("NOT_FOUND", "Ruta no encontrada.", 404, request, env);
    } catch (err) {
      logStructuredError({ path: pathname, method: request.method, code: "INTERNAL_ERROR", status: 500, err });
      return errorResponse("INTERNAL_ERROR", "Ocurrió un error interno. Intenta nuevamente.", 500, request, env);
    }
  },
} satisfies ExportedHandler<Env>;
