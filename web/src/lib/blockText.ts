import type {
  CalloutVariant,
  ContentBlock,
  InlineNode,
  LessonSection,
  ModuleDetail,
  QuestionOption,
  TableCell,
} from "../types/content";

export const CALLOUT_VARIANTS: CalloutVariant[] = [
  "definicion",
  "procedimiento",
  "ojoerror",
  "estratega",
  "atajo",
  "demretip",
  "puenteMdos",
  "panorama",
  "instrucciones",
  "suficienciabox",
];

export const CALLOUT_VARIANT_LABELS: Record<CalloutVariant, string> = {
  definicion: "Definición",
  procedimiento: "Procedimiento paso a paso",
  ojoerror: "Ojo con el error frecuente",
  estratega: "Estrategia de pensamiento",
  atajo: "Atajo rápido",
  demretip: "Clave DEMRE",
  puenteMdos: "Puente a PAES M2",
  panorama: "Panorama del tema",
  instrucciones: "Instrucciones",
  suficienciabox: "Guía Suficiencia de Datos",
};

export const DEFAULT_CALLOUT_TITLES: Record<CalloutVariant, string> = {
  definicion: "Definición",
  procedimiento: "Procedimiento paso a paso",
  ojoerror: "Error frecuente — ¡Fíjate bien!",
  estratega: "Cómo pensarlo paso a paso",
  atajo: "Atajo útil",
  demretip: "Clave DEMRE: trampa frecuente",
  puenteMdos: "Puente a PAES M2",
  panorama: "Qué aprenderás en esta clase",
  instrucciones: "Indicaciones de trabajo",
  suficienciabox: "¿Cómo evaluar (1) y (2)?",
};

export const COURSE_TRACK_OPTIONS: Array<{ id: ModuleDetail["trackId"]; label: string }> = [
  { id: "1m", label: "1° Medio" },
  { id: "2m", label: "2° Medio" },
  { id: "3m", label: "3° Medio" },
  { id: "4m", label: "4° Medio" },
  { id: "paes-m1", label: "PAES M1" },
  { id: "paes-m2", label: "PAES M2" },
];

export const ACADEMIC_STAGE_OPTIONS: Array<{ id: string; label: string }> = [
  { id: "1m", label: "1° Medio" },
  { id: "2m", label: "2° Medio" },
  { id: "3m", label: "3° Medio" },
  { id: "4m", label: "4° Medio" },
  { id: "egresado", label: "Egresado / Año sabático" },
  { id: "universitario_otro", label: "Universitario / Otro" },
];

export function formatAcademicStage(id: string | null | undefined): string {
  if (!id) return "Sin definir";
  const stage = ACADEMIC_STAGE_OPTIONS.find((s) => s.id === id);
  if (stage) return stage.label;
  const legacyTrack = COURSE_TRACK_OPTIONS.find((c) => c.id === id);
  if (legacyTrack) return legacyTrack.label;
  return id;
}

export function defaultTrackForStage(stageId: string): ModuleDetail["trackId"] {
  if (stageId === "1m" || stageId === "2m" || stageId === "3m" || stageId === "4m") {
    return stageId;
  }
  return "paes-m1";
}

export const AXIS_OPTIONS: Array<{ id: ModuleDetail["axisId"]; label: string }> = [
  { id: "numeros", label: "Números" },
  { id: "algebra_funciones", label: "Álgebra y Funciones" },
  { id: "geometria", label: "Geometría" },
  { id: "probabilidad_estadistica", label: "Probabilidad y Estadística" },
];

export const SKILL_OPTIONS = [
  "Resolver problemas",
  "Modelar",
  "Representar",
  "Argumentar",
  "Mecanización",
] as const;

