import { z } from "zod";
import type {
  Env,
  ExerciseDifficulty,
  ExerciseRecord,
} from "../types";
import {
  buildNormalizedExercise,
  type IngestDefaults,
  type NormalizedExerciseInput,
  stripAccents,
} from "./exerciseParser";

const SPANISH_STOPWORDS = new Set([
  "de", "la", "el", "en", "y", "a", "los", "del", "se", "las", "por", "un", "para",
  "con", "no", "una", "su", "al", "lo", "como", "mas", "pero", "sus", "le", "ya",
  "o", "este", "si", "porque", "esta", "entre", "cuando", "muy", "sin", "sobre",
  "tambien", "me", "hasta", "hay", "donde", "quien", "desde", "todo", "nos", "durante",
  "todos", "uno", "les", "ni", "contra", "otros", "ese", "eso", "ante", "ellos", "e",
  "esto", "mi", "antes", "algunos", "que", "unos", "yo", "otro", "otras", "otra",
  "cual", "cuales", "cuanto", "cuantos", "siguiente", "siguientes", "valor", "figura",
  "adjunta", "considera", "determina", "calcula", "respectivamente", "entonces", "es",
  "son", "sea", "sean", "tiene", "tienen", "cada", "puede", "pueden",
]);

const DIFFICULTY_RANK: Record<ExerciseDifficulty, number> = {
  basica: 0,
  media: 1,
  alta: 2,
};

export interface SimilarExerciseMatch extends ExerciseRecord {
  score: number;
  similarityScore: number;
  reasons: string[];
}

