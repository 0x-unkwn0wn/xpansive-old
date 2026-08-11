import { describe, expect, it } from "vitest";
import { parsePathPayload } from "../src/engine/pathPayload.js";

const conceptA = "11111111-1111-4111-8111-111111111111";
const conceptB = "22222222-2222-4222-8222-222222222222";
const base = { domain: "networking", slug: "http3", title: "HTTP/3", description: "", status: "draft", blocks: [{ title: "Base", intro: "", concepts: [{ conceptId: conceptB, role: "primary" }] }] };

describe("metadatos pedagógicos estructurados", () => {
  it("parsea prerrequisitos, objetivos y resultados sin confundirlos con texto libre", () => {
    const parsed = parsePathPayload({ ...base,
      prerequisiteConcepts: [{ conceptId: conceptA, required: true }],
      objectives: [{ code: "comprender-http3", title: "Comprender HTTP/3", description: "", conceptIds: [conceptB] }],
      outcomes: [{ conceptId: conceptB, proficiency: "understanding" }],
    });
    expect(parsed.prerequisiteConcepts).toEqual([{ conceptId: conceptA, required: true }]);
    expect(parsed.objectives[0]?.conceptIds).toEqual([conceptB]);
    expect(parsed.outcomes).toEqual([{ conceptId: conceptB, proficiency: "understanding" }]);
  });

  it("mantiene compatibilidad con propuestas de ruta anteriores", () => {
    const parsed = parsePathPayload(base);
    expect(parsed.prerequisiteConcepts).toEqual([]);
    expect(parsed.objectives).toEqual([]);
    expect(parsed.outcomes).toEqual([]);
    expect(parsed.selection).toEqual({ priority: 100, goalCodes: [] });
    expect(parsed.alternatives).toEqual([]);
  });

  it("parsea criterios de selección y alternativas editoriales explícitas", () => {
    const parsed = parsePathPayload({ ...base, selection: { priority: 20, goalCodes: ["backend"] }, alternatives: [{ pathId: "33333333-3333-4333-8333-333333333333", relationship: "substitutable", goalCodes: ["backend"], rationale: "Mismo resultado con distinto enfoque." }] });
    expect(parsed.selection).toEqual({ priority: 20, goalCodes: ["backend"] });
    expect(parsed.alternatives[0]?.relationship).toBe("substitutable");
  });

  it("rechaza niveles de dominio inventados", () => {
    expect(() => parsePathPayload({ ...base, outcomes: [{ conceptId: conceptB, proficiency: "expert" }] })).toThrow(/proficiency/);
  });
});
