import type {
  AxisId,
  CalloutVariant,
  ContentBlock,
  ExerciseDifficulty,
  ExerciseRecord,
  ExerciseSourceOrigin,
  ExerciseStatus,
  InlineNode,
  QuestionItem,
  QuestionOption,
  QuestionType,
  TrackId,
} from "../types";

export const VALID_TRACKS: readonly TrackId[] = ["1m", "2m", "3m", "4m", "paes-m1", "paes-m2"];
export const VALID_AXES: readonly AxisId[] = [
  "numeros",
  "algebra_funciones",
  "geometria",
  "probabilidad_estadistica",
];

const CALLOUT_DEFAULTS: Record<CalloutVariant, string> = {
  estratega: "Mentalidad del Estratega PAES",
  definicion: "Definición",
  atajo: "Atajo y Táctica Óptima PAES",
  demretip: "Alerta DEMRE: Trampa Frecuente",
  puenteMdos: "Puente a PAES M2",
  panorama: "Objetivos de Aprendizaje del Módulo",
  procedimiento: "Procedimiento Paso a Paso",
  ojoerror: "Error Frecuente — ¡Fíjate Bien!",
  instrucciones: "Instrucciones de Trabajo",
  suficienciabox: "¿Cómo responder Suficiencia de Datos? (Exclusivo PAES M2)",
};

export const DATA_SUFFICIENCY_OPTIONS: QuestionOption[] = [
  { key: "A", content: [{ type: "text", value: "(1) por sí sola" }] },
  { key: "B", content: [{ type: "text", value: "(2) por sí sola" }] },
  { key: "C", content: [{ type: "text", value: "Ambas juntas, (1) y (2)" }] },
  { key: "D", content: [{ type: "text", value: "Cada una por sí sola, (1) ó (2)" }] },
  { key: "E", content: [{ type: "text", value: "Se requiere información adicional" }] },
];

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined || raw === "") return fallback;
  if (typeof raw !== "string") return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeSearchText(parts: Array<string | null | undefined>): string {
  return stripAccents(
    parts
      .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
      .join(" ")
      .toLowerCase(),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 8000);
}

export function normalizeSkill(raw?: string | null): string {
  const s = (raw || "").trim().toLowerCase();
  if (!s) return "Resolver problemas";
  if (s.includes("model")) return "Modelar";
  if (s.includes("repres")) return "Representar";
  if (s.includes("argum")) return "Argumentar";
  if (s.includes("mecan")) return "Mecanización";
  if (s.includes("resolv")) return "Resolver problemas";
  return raw!.trim().slice(0, 60) || "Resolver problemas";
}

export function normalizeMathTex(expr: string): string {
  return expr
    .trim()
    .replace(/\\begin\{align\*?\}/g, "\\begin{aligned}")
    .replace(/\\end\{align\*?\}/g, "\\end{aligned}")
    .replace(/\\\$/g, "\\text{\\$}")
    .replace(/\\text\{\\textbar\}/g, "\\text{|}")
    .replace(/\\textbar/g, "\\mid");
}

function cleanPlainLatexText(raw: string): string {
  return raw
    .replace(/\\textbar/g, "|")
    .replace(/\\&/g, "&")
    .replace(/\\%/g, "%")
    .replace(/\\\$/g, "$")
    .replace(/\\_/g, "_")
    .replace(/\\#/g, "#")
    .replace(/\\,/g, "\u202f")
    .replace(/\\;/g, " ")
    .replace(/\\quad/g, "  ")
    .replace(/\\qquad/g, "   ")
    .replace(/~/g, "\u00a0")
    .replace(/---/g, "—")
    .replace(/--/g, "–")
    .replace(/``/g, "«")
    .replace(/''/g, "»")
    .replace(/\\(?:noindent|par|ignorespaces|hfill|centering|small|footnotesize|normalsize|bfseries|itshape|smallskip|medskip|bigskip)\b/g, "")
    .replace(/\\(?:vspace|hspace|needspace|color)\*?\{[^}]*\}/g, " ")
    .replace(/\\\\(?:\[[^\]]*\])?/g, "\n")
    .replace(/[ \t]+/g, " ");
}

export function readBraced(
  text: string,
  startPos: number,
  openCh = "{",
  closeCh = "}",
): [string | null, number] {
  let pos = startPos;
  while (pos < text.length && /\s/.test(text[pos])) pos += 1;
  if (pos >= text.length || text[pos] !== openCh) return [null, pos];
  let depth = 0;
  let i = pos;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return [text.slice(pos + 1, i), i + 1];
    }
    i += 1;
  }
  return [text.slice(pos + 1), text.length];
}

export function findEnvEnd(text: string, start: number, envName: string): [string, number] {
  let depth = 1;
  let pos = start;
  const escaped = envName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(`\\\\(begin|end)\\{${escaped}\\}`, "g");
  rx.lastIndex = pos;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    if (m[1] === "begin") {
      depth += 1;
    } else {
      depth -= 1;
      if (depth === 0) {
        return [text.slice(start, m.index), m.index + m[0].length];
      }
    }
  }
  return [text.slice(start), text.length];
}

export function stripLatexComments(tex: string): string {
  return tex
    .split(/\r?\n/)
    .map((line) => {
      let out = "";
      for (let i = 0; i < line.length; i += 1) {
        if (line[i] === "\\" && i + 1 < line.length) {
          out += line.slice(i, i + 2);
          i += 1;
          continue;
        }
        if (line[i] === "%") break;
        out += line[i];
      }
      return out;
    })
    .join("\n");
}

