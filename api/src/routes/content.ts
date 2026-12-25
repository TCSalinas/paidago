import { loadMergedManifest, loadMergedModuleDetail } from "../lib/contentStore";
import { errorResponse, jsonResponse } from "../lib/http";
import type { Env } from "../types";
import { authenticateRequest, isAdminRole } from "./auth";

async function canIncludeDrafts(request: Request, env: Env, url: URL): Promise<boolean> {
  if (url.searchParams.get("includeDrafts") !== "1") return false;
  const user = await authenticateRequest(request, env);
  return Boolean(user && isAdminRole(user.role));
}

export async function handleContentRoutes(
  request: Request,
  env: Env,
  pathname: string,
): Promise<Response | null> {
  const url = new URL(request.url);

  if (pathname === "/api/content/manifest" && request.method === "GET") {
    const includeDrafts = await canIncludeDrafts(request, env, url);
    const manifest = await loadMergedManifest(env, request.url, { includeDrafts });
    return jsonResponse(manifest, 200, request, env);
  }

  const modMatch = pathname.match(/^\/api\/content\/modules\/([A-Za-z0-9_-]{1,120})$/);
  if (modMatch && request.method === "GET") {
    const moduleId = decodeURIComponent(modMatch[1]);
    const includeDrafts = await canIncludeDrafts(request, env, url);
    const loaded = await loadMergedModuleDetail(env, request.url, moduleId, { includeDrafts });
    if (!loaded) {
      return errorResponse("NOT_FOUND", "Módulo no encontrado o no publicado.", 404, request, env);
    }
    return jsonResponse(loaded.detail, 200, request, env);
  }

  return null;
}
