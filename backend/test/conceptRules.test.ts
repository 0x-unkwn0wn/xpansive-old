/**
 * Reglas de validacion de conceptos: caso positivo y negativo por regla.
 *
 * Se ejecutan a traves de createProposal, no llamando a la regla suelta, para que
 * el test cubra tambien el cableado con el registro y con proposal.validation_report.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { createProposal, validateProposal } from "../src/engine/proposals.js";
import type { ValidationReport, Violation } from "../src/validation/types.js";
import {
  createPayload,
  publishConcept,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

let fx: Fixtures;

beforeEach(async () => {
  fx = await setupFixtures();
});

afterAll(async () => {
  await closeDb();
});

/** Violaciones emitidas por una regla concreta. */
function from(report: ValidationReport | null, rule: string): Violation[] {
  return (report?.violations ?? []).filter((v) => v.rule === rule);
}

async function propose(
  kind: "create_concept" | "edit_concept" | "deprecate_concept",
  payload: unknown,
  options: { targetSlug?: string; author?: string } = {},
): Promise<ValidationReport> {
  const proposal = await createProposal(
    options.author === undefined
      ? fx.users.author
      : { ...fx.users.author, id: options.author },
    {
      kind,
      payload,
      targetSlug: options.targetSlug,
    },
  );
  expect(proposal.validationReport).not.toBeNull();
  return proposal.validationReport!;
}

describe("regla concept_slug_available", () => {
  it("pasa si el slug esta libre", async () => {
    const report = await propose("create_concept", createPayload(fx, { slug: "libre" }));
    expect(from(report, "concept_slug_available")).toHaveLength(0);
  });

  it("da error si el slug ya lo usa otro concepto", async () => {
    await publishConcept(fx, { slug: "ocupado" });
    const report = await propose("create_concept", createPayload(fx, { slug: "ocupado" }));

    const violations = from(report, "concept_slug_available");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(report.ok).toBe(false);
  });

  /**
   * Este test afirmaba lo contrario: que el mismo slug en otro dominio no
   * estorbaba. Era cierto y era el hueco — `cs/tcp` y `sec/tcp` coexistian, y el
   * principio 1 dependia de que nadie lo aprovechara. La 0014 lo cierra, asi que
   * lo que hay que fijar ahora es que **no queda ningun ambito** donde repetir un
   * slug siga valiendo.
   */
  it("no queda ningun ambito en el que repetir un slug sea legitimo", async () => {
    await publishConcept(fx, { slug: "compartido" });
    const report = await propose("create_concept", createPayload(fx, { slug: "compartido" }));

    const violations = from(report, "concept_slug_available");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
  });
});

describe("regla concept_kind_resolvable", () => {
  it("acepta una clasificacion declarada", async () => {
    const report = await propose("create_concept", createPayload(fx, { kind: "widget" }));
    expect(from(report, "concept_kind_resolvable")).toHaveLength(0);
  });

  it("acepta cualquier otra clasificacion del catalogo", async () => {
    const report = await propose(
      "create_concept",
      createPayload(fx, { kind: "abstract_concept" }),
    );
    expect(from(report, "concept_kind_resolvable")).toHaveLength(0);
  });

  it("da error si la clasificacion no existe, y lista las validas", async () => {
    const report = await propose("create_concept", createPayload(fx, { kind: "inventada" }));
    const violations = from(report, "concept_kind_resolvable");

    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["available"]).toEqual(
      expect.arrayContaining(["abstract_concept", "widget"]),
    );
  });

  // Aqui habia un caso mas: una clasificacion "de otro dominio" tenia que dar
  // error. Se retira con la 0014 — una clasificacion o existe, y entonces vale
  // para cualquier concepto, o no existe, y eso ya lo cubre el caso de arriba.

  it("no exige clasificacion en una edicion que no la toca", async () => {
    await publishConcept(fx, { slug: "editable" });
    const report = await propose(
      "edit_concept",
      { summary: "Un resumen nuevo y distinto del anterior." },
      { targetSlug: "editable" },
    );
    expect(from(report, "concept_kind_resolvable")).toHaveLength(0);
  });
});