export function createDataSufficiencyOptions(): QuestionOption[] {
  return [
    { key: "A", content: [{ type: "text", value: "(1) por sí sola" }] },
    { key: "B", content: [{ type: "text", value: "(2) por sí sola" }] },
    { key: "C", content: [{ type: "text", value: "Ambas juntas, (1) y (2)" }] },
    { key: "D", content: [{ type: "text", value: "Cada una por sí sola, (1) ó (2)" }] },
    { key: "E", content: [{ type: "text", value: "Se requiere información adicional" }] },
  ];
}

export function slugifySectionId(raw: string): string {
  const norm = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return norm || "seccion";
}

function readBracedArg(
  input: string,
  startPos: number,
  openCh = "{",
  closeCh = "}",
): { content: string; nextPos: number } | null {
  if (startPos >= input.length || input[startPos] !== openCh) return null;
  let depth = 0;
  let i = startPos;
  while (i < input.length) {
    const ch = input[i];
    if (ch === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) {
        return { content: input.slice(startPos + 1, i), nextPos: i + 1 };
      }
    }
    i += 1;
  }
  return null;
}

/**
 * Convierte texto plano/Markdown/LaTeX inline en `InlineNode[]` tipados (CERO HTML crudo).
 * Cualquier etiqueta `<script>` o HTML queda como literal `{ type: "text" }` escapado por React.
 */