export function tokenizeExercise(ex: Pick<ExerciseRecord, "promptLatex" | "tags" | "oaCodes" | "sectionLabel">): Set<string> {
  const raw = stripAccents(
    `${ex.tags.join(" ")} ${ex.oaCodes.join(" ")} ${ex.sectionLabel} ${ex.promptLatex}`.toLowerCase(),
  );
  const rawTokens = raw.match(/[a-z]{3,}|\\[a-z]{2,}/g) || [];
  const tokens = new Set<string>();
  for (const tok of rawTokens) {
    const clean = tok.replace(/^\\/, "");
    if (clean.length >= 3 && !SPANISH_STOPWORDS.has(clean)) {
      tokens.add(clean);
    }
  }
  return tokens;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

export function findSimilarExercises(
  target: ExerciseRecord,
  candidates: ExerciseRecord[],
  limit = 8,
): SimilarExerciseMatch[] {
  const targetOas = new Set(target.oaCodes.map((s) => s.trim().toUpperCase()).filter(Boolean));
  const targetTokens = tokenizeExercise(target);
  const targetDiff = DIFFICULTY_RANK[target.difficulty] ?? 1;

  const scored: SimilarExerciseMatch[] = [];
  for (const cand of candidates) {
    if (cand.id === target.id) continue;
    let pts = 0;
    const reasons: string[] = [];

    // 1. Shared OA codes (up to 35 pts)
    const candOas = new Set(cand.oaCodes.map((s) => s.trim().toUpperCase()).filter(Boolean));
    const sharedOas: string[] = [];
    for (const oa of targetOas) {
      if (candOas.has(oa)) sharedOas.push(oa);
    }
    if (sharedOas.length > 0) {
      const oaUnion = targetOas.size + candOas.size - sharedOas.length;
      pts += 15 + 20 * (sharedOas.length / Math.max(1, oaUnion));
      reasons.push(`OA compartido (${sharedOas.join(", ")})`);
    }

    // 2. Same axis / track / module (up to 22 pts)
    if (cand.axisId === target.axisId) {
      pts += 14;
      reasons.push(`Mismo eje (${cand.axisId})`);
    }
    if (cand.trackId === target.trackId) {
      pts += 5;
    }
    if (target.moduleId && cand.moduleId === target.moduleId) {
      pts += 3;
      reasons.push("Misma clase");
    }

    // 3. Same skill (13 pts)
    if (cand.skill.toLowerCase() === target.skill.toLowerCase()) {
      pts += 13;
      reasons.push(`Misma habilidad (${cand.skill})`);
    }

    // 4. Same question type (8 pts)
    if (cand.questionType === target.questionType) {
      pts += 8;
    }

    // 5. Nearby difficulty (up to 6 pts)
    const diffDist = Math.abs((DIFFICULTY_RANK[cand.difficulty] ?? 1) - targetDiff);
    if (diffDist === 0) {
      pts += 6;
      reasons.push(`Dificultad ${cand.difficulty}`);
    } else if (diffDist === 1) {
      pts += 3;
    }

    // 6. Jaccard token similarity on normalized tags + prompt (up to 20 pts)
    const jacc = jaccardSimilarity(targetTokens, tokenizeExercise(cand));
    if (jacc > 0) {
      pts += 20 * jacc;
      if (jacc >= 0.18) {
        reasons.push(`Similitud léxica/matemática (${Math.round(jacc * 100)}%)`);
      }
    }

    const score = Math.min(100, Math.round(pts * 10) / 10);
    if (score > 0) {
      scored.push({
        ...cand,
        score,
        similarityScore: score,
        reasons,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return scored.slice(0, Math.max(1, Math.min(limit, 25)));
}

export function buildAgentIsomorphicPrompt(
  target: ExerciseRecord,
  count: number,
  difficulty?: ExerciseDifficulty,
  instructions?: string,
): string {
  const targetDifficulty = difficulty || target.difficulty;
  const optionsText = target.options
    .map((o) => `  ${o.key}) ${o.content.map((n) => ("value" in n ? n.value : "tex" in n ? `$${n.tex}$` : "")).join("")}`)
    .join("\n");

  return [
    `Genera ${count} ejercicio(s) ORIGINAL(ES) e ISOMÓRFICO(S) para Paidago a partir de la estructura matemática de referencia:`,
    "",
    `- Curso/Ruta: ${target.trackId} | Eje: ${target.axisId} | Módulo: ${target.moduleId || "(general)"}`,
    `- OA MINEDUC: ${target.oaCodes.join(", ") || "(asignar código oficial MA1M/MA2M/FG-MATE)"}`,
    `- Habilidad DEMRE: ${target.skill} | Tipo: ${target.questionType} | Dificultad objetivo: ${targetDifficulty}`,
    instructions ? `- Instrucciones adicionales del profesor: ${instructions}` : null,
    "",
    "REFERENCIA ESTRUCTURAL (NO copiar ni parafrasear superficialmente; respetar propiedad intelectual DEMRE creando contexto, parámetros y valores nuevos):",
    target.promptLatex,
    optionsText,
    `Clave referencia: ${target.correctAnswer || "N/A"}`,
    "",
    "REGLAS OBLIGATORIAS DE CALIDAD PAIDAGO:",
    "1. Verifica todos los cálculos ejecutando Python antes de entregar el JSON.",
    "2. Comprueba que exista exactamente 1 alternativa correcta y que cada distractor represente un error conceptual plausible documentado en `distractorErrors`.",
    "3. Usa LaTeX limpio compatible con KaTeX (`$...$`, `$$...$$`, sin HTML crudo) y español cercano (\"tú\") para estudiantes de 14–18 años.",
    "4. Guarda el JSON resultante y ejecútalo con:",
    `   python3 scripts/exercise_bank_cli.py verify-json variantes.json`,
    `   python3 scripts/exercise_bank_cli.py ingest variantes.json --track ${target.trackId} --axis ${target.axisId}${target.moduleId ? ` --module ${target.moduleId}` : ""} --status draft`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

const geminiGeneratedItemSchema = z.object({
  promptLatex: z.string().min(5).max(8000),
  options: z
    .array(
      z.object({
        key: z.enum(["A", "B", "C", "D", "E"]),
        latex: z.string().min(1).max(2000),
      }),
    )
    .min(0)
    .max(5)
    .default([]),
  correctAnswer: z.enum(["A", "B", "C", "D", "E"]).nullable().optional(),
  solutionLatex: z.string().min(1).max(10000),
  skill: z.string().max(60).optional(),
  difficulty: z.enum(["basica", "media", "alta"]).optional(),
  oaCodes: z.array(z.string().max(60)).max(10).optional(),
  distractorErrors: z.record(z.string(), z.string()).optional(),
  tags: z.array(z.string().max(40)).max(15).optional(),
});

const geminiBatchResponseSchema = z.union([
  z.array(geminiGeneratedItemSchema).min(1).max(10),
  z.object({
    exercises: z.array(geminiGeneratedItemSchema).min(1).max(10),
  }),
]);

const DEMRE_GUARDRAIL_SYSTEM_PROMPT = `Eres un diseñador curricular experto en Matemática MINEDUC Chile y pruebas PAES (DEMRE) para la plataforma Paidago.
GUARDRAIL ESTRICTO DE PROPIEDAD INTELECTUAL DEMRE Y CALIDAD MATEMÁTICA:
1. PROHIBIDO reproducir textualmente o parafrasear superficialmente preguntas oficiales del DEMRE o material con derechos reservados. Debes extraer únicamente la estructura matemática subyacente, el Objetivo de Aprendizaje (OA) oficial MINEDUC y la habilidad, y redactar ítems 100% ORIGINALES e ISOMÓRFICOS (contexto, historia, nombres y valores numéricos completamente nuevos).
2. VERIFICACIÓN ARITMÉTICA Y ALGEBRAICA: Comprueba paso a paso que la alternativa marcada en correctAnswer coincida exactamente con el resultado matemático, y que TODOS los distractores sean matemáticamente falsos y provengan de errores conceptuales reales documentados en distractorErrors (ej. {"A": "Olvida invertir la fracción al dividir"}).
3. FORMATO LATEX KATEX: Escribe todas las expresiones matemáticas entre signos peso ($...$ para inline, $$...$$ para bloques), usando coma decimal chilena en modo matemático (0{,}75) y cero HTML crudo.
4. PEDAGOGÍA (14–18 años): Español cercano ("tú"), explicación paso a paso clara comenzando por la intuición ("Pensar primero").
Responde EXCLUSIVAMENTE con JSON válido con la forma: {"exercises": [{"promptLatex": "...", "options": [{"key": "A", "latex": "..."}, ...], "correctAnswer": "B", "solutionLatex": "...", "skill": "Resolver problemas", "difficulty": "media", "oaCodes": ["MA1M OA 01"], "distractorErrors": {"A": "...", "C": "...", "D": "..."}, "tags": ["..."]}]}`;

async function invokeGeminiJson(
  env: Env,
  parts: Array<Record<string, unknown>>,
): Promise<z.infer<typeof geminiGeneratedItemSchema>[]> {
  const apiKey = (env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY no configurada.");
  }
  const model = (env.GEMINI_MODEL || "gemini-2.5-flash").trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: DEMRE_GUARDRAIL_SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "user",
          parts,
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    throw new Error(`Gemini API respondió HTTP ${res.status}.`);
  }

  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawJsonText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!rawJsonText.trim()) {
    throw new Error("Gemini API devolvió una respuesta vacía.");
  }

  const cleanText = rawJsonText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const decoded = JSON.parse(cleanText) as unknown;
  const validated = geminiBatchResponseSchema.parse(decoded);
  return Array.isArray(validated) ? validated : validated.exercises;
}

export async function callGeminiGenerateSimilar(
  env: Env,
  target: ExerciseRecord,
  opts: {
    count: number;
    difficulty?: ExerciseDifficulty;
    instructions?: string;
  },
): Promise<NormalizedExerciseInput[]> {
  const targetDiff = opts.difficulty || target.difficulty;
  const expectedOptionCount =
    target.questionType === "data_sufficiency"
      ? 5
      : target.questionType === "open_ended"
        ? 0
        : Math.max(4, target.options.length || 4);

  const userPrompt = [
    `Diseña exactamente ${opts.count} variante(s) isomórfica(s) 100% original(es) en estado borrador.`,
    `Ruta: ${target.trackId} | Eje: ${target.axisId} | OA: ${target.oaCodes.join(", ") || "N/A"}`,
    `Habilidad: ${target.skill} | Tipo: ${target.questionType} | Dificultad solicitada: ${targetDiff}`,
    expectedOptionCount > 0
      ? `Cantidad de alternativas obligatoria: ${expectedOptionCount} (claves A..${expectedOptionCount === 5 ? "E" : "D"}).`
      : "Pregunta abierta sin alternativas.",
    opts.instructions ? `Instrucciones específicas: ${opts.instructions}` : "",
    "Estructura matemática de referencia (NO copiar contexto ni números):",
    target.promptLatex,
  ]
    .filter(Boolean)
    .join("\n");

  const items = await invokeGeminiJson(env, [{ text: userPrompt }]);

  return items.slice(0, opts.count).map((item) =>
    buildNormalizedExercise(
      {
        moduleId: target.moduleId,
        trackId: target.trackId,
        axisId: target.axisId,
        oaCodes: item.oaCodes?.length ? item.oaCodes : target.oaCodes,
        skill: item.skill || target.skill,
        questionType: target.questionType,
        difficulty: opts.difficulty || item.difficulty || target.difficulty,
        sectionLabel: target.sectionLabel,
        promptLatex: item.promptLatex,
        options: item.options,
        correctAnswer: item.correctAnswer ?? null,
        solutionSummaryLatex: item.solutionLatex,
        distractorErrors: item.distractorErrors ?? {},
        tags: item.tags ?? target.tags,
        sourceOrigin: "ai_isomorphic",
        sourceLabel: `Isomórfico de ${target.id}`,
        parentExerciseId: target.id,
        status: "draft",
        verifiedByPython: false,
      },
      {
        status: "draft",
        sourceOrigin: "ai_isomorphic",
      },
    ),
  );
}

export async function callGeminiMultimodalIngest(
  env: Env,
  opts: {
    inputFormat: "pdf" | "image";
    fileBase64?: string;
    mimeType?: string;
    content?: string;
    defaults: IngestDefaults;
  },
): Promise<NormalizedExerciseInput[]> {
  const defaultMime = opts.inputFormat === "pdf" ? "application/pdf" : "image/png";
  const mimeType = (opts.mimeType || defaultMime).trim();
  const parts: Array<Record<string, unknown>> = [
    {
      text: [
        "Analiza la estructura matemática de los ejercicios presentes en el documento/imagen adjunto.",
        "IMPORTANTE (Guardrail DEMRE): Si detectas preguntas oficiales DEMRE o con copyright, NO las copies textualmente; genera ejercicios 100% ORIGINALES e ISOMÓRFICOS que evalúen exactamente el mismo OA, concepto y habilidad con valores y contextos nuevos.",
        `Valores por defecto: trackId=${opts.defaults.trackId || "paes-m1"}, axisId=${opts.defaults.axisId || "numeros"}, difficulty=${opts.defaults.difficulty || "media"}.`,
        opts.content ? `Notas adicionales del profesor:\n${opts.content}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];

  if (opts.fileBase64 && opts.fileBase64.trim()) {
    const cleanB64 = opts.fileBase64.trim().replace(/^data:[^;]+;base64,/, "");
    parts.push({
      inlineData: {
        mimeType,
        data: cleanB64,
      },
    });
  } else if (!opts.content?.trim()) {
    throw new Error("Debes adjuntar fileBase64 o contenido para ingestar PDF/imagen.");
  }

  const items = await invokeGeminiJson(env, parts);
  return items.map((item) =>
    buildNormalizedExercise(
      {
        promptLatex: item.promptLatex,
        options: item.options,
        correctAnswer: item.correctAnswer ?? null,
        solutionSummaryLatex: item.solutionLatex,
        skill: item.skill || opts.defaults.skill,
        difficulty: item.difficulty || opts.defaults.difficulty || "media",
        oaCodes: item.oaCodes?.length ? item.oaCodes : opts.defaults.oaCodes,
        distractorErrors: item.distractorErrors ?? {},
        tags: item.tags ?? [],
        status: "draft",
        sourceOrigin: "ingested",
      },
      {
        ...opts.defaults,
        status: "draft",
        sourceOrigin: "ingested",
      },
    ),
  );
}