describe("regla concept_target_editable", () => {
  it("pasa sobre un concepto publicado", async () => {
    await publishConcept(fx, { slug: "vigente" });
    const report = await propose(
      "edit_concept",
      { summary: "Resumen nuevo que si cambia el contenido." },
      { targetSlug: "vigente" },
    );
    expect(from(report, "concept_target_editable")).toHaveLength(0);
  });

  it("da error al editar un concepto deprecado", async () => {
    await publishConcept(fx, { slug: "obsoleto", status: "deprecated" });
    const report = await propose(
      "edit_concept",
      { summary: "Intento de tocar algo ya deprecado." },
      { targetSlug: "obsoleto" },
    );

    const violations = from(report, "concept_target_editable");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.message).toContain("deprecado");
  });

  it("da error al deprecar algo ya deprecado", async () => {
    await publishConcept(fx, { slug: "ya-obsoleto", status: "deprecated" });
    const report = await propose(
      "deprecate_concept",
      { reason: "Motivo suficientemente largo para el parseo." },
      { targetSlug: "ya-obsoleto" },
    );
    expect(from(report, "concept_target_editable")[0]?.severity).toBe("error");
  });

  it("da error si el concepto objetivo pierde su head", async () => {
    const { conceptId } = await publishConcept(fx, { slug: "sin-head" });
    const proposal = await createProposal(fx.users.author, {
      kind: "edit_concept",
      payload: { summary: "Resumen nuevo para forzar el caso." },
      targetSlug: "sin-head",
    });

    // Se quita el head para simular una identidad sin version vigente.
    await db.deleteFrom("concept_head").where("concept_id", "=", conceptId).execute();

    const report = await validateProposal(proposal.id);
    expect(from(report, "concept_target_editable")[0]?.severity).toBe("error");
  });
});

describe("regla concept_edit_is_a_change", () => {
  it("pasa si la edicion cambia algo de verdad", async () => {
    await publishConcept(fx, { slug: "cambia", name: "Nombre viejo" });
    const report = await propose(
      "edit_concept",
      { name: "Nombre nuevo" },
      { targetSlug: "cambia" },
    );
    expect(from(report, "concept_edit_is_a_change")).toHaveLength(0);
  });

  it("da error si el payload repite lo que ya dice la version vigente", async () => {
    await publishConcept(fx, { slug: "igual", name: "Mismo nombre" });
    const report = await propose(
      "edit_concept",
      { name: "Mismo nombre" },
      { targetSlug: "igual" },
    );

    const violations = from(report, "concept_edit_is_a_change");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
  });

  it("cuenta anadir evidencia como cambio, aunque el texto no varie", async () => {
    await publishConcept(fx, { slug: "solo-fuente", name: "Igual" });
    const report = await propose(
      "edit_concept",
      { name: "Igual", evidence: [{ sourceId: fx.sourceId }] },
      { targetSlug: "solo-fuente" },
    );
    expect(from(report, "concept_edit_is_a_change")).toHaveLength(0);
  });
});

describe("regla concept_evidence_sources_exist", () => {
  it("pasa si la fuente referenciada existe", async () => {
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "con-fuente", evidence: [{ sourceId: fx.sourceId }] }),
    );
    expect(from(report, "concept_evidence_sources_exist")).toHaveLength(0);
  });

  it("da error si la fuente referenciada no existe", async () => {
    const report = await propose(
      "create_concept",
      createPayload(fx, {
        slug: "fuente-fantasma",
        evidence: [{ sourceId: "11111111-2222-3333-4444-555555555555" }],
      }),
    );

    const violations = from(report, "concept_evidence_sources_exist");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
  });
});

