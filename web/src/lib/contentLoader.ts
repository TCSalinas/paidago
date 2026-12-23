import type { Manifest, ModuleDetail } from "../types/content";

let manifestCache: Manifest | null = null;
const moduleCache = new Map<string, ModuleDetail>();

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

export async function loadManifest(): Promise<Manifest> {
  if (manifestCache) return manifestCache;
  const res = await fetch(withBase("content/manifest.json"));
  if (!res.ok) throw new Error("No se pudo cargar el catálogo de módulos.");
  const data = (await res.json()) as Manifest;
  manifestCache = data;
  return data;
}

export async function loadModuleDetail(moduleId: string): Promise<ModuleDetail> {
  const cached = moduleCache.get(moduleId);
  if (cached) return cached;
  const res = await fetch(withBase(`content/modules/${encodeURIComponent(moduleId)}.json`));
  if (!res.ok) throw new Error("Módulo no disponible.");
  const data = (await res.json()) as ModuleDetail;
  moduleCache.set(moduleId, data);
  return data;
}
