import { useEffect } from "react";

const SITE_URL = "https://paidago.cl";
const DEFAULT_TITLE = "Paidago — Matemática Media y PAES Chile";
const DEFAULT_DESC =
  "Clases, guías con solucionario paso a paso y simulacros de Matemática para 1° a 4° Medio y PAES M1/M2 en Chile.";

interface DocumentMetaOptions {
  title?: string;
  description?: string;
  canonicalPath?: string;
}

export function useDocumentMeta({ title, description, canonicalPath }: DocumentMetaOptions) {
  useEffect(() => {
    const nextTitle = title ? `${title} · Paidago` : DEFAULT_TITLE;
    const nextDesc = description || DEFAULT_DESC;
    document.title = nextTitle;

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute("content", nextDesc);

    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", nextTitle);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", nextDesc);

    if (canonicalPath) {
      const normalized = canonicalPath.startsWith("/") ? canonicalPath : `/${canonicalPath}`;
      const href = `${SITE_URL}${normalized === "/" ? "/" : normalized}`;
      let link = document.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement("link");
        link.setAttribute("rel", "canonical");
        document.head.appendChild(link);
      }
      link.setAttribute("href", href);
    }
  }, [title, description, canonicalPath]);
}
