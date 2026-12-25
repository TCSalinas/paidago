import { describe, expect, it, vi, afterEach } from "vitest";
import {
  isAdminUser,
  resolveApiUrl,
} from "./apiClient";
import {
  createCalloutBlock,
  createDataSufficiencyOptions,
  createExampleBlock,
  exportModuleToJson,
  exportModuleToLatex,
  parseBlocksFromText,
  parseInlineText,
  serializeBlocksToText,
  serializeInlineNodes,
  slugifySectionId,
} from "./blockText";
import type { ContentBlock, ModuleDetail } from "../types/content";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("blockText — conversor seguro bidireccional texto/LaTeX <-> AST", () => {
  it("convierte formato inline y matemática en nodos tipados sin perder contenido", () => {
    const input = "Si **x** es positivo, entonces $\\log_2(x) = 3$ y *además* `n = 8`.";
    const nodes = parseInlineText(input);

    expect(nodes.some((n) => n.type === "bold")).toBe(true);
    expect(nodes.some((n) => n.type === "math_inline" && n.tex === "\\log_2(x) = 3")).toBe(true);
    expect(nodes.some((n) => n.type === "italic")).toBe(true);
    expect(nodes.some((n) => n.type === "code" && n.value === "n = 8")).toBe(true);

    const roundtrip = serializeInlineNodes(nodes);
    expect(roundtrip).toBe(input);
  });

  it("mantiene HTML/XSS como texto plano literal sin crear nodos inseguros", () => {
    const malicious = '<script>alert("xss")</script> **ok** <img src=x onerror=alert(1)>';
    const nodes = parseInlineText(malicious);

    expect(nodes[0]).toEqual({
      type: "text",
      value: '<script>alert("xss")</script> ',
    });
    expect(nodes.every((n) => n.type !== ("html" as string))).toBe(true);
  });

  it("hace roundtrip de bloques completos (párrafo, subtítulo, fórmula, callout, ejemplo, lista)", () => {
    const blocks: ContentBlock[] = [
      { type: "subheading", title: "Propiedades básicas" },
      { type: "paragraph", content: parseInlineText("Calcula $2^3 + 1$ con calma.") },
      { type: "math_display", tex: "a^2 + b^2 = c^2" },
      createCalloutBlock(
        "ojoerror",
        "Trampa típica",
        "No distribuyas el exponente en una suma.",
      ),
      createExampleBlock("Ejemplo 1", "Simplifica $\\sqrt{18} = 3\\sqrt{2}$."),
      {
        type: "list",
        ordered: false,
        listStyle: "bullet",
        items: [
          [{ type: "paragraph", content: parseInlineText("Paso uno") }],
          [{ type: "paragraph", content: parseInlineText("Paso dos") }],
        ],
      },
    ];

    const serialized = serializeBlocksToText(blocks);
    const parsed = parseBlocksFromText(serialized);

    expect(parsed).toHaveLength(6);
    expect(parsed[0]).toEqual({ type: "subheading", title: "Propiedades básicas" });
    expect(parsed[2]).toEqual({ type: "math_display", tex: "a^2 + b^2 = c^2" });
    expect(parsed[3].type).toBe("callout");
    if (parsed[3].type === "callout") {
      expect(parsed[3].variant).toBe("ojoerror");
      expect(parsed[3].title).toBe("Trampa típica");
    }
    expect(parsed[4].type).toBe("example");
    expect(parsed[5].type).toBe("list");
  });

  it("soporta entornos LaTeX Paidago (\\begin{definicion}, \\begin{ejemplo})", () => {
    const latex = [
      "\\begin{definicion}[Razón]",
      "Una razón compara dos cantidades $a$ y $b$.",
      "\\end{definicion}",
      "",
      "\\begin{ejemplo}[Cálculo directo]",
      "Si $a=4$ y $b=2$, entonces $a/b = 2$.",
      "\\end{ejemplo}",
    ].join("\n");

    const blocks = parseBlocksFromText(latex);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].type).toBe("callout");
    expect(blocks[1].type).toBe("example");
  });

  it("exporta una clase válida a JSON y LaTeX (.tex) compatible con Paidago", () => {
    const mod: ModuleDetail = {
      id: "paes-m1-test",
      trackId: "paes-m1",
      axisId: "numeros",
      unitNumber: 1,
      order: 1,
      code: "M1-01",
      title: "Números Enteros",
      subtitle: "Intuición y operaciones",
      oas: ["MA1M OA 01"],
      kind: "module",
      estimatedMinutes: 30,
      status: "published",
      relatedModules: [],
      pdfPaths: {},
      stats: {
        lessonSections: 1,
        questionCount: 0,
        hasDataSufficiency: false,
        hasOpenEnded: false,
        figureCount: 0,
      },
      lesson: {
        sty: "paidago_m1",
        kicker: "M1-01",
        title: "Números Enteros",
        subtitle: "Intuición y operaciones",
        introBlocks: [createCalloutBlock("panorama", "Meta", "Dominar signos.")],
        sections: [
          {
            id: slugifySectionId("Recta numérica"),
            title: "Recta numérica",
            blocks: [
              { type: "paragraph", content: parseInlineText("Avanza hacia la derecha.") },
            ],
          },
        ],
      },
      practice: null,
    };

    const json = exportModuleToJson(mod);
    expect(JSON.parse(json).id).toBe("paes-m1-test");

    const tex = exportModuleToLatex(mod);
    expect(tex).toContain("\\usepackage{paidago_m1}");
    expect(tex).toContain("\\portada{M1-01}{Números Enteros}");
    expect(tex).toContain("\\seccion{Recta numérica}");
    expect(tex).toContain("\\begin{panorama}[Meta]");
    expect(tex).toContain("\\end{document}");
  });

  it("genera las 5 opciones estándar de Suficiencia de Datos", () => {
    const opts = createDataSufficiencyOptions();
    expect(opts.map((o) => o.key)).toEqual(["A", "B", "C", "D", "E"]);
  });
});

describe("apiClient helpers", () => {
  it("reconoce correctamente roles admin y teacher", () => {
    expect(isAdminUser({ role: "admin" })).toBe(true);
    expect(isAdminUser({ role: "teacher" })).toBe(true);
    expect(isAdminUser({ role: "student" })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });

  it("normaliza rutas same-origin /api/*", () => {
    expect(resolveApiUrl("api/admin/overview")).toContain("/api/admin/overview");
    expect(resolveApiUrl("/api/content/manifest")).toContain("/api/content/manifest");
  });
});
