import { Link } from "react-router-dom";
import type { CalloutVariant, ContentBlock } from "../types/content";
import { ContentBlocks } from "./MathText";

/**
 * Hilo editorial limpio (estándar Paidago):
 * - Cero cajas de colores ni etiquetas repetitivas ("Idea clave", etc.).
 * - Definiciones y procedimientos usan borde izquierdo sutil (2px) sobre el lienzo.
 * - Notas de error frecuente y atajos usan un bloque editorial sobrio con borde fino.
 * - Prosa orientadora (estratega, panorama, puente) fluye con separador tipográfico discreto.
 */
const VARIANT_STYLE: Record<
  CalloutVariant,
  { borderColor: string; titleColor: string; subtleBg?: string; label?: string }
> = {
  definicion: {
    borderColor: "var(--sem-definition)",
    titleColor: "var(--text-primary)",
  },
  procedimiento: {
    borderColor: "var(--sem-tip)",
    titleColor: "var(--text-primary)",
  },
  ojoerror: {
    borderColor: "var(--sem-alert)",
    titleColor: "var(--sem-alert)",
    subtleBg: "var(--bg-surface-subtle)",
    label: "Error frecuente",
  },
  demretip: {
    borderColor: "var(--sem-alert)",
    titleColor: "var(--sem-alert)",
    subtleBg: "var(--bg-surface-subtle)",
    label: "Nota de prueba",
  },
  atajo: {
    borderColor: "var(--border-strong)",
    titleColor: "var(--text-primary)",
    subtleBg: "var(--bg-surface-subtle)",
  },
  estratega: {
    borderColor: "var(--border-subtle)",
    titleColor: "var(--text-primary)",
  },
  panorama: {
    borderColor: "var(--border-subtle)",
    titleColor: "var(--text-primary)",
  },
  instrucciones: {
    borderColor: "var(--border-strong)",
    titleColor: "var(--text-primary)",
  },
  suficienciabox: {
    borderColor: "var(--sem-bridge)",
    titleColor: "var(--text-primary)",
    subtleBg: "var(--bg-surface-subtle)",
  },
  puenteMdos: {
    borderColor: "var(--sem-bridge)",
    titleColor: "var(--text-primary)",
  },
};

function normalizeTitle(variant: CalloutVariant, title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "";
  if (variant === "estratega" && /^estrategia/i.test(trimmed)) return "";
  if (variant === "panorama" && /^objetivos de aprendizaje/i.test(trimmed)) return "";
  return trimmed;
}

export function CalloutBox({
  variant,
  title,
  blocks,
  fallbackPdfUrl,
}: {
  variant: CalloutVariant;
  title: string;
  blocks: ContentBlock[];
  fallbackPdfUrl?: string | null;
}) {
  const styleCfg = VARIANT_STYLE[variant] || VARIANT_STYLE.definicion;
  const cleanTitle = normalizeTitle(variant, title);
  const showLabel =
    Boolean(styleCfg.label) &&
    !cleanTitle.toLowerCase().includes((styleCfg.label || "").toLowerCase()) &&
    !cleanTitle.toLowerCase().includes("error") &&
    !cleanTitle.toLowerCase().includes("trampa");

  return (
    <aside
      className={
        styleCfg.subtleBg
          ? "my-6 border-l-2 py-3 pl-4 pr-4"
          : "my-6 border-l-2 py-0.5 pl-4"
      }
      style={{
        borderLeftColor: styleCfg.borderColor,
        backgroundColor: styleCfg.subtleBg || "transparent",
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      {(showLabel || cleanTitle) && (
        <div className="mb-2 space-y-0.5">
          {showLabel && (
            <p
              className="text-[11.5px] font-semibold uppercase tracking-[0.04em]"
              style={{ color: styleCfg.titleColor }}
            >
              {styleCfg.label}
            </p>
          )}
          {cleanTitle && (
            <h4
              className="font-display text-[15.5px] font-bold leading-snug tracking-tight"
              style={{ color: styleCfg.titleColor }}
            >
              {cleanTitle}
            </h4>
          )}
        </div>
      )}
      <div className="space-y-3 text-[15.5px] leading-[1.7] text-[var(--text-primary)]">
        <ContentBlocks blocks={blocks} fallbackPdfUrl={fallbackPdfUrl} />
      </div>
      {variant === "puenteMdos" && (
        <div className="mt-3 pt-1">
          <Link
            to="/ruta/paes-m2"
            className="inline-flex min-h-[44px] items-center text-[13.5px] font-medium text-[var(--sem-bridge)] underline underline-offset-4 md:min-h-[32px]"
          >
            Ver ruta PAES M2
          </Link>
        </div>
      )}
    </aside>
  );
}
