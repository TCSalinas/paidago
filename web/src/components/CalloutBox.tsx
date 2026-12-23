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

const VARIANT_META: Record<
  CalloutVariant,
  { color: string; bg: string; border: string; icon: typeof BookOpen }
> = {
  definicion: {
    color: "var(--sem-definition)",
    bg: "var(--sem-definition-bg)",
    border: "var(--sem-definition-border)",
    icon: BookOpen,
  },
  estratega: {
    color: "var(--sem-neutral)",
    bg: "var(--sem-neutral-bg)",
    border: "var(--sem-neutral-border)",
    icon: Compass,
  },
  atajo: {
    color: "var(--sem-tip)",
    bg: "var(--sem-tip-bg)",
    border: "var(--sem-tip-border)",
    icon: Lightbulb,
  },
  procedimiento: {
    color: "var(--sem-tip)",
    bg: "var(--sem-tip-bg)",
    border: "var(--sem-tip-border)",
    icon: ListChecks,
  },
  demretip: {
    color: "var(--sem-alert)",
    bg: "var(--sem-alert-bg)",
    border: "var(--sem-alert-border)",
    icon: AlertTriangle,
  },
  ojoerror: {
    color: "var(--sem-alert)",
    bg: "var(--sem-alert-bg)",
    border: "var(--sem-alert-border)",
    icon: AlertTriangle,
  },
  puenteMdos: {
    color: "var(--sem-bridge)",
    bg: "var(--sem-bridge-bg)",
    border: "var(--sem-bridge-border)",
    icon: GitBranch,
  },
  panorama: {
    color: "var(--sem-neutral)",
    bg: "var(--sem-neutral-bg)",
    border: "var(--sem-neutral-border)",
    icon: Target,
  },
  instrucciones: {
    color: "var(--sem-definition)",
    bg: "var(--sem-definition-bg)",
    border: "var(--sem-definition-border)",
    icon: Info,
  },
  suficienciabox: {
    color: "var(--sem-bridge)",
    bg: "var(--sem-bridge-bg)",
    border: "var(--sem-bridge-border)",
    icon: Info,
  },
};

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

  return (
    <aside
      className="my-5 rounded-[10px] border px-4 py-3.5 sm:px-5"
      style={{
        borderColor: meta.border,
        backgroundColor: meta.bg,
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <div className="mb-2 flex items-center gap-2">
        <Icon size={16} strokeWidth={1.75} style={{ color: meta.color }} className="shrink-0" />
        <h4 className="text-[14px] font-semibold tracking-tight" style={{ color: meta.color }}>
          {title}
        </h4>
      </div>
      <div className="space-y-2.5 text-[15px]">
        <ContentBlocks blocks={blocks} fallbackPdfUrl={fallbackPdfUrl} />
      </div>
      {variant === "puenteMdos" && (
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
          <Link
            to="/ruta/paes-m2"
            className="inline-flex min-h-[44px] items-center text-[14px] font-medium underline underline-offset-4 md:min-h-[36px]"
            style={{ color: meta.color }}
          >
            Ver ruta PAES M2
          </Link>
        </div>
      )}
    </aside>
  );
}