export function parseInlineText(raw: string): InlineNode[] {
  if (!raw) return [];
  const nodes: InlineNode[] = [];
  let buf = "";

  const flushText = () => {
    if (!buf) return;
    const prev = nodes[nodes.length - 1];
    if (prev && prev.type === "text") {
      prev.value += buf;
    } else {
      nodes.push({ type: "text", value: buf });
    }
    buf = "";
  };

  let i = 0;
  const n = raw.length;

  while (i < n) {
    // Dólar escapado \$
    if (raw[i] === "\\" && i + 1 < n && raw[i + 1] === "$") {
      buf += "$";
      i += 2;
      continue;
    }

    // Inline math \( ... \)
    if (raw[i] === "\\" && raw[i + 1] === "(") {
      const closeIdx = raw.indexOf("\\)", i + 2);
      if (closeIdx !== -1) {
        const tex = raw.slice(i + 2, closeIdx).trim();
        if (tex) {
          flushText();
          nodes.push({ type: "math_inline", tex });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Comandos LaTeX inline frecuentes (\textbf{}, \textit{}, \emph{}, \underline{}, \texttt{})
    if (raw[i] === "\\") {
      const cmdMatch = raw
        .slice(i)
        .match(/^\\(textbf|textit|emph|underline|texttt)\s*(?=\{)/);
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        const braceStart = i + cmdMatch[0].length;
        const parsedArg = readBracedArg(raw, braceStart);
        if (parsedArg) {
          flushText();
          if (cmd === "texttt") {
            nodes.push({ type: "code", value: parsedArg.content });
          } else if (cmd === "textbf") {
            nodes.push({ type: "bold", children: parseInlineText(parsedArg.content) });
          } else if (cmd === "underline") {
            nodes.push({ type: "underline", children: parseInlineText(parsedArg.content) });
          } else {
            nodes.push({ type: "italic", children: parseInlineText(parsedArg.content) });
          }
          i = parsedArg.nextPos;
          continue;
        }
      }
    }

    // Tag token [[tag:valor]]
    if (raw.startsWith("[[tag:", i)) {
      const closeIdx = raw.indexOf("]]", i + 6);
      if (closeIdx !== -1) {
        const val = raw.slice(i + 6, closeIdx).trim();
        if (val) {
          flushText();
          nodes.push({ type: "tag", value: val });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Código inline `...`
    if (raw[i] === "`") {
      const closeIdx = raw.indexOf("`", i + 1);
      if (closeIdx !== -1) {
        const codeVal = raw.slice(i + 1, closeIdx);
        flushText();
        nodes.push({ type: "code", value: codeVal });
        i = closeIdx + 1;
        continue;
      }
    }

    // Matemática inline $...$ (evitando $$)
    if (raw[i] === "$" && raw[i + 1] !== "$") {
      let j = i + 1;
      let found = -1;
      while (j < n) {
        if (raw[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (raw[j] === "$") {
          found = j;
          break;
        }
        j += 1;
      }
      if (found !== -1) {
        const tex = raw.slice(i + 1, found).trim();
        if (tex) {
          flushText();
          nodes.push({ type: "math_inline", tex });
          i = found + 1;
          continue;
        }
      }
    }

    // Negrita **...**
    if (raw[i] === "*" && raw[i + 1] === "*") {
      const closeIdx = raw.indexOf("**", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushText();
        nodes.push({
          type: "bold",
          children: parseInlineText(raw.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Subrayado __...__
    if (raw[i] === "_" && raw[i + 1] === "_") {
      const closeIdx = raw.indexOf("__", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        flushText();
        nodes.push({
          type: "underline",
          children: parseInlineText(raw.slice(i + 2, closeIdx)),
        });
        i = closeIdx + 2;
        continue;
      }
    }

    // Cursiva *...*
    if (raw[i] === "*" && raw[i + 1] !== "*" && raw[i + 1] !== " ") {
      let j = i + 1;
      let found = -1;
      while (j < n) {
        if (raw[j] === "$" || raw[j] === "`") {
          // Saltar bloques matemáticos o código dentro de cursiva
          const delim = raw[j];
          const nextDelim = raw.indexOf(delim, j + 1);
          if (nextDelim !== -1) {
            j = nextDelim + 1;
            continue;
          }
        }
        if (raw[j] === "*" && raw[j + 1] !== "*") {
          found = j;
          break;
        }
        j += 1;
      }
      if (found !== -1 && found > i + 1) {
        flushText();
        nodes.push({
          type: "italic",
          children: parseInlineText(raw.slice(i + 1, found)),
        });
        i = found + 1;
        continue;
      }
    }

    buf += raw[i];
    i += 1;
  }

  flushText();
  return nodes;
}

export function serializeInlineNodes(nodes: InlineNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.value.replace(/\$/g, "\\$");
        case "math_inline":
          return `$${node.tex}$`;
        case "bold":
          return `**${serializeInlineNodes(node.children)}**`;
        case "italic":
          return `*${serializeInlineNodes(node.children)}*`;
        case "underline":
          return `__${serializeInlineNodes(node.children)}__`;
        case "code":
          return `\`${node.value}\``;
        case "tag":
          return `[[tag:${node.value}]]`;
        default:
          return "";
      }
    })
    .join("");
}

export function inlineNodesToPlainText(nodes: InlineNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.value;
        case "math_inline":
          return `$${node.tex}$`;
        case "bold":
        case "italic":
        case "underline":
          return inlineNodesToPlainText(node.children);
        case "code":
        case "tag":
          return node.value;
        default:
          return "";
      }
    })
    .join("");
}

/* ============================================================================
   Constructores rápidos de ContentBlock
   ============================================================================ */

export function createParagraphBlock(text = ""): ContentBlock {
  return {
    type: "paragraph",
    content: text ? parseInlineText(text) : [{ type: "text", value: "" }],
  };
}

export function createSubheadingBlock(title = "Nuevo subtítulo"): ContentBlock {
  return {
    type: "subheading",
    title,
  };
}

export function createMathDisplayBlock(tex = ""): ContentBlock {
  return {
    type: "math_display",
    tex,
  };
}

export function createCalloutBlock(
  variant: CalloutVariant = "definicion",
  title = DEFAULT_CALLOUT_TITLES[variant],
  bodyText = "",
): ContentBlock {
  return {
    type: "callout",
    variant,
    title: title || DEFAULT_CALLOUT_TITLES[variant],
    blocks: bodyText.trim() ? parseBlocksFromText(bodyText) : [createParagraphBlock("")],
  };
}

export function createExampleBlock(
  title = "Resuelve antes de ver la pauta",
  bodyText = "",
): ContentBlock {
  return {
    type: "example",
    title,
    blocks: bodyText.trim() ? parseBlocksFromText(bodyText) : [createParagraphBlock("")],
  };
}

export function createListBlock(
  items: string[] = [""],
  ordered = false,
  listStyle = "arabic",
): ContentBlock {
  return {
    type: "list",
    ordered,
    listStyle,
    items: (items.length > 0 ? items : [""]).map((item) => [createParagraphBlock(item)]),
  };
}

export function createTableBlock(
  headers: string[] = ["Expresión", "Significado"],
  rows: string[][] = [["", ""]],
  align?: string[],
): ContentBlock {
  const cols = Math.max(1, headers.length);
  const effectiveAlign = align && align.length === cols ? align : Array(cols).fill("l");
  return {
    type: "table",
    align: effectiveAlign,
    headers: headers.map((h) => ({ colspan: 1, content: parseInlineText(h) })),
    rows: rows.map((row) =>
      Array.from({ length: cols }, (_, ci) => ({
        colspan: 1,
        content: parseInlineText(row[ci] || ""),
      })),
    ),
  };
}

/* ============================================================================
   Serializador / Parser bidireccional ContentBlock[] <-> Texto / LaTeX
   ============================================================================ */

function isCalloutVariant(v: string): v is CalloutVariant {
  return (CALLOUT_VARIANTS as string[]).includes(v);
}

function serializeFigureDirective(
  fig: Extract<ContentBlock, { type: "figure" }>,
): string {
  const payload = JSON.stringify({
    id: fig.id,
    src: fig.src,
    width: fig.width,
    height: fig.height,
    aspectRatio: fig.aspectRatio,
    tier: fig.tier,
    fallback: fig.fallback,
    caption: fig.caption || "",
  });
  return `:::figura ${payload}`;
}

function parseFigureDirective(line: string): ContentBlock | null {
  const jsonPart = line.replace(/^:::figura\s+/, "").trim();
  try {
    const parsed = JSON.parse(jsonPart) as Partial<Extract<ContentBlock, { type: "figure" }>>;
    if (typeof parsed.id === "string") {
      return {
        type: "figure",
        id: parsed.id,
        src: typeof parsed.src === "string" ? parsed.src : null,
        width: Number(parsed.width) || 320,
        height: Number(parsed.height) || 200,
        aspectRatio: Number(parsed.aspectRatio) || 1.6,
        tier: typeof parsed.tier === "string" ? parsed.tier : "tier2a",
        fallback: Boolean(parsed.fallback),
        caption: typeof parsed.caption === "string" && parsed.caption ? parsed.caption : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function serializeBlocksToText(blocks: ContentBlock[] | undefined): string {
  if (!blocks || blocks.length === 0) return "";
  const chunks: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "paragraph":
        chunks.push(serializeInlineNodes(block.content));
        break;
      case "subheading":
        chunks.push(`### ${block.title}`);
        break;
      case "math_display":
        chunks.push(`$$\n${block.tex.trim()}\n$$`);
        break;
      case "callout": {
        const inner = serializeBlocksToText(block.blocks);
        chunks.push(`:::${block.variant} ${block.title}\n${inner}\n:::`);
        break;
      }
      case "example": {
        const inner = serializeBlocksToText(block.blocks);
        chunks.push(`:::ejemplo ${block.title}\n${inner}\n:::`);
        break;
      }
      case "list": {
        const lines = block.items.map((itemBlocks, idx) => {
          const prefix = !block.ordered
            ? "- "
            : block.listStyle === "alpha"
              ? `${String.fromCharCode(97 + (idx % 26))}) `
              : `${idx + 1}. `;
          const itemText = serializeBlocksToText(itemBlocks).replace(/\n+/g, " ");
          return `${prefix}${itemText}`;
        });
        chunks.push(lines.join("\n"));
        break;
      }
      case "table": {
        const colCount = Math.max(
          block.headers.length,
          block.rows[0]?.length || 0,
          block.align.length,
          1,
        );
        const headerCells =
          block.headers.length > 0
            ? block.headers.map((h) => serializeInlineNodes(h.content).replace(/\|/g, "\\|"))
            : Array(colCount).fill("");
        const sepCells = Array.from({ length: colCount }, (_, ci) => {
          const al = block.align[ci] || "l";
          if (al === "c") return ":---:";
          if (al === "r") return "---:";
          return ":---";
        });
        const rowLines = block.rows.map(
          (row) =>
            `| ${row
              .map((cell) => serializeInlineNodes(cell.content).replace(/\|/g, "\\|"))
              .join(" | ")} |`,
        );
        chunks.push(
          [`| ${headerCells.join(" | ")} |`, `| ${sepCells.join(" | ")} |`, ...rowLines].join(
            "\n",
          ),
        );
        break;
      }
      case "figure":
        chunks.push(serializeFigureDirective(block));
        break;
    }
  }

  return chunks.join("\n\n");
}

function splitMarkdownTableCells(rowLine: string): string[] {
  const trimmed = rowLine.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i += 1;
      continue;
    }
    if (trimmed[i] === "|") {
      cells.push(cur.trim());
      cur = "";
      continue;
    }
    cur += trimmed[i];
  }
  cells.push(cur.trim());
  return cells;
}

function isMarkdownTableSeparator(line: string): boolean {
  const t = line.trim();
  if (!t.startsWith("|") || !t.includes("-")) return false;
  const cells = splitMarkdownTableCells(t);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseBlocksFromText(raw: string): ContentBlock[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: ContentBlock[] = [];
  let paraBuffer: string[] = [];

  const flushParagraph = () => {
    if (paraBuffer.length === 0) return;
    const text = paraBuffer.join(" ").trim();
    paraBuffer = [];
    if (text) {
      blocks.push({ type: "paragraph", content: parseInlineText(text) });
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      i += 1;
      continue;
    }

    // Directiva de figura preservada :::figura {...}
    if (trimmed.startsWith(":::figura ")) {
      flushParagraph();
      const fig = parseFigureDirective(trimmed);
      if (fig) {
        blocks.push(fig);
        i += 1;
        continue;
      }
    }

    // Subtítulo ### Título o \subsection{Título}
    if (/^#{2,4}\s+/.test(trimmed)) {
      flushParagraph();
      blocks.push({
        type: "subheading",
        title: trimmed.replace(/^#{2,4}\s+/, "").trim(),
      });
      i += 1;
      continue;
    }
    const subsecMatch = trimmed.match(/^\\sub(?:sub)?section\*?\{(.+)\}$/);
    if (subsecMatch) {
      flushParagraph();
      blocks.push({ type: "subheading", title: subsecMatch[1].trim() });
      i += 1;
      continue;
    }

    // Bloque cercado :::tipo Título ... :::
    const fenceMatch = trimmed.match(/^:::([A-Za-z]+)(?:\s+(.*))?$/);
    if (fenceMatch && trimmed !== ":::") {
      const kind = fenceMatch[1];
      const titleRaw = (fenceMatch[2] || "").trim();
      if (kind === "ejemplo" || kind === "example" || isCalloutVariant(kind)) {
        flushParagraph();
        let depth = 1;
        const innerLines: string[] = [];
        i += 1;
        while (i < lines.length) {
          const curTrim = lines[i].trim();
          if (/^:::[A-Za-z]+/.test(curTrim) && !curTrim.startsWith(":::figura ")) {
            depth += 1;
            innerLines.push(lines[i]);
          } else if (curTrim === ":::") {
            depth -= 1;
            if (depth === 0) {
              i += 1;
              break;
            }
            innerLines.push(lines[i]);
          } else {
            innerLines.push(lines[i]);
          }
          i += 1;
        }
        const innerBlocks = parseBlocksFromText(innerLines.join("\n"));
        if (kind === "ejemplo" || kind === "example") {
          blocks.push({
            type: "example",
            title: titleRaw || "Ejemplo resuelto",
            blocks: innerBlocks,
          });
        } else if (isCalloutVariant(kind)) {
          blocks.push({
            type: "callout",
            variant: kind,
            title: titleRaw || DEFAULT_CALLOUT_TITLES[kind],
            blocks: innerBlocks,
          });
        }
        continue;
      }
    }

    // Entornos LaTeX Paidago: \begin{definicion}[Título] ... \end{definicion} o \begin{ejemplo}{Título}
    const latexEnvMatch = trimmed.match(
      /^\\begin\{(ejemplo|definicion|procedimiento|ojoerror|estratega|atajo|demretip|puenteMdos|panorama|instrucciones|suficienciabox)\}(.*)$/,
    );
    if (latexEnvMatch) {
      flushParagraph();
      const envName = latexEnvMatch[1];
      let rest = latexEnvMatch[2].trim();
      let envTitle = "";
      if (rest.startsWith("[")) {
        const arg = readBracedArg(rest, 0, "[", "]");
        if (arg) {
          envTitle = arg.content.trim();
          rest = rest.slice(arg.nextPos).trim();
        }
      } else if (rest.startsWith("{")) {
        const arg = readBracedArg(rest, 0, "{", "}");
        if (arg) {
          envTitle = arg.content.trim();
          rest = rest.slice(arg.nextPos).trim();
        }
      }
      const endTag = `\\end{${envName}}`;
      const innerLines: string[] = [];
      if (rest) {
        if (rest.includes(endTag)) {
          const beforeEnd = rest.slice(0, rest.indexOf(endTag)).trim();
          if (beforeEnd) innerLines.push(beforeEnd);
          i += 1;
        } else {
          innerLines.push(rest);
          i += 1;
          while (i < lines.length && !lines[i].includes(endTag)) {
            innerLines.push(lines[i]);
            i += 1;
          }
          if (i < lines.length && lines[i].includes(endTag)) {
            const beforeEnd = lines[i].slice(0, lines[i].indexOf(endTag)).trim();
            if (beforeEnd) innerLines.push(beforeEnd);
            i += 1;
          }
        }
      } else {
        i += 1;
        while (i < lines.length && !lines[i].includes(endTag)) {
          innerLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length && lines[i].includes(endTag)) {
          const beforeEnd = lines[i].slice(0, lines[i].indexOf(endTag)).trim();
          if (beforeEnd) innerLines.push(beforeEnd);
          i += 1;
        }
      }

      const innerBlocks = parseBlocksFromText(innerLines.join("\n"));
      if (envName === "ejemplo") {
        blocks.push({
          type: "example",
          title: envTitle || "Ejemplo resuelto",
          blocks: innerBlocks,
        });
      } else if (isCalloutVariant(envName)) {
        blocks.push({
          type: "callout",
          variant: envName,
          title: envTitle || DEFAULT_CALLOUT_TITLES[envName],
          blocks: innerBlocks,
        });
      }
      continue;
    }

    // Listas LaTeX \begin{itemize} / \begin{enumerate}
    const latexListMatch = trimmed.match(/^\\begin\{(itemize|enumerate)\}/);
    if (latexListMatch) {
      flushParagraph();
      const ordered = latexListMatch[1] === "enumerate";
      const endTag = `\\end{${latexListMatch[1]}}`;
      const rawListLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].includes(endTag)) {
        rawListLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const joined = rawListLines.join("\n");
      const rawItems = joined
        .split(/\\item\b/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (rawItems.length > 0) {
        blocks.push({
          type: "list",
          ordered,
          listStyle: "arabic",
          items: rawItems.map((it) => parseBlocksFromText(it)),
        });
      }
      continue;
    }

    // Matemática display $$ ... $$ o \[ ... \]
    if (trimmed.startsWith("$$")) {
      flushParagraph();
      if (trimmed.length > 4 && trimmed.endsWith("$$")) {
        blocks.push({
          type: "math_display",
          tex: trimmed.slice(2, -2).trim(),
        });
        i += 1;
        continue;
      }
      const texLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) texLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("$$")) {
          const beforeClose = cur.slice(0, -2).trim();
          if (beforeClose) texLines.push(beforeClose);
          i += 1;
          break;
        }
        texLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: "math_display", tex: texLines.join("\n").trim() });
      continue;
    }

    if (trimmed.startsWith("\\[")) {
      flushParagraph();
      if (trimmed.endsWith("\\]")) {
        blocks.push({
          type: "math_display",
          tex: trimmed.slice(2, -2).trim(),
        });
        i += 1;
        continue;
      }
      const texLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) texLines.push(firstRest);
      i += 1;
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.endsWith("\\]")) {
          const beforeClose = cur.slice(0, -2).trim();
          if (beforeClose) texLines.push(beforeClose);
          i += 1;
          break;
        }
        texLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: "math_display", tex: texLines.join("\n").trim() });
      continue;
    }

    // Tabla Markdown | ... |
    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      flushParagraph();
      const headerRaw = splitMarkdownTableCells(trimmed);
      const sepRaw = splitMarkdownTableCells(lines[i + 1]);
      const align = sepRaw.map((c) => {
        if (c.startsWith(":") && c.endsWith(":")) return "c";
        if (c.endsWith(":")) return "r";
        return "l";
      });
      const headers: TableCell[] = headerRaw.map((h) => ({
        colspan: 1,
        content: parseInlineText(h),
      }));
      const rows: TableCell[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const rowCells = splitMarkdownTableCells(lines[i]);
        rows.push(
          rowCells.map((cell) => ({
            colspan: 1,
            content: parseInlineText(cell),
          })),
        );
        i += 1;
      }
      blocks.push({ type: "table", align, headers, rows });
      continue;
    }

    // Lista con viñetas (- texto o * texto)
    if (/^[-*]\s+/.test(trimmed)) {
      flushParagraph();
      const items: ContentBlock[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const itemTxt = lines[i].trim().replace(/^[-*]\s+/, "");
        items.push([{ type: "paragraph", content: parseInlineText(itemTxt) }]);
        i += 1;
      }
      blocks.push({
        type: "list",
        ordered: false,
        listStyle: "bullet",
        items,
      });
      continue;
    }

    // Lista numerada (1. texto o a) texto)
    const ordMatch = trimmed.match(/^(\d+\.|[a-z]\))\s+/);
    if (ordMatch) {
      flushParagraph();
      const isAlpha = /^[a-z]\)/.test(ordMatch[1]);
      const items: ContentBlock[][] = [];
      while (i < lines.length && /^(\d+\.|[a-z]\))\s+/.test(lines[i].trim())) {
        const itemTxt = lines[i].trim().replace(/^(\d+\.|[a-z]\))\s+/, "");
        items.push([{ type: "paragraph", content: parseInlineText(itemTxt) }]);
        i += 1;
      }
      blocks.push({
        type: "list",
        ordered: true,
        listStyle: isAlpha ? "alpha" : "arabic",
        items,
      });
      continue;
    }

    paraBuffer.push(trimmed);
    i += 1;
  }

  flushParagraph();
  return blocks;
}

