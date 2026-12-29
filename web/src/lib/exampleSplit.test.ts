import { describe, expect, it } from "vitest";
import type { ContentBlock } from "../types/content";
import { splitExampleBlocks } from "./exampleSplit";

describe("splitExampleBlocks", () => {
  it("mantiene visible el Enunciado y oculta el Desarrollo tras el botón", () => {
    const blocks: ContentBlock[] = [
      {
        type: "paragraph",
        content: [
          { type: "bold", children: [{ type: "text", value: "Enunciado:" }] },
          { type: "text", value: " Estima √50 entre dos enteros consecutivos." },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "bold", children: [{ type: "text", value: "Desarrollo:" }] },
          { type: "text", value: " Como 7^2 = 49 < 50 < 64 = 8^2..." },
        ],
      },
    ];
    const res = splitExampleBlocks(blocks);
    expect(res.promptBlocks).toHaveLength(1);
    expect(res.solutionBlocks).toHaveLength(1);
    expect(res.defaultOpen).toBe(false);
  });

  it("separa enunciado terminado en signo de interrogación", () => {
    const blocks: ContentBlock[] = [
      { type: "paragraph", content: [{ type: "text", value: "¿Cuál es el valor de x?" }] },
      { type: "math_display", tex: "x = 5" },
    ];
    const res = splitExampleBlocks(blocks);
    expect(res.promptBlocks).toHaveLength(1);
    expect(res.solutionBlocks).toHaveLength(1);
    expect(res.defaultOpen).toBe(false);
  });

  it("muestra abierto por defecto un ejemplo de lista integrada sin separación", () => {
    const blocks: ContentBlock[] = [
      {
        type: "list",
        ordered: true,
        listStyle: "alpha",
        items: [[{ type: "paragraph", content: [{ type: "text", value: "Ejemplo a resuelto." }] }]],
      },
    ];
    const res = splitExampleBlocks(blocks);
    expect(res.promptBlocks).toHaveLength(0);
    expect(res.solutionBlocks).toHaveLength(1);
    expect(res.defaultOpen).toBe(true);
  });
});
