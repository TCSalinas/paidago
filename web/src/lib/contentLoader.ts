import type { Manifest, ModuleDetail } from "../types/content";
import { getAuthTokens, isStaticOnly, resolveApiUrl } from "./apiClient";

const CACHE_TTL_MS = 20_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

let manifestCache: CacheEntry<Manifest> | null = null;
let draftsManifestCache: CacheEntry<Manifest> | null = null;
const moduleCache = new Map<string, CacheEntry<ModuleDetail>>();

export function clearContentCache(): void {
  manifestCache = null;
  draftsManifestCache = null;
  moduleCache.clear();
}

export function withBase(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  const cleanRel = relativePath.replace(/^\/+/, "");
  return `${cleanBase}${cleanRel}`;
}

export function resolvePdfUrl(pdfPath: string | undefined): string | null {
  if (!pdfPath || pdfPath.includes("..")) return null;
  const externalBase = (import.meta.env.VITE_PDF_BASE_URL || "").trim().replace(/\/+$/, "");
  if (externalBase) {
    try {
      const parsed = new URL(externalBase);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return `${externalBase}/${pdfPath.replace(/^\/+/, "")}`;
      }
    } catch {
      return null;
    }
    return null;
  }
  if (import.meta.env.DEV) {
    return `/local-pdfs/${pdfPath.replace(/^\/+/, "")}`;
  }
  return null;
}

function isValidManifest(data: unknown): data is Manifest {
  if (!data || typeof data !== "object") return false;
  const obj = data as Partial<Manifest>;
  return Array.isArray(obj.tracks) && Array.isArray(obj.modules) && Array.isArray(obj.axes);
}

function isValidModuleDetail(data: unknown): data is ModuleDetail {
  if (!data || typeof data !== "object") return false;
  const obj = data as Partial<ModuleDetail>;
  return typeof obj.id === "string" && typeof obj.trackId === "string";
}

async function tryFetchApiJson<T>(
  path: string,
  validator: (val: unknown) => val is T,
  includeAuth = false,
): Promise<T | null> {
  if (isStaticOnly()) return null;
  try {
    const headers = new Headers({ Accept: "application/json" });
    if (includeAuth) {
      const tokens = getAuthTokens();
      if (tokens?.accessToken) {
        headers.set("Authorization", `Bearer ${tokens.accessToken}`);
      }
    }
    const res = await fetch(resolveApiUrl(path), {
      headers,
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("text/html")) return null;
    const raw = (await res.json()) as unknown;
    // Soporta respuesta directa o envuelta en { manifest } / { module }
    if (validator(raw)) return raw;
    if (raw && typeof raw === "object") {
      const rec = raw as Record<string, unknown>;
      if (validator(rec.manifest)) return rec.manifest;
      if (validator(rec.module)) return rec.module;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadManifest(options?: {
  force?: boolean;
  includeDrafts?: boolean;
}): Promise<Manifest> {
  const force = Boolean(options?.force);
  const includeDrafts = Boolean(options?.includeDrafts);
  const now = Date.now();
  const activeCache = includeDrafts ? draftsManifestCache : manifestCache;

  if (!force && activeCache && activeCache.expiresAt > now) {
    return activeCache.value;
  }

  const apiPath = includeDrafts
    ? "/api/content/manifest?includeDrafts=1"
    : "/api/content/manifest";
  const fromApi = await tryFetchApiJson(apiPath, isValidManifest, includeDrafts);
  if (fromApi && fromApi.modules.length > 0) {
    const entry = { value: fromApi, expiresAt: Date.now() + CACHE_TTL_MS };
    if (includeDrafts) draftsManifestCache = entry;
    else manifestCache = entry;
    return fromApi;
  }

  const res = await fetch(withBase("content/manifest.json"));
  if (!res.ok) throw new Error("No se pudo cargar el catálogo de módulos.");
  const data = (await res.json()) as Manifest;
  const entry = { value: data, expiresAt: Date.now() + CACHE_TTL_MS };
  if (includeDrafts) draftsManifestCache = entry;
  else manifestCache = entry;
  return data;
}

export async function loadModuleDetail(
  moduleId: string,
  options?: { force?: boolean; includeDrafts?: boolean },
): Promise<ModuleDetail> {
  const force = Boolean(options?.force);
  const includeDrafts = Boolean(options?.includeDrafts);
  const cacheKey = `${includeDrafts ? "drafts" : "pub"}:${moduleId}`;
  const now = Date.now();

  const cached = moduleCache.get(cacheKey);
  if (!force && cached && cached.expiresAt > now) {
    return cached.value;
  }

  const encodedId = encodeURIComponent(moduleId);
  const primaryPath = includeDrafts
    ? `/api/content/modules/${encodedId}?includeDrafts=1`
    : `/api/content/modules/${encodedId}`;

  let fromApi = await tryFetchApiJson(primaryPath, isValidModuleDetail, includeDrafts);

  // Si no se encontró en público pero hay sesión iniciada (ej. Admin previsualizando un borrador en /clase/:id)
  if (!fromApi && !includeDrafts && getAuthTokens()?.accessToken) {
    fromApi = await tryFetchApiJson(
      `/api/content/modules/${encodedId}?includeDrafts=1`,
      isValidModuleDetail,
      true,
    );
  }

  if (fromApi) {
    moduleCache.set(cacheKey, { value: fromApi, expiresAt: Date.now() + CACHE_TTL_MS });
    return fromApi;
  }

  const res = await fetch(withBase(`content/modules/${encodedId}.json`));
  if (!res.ok) throw new Error("Módulo no disponible.");
  const data = (await res.json()) as ModuleDetail;
  moduleCache.set(cacheKey, { value: data, expiresAt: Date.now() + CACHE_TTL_MS });
  return data;
}