export function inlineNodesToPlain(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case "text":
        case "code":
        case "tag":
          return n.value;
        case "math_inline":
          return n.tex;
        case "bold":
        case "italic":
        case "underline":
          return inlineNodesToPlain(n.children);
      }
    })
    .join("");
}

export function inlineNodesToLatex(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case "text":
          return n.value;
        case "math_inline":
          return `$${n.tex}$`;
        case "code":
          return `\`${n.value}\``;
        case "tag":
          return `[${n.value}]`;
        case "bold":
          return `**${inlineNodesToLatex(n.children)}**`;
        case "italic":
          return `*${inlineNodesToLatex(n.children)}*`;
        case "underline":
          return inlineNodesToLatex(n.children);
      }
    })
    .join("");
}

export function blocksToLatex(blocks: ContentBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "paragraph":
          return inlineNodesToLatex(b.content);
        case "math_display":
          return `$$\n${b.tex}\n$$`;
        case "subheading":
          return `### ${b.title}`;
        case "callout":
        case "example":
          return `${b.title ? `**${b.title}:** ` : ""}${blocksToLatex(b.blocks)}`;
        case "list":
          return b.items
            .map((item, idx) => `${b.ordered ? `${idx + 1}.` : "-"} ${blocksToLatex(item)}`)
            .join("\n");
        case "table":
          return [
            b.headers.map((h) => inlineNodesToPlain(h.content)).join(" | "),
            ...b.rows.map((r) => r.map((c) => inlineNodesToPlain(c.content)).join(" | ")),
          ].join("\n");
        case "figure":
          return b.caption ? `[Figura: ${b.caption}]` : "[Figura]";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

export function latexToInlineNodes(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buf = "";

  const flush = () => {
    if (!buf) return;
    const cleaned = cleanPlainLatexText(buf);
    buf = "";
    if (!cleaned) return;
    const last = nodes[nodes.length - 1];
    if (last && last.type === "text") {
      last.value += cleaned;
    } else {
      nodes.push({ type: "text", value: cleaned });
    }
  };

  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < n && "$%&_{}#\\,; ".includes(text[i + 1])) {
      buf += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch === "$") {
      flush();
      if (i + 1 < n && text[i + 1] === "$") {
        const end = text.indexOf("$$", i + 2);
        const closeIdx = end === -1 ? n : end;
        const expr = normalizeMathTex(text.slice(i + 2, closeIdx));
        if (expr) nodes.push({ type: "math_inline", tex: expr });
        i = end === -1 ? n : end + 2;
        continue;
      }
      let j = i + 1;
      while (j < n) {
        if (text[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (text[j] === "$") break;
        j += 1;
      }
      const expr = normalizeMathTex(text.slice(i + 1, j));
      if (expr) nodes.push({ type: "math_inline", tex: expr });
      i = j + 1;
      continue;
    }
    if (text.slice(i, i + 2) === "\\(") {
      flush();
      const end = text.indexOf("\\)", i + 2);
      const closeIdx = end === -1 ? n : end;
      const expr = normalizeMathTex(text.slice(i + 2, closeIdx));
      if (expr) nodes.push({ type: "math_inline", tex: expr });
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      if (end !== -1) {
        flush();
        nodes.push({ type: "code", value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (text.slice(i, i + 2) === "**") {
      const end = text.indexOf("**", i + 2);
      if (end !== -1) {
        flush();
        nodes.push({ type: "bold", children: latexToInlineNodes(text.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === "*" && text[i + 1] !== "*" && text[i + 1] !== " ") {
      const end = text.indexOf("*", i + 1);
      if (end !== -1 && end > i + 1) {
        flush();
        nodes.push({ type: "italic", children: latexToInlineNodes(text.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "\\") {
      const cmdMatch = text
        .slice(i)
        .match(/^\\(textbf|textit|emph|underline|texttt|etiqueta|etiquetaMdos|habilidad)\b/);
      if (cmdMatch) {
        const cmd = cmdMatch[1];
        const [arg, nxt] = readBraced(text, i + cmdMatch[0].length);
        if (arg !== null) {
          flush();
          const children = latexToInlineNodes(arg);
          if (cmd === "textbf") nodes.push({ type: "bold", children });
          else if (cmd === "textit" || cmd === "emph") nodes.push({ type: "italic", children });
          else if (cmd === "underline") nodes.push({ type: "underline", children });
          else if (cmd === "texttt") nodes.push({ type: "code", value: inlineNodesToPlain(children) });
          else nodes.push({ type: "tag", value: inlineNodesToPlain(children) });
          i = nxt;
          continue;
        }
      }
      const tcMatch = text.slice(i).match(/^\\textcolor\b/);
      if (tcMatch) {
        const [, p1] = readBraced(text, i + tcMatch[0].length);
        const [arg, p2] = readBraced(text, p1);
        if (arg !== null) {
          flush();
          nodes.push(...latexToInlineNodes(arg));
          i = p2;
          continue;
        }
      }
    }
    buf += ch;
    i += 1;
  }
  flush();
  return nodes.length > 0 ? nodes : [{ type: "text", value: "" }];
}

function splitTopLevelLatexItems(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let envDepth = 0;
  let current = "";
  let started = false;
  let i = 0;

  while (i < inner.length) {
    if (inner[i] === "\\" && i + 1 < inner.length) {
      const beginM = inner.slice(i).match(/^\\begin\{([^}]+)\}/);
      if (beginM) {
        envDepth += 1;
        if (started) current += beginM[0];
        i += beginM[0].length;
        continue;
      }
      const endM = inner.slice(i).match(/^\\end\{([^}]+)\}/);
      if (endM) {
        envDepth = Math.max(0, envDepth - 1);
        if (started) current += endM[0];
        i += endM[0].length;
        continue;
      }
      if (depth === 0 && envDepth === 0) {
        const itemM = inner.slice(i).match(/^\\item(?:\[[^\]]*\])?(?![A-Za-z])/);
        if (itemM) {
          if (started && current.trim()) parts.push(current.trim());
          current = "";
          started = true;
          i += itemM[0].length;
          continue;
        }
      }
      if (started) current += inner.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (inner[i] === "{") depth += 1;
    else if (inner[i] === "}") depth = Math.max(0, depth - 1);
    if (started) current += inner[i];
    i += 1;
  }
  if (started && current.trim()) parts.push(current.trim());
  return parts;
}

export function parseTextOrLatexBlocks(raw: string): ContentBlock[] {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const blocks: ContentBlock[] = [];
  let pos = 0;
  const tokenRx =
    /\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]|\\begin\{(aligned|align\*?|itemize|enumerate|ejemplo|estratega|definicion|atajo|demretip|puenteMdos|panorama|procedimiento|ojoerror|instrucciones|suficienciabox)\}/g;

  const pushPlainParagraphs = (chunk: string) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;
    const paras = trimmed.split(/\n{2,}/);
    for (const para of paras) {
      const p = para.trim();
      if (!p) continue;
      if (/^#{2,4}\s+/.test(p) && !p.includes("\n")) {
        blocks.push({ type: "subheading", title: p.replace(/^#{2,4}\s+/, "").trim() });
        continue;
      }
      const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 2 && lines.every((l) => /^[-*•]\s+/.test(l))) {
        blocks.push({
          type: "list",
          ordered: false,
          listStyle: "bullet",
          items: lines.map((l) => [
            { type: "paragraph", content: latexToInlineNodes(l.replace(/^[-*•]\s+/, "")) },
          ]),
        });
        continue;
      }
      if (lines.length >= 2 && lines.every((l) => /^\d+[.)]\s+/.test(l))) {
        blocks.push({
          type: "list",
          ordered: true,
          listStyle: "decimal",
          items: lines.map((l) => [
            { type: "paragraph", content: latexToInlineNodes(l.replace(/^\d+[.)]\s+/, "")) },
          ]),
        });
        continue;
      }
      blocks.push({ type: "paragraph", content: latexToInlineNodes(p) });
    }
  };

  let m: RegExpExecArray | null;
  while ((m = tokenRx.exec(text)) !== null) {
    if (m.index > pos) {
      pushPlainParagraphs(text.slice(pos, m.index));
    }
    if (m[1] !== undefined || m[2] !== undefined) {
      const expr = normalizeMathTex(m[1] ?? m[2] ?? "");
      if (expr) blocks.push({ type: "math_display", tex: expr });
      pos = m.index + m[0].length;
      tokenRx.lastIndex = pos;
      continue;
    }
    const envName = m[3];
    const afterBegin = m.index + m[0].length;
    const [inner, endPos] = findEnvEnd(text, afterBegin, envName);

    if (envName === "aligned" || envName === "align" || envName === "align*") {
      const expr = normalizeMathTex(`\\begin{aligned}${inner}\\end{aligned}`);
      blocks.push({ type: "math_display", tex: expr });
    } else if (envName === "itemize" || envName === "enumerate") {
      let bodyStart = 0;
      if (inner.trimStart().startsWith("[")) {
        const [, optEnd] = readBraced(inner, 0, "[", "]");
        bodyStart = optEnd;
      }
      const items = splitTopLevelLatexItems(inner.slice(bodyStart));
      if (items.length > 0) {
        blocks.push({
          type: "list",
          ordered: envName === "enumerate",
          listStyle: envName === "enumerate" ? "decimal" : "bullet",
          items: items.map((it) => parseTextOrLatexBlocks(it)),
        });
      }
    } else if (envName === "ejemplo") {
      const [optTitle, bodyStart] = inner.trimStart().startsWith("[")
        ? readBraced(inner, 0, "[", "]")
        : readBraced(inner, 0, "{", "}");
      const innerBody = optTitle !== null ? inner.slice(bodyStart) : inner;
      blocks.push({
        type: "example",
        title: optTitle ? inlineNodesToPlain(latexToInlineNodes(optTitle)) : "Ejemplo resuelto",
        blocks: parseTextOrLatexBlocks(innerBody),
      });
    } else {
      const variant = envName as CalloutVariant;
      const [optTitle, bodyStart] = inner.trimStart().startsWith("[")
        ? readBraced(inner, 0, "[", "]")
        : [null, 0];
      const innerBody = optTitle !== null ? inner.slice(bodyStart) : inner;
      blocks.push({
        type: "callout",
        variant,
        title: optTitle ? inlineNodesToPlain(latexToInlineNodes(optTitle)) : CALLOUT_DEFAULTS[variant],
        blocks: parseTextOrLatexBlocks(innerBody),
      });
    }

    pos = endPos;
    tokenRx.lastIndex = pos;
  }

  if (pos < text.length) {
    pushPlainParagraphs(text.slice(pos));
  }
  return blocks;
}

export function normalizeOptions(rawOptions: unknown, questionType: QuestionType): QuestionOption[] {
  if (questionType === "open_ended") return [];

  const letters = ["A", "B", "C", "D", "E"];
  if (Array.isArray(rawOptions) && rawOptions.length > 0) {
    const out: QuestionOption[] = [];
    for (let i = 0; i < Math.min(rawOptions.length, 5); i += 1) {
      const item = rawOptions[i];
      if (typeof item === "string") {
        out.push({ key: letters[i], content: latexToInlineNodes(item) });
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const key =
          typeof obj.key === "string" && /^[A-Ea-e]$/.test(obj.key.trim())
            ? obj.key.trim().toUpperCase()
            : letters[i];
        if (Array.isArray(obj.content) && obj.content.length > 0) {
          out.push({ key, content: obj.content as InlineNode[] });
        } else {
          const txt = String(obj.latex ?? obj.text ?? obj.label ?? obj.value ?? "").trim();
          out.push({ key, content: latexToInlineNodes(txt) });
        }
      }
    }
    if (out.length > 0) return out;
  }

  if (rawOptions && typeof rawOptions === "object" && !Array.isArray(rawOptions)) {
    const rec = rawOptions as Record<string, unknown>;
    const out: QuestionOption[] = [];
    for (const k of letters) {
      const val = rec[k] ?? rec[k.toLowerCase()];
      if (typeof val === "string" && val.trim()) {
        out.push({ key: k, content: latexToInlineNodes(val.trim()) });
      }
    }
    if (out.length > 0) return out;
  }

  if (questionType === "data_sufficiency") {
    return DATA_SUFFICIENCY_OPTIONS;
  }
  return [];
}

export interface NormalizedExerciseInput {
  id?: string;
  moduleId: string | null;
  trackId: string;
  axisId: string;
  oaCodes: string[];
  skill: string;
  questionType: QuestionType;
  difficulty: ExerciseDifficulty;
  questionNumber: number | null;
  sectionLabel: string;
  promptLatex: string;
  promptBlocks: ContentBlock[];
  options: QuestionOption[];
  correctAnswer: string | null;
  solutionSummaryLatex: string;
  solutionBlocks: ContentBlock[];
  distractorErrors: Record<string, string>;
  tags: string[];
  sourceOrigin: ExerciseSourceOrigin;
  sourceLabel: string;
  parentExerciseId: string | null;
  status: ExerciseStatus;
  verifiedByPython: boolean;
  searchText: string;
}

export interface IngestDefaults {
  trackId?: string;
  axisId?: string;
  moduleId?: string | null;
  oaCodes?: string[];
  skill?: string;
  difficulty?: ExerciseDifficulty;
  status?: ExerciseStatus;
  sourceOrigin?: ExerciseSourceOrigin;
  verifiedByPython?: boolean;
}

export function buildNormalizedExercise(
  raw: Record<string, unknown>,
  defaults: IngestDefaults = {},
): NormalizedExerciseInput {
  const trackId = String(raw.trackId ?? raw.track_id ?? defaults.trackId ?? "paes-m1").trim();
  const axisId = String(raw.axisId ?? raw.axis_id ?? defaults.axisId ?? "numeros").trim();
  const rawModule = raw.moduleId ?? raw.module_id ?? defaults.moduleId ?? null;
  const moduleId = typeof rawModule === "string" && rawModule.trim() ? rawModule.trim() : null;

  const rawOas = raw.oaCodes ?? raw.oas ?? safeJsonParse(raw.oa_codes_json, defaults.oaCodes ?? []);
  const oaCodes = Array.isArray(rawOas)
    ? rawOas.map((x) => String(x).trim()).filter(Boolean)
    : (defaults.oaCodes ?? []);

  const skill = normalizeSkill(String(raw.skill ?? defaults.skill ?? "Resolver problemas"));

  const rawQType = String(raw.questionType ?? raw.question_type ?? "multiple_choice").trim();
  const questionType: QuestionType = (
    ["multiple_choice", "data_sufficiency", "graph_choice", "open_ended"] as const
  ).includes(rawQType as QuestionType)
    ? (rawQType as QuestionType)
    : "multiple_choice";

  const rawDiff = String(raw.difficulty ?? defaults.difficulty ?? "media").trim().toLowerCase();
  const difficulty: ExerciseDifficulty = (["basica", "media", "alta"] as const).includes(
    rawDiff as ExerciseDifficulty,
  )
    ? (rawDiff as ExerciseDifficulty)
    : "media";

  const qNumVal = raw.questionNumber ?? raw.question_number ?? raw.number;
  const questionNumber =
    typeof qNumVal === "number" && Number.isFinite(qNumVal)
      ? Math.trunc(qNumVal)
      : typeof qNumVal === "string" && /^\d+$/.test(qNumVal.trim())
        ? Number(qNumVal.trim())
        : null;

  const sectionLabel = String(raw.sectionLabel ?? raw.section_label ?? raw.section ?? "").trim();

  const rawPromptBlocks = Array.isArray(raw.promptBlocks)
    ? (raw.promptBlocks as ContentBlock[])
    : safeJsonParse<ContentBlock[]>(raw.prompt_blocks_json, []);
  let promptLatex = String(raw.promptLatex ?? raw.prompt_latex ?? raw.prompt ?? "").trim();
  let promptBlocks = rawPromptBlocks;

  if (promptBlocks.length === 0 && promptLatex) {
    promptBlocks = parseTextOrLatexBlocks(promptLatex);
  } else if (!promptLatex && promptBlocks.length > 0) {
    promptLatex = blocksToLatex(promptBlocks);
  }

  const options = normalizeOptions(
    raw.options ?? safeJsonParse(raw.options_json, []),
    questionType,
  );

  const rawAns = raw.correctAnswer ?? raw.correct_answer ?? null;
  let correctAnswer: string | null = null;
  if (typeof rawAns === "string" && rawAns.trim()) {
    const cleanAns = rawAns.trim().toUpperCase();
    correctAnswer = /^[A-E]$/.test(cleanAns) ? cleanAns : rawAns.trim();
  }

  const rawSolBlocks = Array.isArray(raw.solutionBlocks)
    ? (raw.solutionBlocks as ContentBlock[])
    : safeJsonParse<ContentBlock[]>(raw.solution_blocks_json, []);
  let solutionSummaryLatex = String(
    raw.solutionSummaryLatex ??
      raw.solution_summary_latex ??
      raw.solutionLatex ??
      raw.solution ??
      (Array.isArray(raw.solutionSummary)
        ? inlineNodesToLatex(raw.solutionSummary as InlineNode[])
        : ""),
  ).trim();
  let solutionBlocks = rawSolBlocks;

  if (solutionBlocks.length === 0 && solutionSummaryLatex) {
    solutionBlocks = parseTextOrLatexBlocks(solutionSummaryLatex);
  } else if (!solutionSummaryLatex && solutionBlocks.length > 0) {
    solutionSummaryLatex = blocksToLatex(solutionBlocks);
  }

  const rawDistractors =
    raw.distractorErrors ?? safeJsonParse<Record<string, string>>(raw.distractor_errors_json, {});
  const distractorErrors: Record<string, string> = {};
  if (rawDistractors && typeof rawDistractors === "object" && !Array.isArray(rawDistractors)) {
    for (const [k, v] of Object.entries(rawDistractors as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) distractorErrors[k.trim().toUpperCase()] = v.trim();
    }
  }

  const rawTags = raw.tags ?? safeJsonParse<string[]>(raw.tags_json, []);
  const tagsSet = new Set<string>([
    trackId,
    axisId,
    skill,
    questionType,
    ...oaCodes,
    ...(Array.isArray(rawTags) ? rawTags.map((t) => String(t).trim()) : []),
  ]);
  const tags = Array.from(tagsSet).filter(Boolean);

  const rawOrigin = String(
    raw.sourceOrigin ?? raw.source_origin ?? defaults.sourceOrigin ?? "admin_manual",
  ).trim();
  const sourceOrigin: ExerciseSourceOrigin = (
    ["seed", "admin_manual", "ingested", "ai_isomorphic", "agent_verified"] as const
  ).includes(rawOrigin as ExerciseSourceOrigin)
    ? (rawOrigin as ExerciseSourceOrigin)
    : "admin_manual";

  const sourceLabel = String(raw.sourceLabel ?? raw.source_label ?? raw.source ?? raw.rawMeta ?? "").trim();

  const rawParent = raw.parentExerciseId ?? raw.parent_exercise_id ?? null;
  const parentExerciseId = typeof rawParent === "string" && rawParent.trim() ? rawParent.trim() : null;

  const rawStatus = String(raw.status ?? defaults.status ?? "draft").trim();
  const status: ExerciseStatus = (["draft", "published", "archived"] as const).includes(
    rawStatus as ExerciseStatus,
  )
    ? (rawStatus as ExerciseStatus)
    : "draft";

  const verifiedByPython = Boolean(
    raw.verifiedByPython ??
      (raw.verified_by_python === 1 || raw.verified_by_python === true) ??
      defaults.verifiedByPython ??
      false,
  );

  const optionsPlain = options.map((o) => `${o.key}) ${inlineNodesToPlain(o.content)}`).join(" ");
  const searchText = normalizeSearchText([
    typeof raw.id === "string" ? raw.id : "",
    moduleId,
    trackId,
    axisId,
    oaCodes.join(" "),
    skill,
    sectionLabel,
    promptLatex,
    optionsPlain,
    solutionSummaryLatex,
    tags.join(" "),
    sourceLabel,
  ]);

  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : undefined,
    moduleId,
    trackId,
    axisId,
    oaCodes,
    skill,
    questionType,
    difficulty,
    questionNumber,
    sectionLabel,
    promptLatex,
    promptBlocks,
    options,
    correctAnswer,
    solutionSummaryLatex,
    solutionBlocks,
    distractorErrors,
    tags,
    sourceOrigin,
    sourceLabel,
    parentExerciseId,
    status,
    verifiedByPython,
    searchText,
  };
}

export function mapExerciseRow(row: Record<string, unknown>): ExerciseRecord {
  const questionType = (row.question_type as QuestionType) || "multiple_choice";
  const promptLatex = String(row.prompt_latex ?? "");
  const parsedPromptBlocks = safeJsonParse<ContentBlock[]>(row.prompt_blocks_json, []);
  const promptBlocks =
    parsedPromptBlocks.length > 0
      ? parsedPromptBlocks
      : promptLatex
        ? parseTextOrLatexBlocks(promptLatex)
        : [];

  const options = normalizeOptions(safeJsonParse(row.options_json, []), questionType);
  const solutionSummaryLatex = String(row.solution_summary_latex ?? "");
  const parsedSolBlocks = safeJsonParse<ContentBlock[]>(row.solution_blocks_json, []);
  const solutionBlocks =
    parsedSolBlocks.length > 0
      ? parsedSolBlocks
      : solutionSummaryLatex
        ? parseTextOrLatexBlocks(solutionSummaryLatex)
        : [];

  return {
    id: String(row.id),
    moduleId: row.module_id ? String(row.module_id) : null,
    trackId: String(row.track_id ?? "paes-m1"),
    axisId: String(row.axis_id ?? "numeros"),
    oaCodes: safeJsonParse<string[]>(row.oa_codes_json, []),
    skill: String(row.skill ?? "Resolver problemas"),
    questionType,
    difficulty: (row.difficulty as ExerciseDifficulty) || "media",
    questionNumber:
      row.question_number !== null && row.question_number !== undefined
        ? Number(row.question_number)
        : null,
    sectionLabel: String(row.section_label ?? ""),
    promptLatex,
    promptBlocks,
    options,
    correctAnswer:
      row.correct_answer !== null && row.correct_answer !== undefined
        ? String(row.correct_answer)
        : null,
    solutionSummaryLatex,
    solutionBlocks,
    distractorErrors: safeJsonParse<Record<string, string>>(row.distractor_errors_json, {}),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    sourceOrigin: (row.source_origin as ExerciseSourceOrigin) || "seed",
    sourceLabel: String(row.source_label ?? ""),
    parentExerciseId: row.parent_exercise_id ? String(row.parent_exercise_id) : null,
    status: (row.status as ExerciseStatus) || "published",
    verifiedByPython: Number(row.verified_by_python) === 1,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export function exerciseRecordToQuestionItem(ex: ExerciseRecord, indexZeroBased: number): QuestionItem {
  const summaryNodes: InlineNode[] = ex.solutionSummaryLatex
    ? latexToInlineNodes(ex.solutionSummaryLatex)
    : ex.correctAnswer
      ? [{ type: "text", value: ex.correctAnswer }]
      : [];

  return {
    number: ex.questionNumber ?? indexZeroBased + 1,
    section: ex.sectionLabel || "",
    rawMeta: ex.sourceLabel || `${ex.skill} | ${ex.difficulty}`,
    questionType: ex.questionType,
    promptBlocks: ex.promptBlocks.length > 0 ? ex.promptBlocks : parseTextOrLatexBlocks(ex.promptLatex),
    options: ex.options,
    correctAnswer: ex.correctAnswer,
    solutionSummary: summaryNodes,
    skill: ex.skill || "Resolver problemas",
    skillDetail: ex.skill || "Resolver problemas",
    source:
      ex.sourceLabel ||
      (ex.sourceOrigin === "ai_isomorphic" ? "Variante isomórfica Paidago" : "Banco Paidago"),
    solutionBlocks: ex.solutionBlocks,
  };
}

export function parseJsonExercises(
  content: string,
  defaults: IngestDefaults,
): NormalizedExerciseInput[] {
  const parsed = JSON.parse(content) as unknown;
  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.exercises)) list = obj.exercises;
    else if (Array.isArray(obj.questions)) list = obj.questions;
    else if (Array.isArray(obj.items)) list = obj.items;
    else list = [obj];
  }
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) =>
      buildNormalizedExercise(item, {
        ...defaults,
        sourceOrigin: defaults.sourceOrigin ?? "ingested",
      }),
    )
    .filter((ex) => ex.promptLatex.trim().length > 0 || ex.promptBlocks.length > 0);
}

export function parseLatexExercises(
  rawTex: string,
  defaults: IngestDefaults,
): NormalizedExerciseInput[] {
  const cleaned = stripLatexComments(rawTex);
  const docMatch = cleaned.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = docMatch ? docMatch[1] : cleaned;

  // 1. Parse optional \begin{solucion}{num}{ans} blocks
  const solMap = new Map<
    number,
    { answer: string | null; skill: string; source: string; bodyLatex: string }
  >();
  const solRx = /\\begin\{(solucionMdos|solucion)\}/g;
  let sm: RegExpExecArray | null;
  while ((sm = solRx.exec(body)) !== null) {
    const envS = sm[1];
    const [numRaw, p1] = readBraced(body, sm.index + sm[0].length);
    const [ansRaw, p2] = readBraced(body, p1);
    const [innerRaw, endPos] = findEnvEnd(body, p2, envS);
    solRx.lastIndex = endPos;

    const qNum = Number((numRaw || "").replace(/\D+/g, "")) || 0;
    let solInner = innerRaw;
    let skill = "";
    let source = "";
    const metaM = solInner.match(/\\metadatosol\b/);
    if (metaM && metaM.index !== undefined) {
      const [skRaw, mp1] = readBraced(solInner, metaM.index + metaM[0].length);
      const [srcRaw, mp2] = readBraced(solInner, mp1);
      skill = skRaw ? inlineNodesToPlain(latexToInlineNodes(skRaw)).trim() : "";
      source = srcRaw ? inlineNodesToPlain(latexToInlineNodes(srcRaw)).trim() : "";
      solInner = `${solInner.slice(0, metaM.index)} ${solInner.slice(mp2)}`.trim();
    }
    const cleanAns = ansRaw ? inlineNodesToPlain(latexToInlineNodes(ansRaw)).trim().toUpperCase() : "";
    solMap.set(qNum, {
      answer: /^[A-E]$/.test(cleanAns) ? cleanAns : cleanAns || null,
      skill,
      source,
      bodyLatex: solInner.trim(),
    });
  }

  // 2. Track \seccion headers
  const sections: Array<{ pos: number; title: string }> = [];
  const secRx = /\\seccion(?:Muno|Mdos)?\b/g;
  let secm: RegExpExecArray | null;
  while ((secm = secRx.exec(body)) !== null) {
    const [stitle] = readBraced(body, secm.index + secm[0].length);
    sections.push({
      pos: secm.index,
      title: stitle ? inlineNodesToPlain(latexToInlineNodes(stitle)).trim() : "",
    });
  }

  // 3. Find \pregunta{num}{meta} macros
  const qRx = /\\pregunta(?:Mdos)?\b/g;
  const qMatches: Array<{ index: number; end: number }> = [];
  let qm: RegExpExecArray | null;
  while ((qm = qRx.exec(body)) !== null) {
    qMatches.push({ index: qm.index, end: qm.index + qm[0].length });
  }

  if (qMatches.length === 0) {
    // Fallback if plain LaTeX without \pregunta macro was pasted
    return parseMarkdownOrTextExercises(body, defaults);
  }

  // Cut body before first \begin{solucion} so solution blocks aren't appended to the last question prompt
  const firstSolIdx = body.search(/\\begin\{(?:solucionMdos|solucion)\}/);
  const questionsEndLimit = firstSolIdx !== -1 ? firstSolIdx : body.length;

  const out: NormalizedExerciseInput[] = [];
  for (let idx = 0; idx < qMatches.length; idx += 1) {
    const cur = qMatches[idx];
    if (cur.index >= questionsEndLimit) break;
    const [numRaw, p1] = readBraced(body, cur.end);
    const [metaRaw, p2] = readBraced(body, p1);
    const nextStart =
      idx + 1 < qMatches.length
        ? Math.min(qMatches[idx + 1].index, questionsEndLimit)
        : questionsEndLimit;
    let chunk = body.slice(p2, nextStart);
    const nextSecInChunk = chunk.search(/\\seccion(?:Muno|Mdos)?\b/);
    if (nextSecInChunk !== -1) {
      chunk = chunk.slice(0, nextSecInChunk);
    }

    let sectionLabel = "";
    for (const sec of sections) {
      if (sec.pos < cur.index) sectionLabel = sec.title;
    }

    const qNum = Number((numRaw || "").replace(/\D+/g, "")) || idx + 1;
    const rawMeta = metaRaw ? inlineNodesToPlain(latexToInlineNodes(metaRaw)).trim() : "";

    let questionType: QuestionType = "open_ended";
    let options: QuestionOption[] = [];
    let promptLatex = chunk.trim();

    if (chunk.includes("\\opcionesSuficiencia")) {
      questionType = "data_sufficiency";
      options = DATA_SUFFICIENCY_OPTIONS;
      promptLatex = chunk.replace(/\\opcionesSuficiencia/g, "").trim();
    } else {
      const optM = chunk.match(/\\begin\{(opcionescols|opciones)\}/);
      if (optM && optM.index !== undefined) {
        const envO = optM[1];
        let oStart = optM.index + optM[0].length;
        if (envO === "opcionescols" && chunk.slice(oStart).trimStart().startsWith("[")) {
          const [, afterOpt] = readBraced(chunk, oStart, "[", "]");
          oStart = afterOpt;
        }
        const [oInner, oEnd] = findEnvEnd(chunk, oStart, envO);
        const items = splitTopLevelLatexItems(oInner);
        const letters = ["A", "B", "C", "D", "E"];
        options = items.slice(0, 5).map((it, oi) => ({
          key: letters[oi],
          content: latexToInlineNodes(it),
        }));
        questionType = "multiple_choice";
        promptLatex = `${chunk.slice(0, optM.index)}\n${chunk.slice(oEnd)}`.trim();
      }
    }

    // Inline key annotation inside chunk if no separate \begin{solucion} block exists (e.g. \respuesta{B})
    let inlineAnswer: string | null = null;
    const ansCmdM = promptLatex.match(/\\(?:respuesta|clave)\{([A-Ea-e])\}/);
    if (ansCmdM) {
      inlineAnswer = ansCmdM[1].toUpperCase();
      promptLatex = promptLatex.replace(ansCmdM[0], "").trim();
    }

    const sol = solMap.get(qNum);
    const skill = normalizeSkill(sol?.skill || rawMeta || defaults.skill);
    const correctAnswer = sol?.answer ?? inlineAnswer;

    out.push(
      buildNormalizedExercise(
        {
          questionNumber: qNum,
          sectionLabel,
          questionType,
          promptLatex,
          options,
          correctAnswer,
          solutionSummaryLatex: sol?.bodyLatex || "",
          skill,
          sourceLabel: sol?.source || rawMeta,
        },
        {
          ...defaults,
          sourceOrigin: defaults.sourceOrigin ?? "ingested",
        },
      ),
    );
  }

  return out.filter((ex) => ex.promptLatex.length > 0);
}

export function parseMarkdownOrTextExercises(
  rawText: string,
  defaults: IngestDefaults,
): NormalizedExerciseInput[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Split by question headings or numbered blocks ("### Pregunta 1", "## 1.", "1.", "1)", "---")
  const splitRx =
    /(?:^|\n)(?=(?:#{1,4}\s*(?:Pregunta|Ejercicio|Ítem|Item)\s*\d+|(?:Pregunta|Ejercicio)\s+\d+\s*[:.)]|\d{1,3}\s*[.)]\s+\S))/gi;
  let chunks = normalized
    .split(splitRx)
    .map((c) => c.trim())
    .filter(Boolean);

  if (chunks.length <= 1 && /\n---+\n/.test(normalized)) {
    chunks = normalized
      .split(/\n---+\n/)
      .map((c) => c.trim())
      .filter(Boolean);
  }

  const out: NormalizedExerciseInput[] = [];
  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunk = chunks[idx];
    const lines = chunk.split("\n");
    let questionNumber: number | null = idx + 1;

    // Strip leading question header / number
    if (lines.length > 0) {
      const hMatch = lines[0].match(
        /^(?:#{1,4}\s*)?(?:(?:Pregunta|Ejercicio|Ítem|Item)\s*(\d+)\s*[:.)-]?\s*(.*)|(\d{1,3})\s*[.)]\s+(.*))$/i,
      );
      if (hMatch) {
        const numStr = hMatch[1] || hMatch[3];
        if (numStr) questionNumber = Number(numStr);
        const remainder = (hMatch[2] ?? hMatch[4] ?? "").trim();
        if (remainder) lines[0] = remainder;
        else lines.shift();
      }
    }

    const promptLines: string[] = [];
    const optionsRaw: Array<{ key: string; text: string }> = [];
    const solutionLines: string[] = [];
    let correctAnswer: string | null = null;
    let skill = defaults.skill || "Resolver problemas";
    const oaCodes = [...(defaults.oaCodes || [])];
    let inSolution = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inSolution) solutionLines.push("");
        else if (optionsRaw.length === 0) promptLines.push("");
        continue;
      }

      const ansM = line.match(
        /^(?:\*\*)?(?:Respuesta(?:\s+correcta)?|Clave|Alternativa(?:\s+correcta)?|Correcta)(?:\*\*)?\s*[:=-]\s*\**([A-Ea-e])\**\b(.*)$/i,
      );
      if (ansM) {
        correctAnswer = ansM[1].toUpperCase();
        const extra = ansM[2].replace(/^[\s.:;-]+/, "").trim();
        if (extra) solutionLines.push(extra);
        inSolution = true;
        continue;
      }

      const solM = line.match(/^(?:\*\*)?(?:Solución|Solucion|Explicación|Explicacion|Desarrollo)(?:\*\*)?\s*[:=-]\s*(.*)$/i);
      if (solM) {
        inSolution = true;
        if (solM[1].trim()) solutionLines.push(solM[1].trim());
        continue;
      }

      const skillM = line.match(/^(?:\*\*)?Habilidad(?:\*\*)?\s*[:=-]\s*(.+)$/i);
      if (skillM) {
        skill = normalizeSkill(skillM[1]);
        continue;
      }

      const oaM = line.match(/^(?:\*\*)?OA(?:\*\*)?\s*[:=-]\s*(.+)$/i);
      if (oaM) {
        for (const code of oaM[1].split(/[,;]/)) {
          const clean = code.trim();
          if (clean && !oaCodes.includes(clean)) oaCodes.push(clean);
        }
        continue;
      }

      if (!inSolution) {
        const optM = line.match(/^(?:[-*]\s*)?(?:\(([A-Ea-e])\)|([A-Ea-e])[.)])\s+(.+)$/);
        if (optM) {
          const key = (optM[1] || optM[2]).toUpperCase();
          optionsRaw.push({ key, text: optM[3].trim() });
          continue;
        }
      }

      if (inSolution) {
        solutionLines.push(rawLine);
      } else if (optionsRaw.length > 0) {
        optionsRaw[optionsRaw.length - 1].text += ` ${line}`;
      } else {
        promptLines.push(rawLine);
      }
    }

    const promptLatex = promptLines.join("\n").trim();
    if (!promptLatex) continue;

    const isDataSufficiency =
      optionsRaw.some((o) => /por s[ií] sola/i.test(o.text)) ||
      (optionsRaw.length === 5 && /\(1\)/.test(promptLatex) && /\(2\)/.test(promptLatex));

    const questionType: QuestionType = isDataSufficiency
      ? "data_sufficiency"
      : optionsRaw.length >= 2
        ? "multiple_choice"
        : "open_ended";

    out.push(
      buildNormalizedExercise(
        {
          questionNumber,
          questionType,
          promptLatex,
          options: optionsRaw,
          correctAnswer,
          solutionSummaryLatex: solutionLines.join("\n").trim(),
          skill,
          oaCodes,
        },
        {
          ...defaults,
          sourceOrigin: defaults.sourceOrigin ?? "ingested",
        },
      ),
    );
  }

  return out;
}
