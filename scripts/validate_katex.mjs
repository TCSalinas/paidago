#!/usr/bin/env node
/**
 * Valida con KaTeX (throwOnError: true) el 100% de las expresiones matemáticas
 * generadas en web/public/content/modules/*.json.
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MODULES_DIR = path.join(ROOT, "web", "public", "content", "modules");

const require = createRequire(import.meta.url);
let katex;
try {
  katex = require(path.join(ROOT, "web", "node_modules", "katex"));
} catch {
  try {
    katex = require("katex");
  } catch {
    console.error("❌ KaTeX no encontrado. Ejecuta primero `npm install` en la raíz o `web/`.");
    process.exit(1);
  }
}

export const KATEX_MACROS = {
  "\\sen": "\\operatorname{sen}",
  "\\R": "\\mathbb{R}",
  "\\Z": "\\mathbb{Z}",
  "\\Q": "\\mathbb{Q}",
  "\\N": "\\mathbb{N}",
  "\\I": "\\mathbb{I}",
  "\\arco": "\\widehat{#1}",
  "\\seg": "\\overline{#1}",
  "\\recta": "\\overleftrightarrow{#1}",
  "\\ang": "\\measuredangle #1",
};

let checked = 0;
const errors = [];

function checkExpr(tex, displayMode, ctx) {
  checked += 1;
  try {
    katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      strict: "ignore",
      trust: false,
      macros: { ...KATEX_MACROS },
    });
  } catch (err) {
    errors.push({ ctx, displayMode, tex, message: String(err?.message || err) });
  }
}

function walkInline(nodes, ctx) {
  if (!Array.isArray(nodes)) return;
  for (const nd of nodes) {
    if (!nd || typeof nd !== "object") continue;
    if (nd.type === "math_inline") checkExpr(nd.tex, false, ctx);
    if (Array.isArray(nd.children)) walkInline(nd.children, ctx);
  }
}

function walkBlocks(blocks, ctx) {
  if (!Array.isArray(blocks)) return;
  for (const b of blocks) {
    if (!b || typeof b !== "object") continue;
    if (b.type === "math_display") {
      checkExpr(b.tex, true, ctx);
    } else if (b.type === "paragraph") {
      walkInline(b.content, ctx);
    } else if (b.type === "callout" || b.type === "example") {
      walkBlocks(b.blocks, ctx);
    } else if (b.type === "list") {
      for (const item of b.items || []) walkBlocks(item, ctx);
    } else if (b.type === "table") {
      for (const h of b.headers || []) walkInline(h.content, ctx);
      for (const row of b.rows || []) {
        for (const c of row) walkInline(c.content, ctx);
      }
    }
  }
}

if (!fs.existsSync(MODULES_DIR)) {
  console.error(`❌ No existe ${MODULES_DIR}. Ejecuta primero python3 scripts/build_content.py`);
  process.exit(1);
}

const files = fs.readdirSync(MODULES_DIR).filter((f) => f.endsWith(".json")).sort();
for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(MODULES_DIR, file), "utf-8"));
  if (data.lesson) {
    walkBlocks(data.lesson.introBlocks, `${file}:lesson.intro`);
    for (const sec of data.lesson.sections || []) {
      walkBlocks(sec.blocks, `${file}:lesson.${sec.id}`);
    }
  }
  if (data.practice) {
    walkBlocks(data.practice.introBlocks, `${file}:practice.intro`);
    for (const q of data.practice.questions || []) {
      const qctx = `${file}:Q${q.number}`;
      walkBlocks(q.promptBlocks, `${qctx}.prompt`);
      for (const opt of q.options || []) walkInline(opt.content, `${qctx}.opt.${opt.key}`);
      walkInline(q.solutionSummary, `${qctx}.solSummary`);
      walkBlocks(q.solutionBlocks, `${qctx}.solution`);
    }
  }
}

if (errors.length > 0) {
  console.error(`❌ KaTeX validation FAILED: ${errors.length} error(s) out of ${checked} expressions:`);
  for (const e of errors.slice(0, 25)) {
    console.error(`  - [${e.ctx}] (${e.displayMode ? "display" : "inline"}): ${e.message}\n    TeX: ${e.tex}`);
  }
  if (errors.length > 25) console.error(`  ... y ${errors.length - 25} errores más.`);
  process.exit(1);
}

console.log(`✅ KaTeX strict validation OK: ${checked} expressions across ${files.length} modules with 0 errors.`);
