import katex from "katex";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { splitExampleBlocks } from "../lib/exampleSplit";
import { KATEX_MACROS } from "../lib/katexMacros";
import type { ContentBlock, InlineNode } from "../types/content";
import { CalloutBox } from "./CalloutBox";
import { FigureSvg } from "./FigureSvg";
import { NestedSurfaceContext } from "./SurfaceNesting";

const MAX_TEX_LENGTH = 20_000;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * KaTeX se ejecuta con `trust: false` (bloquea \href, \url, \htmlClass, \htmlStyle, \htmlId),
 * `maxExpand: 1000` y `maxSize: 20` para evitar XSS y DoS por expansión de macros.
 */
function renderKatexHtml(tex: string, displayMode: boolean): string {
  if (!tex || tex.length > MAX_TEX_LENGTH) {
    return escapeHtml(tex.slice(0, 500));
  }
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
      maxExpand: 1000,
      maxSize: 20,
      macros: { ...KATEX_MACROS },
    });
  } catch {
    return escapeHtml(tex);
  }
}

export function KatexSpan({ tex, displayMode = false }: { tex: string; displayMode?: boolean }) {
  const html = useMemo(() => renderKatexHtml(tex, displayMode), [tex, displayMode]);
  if (displayMode) {
    return (
      <div
        className="math-scroll"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function InlineNodes({ nodes }: { nodes: InlineNode[] }) {
  if (!nodes || nodes.length === 0) return null;
  return (
    <>
      {nodes.map((node, idx) => {
        switch (node.type) {
          case "text":
            return <span key={idx}>{node.value}</span>;
          case "math_inline":
            return <KatexSpan key={idx} tex={node.tex} displayMode={false} />;
          case "bold":
            return (
              <strong key={idx} className="font-semibold text-[var(--text-primary)]">
                <InlineNodes nodes={node.children} />
              </strong>
            );
          case "italic":
            return (
              <em key={idx} className="italic">
                <InlineNodes nodes={node.children} />
              </em>
            );
          case "underline":
            return (
              <span key={idx} className="underline decoration-[var(--border-strong)] underline-offset-4">
                <InlineNodes nodes={node.children} />
              </span>
            );
          case "code":
            return (
              <code
                key={idx}
                className="rounded-[6px] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 font-mono-tabular text-[0.9em]"
              >
                {node.value}
              </code>
            );
          case "tag":
            return (
              <span
                key={idx}
                className="inline-block rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[12px] font-medium text-[var(--text-muted)]"
              >
                {node.value}
              </span>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

function ExampleDisclosure({
  title,
  blocks,
  fallbackPdfUrl,
}: {
  title: string;
  blocks: ContentBlock[];
  fallbackPdfUrl?: string | null;
}) {
  const { promptBlocks, solutionBlocks, defaultOpen } = useMemo(
    () => splitExampleBlocks(blocks),
    [blocks],
  );
  const [open, setOpen] = useState(defaultOpen);
  const hasPrompt = promptBlocks.length > 0;

  return (
    <div
      className="my-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[12px] font-medium text-[var(--text-muted)]">
            {hasPrompt ? "Ejemplo · Intenta resolverlo antes de ver el desarrollo" : "Ejemplo resuelto"}
          </p>
          <p className="font-display text-[16px] font-bold leading-snug text-[var(--text-primary)]">
            {title}
          </p>
        </div>

        {!hasPrompt && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="pressable inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:min-h-[34px]"
          >
            <span>{open ? "Ocultar ejemplo" : "Ver ejemplo"}</span>
            <ChevronDown
              size={15}
              strokeWidth={1.75}
              className={`shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            />
          </button>
        )}
      </div>

      {hasPrompt && (
        <div className="mt-3.5 space-y-3 text-[15.5px] leading-[1.68] text-[var(--text-primary)]">
          <NestedSurfaceContext.Provider value={true}>
            <ContentBlocks blocks={promptBlocks} fallbackPdfUrl={fallbackPdfUrl} />
          </NestedSurfaceContext.Provider>
          <div className="pt-1">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="pressable inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 text-[13.5px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] md:min-h-[36px]"
            >
              <span>{open ? "Ocultar resolución" : "Ver resolución"}</span>
              <ChevronDown
                size={15}
                strokeWidth={1.75}
                className={`shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && solutionBlocks.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.11 } }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-4 text-[15px]"
          >
            <NestedSurfaceContext.Provider value={true}>
              <ContentBlocks blocks={solutionBlocks} fallbackPdfUrl={fallbackPdfUrl} />
            </NestedSurfaceContext.Provider>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ContentBlocks({
  blocks,
  fallbackPdfUrl,
}: {
  blocks: ContentBlock[];
  fallbackPdfUrl?: string | null;
}) {
  if (!blocks || blocks.length === 0) return null;
  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "paragraph":
            return (
              <p
                key={idx}
                className="text-[16px] leading-[1.7] text-[var(--text-primary)]"
                style={{ minWidth: 0, overflowWrap: "anywhere" }}
              >
                <InlineNodes nodes={block.content} />
              </p>
            );
          case "subheading":
            return (
              <h3
                key={idx}
                className="pt-5 font-display text-[19px] font-bold text-[var(--text-primary)]"
                style={{ overflowWrap: "anywhere" }}
              >
                {block.title}
              </h3>
            );
          case "math_display":
            return <KatexSpan key={idx} tex={block.tex} displayMode />;
          case "callout":
            return (
              <CalloutBox
                key={idx}
                variant={block.variant}
                title={block.title}
                blocks={block.blocks}
                fallbackPdfUrl={fallbackPdfUrl}
              />
            );
          case "example":
            return (
              <ExampleDisclosure
                key={idx}
                title={block.title}
                blocks={block.blocks}
                fallbackPdfUrl={fallbackPdfUrl}
              />
            );
          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            const styleClass = !block.ordered
              ? "list-disc"
              : block.listStyle === "alpha"
                ? "list-[lower-alpha]"
                : block.listStyle === "roman"
                  ? "list-[upper-roman]"
                  : "list-decimal";
            return (
              <ListTag
                key={idx}
                className={`${styleClass} space-y-2 pl-6 text-[15.5px] leading-[1.65] text-[var(--text-primary)]`}
              >
                {block.items.map((itemBlocks, ii) => (
                  <li key={ii} className="pl-1" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <ContentBlocks blocks={itemBlocks} fallbackPdfUrl={fallbackPdfUrl} />
                  </li>
                ))}
              </ListTag>
            );
          }
          case "table":
            return (
              <div key={idx} className="table-scroll my-5">
                <table className="w-full min-w-[280px] border-collapse text-left text-[14px]">
                  {block.headers.length > 0 && (
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
                        {block.headers.map((h, hi) => (
                          <th
                            key={hi}
                            colSpan={h.colspan}
                            className="px-3.5 py-2.5 font-semibold text-[var(--text-primary)]"
                            style={{
                              textAlign:
                                block.align[hi] === "c"
                                  ? "center"
                                  : block.align[hi] === "r"
                                    ? "right"
                                    : "left",
                            }}
                          >
                            <InlineNodes nodes={h.content} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr
                        key={ri}
                        className="border-b border-[var(--border-subtle)] last:border-b-0"
                      >
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            colSpan={cell.colspan}
                            className="px-3.5 py-2.5 text-[var(--text-primary)]"
                            style={{
                              textAlign:
                                block.align[ci] === "c"
                                  ? "center"
                                  : block.align[ci] === "r"
                                    ? "right"
                                    : "left",
                            }}
                          >
                            <InlineNodes nodes={cell.content} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "figure":
            return (
              <FigureSvg
                key={idx}
                src={block.src}
                width={block.width}
                height={block.height}
                aspectRatio={block.aspectRatio}
                caption={block.caption}
                fallback={block.fallback}
                fallbackPdfUrl={fallbackPdfUrl}
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
