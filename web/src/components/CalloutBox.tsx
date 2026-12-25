import {
  AlertTriangle,
  BookOpen,
  Compass,
  GitBranch,
  Info,
  Lightbulb,
  ListChecks,
  Target,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { CalloutVariant, ContentBlock } from "../types/content";
import { ContentBlocks } from "./MathText";
import { useIsNestedSurface } from "./SurfaceNesting";

const VARIANT_META: Record<
  CalloutVariant,
  { color: string; bg: string; border: string; icon: typeof BookOpen; hint: string }
> = {
  definicion: {
    color: "var(--sem-definition)",
    bg: "var(--sem-definition-bg)",
    border: "var(--sem-definition-border)",
    icon: BookOpen,
    hint: "Idea clave",
  },
  estratega: {
    color: "var(--sem-neutral)",
    bg: "var(--sem-neutral-bg)",
    border: "var(--sem-neutral-border)",
    icon: Compass,
    hint: "Cómo pensarlo",
  },
  atajo: {
    color: "var(--sem-tip)",
    bg: "var(--sem-tip-bg)",
    border: "var(--sem-tip-border)",
    icon: Lightbulb,
    hint: "Forma rápida",
  },
  procedimiento: {
    color: "var(--sem-tip)",
    bg: "var(--sem-tip-bg)",
    border: "var(--sem-tip-border)",
    icon: ListChecks,
    hint: "Paso a paso",
  },
  demretip: {
    color: "var(--sem-alert)",
    bg: "var(--sem-alert-bg)",
    border: "var(--sem-alert-border)",
    icon: AlertTriangle,
    hint: "Clave DEMRE",
  },
  ojoerror: {
    color: "var(--sem-alert)",
    bg: "var(--sem-alert-bg)",
    border: "var(--sem-alert-border)",
    icon: AlertTriangle,
    hint: "Ojo con esta trampa",
  },
  puenteMdos: {
    color: "var(--sem-bridge)",
    bg: "var(--sem-bridge-bg)",
    border: "var(--sem-bridge-border)",
    icon: GitBranch,
    hint: "Puente a PAES M2",
  },
  panorama: {
    color: "var(--sem-neutral)",
    bg: "var(--sem-neutral-bg)",
    border: "var(--sem-neutral-border)",
    icon: Target,
    hint: "Qué verás aquí",
  },
  instrucciones: {
    color: "var(--sem-definition)",
    bg: "var(--sem-definition-bg)",
    border: "var(--sem-definition-border)",
    icon: Info,
    hint: "Indicaciones",
  },
  suficienciabox: {
    color: "var(--sem-bridge)",
    bg: "var(--sem-bridge-bg)",
    border: "var(--sem-bridge-border)",
    icon: Info,
    hint: "Cómo evaluar (1) y (2)",
  },
};

function shouldShowHint(hint: string, title: string): boolean {
  const normHint = hint.toLowerCase();
  const normTitle = title.toLowerCase();
  if (normTitle.includes(normHint)) return false;
  if (normHint === "clave demre" && normTitle.includes("demre")) return false;
  if (normHint === "puente a paes m2" && normTitle.includes("m2")) return false;
  if (normHint === "ojo con esta trampa" && (normTitle.includes("ojo") || normTitle.includes("error"))) return false;
  return true;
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
  const meta = VARIANT_META[variant] || VARIANT_META.definicion;
  const Icon = meta.icon;
  const isNested = useIsNestedSurface();
  const showHint = shouldShowHint(meta.hint, title);

  return (
    <aside
      className={
        isNested
          ? "my-4 rounded-[12px] px-4 py-3.5"
          : "my-6 rounded-[16px] border px-5 py-4"
      }
      style={{
        borderColor: isNested ? "transparent" : meta.border,
        backgroundColor: meta.bg,
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <div className="mb-2.5 flex items-start gap-2.5">
        <Icon
          size={17}
          strokeWidth={1.75}
          style={{ color: meta.color }}
          className="mt-0.5 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          {showHint && (
            <p className="text-[12px] font-medium leading-tight text-[var(--text-muted)]">
              {meta.hint}
            </p>
          )}
          <h4
            className="font-display text-[15px] font-bold leading-snug tracking-tight"
            style={{ color: meta.color }}
          >
            {title}
          </h4>
        </div>
      </div>
      <div className="space-y-3 text-[15px] leading-[1.65]">
        <ContentBlocks blocks={blocks} fallbackPdfUrl={fallbackPdfUrl} />
      </div>
      {variant === "puenteMdos" && (
        <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-2.5">
          <Link
            to="/ruta/paes-m2"
            className="inline-flex min-h-[44px] items-center text-[13.5px] font-medium underline underline-offset-4 md:min-h-[34px]"
            style={{ color: meta.color }}
          >
            Ver ruta PAES M2
          </Link>
        </div>
      )}
    </aside>
  );
}