/* ============================================================================
   Exportación de clase a JSON o LaTeX (.tex compatible con Paidago)
   ============================================================================ */

function escapeLatexPlain(text: string): string {
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([%&_{}#])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

export function inlineNodesToLatex(nodes: InlineNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return escapeLatexPlain(node.value);
        case "math_inline":
          return `$${node.tex}$`;
        case "bold":
          return `\\textbf{${inlineNodesToLatex(node.children)}}`;
        case "italic":
          return `\\textit{${inlineNodesToLatex(node.children)}}`;
        case "underline":
          return `\\underline{${inlineNodesToLatex(node.children)}}`;
        case "code":
          return `\\texttt{${escapeLatexPlain(node.value)}}`;
        case "tag":
          return `\\textbf{[${escapeLatexPlain(node.value)}]}`;
        default:
          return "";
      }
    })
    .join("");
}

export function blocksToLatex(blocks: ContentBlock[] | undefined): string {
  if (!blocks || blocks.length === 0) return "";
  const out: string[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case "paragraph":
        out.push(inlineNodesToLatex(block.content));
        break;
      case "subheading":
        out.push(`\\subsection*{${escapeLatexPlain(block.title)}}`);
        break;
      case "math_display":
        out.push(`\\[\n${block.tex.trim()}\n\\]`);
        break;
      case "callout":
        out.push(
          `\\begin{${block.variant}}[${escapeLatexPlain(block.title)}]\n${blocksToLatex(block.blocks)}\n\\end{${block.variant}}`,
        );
        break;
      case "example":
        out.push(
          `\\begin{ejemplo}[${escapeLatexPlain(block.title)}]\n${blocksToLatex(block.blocks)}\n\\end{ejemplo}`,
        );
        break;
      case "list": {
        const env = block.ordered ? "enumerate" : "itemize";
        const itemsTex = block.items
          .map((itemBlocks) => `  \\item ${blocksToLatex(itemBlocks).replace(/\n+/g, " ")}`)
          .join("\n");
        out.push(`\\begin{${env}}\n${itemsTex}\n\\end{${env}}`);
        break;
      }
      case "table": {
        const colSpec = (block.align.length > 0 ? block.align : ["l", "l"]).join(" ");
        const linesTex: string[] = [];
        if (block.headers.length > 0) {
          linesTex.push(
            `  ${block.headers.map((h) => `\\textbf{${inlineNodesToLatex(h.content)}}`).join(" & ")} \\\\ \\hline`,
          );
        }
        for (const row of block.rows) {
          linesTex.push(`  ${row.map((c) => inlineNodesToLatex(c.content)).join(" & ")} \\\\`);
        }
        out.push(`\\begin{center}\n\\begin{tabular}{${colSpec}}\n${linesTex.join("\n")}\n\\end{tabular}\n\\end{center}`);
        break;
      }
      case "figure":
        out.push(
          `% Figura vectorial Paidago (id: ${block.id}${block.caption ? ` — ${block.caption}` : ""})`,
        );
        break;
    }
  }

  return out.join("\n\n");
}

