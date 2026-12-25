import { Dialog } from "@base-ui/react/dialog";
import { FileText, Maximize2, X } from "lucide-react";
import { useState } from "react";
import { withBase } from "../lib/contentLoader";

interface FigureSvgProps {
  src: string | null;
  width: number;
  height: number;
  aspectRatio: number;
  caption?: string;
  fallback?: boolean;
  fallbackPdfUrl?: string | null;
}

export function FigureSvg({
  src,
  width,
  height,
  aspectRatio,
  caption,
  fallback,
  fallbackPdfUrl,
}: FigureSvgProps) {
  const [open, setOpen] = useState(false);

  if (fallback || !src) {
    return (
      <figure className="my-6 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-5 text-center">
        <p className="text-[14px] text-[var(--text-muted)]">
          {caption || "Figura disponible en el PDF original."}
        </p>
        {fallbackPdfUrl && (
          <a
            href={fallbackPdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary mt-3 inline-flex text-[14px]"
          >
            <FileText size={16} strokeWidth={1.75} />
            Ver PDF
          </a>
        )}
      </figure>
    );
  }

  const resolvedSrc = withBase(src);
  const safeRatio = aspectRatio > 0.25 && aspectRatio < 6 ? aspectRatio : 1.6;
  const maxWidthPx = Math.min(Math.max(width * 1.15, 220), 680);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <figure className="my-5 flex flex-col items-center">
        <div
          className="w-full overflow-hidden rounded-[16px] border border-[var(--fig-border)] bg-[var(--fig-bg)]"
          style={{ maxWidth: `${maxWidthPx}px` }}
        >
          <div className="flex items-center justify-between border-b border-[var(--fig-border)] bg-[var(--fig-control-bg)] px-4 py-1.5">
            <span className="text-[12px] font-medium text-[var(--fig-ink-muted)]">
              Diagrama
            </span>
            <Dialog.Trigger
              aria-label="Ampliar figura"
              className="pressable inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-[var(--fig-ink)] hover:bg-[var(--fig-hover-bg)] md:h-8"
            >
              <Maximize2 size={13} strokeWidth={1.75} />
              Ampliar
            </Dialog.Trigger>
          </div>
          <div
            className="relative flex w-full items-center justify-center p-3"
            style={{ aspectRatio: `${safeRatio}` }}
          >
            <img
              src={resolvedSrc}
              alt={caption || "Diagrama matemático"}
              width={width}
              height={height}
              decoding="async"
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
        {caption && (
          <figcaption className="mt-2 max-w-[60ch] text-center text-[13px] text-[var(--text-muted)]">
            {caption}
          </figcaption>
        )}
      </figure>

      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Dialog.Popup className="dialog-popup sheet-scroll relative max-h-[90dvh] w-full max-w-4xl overflow-auto rounded-[20px] border border-[var(--fig-border)] bg-[var(--fig-bg)] p-4 shadow-[var(--shadow-elevated)] focus:outline-none sm:p-6">
            <Dialog.Title className="sr-only">
              {caption || "Vista ampliada del diagrama"}
            </Dialog.Title>
            <Dialog.Close
              aria-label="Cerrar vista ampliada"
              className="pressable absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--fig-control-border)] bg-[var(--fig-control-bg)] text-[var(--fig-ink)]"
            >
              <X size={18} strokeWidth={1.75} />
            </Dialog.Close>
            <img
              src={resolvedSrc}
              width={width}
              height={height}
              alt={caption || "Diagrama matemático ampliado"}
              className="mx-auto max-h-[76dvh] w-auto max-w-full object-contain pt-8"
            />
            {caption && (
              <p className="mt-3 text-center text-[14px] text-[var(--fig-ink-muted)]">{caption}</p>
            )}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