describe("regla concept_name_looks_duplicated", () => {
  it("no avisa si el nombre es unico", async () => {
    await publishConcept(fx, { slug: "otro", name: "Algo distinto" });
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "unico", name: "Nombre unico" }),
    );
    expect(from(report, "concept_name_looks_duplicated")).toHaveLength(0);
  });

  it("avisa sin bloquear si otro concepto ya usa ese nombre", async () => {
    await publishConcept(fx, { slug: "primero", name: "Nombre repetido" });
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "segundo", name: "Nombre repetido" }),
    );

    const violations = from(report, "concept_name_looks_duplicated");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("warning");
    // Un aviso no impide que la propuesta avance.
    expect(report.ok).toBe(true);
  });

  it("tambien mira los alias del concepto ya publicado", async () => {
    await publishConcept(fx, { slug: "con-alias", name: "Cosa", aliases: ["Chisme"] });
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "nuevo-chisme", name: "Chisme" }),
    );
    expect(from(report, "concept_name_looks_duplicated")).toHaveLength(1);
  });

  it("no se avisa a si mismo al editar", async () => {
    await publishConcept(fx, { slug: "yo-mismo", name: "Mi nombre" });
    const report = await propose(
      "edit_concept",
      { name: "Mi nombre", summary: "Resumen nuevo para que sea un cambio real." },
      { targetSlug: "yo-mismo" },
    );
    expect(from(report, "concept_name_looks_duplicated")).toHaveLength(0);
  });
});

describe("regla concept_has_evidence", () => {
  it("no avisa si la propuesta trae al menos una fuente", async () => {
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "respaldado", evidence: [{ sourceId: fx.sourceId }] }),
    );
    expect(from(report, "concept_has_evidence")).toHaveLength(0);
  });

  it("avisa sin bloquear si el concepto se publicaria sin fuentes", async () => {
    const report = await propose("create_concept", createPayload(fx, { slug: "sin-nada" }));

    const violations = from(report, "concept_has_evidence");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("warning");
    expect(report.ok).toBe(true);
  });

  it("no avisa en una edicion si la version vigente ya tenia fuentes (se arrastran)", async () => {
    await publishConcept(fx, {
      slug: "hereda",
      name: "Con fuente",
      withEvidenceFrom: fx.sourceId,
    });
    const report = await propose(
      "edit_concept",
      { summary: "Resumen nuevo, sin tocar las fuentes." },
      { targetSlug: "hereda" },
    );
    expect(from(report, "concept_has_evidence")).toHaveLength(0);
  });

  it("avisa en una edicion si ni la version vigente ni la propuesta tienen fuentes", async () => {
    await publishConcept(fx, { slug: "huerfana", name: "Sin fuente" });
    const report = await propose(
      "edit_concept",
      { summary: "Resumen nuevo, y seguimos sin citar nada." },
      { targetSlug: "huerfana" },
    );
    expect(from(report, "concept_has_evidence")[0]?.severity).toBe("warning");
  });
});

describe("registro de reglas", () => {
  it("anota en el informe que reglas se ejecutaron", async () => {
    const report = await propose("create_concept", createPayload(fx, { slug: "trazable" }));
    expect(report.rulesRun).toContain("concept_slug_available");
    expect(report.rulesRun).toContain("concept_kind_resolvable");
    // Las reglas de edicion no aplican a una creacion.
    expect(report.rulesRun).not.toContain("concept_edit_is_a_change");
  });

  it("cuadra los contadores con las violaciones emitidas", async () => {
    await publishConcept(fx, { slug: "choque", name: "Nombre chocado" });
    const report = await propose(
      "create_concept",
      createPayload(fx, { slug: "choque", name: "Nombre chocado" }),
    );

    expect(report.errorCount).toBe(
      report.violations.filter((v) => v.severity === "error").length,
    );
    expect(report.warningCount).toBe(
      report.violations.filter((v) => v.severity === "warning").length,
    );
    expect(report.ok).toBe(report.errorCount === 0);
  });
});