export function exportModuleToJson(mod: ModuleDetail): string {
  return JSON.stringify(mod, null, 2);
}

export function exportModuleToLatex(mod: ModuleDetail): string {
  const sty =
    mod.lesson?.sty || (mod.trackId === "paes-m2" ? "paidago_m2" : "paidago_m1");
  const portadaCmd = mod.trackId === "paes-m2" ? "\\portadaMdos" : "\\portada";
  const seccionCmd = mod.trackId === "paes-m2" ? "\\seccionMdos" : "\\seccion";
  const kicker = mod.lesson?.kicker || `${mod.code}${mod.oas.length ? ` · ${mod.oas.join(", ")}` : ""}`;
  const title = mod.lesson?.title || mod.title;
  const subtitle = mod.lesson?.subtitle || mod.subtitle;

  const parts: string[] = [
    "% Exportado desde el Editor de Clases de Paidago",
    "\\documentclass[11pt,a4paper]{article}",
    `\\usepackage{${sty}}`,
    "",
    "\\begin{document}",
    `${portadaCmd}{${escapeLatexPlain(kicker)}}{${escapeLatexPlain(title)}}{${escapeLatexPlain(subtitle)}}`,
    "",
  ];

  if (mod.lesson?.introBlocks && mod.lesson.introBlocks.length > 0) {
    parts.push(blocksToLatex(mod.lesson.introBlocks), "");
  }

  const sections: LessonSection[] = mod.lesson?.sections || [];
  for (const sec of sections) {
    parts.push(`${seccionCmd}{${escapeLatexPlain(sec.title)}}`, "");
    if (sec.blocks.length > 0) {
      parts.push(blocksToLatex(sec.blocks), "");
    }
  }

  parts.push("\\end{document}", "");
  return parts.join("\n");
}
