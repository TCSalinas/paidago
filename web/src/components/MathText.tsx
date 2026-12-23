import katex from "katex";
import { useMemo } from "react";
import { KATEX_MACROS } from "../lib/katexMacros";
import type { ContentBlock, InlineNode } from "../types/content";
import { CalloutBox } from "./CalloutBox";
import { FigureSvg } from "./FigureSvg";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderKatexHtml(tex: string, displayMode: boolean): string {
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
                className="rounded-[4px] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 font-mono-tabular text-[0.9em]"
              >
                {node.value}
              </code>
            );
          case "tag":
            return (
              <span
                key={idx}
                className="inline-block rounded-[4px] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[12px] font-medium text-[var(--text-muted)]"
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
                className="pt-5 font-display text-[18.5px] font-bold text-[var(--text-primary)]"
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
              <div
                key={idx}
                className="my-5 rounded-[10px] bg-[var(--bg-surface-subtle)]/70 px-4 py-4 sm:px-5"
                style={{ minWidth: 0, overflowWrap: "anywhere" }}
              >
                <p className="mb-2.5 text-[13.5px] font-semibold text-[var(--text-primary)]">
                  Ejemplo resuelto — {block.title}
                </p>
                <div className="space-y-3 text-[15px]">
                  <ContentBlocks blocks={block.blocks} fallbackPdfUrl={fallbackPdfUrl} />
                </div>
              </div>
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
              <div key={idx} className="table-scroll my-4">
                <table className="w-full min-w-[280px] border-collapse text-left text-[14px]">
                  {block.headers.length > 0 && (
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
                        {block.headers.map((h, hi) => (
                          <th
                            key={hi}
                            colSpan={h.colspan}
                            className="px-3 py-2.5 font-semibold text-[var(--text-primary)]"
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
                            className="px-3 py-2 text-[var(--text-primary)]"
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
