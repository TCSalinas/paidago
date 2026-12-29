import type { ContentBlock, InlineNode } from "../types/content";

function flattenInlineText(nodes: InlineNode[]): string {
  let out = "";
  for (const n of nodes) {
    if (n.type === "text") out += n.value;
    else if (n.type === "math_inline") out += n.tex;
    else if (n.type === "code" || n.type === "tag") out += n.value;
    else if ("children" in n && Array.isArray(n.children)) {
      out += flattenInlineText(n.children);
    }
  }
  return out;
}

function blockLeadingText(block: ContentBlock): string {
  if (block.type === "paragraph") {
    return flattenInlineText(block.content).trim();
  }
  return "";
}

const SOLUTION_START_RE =
  /^(Desarrollo|Soluci[oó]n|Resoluci[oó]n|Procedimiento|Respuesta|Paso\s+1)\s*[:.]/i;

const PROMPT_VERB_RE =
  /^(Enunciado|Problema|Planteamiento|Calcula|Determina|Resuelve|Encuentra|Demuestra|Simplifica|Factoriza|Estima|Compara|Grafica|Halla|Eval[uú]a|Verifica|Un\b|Una\b|En\s+un|Se\s+tiene|Se\s+quiere|Considere|Considera|Si\s)/i;

const SUBITEM_RE = /^[a-z]\)\s/i;

export interface SplitExampleResult {
  promptBlocks: ContentBlock[];
  solutionBlocks: ContentBlock[];
  defaultOpen: boolean;
}

/**
 * Separa un bloque `example` en enunciado visible de inmediato y resolución colapsable.
 * Nunca deja un ejemplo vacío ocultando su enunciado bajo "Ver resolución".
 */
export function splitExampleBlocks(blocks: ContentBlock[]): SplitExampleResult {
  if (!blocks || blocks.length === 0) {
    return { promptBlocks: [], solutionBlocks: [], defaultOpen: true };
  }

  // Caso 1: marcador explícito de solución/desarrollo a partir del segundo bloque
  for (let i = 1; i < blocks.length; i++) {
    const txt = blockLeadingText(blocks[i]);
    if (SOLUTION_START_RE.test(txt)) {
      return {
        promptBlocks: blocks.slice(0, i),
        solutionBlocks: blocks.slice(i),
        defaultOpen: false,
      };
    }
  }

  // Caso 2: bloque inicial es claramente un enunciado seguido por desarrollo
  if (blocks.length >= 2 && blocks[0].type === "paragraph") {
    const first = blockLeadingText(blocks[0]);
    if (!SUBITEM_RE.test(first)) {
      if (first.endsWith("?")) {
        return {
          promptBlocks: [blocks[0]],
          solutionBlocks: blocks.slice(1),
          defaultOpen: false,
        };
      }
      if (
        first.endsWith(":") &&
        blocks.length >= 3 &&
        (blocks[1].type === "math_display" || blocks[1].type === "figure" || blocks[1].type === "table")
      ) {
        return {
          promptBlocks: blocks.slice(0, 2),
          solutionBlocks: blocks.slice(2),
          defaultOpen: false,
        };
      }
      if (
        PROMPT_VERB_RE.test(first) &&
        !first.includes("=") &&
        !/\b(identificamos|descomponemos|aplicamos|reemplazamos|sustituimos)\b/i.test(first)
      ) {
        return {
          promptBlocks: [blocks[0]],
          solutionBlocks: blocks.slice(1),
          defaultOpen: false,
        };
      }
    }
  }

  // Caso 3: ejemplo integrado sin separación limpia (ej. lista a/b/c resuelta) -> visible abierto por defecto
  return {
    promptBlocks: [],
    solutionBlocks: blocks,
    defaultOpen: true,
  };
}
